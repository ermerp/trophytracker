import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { igdbPhysischSchritt } from "../src/sync/igdb";
import { fakeIgdb } from "./igdb-fake";
import { zaehlendeDb } from "./d1-zaehler";
import { fakeFetch } from "./psn-fake";

/**
 * Stufe 14: Disc-Fassung aus IGDB (7.6), von Hand (PATCH /api/releases/:id)
 * und die Lueckenroute (5.3, Abschnitt 12) gegen die lokale D1. Der
 * IGDB-Client ist nachgebaut; nichts geht ins Netz.
 */

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const psnStumm = () => erstellePsnClient(fakeFetch([]).fetch);
const B = "https://example.com";
const json = async (r: Response) => ({ status: r.status, body: (await r.json()) as any });
const post = (pfad: string) => SELF.fetch(`${B}${pfad}`, { method: "POST" });
const patch = (pfad: string, koerper: unknown) =>
	SELF.fetch(`${B}${pfad}`, {
		method: "PATCH",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(koerper),
	});

async function spiel(id: number, igdbId: number | null, releases: Array<[string, "ja" | "nein" | "unbekannt", string?]>) {
	await env.DB.prepare("INSERT INTO game (id, title, sort_title, igdb_id) VALUES (?, ?, ?, ?)")
		.bind(id, `Spiel ${id}`, `spiel ${id}`, igdbId)
		.run();
	for (const [plattform, status, quelle] of releases) {
		await env.DB.prepare(
			"INSERT INTO release (game_id, platform, physical_release_status, physical_source) VALUES (?, ?, ?, ?)",
		)
			.bind(id, plattform, status, quelle ?? null)
			.run();
	}
}

async function trophaeen(releaseId: number, pct: number) {
	await env.DB.prepare(
		"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, " +
			"progress_pct, defined_platinum, earned_platinum, synced_at, release_id) " +
			"VALUES (?, 'trophy', 'x', 'PS4', ?, 1, 0, '2026-01-01', ?)",
	)
		.bind(`NPWR${releaseId}`, pct, releaseId)
		.run();
}

const releases = async (gameId: number) =>
	(
		await env.DB.prepare(
			"SELECT platform, physical_release_status AS status, physical_source AS quelle, " +
				"physical_checked_at IS NOT NULL AS geprueft FROM release WHERE game_id = ? ORDER BY platform",
		)
			.bind(gameId)
			.all()
	).results;

beforeEach(async () => {
	await env.DB.batch(
		["game_event", "plan_entry", "play_status", "trophy_progress", "physical_copy", "release", "game"].map((t) =>
			env.DB.prepare(`DELETE FROM ${t}`),
		),
	);
});

