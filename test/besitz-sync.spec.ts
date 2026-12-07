import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import { Geheimnis } from "../src/domain/secret";
import { titelSchluessel } from "../src/domain/titel";
import { erstellePsnClient } from "../src/psn/client";
import { besitzSchritt, spielzeitSchritt } from "../src/sync/besitz";
import { fakeFetch, jsonAntwort } from "./psn-fake";

/**
 * Spielzeit und digitaler Besitz aus PSN (7.7, Stufe 18c).
 *
 * Geprueft wird vor allem, was NICHT passiert: nichts importieren, nichts
 * ueberschreiben, was der Nutzer selbst erfasst hat, und nichts loeschen
 * nach einem abgebrochenen Lauf.
 */

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const TOKEN = new Geheimnis("access-token-test");

/** PSN-Client, der eine feste Seite je Endpunkt liefert. */
function psnMit(gespielt: unknown[], gesamtGespielt: number, kaeufe: unknown[], gesamtKaeufe: number) {
	const { fetch } = fakeFetch([
		[/gamelist\/v2/, () => jsonAntwort({ totalItemCount: gesamtGespielt, titles: gespielt })],
		[
			/graphql/,
			() => jsonAntwort({ data: { purchasedTitlesRetrieve: { games: kaeufe, pageInfo: { totalCount: gesamtKaeufe } } } }),
		],
	]);
	return erstellePsnClient(fetch);
}

async function spiel(id: number, titel: string, plattformen: string[]) {
	// sort_title muss der echte Schluessel sein - der Abgleich vergleicht
	// gegen ihn, und die Normalisierung wirft Fuellwoerter weg.
	await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)")
		.bind(id, titel, titelSchluessel(titel))
		.run();
	for (const [i, p] of plattformen.entries()) {
		await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)")
			.bind(id * 10 + i, id, p)
			.run();
	}
}

const berechtigungen = async () =>
	(
		await env.DB.prepare("SELECT release_id, source, herkunft FROM digital_entitlement ORDER BY release_id, source").all()
	).results;

beforeEach(async () => {
	await env.DB.batch(
		["game_event", "digital_entitlement", "psn_played_title", "psn_purchase_open", "plan_entry", "release", "game"].map((t) =>
			env.DB.prepare(`DELETE FROM ${t}`),
		),
	);
});

describe("spielzeitSchritt", () => {
	it("schreibt Seite und Stand zusammen oder gar nicht (Stufe 18o)", async () => {
		await env.DB.prepare("DELETE FROM psn_played_title").run();
		const psn = psnMit([{ titleId: "CUSA1", name: "Erfunden", category: "ps4_game", playDuration: "PT1H" }], 1, [], 0);
		const e = await spielzeitSchritt(repos(), psn, TOKEN, 0, {
			abschluss: () => [env.DB.prepare("INSERT INTO gibt_es_nicht VALUES (1)")],
		});
		expect(e.status).toBe("fehler");
		const z = await env.DB.prepare("SELECT COUNT(*) AS n FROM psn_played_title").first<{ n: number }>();
		expect(z?.n).toBe(0);
	});

	it("zaehlt in `geschrieben` nur die Seite, nicht den Stand (8.5)", async () => {
		await env.DB.prepare("DELETE FROM psn_played_title").run();
		const psn = psnMit([{ titleId: "CUSA1", name: "Erfunden", category: "ps4_game", playDuration: "PT1H" }], 1, [], 0);
		const e = await spielzeitSchritt(repos(), psn, TOKEN, 0, {
			abschluss: () => [repos().sync.fortschrittAnweisung("psn_test_zaehlt_nicht", "1")],
		});
		await env.DB.prepare("DELETE FROM app_setting WHERE key = 'psn_test_zaehlt_nicht'").run();
		expect(e).toMatchObject({ status: "erfolg", geschrieben: 1 });
	});

	it("schreibt den Stand auch, wenn die Seite nichts Gueltiges hat", async () => {
		const psn = psnMit([{ titleId: "CUSA2", name: "App", category: "unknown" }], 1, [], 0);
		await spielzeitSchritt(repos(), psn, TOKEN, 0, {
			abschluss: () => [repos().sync.fortschrittAnweisung("psn_test_leer", "1")],
		});
		const z = await env.DB.prepare("SELECT value FROM app_setting WHERE key = 'psn_test_leer'").first<{ value: string }>();
		await env.DB.prepare("DELETE FROM app_setting WHERE key = 'psn_test_leer'").run();
		expect(z?.value).toBe("1");
	});

	it("ordnet einen eindeutigen Treffer zu und rechnet die Dauer um", async () => {
		await spiel(1, "Bloodborne", ["PS4"]);
		const psn = psnMit(
			[
				{
					titleId: "CUSA00207_00",
					name: "Bloodborne",
					category: "ps4_game",
					playDuration: "PT12H59S",
					playCount: 5,
					firstPlayedDateTime: "2026-05-17T12:04:02Z",
					lastPlayedDateTime: "2026-09-21T20:24:19Z",
				},
			],
			1,
			[],
			0,
		);

		const e = await spielzeitSchritt(repos(), psn, TOKEN, 0);

		expect(e).toMatchObject({ status: "erfolg", geholt: 1, zugeordnet: 1, weiter: false });
		const zeile = await env.DB.prepare("SELECT * FROM psn_played_title").first<Record<string, unknown>>();
		expect(zeile).toMatchObject({
			title_id: "CUSA00207_00",
			platform: "PS4",
			play_duration_s: 12 * 3600 + 59,
			play_count: 5,
			release_id: 10,
		});
	});

	it("laesst Streaming-Apps und Unbestimmtes ganz weg", async () => {
		const psn = psnMit(
			[
				{ titleId: "A", name: "YouTube", category: "ps4_videoservice_web_app", playDuration: "PT3H" },
				{ titleId: "B", name: "Irgendwas", category: "unknown", playDuration: "PT3H" },
			],
			2,
			[],
			0,
		);

		const e = await spielzeitSchritt(repos(), psn, TOKEN, 0);

		expect(e).toMatchObject({ geholt: 2, geschrieben: 0 });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM psn_played_title").first()).toEqual({ n: 0 });
	});

	it("ordnet nichts zu, wenn die Plattform nicht passt oder zwei Spiele denselben Titel tragen", async () => {
		await spiel(1, "Killzone", ["PS3"]); // Spielzeit meldet PS4
		await spiel(2, "Doppelt", ["PS4"]);
		await spiel(3, "Doppelt", ["PS4"]);
		const psn = psnMit(
			[
				{ titleId: "A", name: "Killzone", category: "ps4_game", playDuration: "PT1H" },
				{ titleId: "B", name: "Doppelt", category: "ps4_game", playDuration: "PT1H" },
			],
			2,
			[],
			0,
		);

		const e = await spielzeitSchritt(repos(), psn, TOKEN, 0);

		// Beide werden gespeichert - nur die Zuordnung bleibt offen. Importiert
		// wird nichts (Entscheidung des Nutzers vom 21.09.2026).
		expect(e).toMatchObject({ geholt: 2, geschrieben: 2, zugeordnet: 0 });
		const { results } = await env.DB.prepare("SELECT release_id FROM psn_played_title").all();
		expect(results).toEqual([{ release_id: null }, { release_id: null }]);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game").first()).toEqual({ n: 3 });
	});

	it("laesst eine von Hand gesetzte Zuordnung stehen", async () => {
		await spiel(1, "Bloodborne", ["PS4"]);
		await spiel(2, "Anderes", ["PS4"]);
		await env.DB.prepare(
			"INSERT INTO psn_played_title (title_id, name, platform, release_id, synced_at) VALUES ('X', 'Bloodborne', 'PS4', 20, datetime('now'))",
		).run();

		await spielzeitSchritt(repos(), psn0("X", "Bloodborne"), TOKEN, 0);

		expect(await env.DB.prepare("SELECT release_id FROM psn_played_title WHERE title_id = 'X'").first()).toEqual({
			release_id: 20,
		});
	});
});

