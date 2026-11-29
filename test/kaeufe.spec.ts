import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { ordneKaeufe, spielDaFuer, wartendeListe, zweifelAus } from "../src/domain/kaeufe";
import type { IgdbClient } from "../src/igdb/client";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { fakeIgdb, spielRoh } from "./igdb-fake";
import { fakeFetch } from "./psn-fake";

/**
 * Kaeufe ohne Spiel: ausblenden, zurueckholen, uebernehmen (Stufe 18t-b, 7.7).
 *
 * Alle Kaeufe, Kennungen und Titel sind erfunden - die Form ist die von
 * psn_purchase_open (Migration 0040), nichts stammt aus echten PSN-Daten.
 */

const B = "https://example.com";
const psnStumm = () => erstellePsnClient(fakeFetch([]).fetch);
const ohneIgdb = () => fakeIgdb([[]], { zugang: null }).client;

function app(igdb: () => IgdbClient = ohneIgdb) {
	return createApp(psnStumm, igdb);
}

async function ruf(a: ReturnType<typeof app>, pfad: string, methode = "GET", koerper?: unknown) {
	const antwort = await a.request(
		`${B}${pfad}`,
		koerper === undefined ? { method: methode } : { method: methode, headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) },
		env,
	);
	return { status: antwort.status, json: (await antwort.json()) as any };
}

const TABELLEN = [
	"game_event",
	"review_queue",
	"play_status",
	"igdb_candidate",
	"psn_purchase_hidden",
	"psn_purchase_open",
	"plan_entry",
	"digital_entitlement",
	"trophy_progress",
	"release",
	"game",
];

beforeEach(async () => {
	await env.DB.batch(TABELLEN.map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
});

async function spiel(id: number, titel: string, schluessel: string, plattformen: string[], igdbId: number | null = null) {
	await env.DB.prepare("INSERT INTO game (id, title, sort_title, igdb_id) VALUES (?, ?, ?, ?)").bind(id, titel, schluessel, igdbId).run();
	for (const [i, p] of plattformen.entries()) {
		await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)").bind(id * 10 + i, id, p).run();
	}
}

async function kauf(entitlementId: string, plattform: string, titel: string, optionen: { seit?: string; produkt?: string } = {}) {
	await env.DB.prepare(
		"INSERT INTO psn_purchase_open (entitlement_id, platform, title_name, product_id, concept_id, title_id, first_seen_at, last_seen_at) " +
			"VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)",
	)
		.bind(entitlementId, plattform, titel, optionen.produkt ?? `EP0000-${entitlementId}`, optionen.seit ?? "2026-11-29 01:00:00", "2026-11-29 01:00:00")
		.run();
}

async function liste(np: string, titel: string, plattform: string, releaseId: number | null = null, prozent = 40) {
	await env.DB.prepare(
		"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at, release_id) " +
			"VALUES (?, 'trophy', ?, ?, ?, '2026-11-29', ?)",
	)
		.bind(np, titel, plattform, prozent, releaseId)
		.run();
}

/** Zeilenzahlen aller Tabellen, die Uebernehmen oder Rueckgaengig beruehren - ohne das Protokoll, das nur waechst. */
async function zaehlen() {
	const t = ["game", "release", "digital_entitlement", "play_status", "review_queue", "igdb_candidate", "psn_purchase_open", "psn_purchase_hidden", "plan_entry"];
	const [zahlen, zustand] = await env.DB.batch([
		env.DB.prepare(`SELECT ${t.map((n) => `(SELECT COUNT(*) FROM ${n}) AS ${n}`).join(", ")}`),
		env.DB.prepare(
			"SELECT (SELECT COUNT(*) FROM trophy_progress WHERE release_id IS NULL) AS listen_frei, " +
				"(SELECT COUNT(*) FROM trophy_progress WHERE matched_source IS NOT NULL) AS listen_mit_herkunft, " +
				"(SELECT COUNT(*) FROM psn_purchase_open WHERE release_id IS NULL) AS kaeufe_offen, " +
				"(SELECT GROUP_CONCAT(id || ':' || status) FROM (SELECT id, status FROM plan_entry ORDER BY id)) AS eintraege",
		),
	]);
	return { ...(zahlen.results[0] as object), ...(zustand.results[0] as object) };
}