describe("igdbPhysischSchritt", () => {
	it("setzt 'ja' aus IGDB nur fuer die genannte Plattform und nur von 'unbekannt' aus", async () => {
		await spiel(1, 101, [
			["PS4", "unbekannt"],
			["PS5", "unbekannt"],
			["PS3", "nein", "manuell"],
			["PSVITA", "ja", "manuell"],
		]);
		const { client, aufrufe } = fakeIgdb([
			[
				{
					id: 101,
					external_games: [
						{ media: 2, platform: 48 },
						{ media: 2, platform: 9 }, // PS3 - aber der Nutzer sagt 'nein'
						{ media: 2, platform: 46 }, // Vita - schon 'ja', Quelle bleibt manuell
						{ media: 1, platform: 167 }, // PS5 nur digital
					],
				} as any,
			],
		]);

		const e = await igdbPhysischSchritt(repos(), client);
		expect(e).toEqual({ status: "erfolg", angefragt: 1, gesetzt: 1, nochOffen: 0, weiter: false });
		expect(String(aufrufe.at(-1)?.init?.body)).toContain("external_games.media");
		expect(await releases(1)).toEqual([
			{ platform: "PS3", status: "nein", quelle: "manuell", geprueft: 0 },
			{ platform: "PS4", status: "ja", quelle: "igdb", geprueft: 1 },
			// unbekannt bleibt unbekannt, aber gestempelt - sonst fragte der
			// naechste Aufruf dasselbe Spiel erneut an
			{ platform: "PS5", status: "unbekannt", quelle: null, geprueft: 1 },
			{ platform: "PSVITA", status: "ja", quelle: "manuell", geprueft: 0 },
		]);
	});

	it("stempelt auch Spiele ohne physischen Eintrag und arbeitet in Schritten", async () => {
		await spiel(1, 101, [["PS4", "unbekannt"]]);
		await spiel(2, 102, [["PS4", "unbekannt"]]);
		await spiel(3, null, [["PS4", "unbekannt"]]); // nicht verknuepft: nie angefragt
		const { client, aufrufe } = fakeIgdb([[{ id: 101 } as any], []]);

		const r = repos();
		expect(await r.igdb.discZaehlung()).toEqual({ discBelegt: 0, discOffen: 2 });
		expect(await igdbPhysischSchritt(r, client, 1)).toEqual({
			status: "erfolg",
			angefragt: 1,
			gesetzt: 0,
			nochOffen: 1,
			weiter: true,
		});
		// Zweiter Schritt: IGDB antwortet leer - trotzdem gestempelt, keine Endlosschleife.
		expect(await igdbPhysischSchritt(r, client, 1)).toMatchObject({ angefragt: 1, nochOffen: 0, weiter: false });
		expect(aufrufe.filter((a) => String(a.url).includes("/games"))).toHaveLength(2);
		expect(await releases(1)).toEqual([{ platform: "PS4", status: "unbekannt", quelle: null, geprueft: 1 }]);
		expect(await releases(2)).toEqual([{ platform: "PS4", status: "unbekannt", quelle: null, geprueft: 1 }]);
		expect(await releases(3)).toEqual([{ platform: "PS4", status: "unbekannt", quelle: null, geprueft: 0 }]);
	});

	it("fragt gestempelte Releases erst nach 30 Tagen erneut an", async () => {
		await spiel(1, 101, [["PS4", "unbekannt"]]);
		await spiel(2, 102, [["PS4", "unbekannt"]]);
		await env.DB.batch([
			env.DB.prepare("UPDATE release SET physical_checked_at = datetime('now', '-3 days') WHERE game_id = 1"),
			env.DB.prepare("UPDATE release SET physical_checked_at = datetime('now', '-40 days') WHERE game_id = 2"),
		]);
		expect(await repos().igdb.zurDiscPruefung(10)).toEqual([{ id: 2, igdb_id: 102 }]);
	});

	it("bricht beim Ratenlimit ohne Fremdtext ab und stempelt nichts", async () => {
		await spiel(1, 101, [["PS4", "unbekannt"]]);
		const { client } = fakeIgdb([new Response("slow down", { status: 429 })]);
		const e = await igdbPhysischSchritt(repos(), client);
		expect(e).toMatchObject({ status: "fehler", angefragt: 1, gesetzt: 0, weiter: false });
		expect(e.meldung).not.toContain("slow down");
		expect(await releases(1)).toEqual([{ platform: "PS4", status: "unbekannt", quelle: null, geprueft: 0 }]);
	});

	it("POST /api/igdb/physisch antwortet ohne Zugang mit 503 und sonst mit dem Ergebnis", async () => {
		await spiel(1, 101, [["PS4", "unbekannt"]]);
		const ohne = createApp(psnStumm, () => fakeIgdb([[]], { zugang: null }).client);
		expect((await ohne.request("/api/igdb/physisch", { method: "POST" }, env)).status).toBe(503);

		const mit = createApp(psnStumm, () => fakeIgdb([[{ id: 101, external_games: [{ media: 2, platform: 48 }] } as any]]).client);
		const a = await json(await mit.request("/api/igdb/physisch", { method: "POST" }, env));
		expect(a).toEqual({ status: 200, body: { status: "erfolg", angefragt: 1, gesetzt: 1, nochOffen: 0, weiter: false } });
		const status = await json(await mit.request("/api/igdb/status", {}, env));
		expect(status.body).toMatchObject({ discBelegt: 1, discOffen: 0 });
	});
});