function psn0(titleId: string, name: string) {
	return psnMit([{ titleId, name, category: "ps4_game", playDuration: "PT2H" }], 1, [], 0);
}

describe("besitzSchritt", () => {
	it("traegt Kauf und PS+ ein und merkt die Herkunft", async () => {
		await spiel(1, "Gekauft", ["PS4"]);
		await spiel(2, "Im Abo", ["PS5"]);
		const psn = psnMit([], 0, [
			{ titleId: "A", name: "Gekauft", platform: "PS4", subscriptionService: "NONE" },
			{ titleId: "B", name: "Im Abo", platform: "PS5", subscriptionService: "PS_PLUS" },
		], 2);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, []);

		expect(e).toMatchObject({ status: "erfolg", kauf: 1, plus: 1, weiter: false });
		expect(await berechtigungen()).toEqual([
			{ release_id: 10, source: "kauf", herkunft: "psn" },
			{ release_id: 20, source: "plus", herkunft: "psn" },
		]);
	});

	it("laesst Kauf vor PS+ gehen", async () => {
		await spiel(1, "Beides", ["PS4"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'kauf', 'psn')").run();
		const psn = psnMit([], 0, [{ titleId: "A", name: "Beides", platform: "PS4", subscriptionService: "PS_PLUS" }], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, []);

		expect(e.plus).toBe(0);
		expect(await berechtigungen()).toEqual([{ release_id: 10, source: "kauf", herkunft: "psn" }]);
	});

	it("laesst Kauf vor PS+ gehen, auch auf derselben Seite und in beiden Reihenfolgen (Stufe 18k-b)", async () => {
		await spiel(1, "Erst Abo", ["PS4"]);
		await spiel(2, "Erst Kauf", ["PS4"]);
		const psn = psnMit([], 0, [
			{ titleId: "A", name: "Erst Abo", platform: "PS4", subscriptionService: "PS_PLUS" },
			{ titleId: "A", name: "Erst Abo", platform: "PS4", subscriptionService: "NONE" },
			{ titleId: "B", name: "Erst Kauf", platform: "PS4", subscriptionService: "NONE" },
			{ titleId: "B", name: "Erst Kauf", platform: "PS4", subscriptionService: "PS_PLUS" },
		], 4);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, []);

		expect(e).toMatchObject({ kauf: 2, plus: 0 });
		expect(await berechtigungen()).toEqual([
			{ release_id: 10, source: "kauf", herkunft: "psn" },
			{ release_id: 20, source: "kauf", herkunft: "psn" },
		]);
	});

	it("schreibt je neuer Berechtigung genau ein Ereignis, auch bei doppelten Eintraegen", async () => {
		await spiel(1, "Doppelt", ["PS4"]);
		await spiel(2, "Schon da", ["PS5"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (20, 'plus', 'psn')").run();
		const psn = psnMit([], 0, [
			{ titleId: "A", name: "Doppelt", platform: "PS4", subscriptionService: "NONE" },
			{ titleId: "A", name: "Doppelt", platform: "PS4", subscriptionService: "NONE" },
			{ titleId: "B", name: "Schon da", platform: "PS5", subscriptionService: "PS_PLUS" },
		], 3);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, []);

		expect(e).toMatchObject({ kauf: 1, plus: 0 });
		const { results } = await env.DB.prepare("SELECT release_id, kind, new_value FROM game_event ORDER BY id").all();
		expect(results).toEqual([{ release_id: 10, kind: "berechtigung_angelegt", new_value: "kauf" }]);
	});

	it("ordnet nur bei genau einem Release mit passender Plattform zu", async () => {
		await spiel(1, "Zweimal", ["PS4"]);
		await spiel(2, "Zweimal", ["PS4"]);
		await spiel(3, "Andere Plattform", ["PS5"]);
		const psn = psnMit([], 0, [
			{ titleId: "A", name: "Zweimal", platform: "PS4", subscriptionService: "NONE" },
			{ titleId: "C", name: "Andere Plattform", platform: "PS4", subscriptionService: "NONE" },
		], 2);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, []);

		expect(e).toMatchObject({ status: "erfolg", geholt: 2, kauf: 0, plus: 0 });
		expect(await berechtigungen()).toEqual([]);
	});

	it("fasst eine von Hand erfasste Zeile nicht an", async () => {
		await spiel(1, "Meins", ["PS4"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'plus', 'nutzer')").run();
		const psn = psnMit([], 0, [{ titleId: "A", name: "Meins", platform: "PS4", subscriptionService: "PS_PLUS" }], 1);

		await besitzSchritt(repos(), psn, TOKEN, 0, []);
		// Weder ueberschrieben noch dupliziert - und beim Aufraeumen bleibt sie.
		expect(await berechtigungen()).toEqual([{ release_id: 10, source: "plus", herkunft: "nutzer" }]);
	});

	it("raeumt abgelaufene PS+-Titel weg - aber nur nach einem vollstaendigen Durchlauf", async () => {
		await spiel(1, "Noch im Katalog", ["PS4"]);
		await spiel(2, "Rausgeflogen", ["PS4"]);
		await env.DB.batch([
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'plus', 'psn')"),
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (20, 'plus', 'psn')"),
		]);

		// Erste Seite von zweien: noch nicht vollstaendig, also kein Loeschen.
		const teil = psnMit([], 0, [{ titleId: "A", name: "Noch im Katalog", platform: "PS4", subscriptionService: "PS_PLUS" }], 2);
		const gesehen: number[] = [];
		const e1 = await besitzSchritt(repos(), teil, TOKEN, 0, gesehen);
		expect(e1).toMatchObject({ weiter: true, entfallen: 0 });
		expect(await berechtigungen()).toHaveLength(2);

		// Letzte Seite: jetzt faellt der Titel weg, den PSN nicht mehr nennt.
		const rest = psnMit([], 0, [], 2);
		const e2 = await besitzSchritt(repos(), rest, TOKEN, 1, gesehen);
		expect(e2).toMatchObject({ weiter: false, entfallen: 1 });
		expect(await berechtigungen()).toEqual([{ release_id: 10, source: "plus", herkunft: "psn" }]);
	});

	it("loescht nach einem Fehler gar nichts", async () => {
		await spiel(1, "Egal", ["PS4"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'plus', 'psn')").run();
		const kaputt = erstellePsnClient(fakeFetch([[/graphql/, () => new Response("weg", { status: 500 })]]).fetch);

		const e = await besitzSchritt(repos(), kaputt, TOKEN, 0, []);

		expect(e).toMatchObject({ status: "fehler", entfallen: 0 });
		expect(await berechtigungen()).toHaveLength(1);
	});

	it("erledigt einen Wunsch nur, wenn es das Spiel ausschliesslich digital gibt", async () => {
		await spiel(1, "Nur digital", ["PS4"]);
		await spiel(2, "Gibt es als Disc", ["PS4"]);
		await env.DB.batch([
			env.DB.prepare("UPDATE release SET physical_release_status = 'nein' WHERE id = 10"),
			env.DB.prepare("UPDATE release SET physical_release_status = 'ja' WHERE id = 20"),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', 10, 'manuell', 'offen')"),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', 20, 'manuell', 'offen')"),
		]);
		const psn = psnMit([], 0, [
			{ titleId: "A", name: "Nur digital", platform: "PS4", subscriptionService: "NONE" },
			{ titleId: "B", name: "Gibt es als Disc", platform: "PS4", subscriptionService: "NONE" },
		], 2);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, []);

		expect(e).toMatchObject({ kauf: 2, erledigt: 1 });
		const { results } = await env.DB.prepare("SELECT release_id, status FROM plan_entry ORDER BY release_id").all();
		// Der Wunsch am Disc-Titel bleibt offen: Er koennte der Disc gelten.
		expect(results).toEqual([
			{ release_id: 10, status: "erledigt" },
			{ release_id: 20, status: "offen" },
		]);
		// Seit f1p im Schreib-Batch der Seite, mit Quelle 'sync' (bis f1p 'nutzer').
		const erledigt = await env.DB.prepare("SELECT source, release_id, field, detail FROM game_event WHERE kind = 'liste_eintrag_erledigt'").all();
		expect(erledigt.results).toEqual([{ source: "sync", release_id: 10, field: "wunsch", detail: "psn" }]);
	});

	/** Nachtrag f1p: PS Plus erfuellt bei `nein` nur an einem gespielten Release. */
	it("erledigt mit PS Plus nur an einem gespielten Release auf 'nein' (Nachtrag f1p)", async () => {
		await spiel(1, "Gespielt", ["PS4"]);
		await spiel(2, "Nie gestartet", ["PS4"]);
		await env.DB.batch([
			env.DB.prepare("UPDATE release SET physical_release_status = 'nein', physical_source = 'manuell' WHERE id IN (10, 20)"),
			env.DB.prepare(
				"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) VALUES ('CUSA1', 'x', 'PS4', 600, 10, '2026-12-01')",
			),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', 10, 'manuell', 'offen')"),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', 20, 'manuell', 'offen')"),
		]);
		const psn = psnMit([], 0, [
			{ titleId: "A", name: "Gespielt", platform: "PS4", subscriptionService: "PS_PLUS" },
			{ titleId: "B", name: "Nie gestartet", platform: "PS4", subscriptionService: "PS_PLUS" },
		], 2);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, []);

		expect(e).toMatchObject({ plus: 2, erledigt: 1 });
		const { results } = await env.DB.prepare("SELECT release_id, status FROM plan_entry ORDER BY release_id").all();
		expect(results).toEqual([
			{ release_id: 10, status: "erledigt" },
			{ release_id: 20, status: "offen" },
		]);
	});

	/**
	 * Nachtrag f1p: Der Sync erledigt nur, was eine NEU angelegte Berechtigung
	 * erfuellt. Ein Kauf, der schon da war, laesst einen spaeter angelegten
	 * Wunsch stehen - auch wenn Sony ihn jede Woche wieder nennt.
	 */
	it("erledigt nichts an einem Kauf, der schon da war (Nachtrag f1p)", async () => {
		await spiel(1, "Nur digital", ["PS4"]);
		await env.DB.batch([
			env.DB.prepare("UPDATE release SET physical_release_status = 'nein', physical_source = 'manuell' WHERE id = 10"),
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'kauf', 'psn')"),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', 10, 'manuell', 'offen')"),
		]);
		const psn = psnMit([], 0, [{ titleId: "A", name: "Nur digital", platform: "PS4", subscriptionService: "NONE" }], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, []);

		expect(e).toMatchObject({ kauf: 0, erledigt: 0 });
		expect(await env.DB.prepare("SELECT status FROM plan_entry").first("status")).toBe("offen");
	});

	it("protokolliert mit Quelle sync und Anlass psn", async () => {
		await spiel(1, "Gekauft", ["PS4"]);
		const psn = psnMit([], 0, [{ titleId: "A", name: "Gekauft", platform: "PS4", subscriptionService: "NONE" }], 1);

		await besitzSchritt(repos(), psn, TOKEN, 0, []);

		const e = await env.DB.prepare("SELECT source, kind, new_value, detail FROM game_event").first();
		expect(e).toEqual({ source: "sync", kind: "berechtigung_angelegt", new_value: "kauf", detail: "psn" });
	});
});