const ereignisse = (art?: string) =>
	env.DB.prepare(
		`SELECT source, game_id, release_id, label, kind, field, old_value, new_value, detail FROM game_event${art ? " WHERE kind = ?" : ""} ORDER BY id`,
	)
		.bind(...(art ? [art] : []))
		.all()
		.then((r) => r.results as any[]);

describe("Reine Regeln der Liste", () => {
	it("bietet nur Spiele an, denen die Plattform des Kaufs fehlt", () => {
		const spiele = [
			{ id: 1, title: "Dishonored", igdb_id: 5, plattformen: ["PS3"] },
			{ id: 2, title: "Dishonored", igdb_id: 6, plattformen: ["PS4"] },
		];
		expect(spielDaFuer("PS4", spiele)).toEqual([{ spielId: 1, titel: "Dishonored", plattformen: ["PS3"], igdbId: 5 }]);
	});

	it("stellt 'Spiel schon da' vor das Alphabet und ordnet nach Schluessel, nicht nach Rohname", () => {
		const e = [
			{ schluessel: "zwerge", plattform: "PS4", spielDa: [] },
			{ schluessel: "knack 2", plattform: "PS4", spielDa: [] },
			{ schluessel: "uncharted", plattform: "PS4", spielDa: [1] },
			{ schluessel: "knack 2", plattform: "PS3", spielDa: [] },
		];
		expect(ordneKaeufe(e).map((x) => `${x.schluessel}/${x.plattform}`)).toEqual(["uncharted/PS4", "knack 2/PS3", "knack 2/PS4", "zwerge/PS4"]);
	});

	it("zweifelt nur, wenn jedes vorhandene Spiel eine ANDERE IGDB-Id traegt", () => {
		const da = (igdbId: number | null) => [{ spielId: 1, titel: "Dishonored", plattformen: ["PS3"], igdbId }];
		expect(zweifelAus(42, da(41))).toBe(true);
		expect(zweifelAus(42, da(42))).toBe(false);
		// Ohne IGDB-Id am vorhandenen Spiel weiss niemand, ob es derselbe Eintrag ist.
		expect(zweifelAus(42, da(null))).toBe(false);
		expect(zweifelAus(null, da(41))).toBe(false);
		expect(zweifelAus(42, [])).toBe(false);
	});

	it("haengt nur eine eindeutige wartende Liste an", () => {
		expect(wartendeListe(["a"])).toBe("a");
		expect(wartendeListe(["a", "b"])).toBeNull();
		expect(wartendeListe([])).toBeNull();
	});
});

describe("GET /api/psn/kaeufe-offen (Stufe 18t-b)", () => {
	it("trennt offen und ausgeblendet, zaehlt nur die offenen und nennt 'Spiel schon da'", async () => {
		await spiel(1, "Dishonored", "dishonored", ["PS3"], 501);
		await spiel(2, "Uncharted", "uncharted", ["PS4"]);
		await kauf("E-ZW", "PS4", "Die Zwerge");
		await kauf("E-DI", "PS4", "Dishonored™");
		await kauf("E-UN", "PS4", "UNCHARTED"); // Spiel hat PS4 schon: kein Angebot
		await kauf("E-NF", "PS4", "Netflix");
		await kauf("E-UEB", "PS4", "Schon Uebernommen");
		await env.DB.prepare("UPDATE psn_purchase_open SET release_id = 10 WHERE entitlement_id = 'E-UEB'").run();
		// Ausgeblendet, und einer davon nennt Sony nicht mehr (keine offene Zeile).
		await env.DB.batch([
			env.DB.prepare("INSERT INTO psn_purchase_hidden VALUES ('E-NF', 'PS4', 'Netflix', '2026-11-29 10:00:00')"),
			env.DB.prepare("INSERT INTO psn_purchase_hidden VALUES ('E-ALT', 'PS5', 'Alte Demo', '2026-11-28 10:00:00')"),
		]);

		const { status, json } = await ruf(app(), "/api/psn/kaeufe-offen");
		expect(status).toBe(200);
		expect(json.anzahl).toBe(3);
		expect(json.ausgeblendetAnzahl).toBe(2);
		expect(json.eintraege.map((e: any) => e.entitlementId)).toEqual(["E-DI", "E-ZW", "E-UN"]);
		expect(json.eintraege[0]).toEqual({
			entitlementId: "E-DI",
			plattform: "PS4",
			titel: "Dishonored™",
			seit: "2026-11-29 01:00:00",
			konzept: false,
			ausgeblendet: false,
			ausgeblendetAm: null,
			spielDa: [{ spielId: 1, titel: "Dishonored", plattformen: ["PS3"], igdbId: 501 }],
		});
		expect(json.eintraege[2].spielDa).toEqual([]);
		expect(json.ausgeblendet.map((e: any) => [e.entitlementId, e.seit, e.ausgeblendet])).toEqual([
			["E-ALT", null, true],
			["E-NF", "2026-11-29 01:00:00", true],
		]);
	});
});