describe("igdbPhysischSchritt in einem Batch (Nachtrag 18p-b)", () => {
	const physisch = (id: number, ...plattformen: number[]) =>
		({ id, external_games: plattformen.map((platform) => ({ media: 2, platform })) }) as any;
	const ereignisse = async () =>
		(
			await env.DB.prepare(
				"SELECT source, game_id, release_id IS NOT NULL AS mit_release, label, kind, field, old_value, new_value " +
					"FROM game_event ORDER BY id",
			).all()
		).results;

	it("setzt die genannte Plattform und stempelt die andere, die 'unbekannt' bleibt", async () => {
		await spiel(1, 101, [
			["PS4", "unbekannt"],
			["PS5", "unbekannt"],
		]);
		const e = await igdbPhysischSchritt(repos(), fakeIgdb([[physisch(101, 48)]]).client);
		expect(e).toMatchObject({ status: "erfolg", gesetzt: 1 });
		expect(await releases(1)).toEqual([
			{ platform: "PS4", status: "ja", quelle: "igdb", geprueft: 1 },
			{ platform: "PS5", status: "unbekannt", quelle: null, geprueft: 1 },
		]);
	});

	it("laesst 'nein' des Nutzers und ein bestehendes 'ja' auf einer genannten Plattform stehen - ohne Ereignis", async () => {
		await spiel(1, 101, [
			["PS4", "nein", "manuell"],
			["PS5", "ja", "manuell"],
			["PS3", "unbekannt"], // nur damit das Spiel ausgewaehlt wird
		]);
		const e = await igdbPhysischSchritt(repos(), fakeIgdb([[physisch(101, 48, 167)]]).client);
		expect(e).toMatchObject({ status: "erfolg", angefragt: 1, gesetzt: 0 });
		expect(await releases(1)).toEqual([
			{ platform: "PS3", status: "unbekannt", quelle: null, geprueft: 1 },
			{ platform: "PS4", status: "nein", quelle: "manuell", geprueft: 0 },
			{ platform: "PS5", status: "ja", quelle: "manuell", geprueft: 0 },
		]);
		expect(await ereignisse()).toEqual([]);
	});

	it("schreibt genau ein Ereignis je gesetztem Release und keines fuers Stempeln", async () => {
		await spiel(1, 101, [
			["PS4", "unbekannt"],
			["PS5", "unbekannt"],
		]);
		await spiel(2, 102, [["PSVITA", "unbekannt"]]);
		await spiel(3, 103, [["PS3", "unbekannt"]]); // IGDB nennt nichts Physisches
		await igdbPhysischSchritt(repos(), fakeIgdb([[physisch(101, 48), physisch(102, 46), physisch(103)]]).client);
		expect(await ereignisse()).toEqual([
			{ source: "igdb", game_id: 1, mit_release: 1, label: "Spiel 1 (PS4)", kind: "disc_fassung_belegt", field: "physical_release_status", old_value: "unbekannt", new_value: "ja" },
			{ source: "igdb", game_id: 2, mit_release: 1, label: "Spiel 2 (PSVITA)", kind: "disc_fassung_belegt", field: "physical_release_status", old_value: "unbekannt", new_value: "ja" },
		]);
	});

	it("stempelt ein Spiel, das IGDB nicht zurueckgibt, und waehlt es danach nicht wieder", async () => {
		await spiel(1, 101, [["PS4", "unbekannt"]]);
		await spiel(2, 102, [["PS4", "unbekannt"]]);
		const r = repos();
		const e = await igdbPhysischSchritt(r, fakeIgdb([[physisch(101, 48)]]).client);
		expect(e).toEqual({ status: "erfolg", angefragt: 2, gesetzt: 1, nochOffen: 0, weiter: false });
		expect(await releases(2)).toEqual([{ platform: "PS4", status: "unbekannt", quelle: null, geprueft: 1 }]);
		expect(await r.igdb.zurDiscPruefung(50)).toEqual([]);
	});

	it("zaehlt in 'gesetzt' nur die Releases, nicht die Protokollzeilen", async () => {
		await spiel(1, 101, [
			["PS4", "unbekannt"],
			["PS5", "unbekannt"],
		]);
		const e = await igdbPhysischSchritt(repos(), fakeIgdb([[physisch(101, 48, 167)]]).client);
		expect(e.gesetzt).toBe(2);
		expect(await ereignisse()).toHaveLength(2);
	});

	it("liefert nochOffen und weiter aus dem Stand nach dem Schritt", async () => {
		for (let i = 1; i <= 3; i++) await spiel(i, 100 + i, [["PS4", "unbekannt"]]);
		const r = repos();
		const client = fakeIgdb([[physisch(101, 48)]]).client;
		expect(await igdbPhysischSchritt(r, client, 2)).toEqual({ status: "erfolg", angefragt: 2, gesetzt: 1, nochOffen: 1, weiter: true });
		expect(await r.igdb.discZaehlung()).toEqual({ discBelegt: 1, discOffen: 1 });
		expect(await igdbPhysischSchritt(r, client, 2)).toEqual({ status: "erfolg", angefragt: 1, gesetzt: 0, nochOffen: 0, weiter: false });
	});

	it("braucht mit vorgelesener Portion genau einen D1-Aufruf, gleich wie viele Spiele", async () => {
		for (let i = 1; i <= 20; i++) await spiel(i, 100 + i, [["PS4", "unbekannt"], ["PS5", "unbekannt"]]);
		for (const anzahl of [3, 20]) {
			await env.DB.prepare(
				"UPDATE release SET physical_release_status = 'unbekannt', physical_source = NULL, physical_checked_at = NULL",
			).run();
			const portion = await repos().igdb.zurDiscPruefung(anzahl);
			expect(portion).toHaveLength(anzahl);
			const antwort = portion.map((s) => physisch(s.igdb_id, 48));
			const zaehler = zaehlendeDb(env.DB);
			const e = await igdbPhysischSchritt(
				createRepositories(zaehler.db, env.NPSSO_KEY),
				fakeIgdb([antwort]).client,
				anzahl,
				portion,
			);
			expect(e).toMatchObject({ status: "erfolg", angefragt: anzahl, gesetzt: anzahl });
			expect(zaehler.aufrufe(), `${anzahl} Spiele`).toBe(1);
			expect(zaehler.anweisungen(), `${anzahl} Spiele`).toBe(4);
		}
	});
});