/**
 * Kaeufe ohne Spiel in der Sammlung (Stufe 18t, 7.7). Nachgebaute Eintraege,
 * keine echten: Kennungen und Titel sind erfunden.
 */
describe("besitzSchritt: offene Kaeufe (Stufe 18t)", () => {
	const kauf = (eid: string, name: string, extra: Record<string, unknown> = {}) => ({
		titleId: `CUSA${eid}`,
		name,
		platform: "PS5",
		subscriptionService: "NONE",
		entitlementId: `EP0000-PPSA${eid}_00-ERFUNDEN`,
		productId: `EP0000-PPSA${eid}_00-ERFUNDEN`,
		...extra,
	});
	const offene = async () =>
		(
			await env.DB.prepare(
				"SELECT entitlement_id, platform, title_name, product_id, concept_id, title_id, first_seen_at, last_seen_at " +
					"FROM psn_purchase_open ORDER BY entitlement_id",
			).all()
		).results;

	it("merkt einen Kauf ohne Release, und erneutes Sehen haelt first_seen_at", async () => {
		const psn = psnMit([], 0, [kauf("1", "Erfundenes Neues", { conceptId: 10001 })], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-11-20 01:00:00" });
		expect(e).toMatchObject({ status: "erfolg", kauf: 0, gemerkt: 1, mitKonzept: 1 });
		await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-11-27 01:00:00" });

		expect(await offene()).toEqual([
			{
				entitlement_id: "EP0000-PPSA1_00-ERFUNDEN",
				platform: "PS5",
				title_name: "Erfundenes Neues",
				product_id: "EP0000-PPSA1_00-ERFUNDEN",
				// Sony liefert die Zahl mal als Zahl, mal als Text - gespeichert als Text.
				concept_id: "10001",
				title_id: "CUSA1",
				first_seen_at: "2026-11-20 01:00:00",
				last_seen_at: "2026-11-27 01:00:00",
			},
		]);
		// Kein Ereignis: Es aendert sich keine Bewertung und kein Besitz (8.5).
		expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM game_event").first<{ n: number }>())?.n).toBe(0);
	});

	it("loescht einen gemerkten Kauf, sobald er einen Treffer hat", async () => {
		const psn = psnMit([], 0, [kauf("1", "Spaeter Gesammelt")], 1);
		await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-11-20 01:00:00" });
		expect(await offene()).toHaveLength(1);

		// Jetzt kennt die Sammlung das Spiel: Die Berechtigung entsteht, der
		// offene Kauf geht - im selben Batch.
		await spiel(1, "Spaeter Gesammelt", ["PS5"]);
		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-11-27 01:00:00" });

		expect(e).toMatchObject({ kauf: 1, gemerkt: 0 });
		expect(await offene()).toEqual([]);
		expect(await berechtigungen()).toEqual([{ release_id: 10, source: "kauf", herkunft: "psn" }]);
	});

	it("merkt nie einen PS+-Titel, nie ohne Berechtigungs-Id und nie eine fremde Plattform", async () => {
		const psn = psnMit([], 0, [
			kauf("1", "Im Abo", { subscriptionService: "PS_PLUS" }),
			kauf("2", "Ohne Kennung", { entitlementId: undefined }),
			kauf("3", "Anderswo", { platform: "PC" }),
			kauf("4", "Doppelt"),
			kauf("4", "Doppelt"),
			// Zwei Releases mit demselben Titel: kein eindeutiger Treffer, also gemerkt.
			kauf("5", "Zweimal da"),
		], 6);
		await spiel(5, "Zweimal da", ["PS5"]);
		await spiel(6, "Zweimal da", ["PS5"]);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-11-27 01:00:00" });

		expect(e).toMatchObject({ status: "erfolg", gemerkt: 2, mitKonzept: 0 });
		expect((await offene()).map((z) => z.title_name)).toEqual(["Doppelt", "Zweimal da"]);
	});

	it("raeumt am Ende eines vollstaendigen Laufs auf, was seit Laufbeginn nicht mehr kam", async () => {
		const alt = psnMit([], 0, [kauf("1", "Erstattet"), kauf("2", "Bleibt")], 2);
		await besitzSchritt(repos(), alt, TOKEN, 0, [], { jetzt: "2026-11-20 01:00:00", begonnen: "2026-11-20 01:00:00" });

		// Zwei Seiten: Die erste raeumt nicht auf, auch wenn "Erstattet" fehlt.
		const seite1 = psnMit([], 0, [kauf("2", "Bleibt")], 2);
		const e1 = await besitzSchritt(repos(), seite1, TOKEN, 0, [], { jetzt: "2026-11-27 01:00:00", begonnen: "2026-11-27 01:00:00" });
		expect(e1.weiter).toBe(true);
		expect(await offene()).toHaveLength(2);

		const seite2 = psnMit([], 0, [kauf("3", "Neu dazu")], 2);
		await besitzSchritt(repos(), seite2, TOKEN, 1, [], { jetzt: "2026-11-27 01:05:00", begonnen: "2026-11-27 01:00:00" });
		expect((await offene()).map((z) => z.title_name)).toEqual(["Bleibt", "Neu dazu"]);
	});

	it("raeumt ohne Laufbeginn und nach einer vorzeitig leeren Seite nichts auf", async () => {
		const alt = psnMit([], 0, [kauf("1", "Alt")], 1);
		await besitzSchritt(repos(), alt, TOKEN, 0, [], { jetzt: "2026-11-20 01:00:00" });

		// Ohne Laufbeginn (ein Lauf von vor 18t): keine Grenze, nichts geloescht.
		const ohne = psnMit([], 0, [kauf("2", "Anderes")], 1);
		await besitzSchritt(repos(), ohne, TOKEN, 0, [], { jetzt: "2026-11-27 01:00:00" });
		expect(await offene()).toHaveLength(2);

		// Sony nennt 40, liefert aber eine leere Seite: kein vollstaendiger Lauf.
		const leer = psnMit([], 0, [], 40);
		await besitzSchritt(repos(), leer, TOKEN, 0, [], { jetzt: "2026-11-27 02:00:00", begonnen: "2026-11-27 02:00:00" });
		expect(await offene()).toHaveLength(2);
	});

	it("schreibt bei einem Fehler im Batch weder Berechtigung noch offenen Kauf", async () => {
		await spiel(1, "Gekauft", ["PS4"]);
		const psn = psnMit([], 0, [
			{ titleId: "A", name: "Gekauft", platform: "PS4", subscriptionService: "NONE", entitlementId: "E-A" },
			kauf("2", "Ohne Spiel"),
		], 2);
		// Eine Plattform, die die Tabelle ablehnt, kann der Schritt nicht
		// liefern (er filtert) - also scheitert hier die Tabelle selbst.
		await env.DB.prepare("ALTER TABLE psn_purchase_open RENAME TO psn_purchase_open_weg").run();
		try {
			const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-11-27 01:00:00" });
			expect(e.status).toBe("fehler");
		} finally {
			await env.DB.prepare("ALTER TABLE psn_purchase_open_weg RENAME TO psn_purchase_open").run();
		}
		expect(await berechtigungen()).toEqual([]);
		expect(await offene()).toEqual([]);
	});
});

describe("besitzSchritt: Cross-Gen-Kauf (Nachtrag f1o)", () => {
	// Erfundene Kennungen in Sonys Form: PPSA ist ein PS5-Produkt, CUSA ein PS4-Produkt.
	const ps4Kauf = (nr: string, name: string, produkt: "PPSA" | "CUSA") => ({
		titleId: `${produkt}0000${nr}_00`,
		name,
		platform: "PS4",
		subscriptionService: "NONE",
		entitlementId: `EP0000-${produkt}0000${nr}_00-ERFUNDEN`,
		productId: `EP0000-${produkt}0000${nr}_00-ERFUNDEN`,
	});
	const ohneSpiel = { titleId: "CUSA09999_00", name: "Erfunden Ohne Spiel", platform: "PS4", subscriptionService: "NONE", entitlementId: "E-OHNE" };
	const offene = async () =>
		(await env.DB.prepare("SELECT entitlement_id, platform FROM psn_purchase_open ORDER BY entitlement_id").all()).results;
	const vermerke = async () =>
		(
			await env.DB.prepare(
				"SELECT release_id, source, auch_plattform FROM digital_entitlement WHERE auch_plattform IS NOT NULL ORDER BY release_id",
			).all()
		).results;
	const ereignisse = async () =>
		(
			await env.DB.prepare(
				"SELECT source, release_id, label, kind, field, old_value, new_value, detail FROM game_event WHERE kind = 'berechtigung_geaendert' ORDER BY id",
			).all()
		).results;
	const releases = async () => (await env.DB.prepare("SELECT id, platform FROM release ORDER BY id").all()).results;
	const kaufAn = (releaseId: number, quelle = "kauf", herkunft = "psn") =>
		env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (?, ?, ?)").bind(releaseId, quelle, herkunft).run();
	const JETZT = { jetzt: "2026-12-13 01:00:00" };

	it("PS4-Kauf mit PS5-Produkt und PS5-Release mit Kauf: erfasst, vermerkt, protokolliert", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await kaufAn(10);
		const psn = psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "PPSA")], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ status: "erfolg", gemerkt: 0, auchPlattform: 1, kauf: 0 });
		expect(await offene()).toEqual([]);
		expect(await releases()).toEqual([{ id: 10, platform: "PS5" }]);
		expect(await vermerke()).toEqual([{ release_id: 10, source: "kauf", auch_plattform: "PS4" }]);
		expect(await ereignisse()).toEqual([
			{
				source: "sync",
				release_id: 10,
				label: "Erfunden Quer (PS5)",
				kind: "berechtigung_geaendert",
				field: "auch_plattform",
				old_value: null,
				new_value: "PS4",
				detail: "psn",
			},
		]);
	});

	it("loescht einen schon gemerkten offenen Kauf, wenn er jetzt als Cross-Gen-Kauf gilt", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await kaufAn(10);
		await env.DB.prepare(
			"INSERT INTO psn_purchase_open (entitlement_id, platform, title_name, first_seen_at, last_seen_at) " +
				"VALUES (?, 'PS4', 'Erfunden Quer', '2026-11-29 01:00:00', '2026-11-29 01:00:00')",
		)
			.bind(ps4Kauf("1", "Erfunden Quer", "PPSA").entitlementId)
			.run();

		await besitzSchritt(repos(), psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "PPSA")], 1), TOKEN, 0, [], JETZT);

		expect(await offene()).toEqual([]);
	});

	it("zaehlt einen PS5-Kauf derselben Seite mit, auch wenn er hinter der PS4-Meldung steht", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		const psn = psnMit([], 0, [
			ps4Kauf("1", "Erfunden Quer", "PPSA"),
			{ titleId: "PPSA00001_00", name: "Erfunden Quer", platform: "PS5", subscriptionService: "NONE", entitlementId: "E-PS5" },
		], 2);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ status: "erfolg", kauf: 1, gemerkt: 0, auchPlattform: 1 });
		expect(await vermerke()).toEqual([{ release_id: 10, source: "kauf", auch_plattform: "PS4" }]);
		expect(await ereignisse()).toHaveLength(1);
	});

	it("ohne PS5-Release: gemerkt wie bisher", async () => {
		const psn = psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "PPSA")], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ status: "erfolg", gemerkt: 1, auchPlattform: 0 });
		expect(await offene()).toEqual([{ entitlement_id: "EP0000-PPSA00001_00-ERFUNDEN", platform: "PS4" }]);
		expect(await ereignisse()).toEqual([]);
	});

	it("PS5-Release ohne Kauf: gemerkt, kein Vermerk", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await kaufAn(10, "plus");
		const psn = psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "PPSA")], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ status: "erfolg", gemerkt: 1, auchPlattform: 0 });
		expect(await offene()).toHaveLength(1);
		expect(await vermerke()).toEqual([]);
		expect(await ereignisse()).toEqual([]);
	});

	it("zwei PS5-Releases desselben Schluessels: gemerkt, die Wahl gehoert dem Nutzer", async () => {
		await spiel(1, "Erfunden Quer", ["PS5", "PS5"]);
		await kaufAn(10);
		const psn = psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "PPSA")], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ gemerkt: 1, auchPlattform: 0 });
		expect(await vermerke()).toEqual([]);
	});

	it("PS4-Kauf mit PS4-Produkt (CUSA): gemerkt wie bisher, auch neben einem PS5-Kauf", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await kaufAn(10);
		const psn = psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "CUSA")], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ status: "erfolg", gemerkt: 1, auchPlattform: 0 });
		expect(await offene()).toEqual([{ entitlement_id: "EP0000-CUSA00001_00-ERFUNDEN", platform: "PS4" }]);
		expect(await vermerke()).toEqual([]);
	});

	it("eindeutiges PS4-Release vorhanden: normale Zuordnung, kein Vermerk am PS5-Release", async () => {
		await spiel(1, "Erfunden Quer", ["PS4", "PS5"]);
		await kaufAn(11);
		const psn = psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "PPSA")], 1);

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ status: "erfolg", kauf: 1, gemerkt: 0, auchPlattform: 0 });
		expect(await berechtigungen()).toEqual([
			{ release_id: 10, source: "kauf", herkunft: "psn" },
			{ release_id: 11, source: "kauf", herkunft: "psn" },
		]);
		expect(await vermerke()).toEqual([]);
	});

	it("zweiter Lauf: Vermerk bleibt, kein zweites Ereignis", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await kaufAn(10, "kauf", "nutzer");
		const psn = psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "PPSA")], 1);

		await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);
		const zweiter = await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-12-20 01:00:00" });

		expect(zweiter).toMatchObject({ status: "erfolg", auchPlattform: 1, gemerkt: 0 });
		expect(await vermerke()).toEqual([{ release_id: 10, source: "kauf", auch_plattform: "PS4" }]);
		expect(await ereignisse()).toHaveLength(1);
		// Die Zeile des Nutzers behaelt ihre Herkunft.
		expect(await berechtigungen()).toEqual([{ release_id: 10, source: "kauf", herkunft: "nutzer" }]);
	});

	it("schreibt bei einem Fehler im Batch weder Vermerk noch Ereignis", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await kaufAn(10);
		const psn = psnMit([], 0, [ps4Kauf("1", "Erfunden Quer", "PPSA"), ohneSpiel], 2);
		await env.DB.prepare("ALTER TABLE psn_purchase_open RENAME TO psn_purchase_open_weg").run();
		try {
			const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], JETZT);
			expect(e.status).toBe("fehler");
		} finally {
			await env.DB.prepare("ALTER TABLE psn_purchase_open_weg RENAME TO psn_purchase_open").run();
		}
		expect(await vermerke()).toEqual([]);
		expect(await ereignisse()).toEqual([]);
	});
});