describe("Ausblenden und Zurueckholen (Stufe 18t-b)", () => {
	it("blendet mehrere aus, protokolliert je Kauf und holt sie zurueck", async () => {
		await kauf("E-1", "PS4", "Netflix");
		await kauf("E-2", "PS5", "Demo");
		const a = app();
		const aus = await ruf(a, "/api/psn/kaeufe/ausblenden", "POST", {
			kaeufe: [
				{ entitlementId: "E-1", plattform: "PS4" },
				{ entitlementId: "E-2", plattform: "PS5" },
				{ entitlementId: "E-1", plattform: "PS4" }, // doppelt
				{ entitlementId: "E-GIBTSNICHT", plattform: "PS4" },
			],
		});
		expect(aus).toEqual({ status: 200, json: { ausgeblendet: 2 } });
		expect(await ereignisse()).toEqual([
			{ source: "nutzer", game_id: null, release_id: null, label: "Netflix (PS4)", kind: "kauf_ausgeblendet", field: null, old_value: null, new_value: "ausgeblendet", detail: null },
			{ source: "nutzer", game_id: null, release_id: null, label: "Demo (PS5)", kind: "kauf_ausgeblendet", field: null, old_value: null, new_value: "ausgeblendet", detail: null },
		]);
		// Noch einmal: nichts Neues, kein Ereignis.
		expect((await ruf(a, "/api/psn/kaeufe/ausblenden", "POST", { kaeufe: [{ entitlementId: "E-1", plattform: "PS4" }] })).json).toEqual({ ausgeblendet: 0 });
		expect(await ereignisse()).toHaveLength(2);
		expect((await ruf(a, "/api/psn/kaeufe-offen")).json.anzahl).toBe(0);

		const ein = await ruf(a, "/api/psn/kaeufe/einblenden", "POST", { kaeufe: [{ entitlementId: "E-1", plattform: "PS4" }] });
		expect(ein).toEqual({ status: 200, json: { eingeblendet: 1 } });
		expect((await ereignisse()).at(-1)).toMatchObject({ label: "Netflix (PS4)", kind: "kauf_ausgeblendet", old_value: "ausgeblendet", new_value: null });
		const nachher = (await ruf(a, "/api/psn/kaeufe-offen")).json;
		expect([nachher.anzahl, nachher.ausgeblendetAnzahl]).toEqual([1, 1]);
	});

	it("steht im Feed als EINE Zeile je Aktion, im Protokoll als Zeile je Kauf", async () => {
		await env.DB.batch(
			Array.from({ length: 40 }, (_, i) =>
				env.DB.prepare(
					"INSERT INTO psn_purchase_open (entitlement_id, platform, title_name, first_seen_at, last_seen_at) VALUES (?, 'PS4', ?, 'x', 'x')",
				).bind(`E${i}`, `App ${i}`),
			),
		);
		const a = app();
		const alle = Array.from({ length: 40 }, (_, i) => ({ entitlementId: `E${i}`, plattform: "PS4" }));
		await ruf(a, "/api/psn/kaeufe/ausblenden", "POST", { kaeufe: alle.slice(0, 39) });
		// Die zweite Aktion kommt spaeter - eine Minute, wie von Hand.
		await env.DB.prepare("UPDATE game_event SET occurred_at = datetime(occurred_at, '-60 seconds')").run();
		await ruf(a, "/api/psn/kaeufe/ausblenden", "POST", { kaeufe: alle.slice(39) });

		const feed = (await ruf(a, "/api/feed?anzahl=20")).json.zeilen;
		expect(feed.map((z: any) => [z.titel, z.text])).toEqual([
			["App 39 (PS4)", "Kauf ohne Spiel ausgeblendet"],
			["Käufe ohne Spiel", "39 Käufe ohne Spiel ausgeblendet"],
		]);
		const protokoll = (await ruf(a, "/api/events?limit=50")).json.ereignisse;
		expect(protokoll).toHaveLength(40);
	});

	it("ueberlebt den Wochenlauf: Der Upsert laesst die Sperrliste stehen", async () => {
		await kauf("E-1", "PS4", "Netflix");
		const a = app();
		await ruf(a, "/api/psn/kaeufe/ausblenden", "POST", { kaeufe: [{ entitlementId: "E-1", plattform: "PS4" }] });
		// Was der Wochenlauf mit einem wieder genannten Kauf tut (BesitzRepository.offeneKaeufeAnweisungen).
		const { createRepositories } = await import("../src/db");
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		await env.DB.batch(
			repos.besitz.offeneKaeufeAnweisungen({
				merken: [{ entitlementId: "E-1", platform: "PS4", titel: "Netflix", productId: "P", conceptId: null, titleId: null }],
				treffer: [],
				jetzt: "2026-12-06 01:00:00",
			}),
		);
		const j = (await ruf(a, "/api/psn/kaeufe-offen")).json;
		expect([j.anzahl, j.ausgeblendetAnzahl]).toEqual([0, 1]);
	});

	it.each([
		[{}, /fehlt/],
		[{ kaeufe: [] }, /fehlt/],
		[{ kaeufe: [{ entitlementId: "E", plattform: "PC" }] }, /Plattform/],
		[{ kaeufe: Array.from({ length: 101 }, (_, i) => ({ entitlementId: `E${i}`, plattform: "PS4" })) }, /Höchstens 100/],
	])("lehnt %o ab", async (koerper, meldung) => {
		const r = await ruf(app(), "/api/psn/kaeufe/ausblenden", "POST", koerper);
		expect(r.status).toBe(400);
		expect(r.json.fehler).toMatch(meldung);
	});

	it("blendet 100 auf einmal aus - drei Stuecke, die 100 Binds je Anweisung halten", async () => {
		const n = 100;
		await env.DB.batch(
			Array.from({ length: n }, (_, i) =>
				env.DB.prepare(
					"INSERT INTO psn_purchase_open (entitlement_id, platform, title_name, first_seen_at, last_seen_at) VALUES (?, 'PS4', ?, 'x', 'x')",
				).bind(`E${i}`, `App ${i}`),
			),
		);
		const kaeufe = Array.from({ length: n }, (_, i) => ({ entitlementId: `E${i}`, plattform: "PS4" }));
		expect((await ruf(app(), "/api/psn/kaeufe/ausblenden", "POST", { kaeufe })).json).toEqual({ ausgeblendet: n });
		expect(await ereignisse("kauf_ausgeblendet")).toHaveLength(n);
		expect((await ruf(app(), "/api/psn/kaeufe/einblenden", "POST", { kaeufe })).json).toEqual({ eingeblendet: n });
	});
});