describe("PATCH /api/releases/:id", () => {
	it("setzt die Disc-Fassung von Hand mit Quelle 'manuell'; 'unbekannt' nimmt die Quelle zurueck", async () => {
		await spiel(1, null, [["PS4", "ja", "igdb"]]);
		const id = (await env.DB.prepare("SELECT id FROM release").first<{ id: number }>())!.id;

		expect(await json(await patch(`/api/releases/${id}`, { discFassung: "nein" }))).toEqual({
			status: 200,
			body: { id, discFassung: "nein", discQuelle: "manuell", psnProductId: null, preisGrenzeCents: null, geschnitten: false, absichtenErledigt: [] },
		});
		expect(await json(await patch(`/api/releases/${id}`, { discFassung: "unbekannt", psnProductId: " EP9000-CUSA00900_00 " }))).toEqual({
			status: 200,
			body: { id, discFassung: "unbekannt", discQuelle: null, psnProductId: "EP9000-CUSA00900_00", preisGrenzeCents: null, geschnitten: false, absichtenErledigt: [] },
		});
		expect(await releases(1)).toEqual([{ platform: "PS4", status: "unbekannt", quelle: null, geprueft: 1 }]);

		// Ein von Hand gesetztes 'nein' ueberlebt den IGDB-Schritt.
		await patch(`/api/releases/${id}`, { discFassung: "nein" });
		await env.DB.prepare("UPDATE game SET igdb_id = 101").run();
		await igdbPhysischSchritt(repos(), fakeIgdb([[{ id: 101, external_games: [{ media: 2, platform: 48 }] } as any]]).client);
		expect(await releases(1)).toEqual([{ platform: "PS4", status: "nein", quelle: "manuell", geprueft: 1 }]);
	});

	it("prueft Eingaben", async () => {
		await spiel(1, null, [["PS4", "unbekannt"]]);
		const id = (await env.DB.prepare("SELECT id FROM release").first<{ id: number }>())!.id;
		expect((await patch(`/api/releases/${id}`, { discFassung: "vielleicht" })).status).toBe(400);
		expect((await patch(`/api/releases/${id}`, {})).status).toBe(400);
		expect((await patch(`/api/releases/${id}`, { psnProductId: 5 })).status).toBe(400);
		expect((await patch("/api/releases/999", { discFassung: "ja" })).status).toBe(404);
		expect((await patch("/api/releases/x", { discFassung: "ja" })).status).toBe(400);
	});
});