describe("besitzSchritt: Cross-Gen-Kauf in jeder Richtung (Nachtrag f1o)", () => {
	const meldung = (plattform: string, produkt: string, name = "Erfunden Quer") => ({
		titleId: `${produkt}00001_00`,
		name,
		platform: plattform,
		subscriptionService: "NONE",
		entitlementId: `EP0000-${produkt}00001_00-${plattform}`,
		productId: `EP0000-${produkt}00001_00-ERFUNDEN`,
	});
	const vermerke = async () =>
		(
			await env.DB.prepare(
				"SELECT release_id, auch_plattform, auch_plattform_nein FROM digital_entitlement WHERE source = 'kauf' ORDER BY release_id",
			).all()
		).results;
	const offene = async () => (await env.DB.prepare("SELECT platform FROM psn_purchase_open ORDER BY platform").all()).results;
	const JETZT = { jetzt: "2026-12-13 01:00:00" };

	it("Gegenrichtung: PS5-Meldung mit PS4-Produkt am PS4-Release mit Kauf - Vermerk PS5", async () => {
		await spiel(1, "Erfunden Quer", ["PS4"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'kauf', 'psn')").run();

		const e = await besitzSchritt(repos(), psnMit([], 0, [meldung("PS5", "CUSA")], 1), TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ status: "erfolg", gemerkt: 0, auchPlattform: 1 });
		expect(await offene()).toEqual([]);
		expect(await vermerke()).toEqual([{ release_id: 10, auch_plattform: "PS5", auch_plattform_nein: null }]);
		const ereignis = await env.DB.prepare("SELECT source, new_value, detail FROM game_event WHERE kind = 'berechtigung_geaendert'").all();
		expect(ereignis.results).toEqual([{ source: "sync", new_value: "PS5", detail: "psn" }]);
	});

	it("ungemessenes Praefix: keine Aussage, gemerkt wie bisher", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'kauf', 'psn')").run();

		const e = await besitzSchritt(repos(), psnMit([], 0, [meldung("PS4", "NPEB")], 1), TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ status: "erfolg", gemerkt: 1, auchPlattform: 0 });
		expect(await offene()).toEqual([{ platform: "PS4" }]);
		expect(await vermerke()).toEqual([{ release_id: 10, auch_plattform: null, auch_plattform_nein: null }]);
	});

	it("Produkt der eigenen Plattform: gemerkt wie bisher", async () => {
		await spiel(1, "Erfunden Quer", ["PS4"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'kauf', 'psn')").run();

		const e = await besitzSchritt(repos(), psnMit([], 0, [meldung("PS5", "PPSA")], 1), TOKEN, 0, [], JETZT);

		expect(e).toMatchObject({ gemerkt: 1, auchPlattform: 0 });
		expect(await vermerke()).toEqual([{ release_id: 10, auch_plattform: null, auch_plattform_nein: null }]);
	});
});