describe("POST /api/psn/kaeufe/uebernehmen (Stufe 18t-b)", () => {
	it("ergaenzt ein Release mit Berechtigung, Produkt-Id, wartender Liste und erledigtem Wunsch - Rueckgaengig stellt alles her", async () => {
		await spiel(1, "Dishonored", "dishonored", ["PS3"]);
		await kauf("E-DI", "PS4", "Dishonored™", { produkt: "EP0000-CUSA00001_00-ERFUNDEN" });
		// Die wartende Liste mit Schluessel und Plattform des Kaufs, eine mit
		// anderer Plattform und eine, die schon zugeordnet ist (bleibt stehen).
		await liste("NPWR-DI4", "Dishonored", "PS4");
		await liste("NPWR-DI5", "Dishonored", "PS5");
		await liste("NPWR-DI3", "Dishonored", "PS3", 10, 100);
		await env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (10, 'komplettiert')").run();
		await env.DB.prepare("INSERT INTO plan_entry (id, kind, status, game_id) VALUES (7, 'wunsch', 'offen', 1)").run();
		const vorher = await zaehlen();
		const a = app();

		const r = await ruf(a, "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-DI", plattform: "PS4", ziel: { art: "ergaenzen", gameId: 1 } });
		expect(r.status).toBe(201);
		expect(r.json).toMatchObject({
			spielId: 1,
			spielNeu: false,
			plattform: "PS4",
			titel: "Dishonored",
			igdbVerknuepft: false,
			listeAngehaengt: "NPWR-DI4",
			listenMehrdeutig: 0,
			absichtenErledigt: [{ id: 7, art: "wunsch" }],
			aufListe: false,
		});
		const releaseId = r.json.releaseId;
		expect(await env.DB.prepare("SELECT game_id, platform, psn_product_id FROM release WHERE id = ?").bind(releaseId).first()).toEqual({
			game_id: 1,
			platform: "PS4",
			psn_product_id: "EP0000-CUSA00001_00-ERFUNDEN",
		});
		expect(await env.DB.prepare("SELECT id, source, herkunft FROM digital_entitlement WHERE release_id = ?").bind(releaseId).first()).toEqual({
			id: r.json.berechtigungId,
			source: "kauf",
			herkunft: "psn",
		});
		const listen = await env.DB.prepare("SELECT np_communication_id, release_id, matched_source FROM trophy_progress ORDER BY np_communication_id").all();
		expect(listen.results).toEqual([
			{ np_communication_id: "NPWR-DI3", release_id: 10, matched_source: null },
			{ np_communication_id: "NPWR-DI4", release_id: releaseId, matched_source: "manuell" },
			{ np_communication_id: "NPWR-DI5", release_id: null, matched_source: null },
		]);
		expect(await env.DB.prepare("SELECT status FROM plan_entry WHERE id = 7").first("status")).toBe("erledigt");
		// Die Vorbelegung (4.2) lief mit.
		expect(await env.DB.prepare("SELECT status FROM play_status WHERE release_id = ?").bind(releaseId).first("status")).toBe("am_spielen");
		// ... und die Pruefliste (8.1) - beides nimmt das Rueckgaengig mit.
		expect(await env.DB.prepare("SELECT reason FROM review_queue WHERE release_id = ?").bind(releaseId).first("reason")).toBe("erstimport");
		expect(await env.DB.prepare("SELECT release_id FROM psn_purchase_open WHERE entitlement_id = 'E-DI'").first("release_id")).toBe(releaseId);
		expect((await ruf(a, "/api/psn/kaeufe-offen")).json.anzahl).toBe(0);
		// Die Ereignisse der benutzten Schreibwege, nichts doppelt.
		expect((await ereignisse()).map((e) => [e.kind, e.release_id, e.detail])).toEqual([
			["release_angelegt", releaseId, "aus einem PSN-Kauf"],
			["zugeordnet", releaseId, "Dishonored"],
			["berechtigung_angelegt", releaseId, "psn_kauf"],
			["liste_eintrag_erledigt", null, "besitz"],
			["status_vorbelegt", releaseId, null],
		]);

		// Rueckgaengig nach dem Muster des Scanners (9.1): Eintraege oeffnen, Release loeschen.
		expect((await ruf(a, "/api/plans/7", "PATCH", { status: "offen" })).status).toBe(200);
		expect((await ruf(a, `/api/releases/${releaseId}`, "DELETE")).status).toBe(200);
		expect(await zaehlen()).toEqual(vorher);
		expect((await ruf(a, "/api/psn/kaeufe-offen")).json.eintraege.map((e: any) => e.entitlementId)).toEqual(["E-DI"]);
	});

	it("legt ein neues Spiel aus IGDB an und nimmt es vollstaendig zurueck", async () => {
		await kauf("E-KN", "PS4", "KNACK™ 2");
		const { client } = fakeIgdb([[spielRoh({ id: 777, name: "Knack II", slug: "knack-ii", platforms: [48] })]]);
		const a = app(() => client);
		const vorher = await zaehlen();
		const r = await ruf(a, "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-KN", plattform: "PS4", ziel: { art: "neu", igdbId: 777 } });
		expect(r.status).toBe(201);
		expect(r.json).toMatchObject({ spielNeu: true, titel: "Knack II", igdbVerknuepft: true, listeAngehaengt: null });
		expect(await env.DB.prepare("SELECT title, sort_title, igdb_id, igdb_matched_source FROM game WHERE id = ?").bind(r.json.spielId).first()).toEqual({
			title: "Knack II",
			sort_title: "knack ii",
			igdb_id: 777,
			igdb_matched_source: "manuell",
		});
		expect((await ereignisse()).map((e) => e.kind)).toEqual(["spiel_angelegt", "igdb_verknuepft", "berechtigung_angelegt"]);
		// Der Schluessel von Sony ("knack 2") trifft "Knack II" nicht - geloescht
		// stuende der Kauf nach dem naechsten Wochenlauf wieder offen da. Die
		// Marke haelt ihn, auch wenn der Upsert ihn neu schreibt.
		const { createRepositories } = await import("../src/db");
		await env.DB.batch(
			createRepositories(env.DB, env.NPSSO_KEY).besitz.offeneKaeufeAnweisungen({
				merken: [{ entitlementId: "E-KN", platform: "PS4", titel: "KNACK™ 2", productId: "P", conceptId: null, titleId: null }],
				treffer: [],
				jetzt: "2026-12-06 01:00:00",
			}),
		);
		expect((await ruf(a, "/api/psn/kaeufe-offen")).json.anzahl).toBe(0);

		expect((await ruf(a, `/api/games/${r.json.spielId}`, "DELETE")).status).toBe(200);
		const nachher = await zaehlen();
		expect(nachher).toEqual(vorher);
		expect((await ruf(a, "/api/psn/kaeufe-offen")).json.anzahl).toBe(1);
	});

	it("nimmt bei einem neuen Spiel mit wartender Liste den Titel von Sonys Liste, nicht von IGDB (7.6)", async () => {
		await kauf("E-GT", "PS5", "Grand Theft Auto VI");
		await liste("NPWR-GT", "Grand Theft Auto VI™", "PS5", null, 3);
		const { client } = fakeIgdb([[spielRoh({ id: 900, name: "GTA VI: Erfundene Ausgabe", platforms: [167] })]]);
		const r = await ruf(app(() => client), "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-GT", plattform: "PS5", ziel: { art: "neu", igdbId: 900 } });
		expect(r.status).toBe(201);
		expect(r.json).toMatchObject({ titel: "Grand Theft Auto VI", listeAngehaengt: "NPWR-GT" });
		expect(await env.DB.prepare("SELECT title, igdb_id FROM game WHERE id = ?").bind(r.json.spielId).first()).toEqual({
			title: "Grand Theft Auto VI",
			igdb_id: 900,
		});
	});

	it("haengt keine Liste an, wenn zwei passen", async () => {
		await kauf("E-X", "PS4", "Spiel X");
		await liste("NPWR-X1", "Spiel X", "PS4");
		await liste("NPWR-X2", "Spiel X", "PS4,PS5");
		const r = await ruf(app(), "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-X", plattform: "PS4", ziel: { art: "neu", igdbId: null } });
		expect(r.json).toMatchObject({ listeAngehaengt: null, listenMehrdeutig: 2 });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM trophy_progress WHERE release_id IS NULL").first("n")).toBe(2);
	});

	it("legt mit igdbId: null ausdruecklich ohne IGDB an - ein fehlendes igdbId ist ein 400", async () => {
		await kauf("E-ZW", "PS4", "Die Zwerge™");
		const a = app();
		const fehlt = await ruf(a, "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-ZW", plattform: "PS4", ziel: { art: "neu" } });
		expect(fehlt.status).toBe(400);
		expect(fehlt.json.fehler).toMatch(/igdbId/);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game").first("n")).toBe(0);

		const ohne = await ruf(a, "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-ZW", plattform: "PS4", ziel: { art: "neu", igdbId: null } });
		expect(ohne.status).toBe(201);
		expect(ohne.json).toMatchObject({ spielNeu: true, titel: "Die Zwerge", igdbVerknuepft: false });
		expect(await env.DB.prepare("SELECT title, igdb_id FROM game").first()).toEqual({ title: "Die Zwerge", igdb_id: null });
		// "Ohne IGDB" ist "gibt es bei IGDB nicht": Der Nachtlauf nimmt es nicht,
		// und das Protokoll sagt es mit dem Ereignis des Knopfs.
		const { createRepositories } = await import("../src/db");
		expect(await createRepositories(env.DB, env.NPSSO_KEY).igdb.naechsteUngeprueft(10)).toEqual([]);
		expect(await env.DB.prepare("SELECT igdb_declined_at IS NOT NULL AS abgelehnt FROM game").first("abgelehnt")).toBe(1);
		expect((await ereignisse()).map((e) => e.kind)).toEqual(["spiel_angelegt", "igdb_abgelehnt", "berechtigung_angelegt"]);
	});

	it("laesst die IGDB-Pruefung eines vorhandenen Spiels beim Ergaenzen unberuehrt", async () => {
		await spiel(1, "Dishonored", "dishonored", ["PS3"]);
		await kauf("E-DI", "PS4", "Dishonored");
		await ruf(app(), "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-DI", plattform: "PS4", ziel: { art: "ergaenzen", gameId: 1 } });
		expect(await env.DB.prepare("SELECT igdb_declined_at FROM game WHERE id = 1").first("igdb_declined_at")).toBeNull();
	});

	it("ergaenzt das vorhandene Spiel, wenn die Sammlung den IGDB-Eintrag schon kennt", async () => {
		await spiel(3, "Ratchet & Clank", "ratchet clank", ["PS3"], 333);
		await kauf("E-RC", "PS4", "Ratchet & Clank™");
		const r = await ruf(app(), "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-RC", plattform: "PS4", ziel: { art: "neu", igdbId: 333 } });
		expect(r.status).toBe(201);
		expect(r.json).toMatchObject({ spielId: 3, spielNeu: false, igdbVerknuepft: false });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game").first("n")).toBe(1);
	});

	it("antwortet 409, wenn die Plattform schon ein Release hat, der Kauf ausgeblendet oder schon uebernommen ist", async () => {
		await spiel(1, "Dishonored", "dishonored", ["PS3", "PS4"]);
		await kauf("E-DI", "PS4", "Dishonored");
		await kauf("E-NF", "PS4", "Netflix");
		await env.DB.prepare("INSERT INTO psn_purchase_hidden VALUES ('E-NF', 'PS4', 'Netflix', '2026-11-29')").run();
		const a = app();
		const vorher = await zaehlen();
		const belegt = await ruf(a, "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-DI", plattform: "PS4", ziel: { art: "ergaenzen", gameId: 1 } });
		expect(belegt.status).toBe(409);
		const gesperrt = await ruf(a, "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-NF", plattform: "PS4", ziel: { art: "neu", igdbId: null } });
		expect(gesperrt.status).toBe(409);
		expect(gesperrt.json.fehler).toMatch(/ausgeblendet/);
		expect(await zaehlen()).toEqual(vorher);

		const erst = await ruf(a, "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-DI", plattform: "PS4", ziel: { art: "neu", igdbId: null } });
		expect(erst.status).toBe(201);
		const zweit = await ruf(a, "/api/psn/kaeufe/uebernehmen", "POST", { entitlementId: "E-DI", plattform: "PS4", ziel: { art: "neu", igdbId: null } });
		expect(zweit.status).toBe(409);
		expect(zweit.json.fehler).toMatch(/schon übernommen/);
	});

	it("laesst nichts halb stehen, wenn der Batch scheitert (Id inzwischen vergeben)", async () => {
		await kauf("E-1", "PS4", "Spiel Eins");
		const { createRepositories } = await import("../src/db");
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		const lage = await repos.kaeufe.uebernahmeLage({ entitlementId: "E-1", platform: "PS4" }, null);
		// Ein anderer Aufruf belegt die Release-Id dazwischen.
		await spiel(lage.naechsteSpielId, "Fremd", "fremd", []);
		await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, 'PS5')").bind(lage.naechsteReleaseId, lage.naechsteSpielId).run();
		const vorher = await zaehlen();
		await expect(
			repos.kaeufe.uebernehmen({
				kauf: { entitlementId: "E-1", platform: "PS4", productId: null },
				spiel: { neu: true, id: lage.naechsteSpielId + 1, titel: "Spiel Eins" },
				releaseId: lage.naechsteReleaseId,
				liste: null,
				igdb: null,
				erledigen: [],
			}),
		).rejects.toThrow(/UNIQUE constraint failed/);
		expect(await zaehlen()).toEqual(vorher);
		expect(await ereignisse()).toEqual([]);
	});

	it.each([
		[{ entitlementId: "E", plattform: "PS4" }, /ziel/],
		[{ entitlementId: "E", plattform: "PS4", ziel: { art: "ergaenzen" } }, /gameId/],
		[{ entitlementId: "E", plattform: "PS4", ziel: { art: "irgendwas" } }, /ziel.art/],
		[{ entitlementId: "E", plattform: "PSP", ziel: { art: "neu", igdbId: null } }, /plattform/],
	])("lehnt %o ab", async (koerper, meldung) => {
		const r = await ruf(app(), "/api/psn/kaeufe/uebernehmen", "POST", koerper);
		expect(r.status).toBe(400);
		expect(r.json.fehler).toMatch(meldung);
	});
});