describe("GET /api/gaps und verwerfen", () => {
	it("trennt belegte und moegliche Luecken, blendet verworfene aus und zaehlt alles", async () => {
		await spiel(1, null, [["PS4", "ja", "igdb"]]);
		await spiel(2, null, [["PS4", "unbekannt"]]);
		await spiel(3, null, [["PS4", "ja", "manuell"]]);
		await spiel(4, null, [["PS4", "nein", "manuell"]]);
		const ids = (await env.DB.prepare("SELECT id, game_id FROM release ORDER BY game_id").all<{ id: number; game_id: number }>())
			.results;
		for (const r of ids) await trophaeen(r.id, 50);
		const r3 = ids[2]!.id;

		const v = await json(await post(`/api/gaps/${r3}/verwerfen`));
		expect(v.status).toBe(201);
		expect(v.body).toMatchObject({ releaseId: r3, art: "kauf", status: "verworfen", herkunft: "luecke" });
		expect(await env.DB.prepare("SELECT kind, origin, status, resolved_at IS NOT NULL AS r FROM plan_entry").first()).toEqual({
			kind: "kauf",
			origin: "luecke",
			status: "verworfen",
			r: 1,
		});
		// Zweimal verwerfen ist ein Duplikat.
		expect((await post(`/api/gaps/${r3}/verwerfen`)).status).toBe(409);
		expect((await post("/api/gaps/999/verwerfen")).status).toBe(404);

		const standard = await json(await SELF.fetch(`${B}/api/gaps`));
		expect(standard.body).toMatchObject({ anzahl: 1, verworfen: 1, unbekannt: 1, mitHinweis: 0, moeglich: [] });
		expect(standard.body.luecken).toEqual([
			{
				releaseId: ids[0]!.id,
				spielId: 1,
				titel: "Spiel 1",
				bild: null,
				plattform: "PS4",
				discFassung: "ja",
				discQuelle: "igdb",
				fortschritt: 50,
				platin: false,
				eigenerStatus: null,
				besterGebrauchtpreisCents: null,
				gebrauchtpreisAnbieter: null,
				gebrauchtpreisUrl: null,
				gebrauchtpreisItemId: null,
				gebrauchtpreisVerworfen: 0,
				marktGeprueftAm: null,
				marktRohangebote: null,
				kritik: null,
				spieler: null,
				erscheinungsdatum: null,
				verworfen: false,
				planId: null,
				aufKaufliste: null,
				// Eine belegte Luecke traegt nie einen Recherche-Hinweis (f1r).
				hinweis: null,
			},
		]);

		const alles = await json(await SELF.fetch(`${B}/api/gaps?verworfene=1&unbekannte=1`));
		expect(alles.body.luecken.map((l: any) => [l.titel, l.verworfen, l.planId])).toEqual([
			["Spiel 1", false, null],
			["Spiel 3", true, v.body.id],
		]);
		expect(alles.body.moeglich.map((l: any) => [l.titel, l.discFassung])).toEqual([["Spiel 2", "unbekannt"]]);

		// Rueckgaengig ist das vorhandene DELETE /api/plans/:id - das Release
		// traegt eine Trophaeenliste und bleibt.
		expect((await SELF.fetch(`${B}/api/plans/${v.body.id}`, { method: "DELETE" })).status).toBe(200);
		expect((await json(await SELF.fetch(`${B}/api/gaps`))).body).toMatchObject({ anzahl: 2, verworfen: 0 });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM release").first()).toEqual({ n: 4 });
	});

	it("liefert Spieler- und Kritikerwertung und Erscheinungsdatum des Spiels zum Sortieren (Stufe 20e-b, 20k)", async () => {
		await spiel(1, null, [["PS4", "ja", "igdb"], ["PS5", "ja", "igdb"]]);
		await spiel(2, null, [["PS4", "ja", "igdb"]]);
		await env.DB.prepare("UPDATE game SET critic_score = 88, user_score = 74, release_date = '2015-03-24' WHERE id = 1").run();
		for (const r of (await env.DB.prepare("SELECT id FROM release").all<{ id: number }>()).results) await trophaeen(r.id, 50);

		const body = (await json(await SELF.fetch(`${B}/api/gaps`))).body;
		expect(body.luecken.map((l: any) => [l.titel, l.plattform, l.kritik, l.spieler, l.erscheinungsdatum])).toEqual([
			// Beide Releases desselben Spiels tragen dessen Werte; der Join vervielfacht keine Zeile.
			["Spiel 1", "PS4", 88, 74, "2015-03-24"],
			["Spiel 1", "PS5", 88, 74, "2015-03-24"],
			// Ohne Wert heisst unbekannt - null, nie 0.
			["Spiel 2", "PS4", null, null, null],
		]);
	});

	it("verwirft auch ein Release mit unbekannter Disc-Fassung - die Frage bleibt offen, der Block blendet es aus", async () => {
		await spiel(1, null, [["PS4", "unbekannt"]]);
		const id = (await env.DB.prepare("SELECT id FROM release").first<{ id: number }>())!.id;
		await trophaeen(id, 50);

		expect((await post(`/api/gaps/${id}/verwerfen`)).status).toBe(201);
		const standard = await json(await SELF.fetch(`${B}/api/gaps?unbekannte=1`));
		expect(standard.body).toMatchObject({ anzahl: 0, verworfen: 1, unbekannt: 0, moeglich: [] });
		const alles = await json(await SELF.fetch(`${B}/api/gaps?unbekannte=1&verworfene=1`));
		expect(alles.body.moeglich.map((l: any) => [l.discFassung, l.verworfen])).toEqual([["unbekannt", true]]);
		expect(await env.DB.prepare("SELECT physical_release_status AS s FROM release").first()).toEqual({ s: "unbekannt" });
	});

	it("nennt nur den OFFENEN Kaufeintrag am Release, nicht den verworfenen oder erledigten und keinen Wunsch (Nachtrag f2m)", async () => {
		for (const n of [1, 2, 3, 4, 5]) await spiel(n, null, [["PS4", "ja", "igdb"]]);
		await spiel(6, null, [["PS4", "unbekannt"]]);
		const ids = (await env.DB.prepare("SELECT id FROM release ORDER BY game_id").all<{ id: number }>()).results.map((r) => r.id);
		for (const id of ids) await trophaeen(id, 50);
		const eintrag = async (art: string, release: number, status: string) =>
			(await env.DB.prepare(
				"INSERT INTO plan_entry (kind, release_id, origin, status, resolved_at) VALUES (?1, ?2, 'manuell', ?3, CASE WHEN ?3 = 'offen' THEN NULL ELSE '2026-12-01' END) RETURNING id",
			).bind(art, release, status).first<{ id: number }>())!.id;
		const offen = await eintrag("kauf", ids[0]!, "offen");
		const verworfen = await eintrag("kauf", ids[1]!, "verworfen");
		await eintrag("kauf", ids[2]!, "erledigt");
		await eintrag("wunsch", ids[3]!, "offen");
		// Spiel 5 bleibt ohne Eintrag.
		const unklar = await eintrag("kauf", ids[5]!, "offen");

		const body = (await json(await SELF.fetch(`${B}/api/gaps?verworfene=1&unbekannte=1`))).body;
		expect(body.luecken.map((l: any) => [l.titel, l.aufKaufliste, l.planId])).toEqual([
			["Spiel 1", offen, null],
			["Spiel 2", null, verworfen],
			["Spiel 3", null, null],
			["Spiel 4", null, null],
			["Spiel 5", null, null],
		]);
		expect(body.moeglich.map((l: any) => [l.titel, l.aufKaufliste])).toEqual([["Spiel 6", unklar]]);
	});

	it("weist verwerfen ab, wenn schon ein offener Kaufeintrag am Release haengt", async () => {
		await spiel(1, null, [["PS4", "ja", "igdb"]]);
		const id = (await env.DB.prepare("SELECT id FROM release").first<{ id: number }>())!.id;
		await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('kauf', ?, 'luecke', 'offen')").bind(id).run();
		const a = await json(await post(`/api/gaps/${id}/verwerfen`));
		expect(a.status).toBe(409);
		expect(a.body.fehler).toContain("Kaufeintrag");
	});
});