describe("PUT /api/digital-entitlements/:id/auch-plattform (Nachtrag f1o)", () => {
	const B = "https://example.com";
	const setze = (id: number, koerper: unknown) =>
		SELF.fetch(`${B}/api/digital-entitlements/${id}/auch-plattform`, {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(koerper),
		});
	const ps4Meldung = {
		titleId: "PPSA00001_00",
		name: "Erfunden Quer",
		platform: "PS4",
		subscriptionService: "NONE",
		entitlementId: "EP0000-PPSA00001_00-PS4",
		productId: "EP0000-PPSA00001_00-ERFUNDEN",
	};
	const stand = async () =>
		env.DB.prepare("SELECT auch_plattform, auch_plattform_nein FROM digital_entitlement WHERE release_id = 10 AND source = 'kauf'").first();
	const ereignisse = async () =>
		(
			await env.DB.prepare(
				"SELECT source, field, old_value, new_value FROM game_event WHERE kind = 'berechtigung_geaendert' ORDER BY id",
			).all()
		).results;
	const kaufId = async () =>
		(await env.DB.prepare("SELECT id FROM digital_entitlement WHERE release_id = 10 AND source = 'kauf'").first<{ id: number }>())!.id;

	it("gilt nicht fuer PS4: der naechste Lauf setzt den Vermerk nicht wieder und merkt die Meldung", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'kauf', 'psn')").run();
		const psn = psnMit([], 0, [ps4Meldung], 1);
		await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-12-13 01:00:00" });
		expect(await stand()).toEqual({ auch_plattform: "PS4", auch_plattform_nein: null });

		const r = await setze(await kaufId(), { auchPlattform: null, auchPlattformNein: "PS4" });
		expect(r.status).toBe(200);
		expect(await r.json()).toMatchObject({ vorher: { auchPlattform: "PS4", auchPlattformNein: null } });
		expect(await stand()).toEqual({ auch_plattform: null, auch_plattform_nein: "PS4" });

		const e = await besitzSchritt(repos(), psn, TOKEN, 0, [], { jetzt: "2026-12-20 01:00:00" });
		expect(e).toMatchObject({ status: "erfolg", auchPlattform: 0, gemerkt: 1 });
		expect(await stand()).toEqual({ auch_plattform: null, auch_plattform_nein: "PS4" });
		const offen = await env.DB.prepare("SELECT entitlement_id, platform FROM psn_purchase_open").all();
		expect(offen.results).toEqual([{ entitlement_id: "EP0000-PPSA00001_00-PS4", platform: "PS4" }]);
		expect(await ereignisse()).toEqual([
			{ source: "sync", field: "auch_plattform", old_value: null, new_value: "PS4" },
			{ source: "nutzer", field: "auch_plattform", old_value: "PS4", new_value: null },
		]);
	});

	it("Rueckgaengig stellt beide Werte her, und der Lauf setzt danach nichts doppelt", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await env.DB.prepare(
			"INSERT INTO digital_entitlement (release_id, source, herkunft, auch_plattform, auch_plattform_nein) VALUES (10, 'kauf', 'psn', 'PS4', 'PS3')",
		).run();
		const id = await kaufId();

		const ab = await setze(id, { auchPlattform: null, auchPlattformNein: "PS4" });
		const { vorher } = (await ab.json()) as { vorher: unknown };
		expect(vorher).toEqual({ auchPlattform: "PS4", auchPlattformNein: "PS3" });
		const zurueck = await setze(id, vorher);
		expect(zurueck.status).toBe(200);
		expect(await stand()).toEqual({ auch_plattform: "PS4", auch_plattform_nein: "PS3" });
		expect(await ereignisse()).toEqual([
			{ source: "nutzer", field: "auch_plattform", old_value: "PS4", new_value: null },
			{ source: "nutzer", field: "auch_plattform", old_value: null, new_value: "PS4" },
		]);

		await besitzSchritt(repos(), psnMit([], 0, [ps4Meldung], 1), TOKEN, 0, [], { jetzt: "2026-12-20 01:00:00" });
		expect(await ereignisse()).toHaveLength(2);
	});

	it("unveraenderter Stand: kein Ereignis", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft, auch_plattform) VALUES (10, 'kauf', 'psn', 'PS4')").run();
		const r = await setze(await kaufId(), { auchPlattform: "PS4", auchPlattformNein: null });
		expect(r.status).toBe(200);
		expect(await ereignisse()).toEqual([]);
	});

	it("nur die Ablehnung aendert sich: ein Ereignis zu ihr", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft, auch_plattform_nein) VALUES (10, 'kauf', 'psn', 'PS4')").run();
		await setze(await kaufId(), { auchPlattform: null, auchPlattformNein: null });
		expect(await ereignisse()).toEqual([{ source: "nutzer", field: "auch_plattform_nein", old_value: "PS4", new_value: null }]);
	});

	it("fehlender Schluessel ist nicht null: 400; null ist erlaubt", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft, auch_plattform) VALUES (10, 'kauf', 'psn', 'PS4')").run();
		const id = await kaufId();
		expect((await setze(id, { auchPlattformNein: "PS4" })).status).toBe(400);
		expect((await setze(id, { auchPlattform: null })).status).toBe(400);
		expect(await stand()).toEqual({ auch_plattform: "PS4", auch_plattform_nein: null });
		expect((await setze(id, { auchPlattform: null, auchPlattformNein: null })).status).toBe(200);
		expect(await stand()).toEqual({ auch_plattform: null, auch_plattform_nein: null });
	});

	it("lehnt fremde Plattformen, Widerspruch und Nicht-Kaeufe ab", async () => {
		await spiel(1, "Erfunden Quer", ["PS5"]);
		await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (10, 'plus', 'psn')").run();
		const plus = (await env.DB.prepare("SELECT id FROM digital_entitlement WHERE release_id = 10").first<{ id: number }>())!.id;
		expect((await setze(plus, { auchPlattform: null, auchPlattformNein: "PS4" })).status).toBe(404);
		expect((await setze(plus, { auchPlattform: "XBOX", auchPlattformNein: null })).status).toBe(400);
		expect((await setze(plus, { auchPlattform: "PS4", auchPlattformNein: "PS4" })).status).toBe(400);
		expect(await ereignisse()).toEqual([]);
	});
});