describe("GET /api/psn/kaeufe/kandidaten (Stufe 18t-b)", () => {
	it("ordnet nach der Plattform von Sony, waehlt den eindeutigen Treffer vor und zweifelt bei anderer IGDB-Id", async () => {
		await spiel(1, "Dishonored", "dishonored", ["PS3"], 501);
		await kauf("E-DI", "PS4", "Dishonored™");
		const { client, aufrufe } = fakeIgdb([
			[
				spielRoh({ id: 600, name: "Dishonored", platforms: [48] }),
				spielRoh({ id: 501, name: "Dishonored", platforms: [9] }),
				spielRoh({ id: 602, name: "Dishonored: Erfundenes DLC", platforms: [48], game_type: 1 }),
			],
		]);
		const r = await ruf(app(() => client), "/api/psn/kaeufe/kandidaten?entitlementId=E-DI&plattform=PS4");
		expect(r.status).toBe(200);
		expect(r.json.kandidaten.map((k: any) => [k.igdbId, k.spielId])).toEqual([
			[600, null],
			[501, 1],
			[602, null],
		]);
		expect(r.json).toMatchObject({ titel: "Dishonored™", plattform: "PS4", eindeutig: 600, zweifel: true });
		expect(r.json.spielDa).toEqual([{ spielId: 1, titel: "Dishonored", plattformen: ["PS3"], igdbId: 501 }]);
		expect(aufrufe.some((x) => String(x.init?.body ?? "").includes("Dishonored"))).toBe(true);
	});

	it("sucht mit q frei (Fall c) und kennt ohne Zugang nur 503", async () => {
		await kauf("E-ZW", "PS4", "Die Zwerge");
		const { client, aufrufe } = fakeIgdb([[spielRoh({ id: 700, name: "The Dwarves", platforms: [48] })]]);
		const r = await ruf(app(() => client), "/api/psn/kaeufe/kandidaten?entitlementId=E-ZW&plattform=PS4&q=The%20Dwarves");
		expect(r.json).toMatchObject({ begriff: "The Dwarves", eindeutig: 700, zweifel: false, spielDa: [] });
		expect(aufrufe.some((x) => String(x.init?.body ?? "").includes("The Dwarves"))).toBe(true);

		expect((await ruf(app(), "/api/psn/kaeufe/kandidaten?entitlementId=E-ZW&plattform=PS4")).status).toBe(503);
		expect((await ruf(app(() => client), "/api/psn/kaeufe/kandidaten?entitlementId=E-NIX&plattform=PS4")).status).toBe(404);
		expect((await ruf(app(() => client), "/api/psn/kaeufe/kandidaten?entitlementId=E-ZW&plattform=PC")).status).toBe(400);
	});
});