describe("GET /api/gaps?suche= (Nachtrag f1s)", () => {
	// Drei Treffer fuer "assassins" - je einer in Luecken, "Disc unklar" und
	// verworfen -, daneben je einer, der nicht trifft. Die Hinweise liegen auf
	// einem Treffer und einem Nichttreffer, damit mitHinweis mitfiltern muss.
	const TITEL: Array<[number, string, "ja" | "unbekannt", "PS3" | "PS4" | "PSVITA"]> = [
		[1, "Assassin's Creed Unity", "ja", "PS4"],
		[2, "Assassin\u2019s Creed Rogue", "unbekannt", "PS3"],
		[3, "Assassins Creed Syndicate", "ja", "PS4"],
		[4, "Bloodborne", "ja", "PS4"],
		[5, "Gravity Rush", "unbekannt", "PSVITA"],
		[6, "Tearaway", "ja", "PSVITA"],
	];

	beforeEach(async () => {
		await env.DB.prepare("DELETE FROM disc_hinweis").run();
		for (const [id, titel, fassung, plattform] of TITEL) {
			await spiel(id, null, [[plattform, fassung, fassung === "ja" ? "igdb" : undefined]]);
			await env.DB.prepare("UPDATE game SET title = ? WHERE id = ?").bind(titel, id).run();
		}
		const ids = (await env.DB.prepare("SELECT id, game_id FROM release ORDER BY game_id").all<{ id: number; game_id: number }>())
			.results;
		for (const r of ids) await trophaeen(r.id, 50);
		const rel = (spielId: number) => ids.find((r) => r.game_id === spielId)!.id;
		expect((await post(`/api/gaps/${rel(3)}/verwerfen`)).status).toBe(201);
		expect((await post(`/api/gaps/${rel(6)}/verwerfen`)).status).toBe(201);
		await repos().gaps.hinweiseEinlesen(
			"2026-12-10T00:00:00.000Z",
			[2, 5].map((s) => ({ releaseId: rel(s), tendenz: "disc" as const, grund: "g", quelle: "https://example.org/q", sonderfall: null })),
		);
	});

	const holen = async (abfrage: string) => (await json(await SELF.fetch(`${B}/api/gaps?${abfrage}`))).body;
	const titel = (liste: any[]) => liste.map((l) => l.titel).sort();

	it("findet den Begriff in Luecken, 'Disc unklar' und verworfenen - auch ohne Apostroph", async () => {
		const b = await holen("unbekannte=1&verworfene=1&suche=assassins");
		expect(titel(b.luecken)).toEqual(["Assassin's Creed Unity", "Assassins Creed Syndicate"]);
		expect(titel(b.moeglich)).toEqual(["Assassin\u2019s Creed Rogue"]);

		// Typografischer und gerader Apostroph im Begriff, Grossschreibung egal.
		for (const begriff of ["Assassin\u2019s", "ASSASSIN'S"]) {
			const c = await holen(`unbekannte=1&verworfene=1&suche=${encodeURIComponent(begriff)}`);
			expect([titel(c.luecken), titel(c.moeglich)]).toEqual([titel(b.luecken), titel(b.moeglich)]);
		}
	});

	it("zaehlt bei gesetzter Suche nur Treffer", async () => {
		expect(await holen("unbekannte=1")).toMatchObject({ anzahl: 2, verworfen: 2, unbekannt: 2, mitHinweis: 2 });
		const b = await holen("unbekannte=1&suche=assassins");
		expect(b).toMatchObject({ anzahl: 1, verworfen: 1, unbekannt: 1, mitHinweis: 1 });
		// Ohne verworfene=1 bleibt der verworfene Treffer verborgen, gezaehlt wird er.
		expect(titel(b.luecken)).toEqual(["Assassin's Creed Unity"]);
	});

	it("filtert ohne Parameter, mit leerem und mit Leerzeichen-Begriff nichts", async () => {
		const ohne = await holen("unbekannte=1&verworfene=1");
		expect(ohne.luecken).toHaveLength(4);
		expect(ohne.moeglich).toHaveLength(2);
		for (const leer of ["suche=", "suche=%20%20"]) {
			expect(await holen(`unbekannte=1&verworfene=1&${leer}`)).toEqual(ohne);
		}
	});

	it("liefert ohne Treffer leere Listen und Zaehler 0", async () => {
		expect(await holen("unbekannte=1&verworfene=1&suche=zzz")).toEqual({
			anzahl: 0,
			verworfen: 0,
			unbekannt: 0,
			mitHinweis: 0,
			luecken: [],
			moeglich: [],
		});
	});
});

describe("luecken.csv", () => {
	it("liest Verworfen aus der View und laesst unbekannte Disc-Fassungen weg", async () => {
		await spiel(1, null, [["PS4", "ja", "igdb"]]);
		await spiel(2, null, [["PS4", "unbekannt"]]);
		const ids = (await env.DB.prepare("SELECT id FROM release ORDER BY game_id").all<{ id: number }>()).results;
		for (const r of ids) await trophaeen(r.id, 50);
		await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('kauf', ?, 'wunsch', 'verworfen')")
			.bind(ids[0]!.id)
			.run();

		const text = await (await SELF.fetch(`${B}/api/export/luecken.csv`)).text();
		const zeilen = text.replace("﻿", "").split("\r\n").filter(Boolean);
		expect(zeilen).toEqual([
			"Titel;Plattform;Fortschritt %;Platin erspielt;Status;Bester Gebrauchtpreis;Verworfen",
			"Spiel 1;PS4;50;nein;;;ja",
		]);
	});
});
