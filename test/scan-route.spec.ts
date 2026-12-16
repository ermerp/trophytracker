import { env, SELF } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { erfassungAus, scanZurueck } from "../frontend/src/scanner";
import { fakeIgdb, spielRoh } from "./igdb-fake";
import { fakeFetch } from "./psn-fake";

/**
 * Barcode-Erfassung (Abschnitt 9, Stufe 17): Aufloesungskette,
 * Zuordnen mit Disc + Mapping + Protokoll + erledigten Absichten.
 */

const B = "https://example.com";
const EAN = "4006381333931"; // gueltige Pruefziffer
const EAN2 = "5021290067479";

const hole = async (pfad: string) => (await SELF.fetch(`${B}${pfad}`)).json() as Promise<any>;
const sende = (methode: "POST" | "DELETE", pfad: string, koerper?: unknown) =>
	SELF.fetch(`${B}${pfad}`, {
		method: methode,
		headers: { "content-type": "application/json" },
		body: koerper === undefined ? undefined : typeof koerper === "string" ? koerper : JSON.stringify(koerper),
	});
const scan = (ean: unknown) => sende("POST", "/api/scan", { ean });

async function leeren() {
	await env.DB.batch(
		["game_event", "ean_mapping", "market_offer", "plan_entry", "physical_copy", "release", "game"].map((t) =>
			env.DB.prepare(`DELETE FROM ${t}`),
		),
	);
}

async function release(id = 1, plattform = "PS4"): Promise<number> {
	await env.DB.prepare("INSERT INTO game (id, title, sort_title, cover_url) VALUES (?, ?, ?, ?)")
		.bind(id, `Spiel ${id}`, `spiel ${id}`, `https://bilder/${id}.jpg`)
		.run();
	await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)").bind(id, id, plattform).run();
	return id;
}

const mappings = () => env.DB.prepare("SELECT ean, release_id, source FROM ean_mapping ORDER BY ean").all().then((r) => r.results);

beforeEach(leeren);

describe("POST /api/scan", () => {
	it.each([
		[undefined, /8 bis 14/],
		["12", /8 bis 14/],
		["40123A5678901", /8 bis 14/],
		["4006381333913", /Prüfziffer/],
	])("lehnt %o ab", async (ean, meldung) => {
		const a = await scan(ean);
		expect(a.status).toBe(400);
		expect((await a.json() as any).fehler).toMatch(meldung);
	});

	it("meldet einen unbekannten Code ohne ihn wegzuschreiben (Stufe 17d)", async () => {
		// Bis Stufe 17c blieb er als offener Scan stehen. Ein Code ohne seine
		// Huelle liess sich aber spaeter nicht zuordnen - die Liste erzeugte
		// Arbeit statt Nutzen (Entscheidung des Nutzers vom 21.09.2026).
		expect(await (await scan(EAN)).json()).toEqual({ ean: EAN, treffer: "keiner", scans: 0 });
		expect(await (await scan(` ${EAN} `)).json()).toEqual({ ean: EAN, treffer: "keiner", scans: 0 });
	});

	it("trifft ein Mapping mit Titel, Cover und Exemplaren", async () => {
		const r = await release();
		await env.DB.prepare("INSERT INTO ean_mapping (ean, release_id) VALUES (?, ?)").bind(EAN, r).run();
		await env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (?, ?)").bind(r, EAN).run();
		expect(await (await scan(EAN)).json()).toEqual({
			ean: EAN,
			treffer: "mapping",
			release: { releaseId: r, spielId: 1, titel: "Spiel 1", plattform: "PS4", bild: "https://bilder/1.jpg", exemplare: 1 },
			huelle: [{ releaseId: r, spielId: 1, titel: "Spiel 1", plattform: "PS4", bild: "https://bilder/1.jpg", exemplare: 1 }],
			scans: 0,
		});
	});

	it("nennt ein Haendlerangebot als Vorschlag (Stufe 2 der Kette)", async () => {
		await env.DB.prepare(
			"INSERT INTO market_offer (source, source_product_id, ean, title_raw, platform_raw, imported_at) VALUES ('rebuy', 'x1', ?, 'Fallout 4', 'PS4', datetime('now'))",
		).bind(EAN).run();
		expect(await (await scan(EAN)).json()).toEqual({ ean: EAN, treffer: "angebot", angebot: { titel: "Fallout 4", plattform: "PS4" }, scans: 0 });
	});
});

describe("POST /api/scan/:ean/assign", () => {
	const eintrag = (kind: string, ziel: { release?: number; game?: number }) =>
		env.DB.prepare("INSERT INTO plan_entry (kind, release_id, game_id, origin, status) VALUES (?, ?, ?, 'manuell', 'offen') RETURNING id")
			.bind(kind, ziel.release ?? null, ziel.game ?? null)
			.first<{ id: number }>();

	it("legt Disc und Mapping an, erledigt Kauf/Wunsch, protokolliert 'scan'", async () => {
		const r = await release();
		const kauf = await eintrag("kauf", { release: r });
		const wunsch = await eintrag("wunsch", { game: 1 });
		await scan(EAN);

		const a = await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: r });
		expect(a.status).toBe(201);
		expect(await a.json()).toMatchObject({
			ean: EAN,
			releaseId: r,
			physischStatusGesetzt: true,
			spiel: { spielId: 1, titel: "Spiel 1", plattform: "PS4" },
			absichtenErledigt: [
				{ id: kauf!.id, art: "kauf" },
				{ id: wunsch!.id, art: "wunsch" },
			],
			aufListe: false,
		});

		expect(await env.DB.prepare("SELECT release_id, ean FROM physical_copy").all().then((x) => x.results)).toEqual([{ release_id: r, ean: EAN }]);
		expect(await mappings()).toEqual([{ ean: EAN, release_id: r, source: "manuell" }]);
		const ereignis = await env.DB.prepare("SELECT kind, detail, source FROM game_event WHERE kind = 'exemplar_angelegt'").first();
		expect(ereignis).toEqual({ kind: "exemplar_angelegt", detail: "scan", source: "nutzer" });
		const texte = ((await hole("/api/games/1/events")).ereignisse as Array<{ text: string }>).map((e) => e.text);
		expect(texte).toContain("Disc erfasst (per Barcode)");
	});

	it("legt ueber spielId + plattform das Release an, wenn es fehlt, und verwendet ein vorhandenes", async () => {
		await release(1, "PS4");
		const a = await sende("POST", `/api/scan/${EAN}/assign`, { spielId: 1, plattform: "PS5" });
		expect(a.status).toBe(201);
		const { releaseId } = (await a.json()) as any;
		expect(releaseId).not.toBe(1);
		expect(await env.DB.prepare("SELECT platform FROM release WHERE id = ?").bind(releaseId).first()).toEqual({ platform: "PS5" });
		expect(await env.DB.prepare("SELECT detail FROM game_event WHERE kind = 'release_angelegt'").first()).toEqual({ detail: "scan" });

		const b = await sende("POST", `/api/scan/${EAN2}/assign`, { spielId: 1, plattform: "PS4" });
		expect(((await b.json()) as any).releaseId).toBe(1);
	});

	it("ueberschreibt ein Mapping beim erneuten Zuordnen (Korrektur) und legt ein weiteres Exemplar an", async () => {
		await release(1);
		await release(2);
		await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: 1 });
		await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: 2 });
		expect(await mappings()).toEqual([{ ean: EAN, release_id: 2, source: "manuell" }]);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM physical_copy").first()).toEqual({ n: 2 });
	});

	it("prueft Eingaben und Ziele", async () => {
		await release(1);
		expect((await sende("POST", `/api/scan/${EAN}/assign`, {})).status).toBe(400);
		expect((await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: 1, spielId: 1, plattform: "PS4" })).status).toBe(400);
		expect((await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: 999 })).status).toBe(404);
		expect((await sende("POST", `/api/scan/${EAN}/assign`, { spielId: 999, plattform: "PS4" })).status).toBe(404);
		expect((await sende("POST", `/api/scan/${EAN}/assign`, { spielId: 1, plattform: "PC" })).status).toBe(400);
		expect((await sende("POST", `/api/scan/${EAN}/assign`, "kaputt")).status).toBe(400);
		expect((await sende("POST", `/api/scan/12/assign`, { releaseId: 1 })).status).toBe(400);
		expect(await mappings()).toEqual([]);
	});
});

describe("Mapping loesen", () => {
	it("loest ein Mapping, die Disc bleibt", async () => {
		const r = await release();
		await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: r });
		expect((await sende("DELETE", `/api/scan/${EAN}`)).status).toBe(200);
		expect((await sende("DELETE", `/api/scan/${EAN}`)).status).toBe(404);
		expect(await mappings()).toEqual([]);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM physical_copy").first()).toEqual({ n: 1 });
		expect(await (await scan(EAN)).json()).toMatchObject({ treffer: "keiner", scans: 0 });
	});
});

/**
 * Eine Huelle, mehrere Spiele (Nachtrag f1h): Collection-Discs. Jedes Spiel
 * bekommt seine eigene Disc mit demselben Code; das Mapping zeigt auf das
 * erste Ziel.
 */
describe("POST /api/scan/:ean/assign mit mehreren Zielen (Nachtrag f1h)", () => {
	const eintrag = (kind: string, ziel: { release?: number; game?: number }) =>
		env.DB.prepare("INSERT INTO plan_entry (kind, release_id, game_id, origin, status) VALUES (?, ?, ?, 'manuell', 'offen') RETURNING id")
			.bind(kind, ziel.release ?? null, ziel.game ?? null)
			.first<{ id: number }>();
	const discs = () => env.DB.prepare("SELECT release_id, ean FROM physical_copy ORDER BY release_id").all().then((x) => x.results);
	const ereignisse = () =>
		env.DB.prepare("SELECT kind, release_id, detail FROM game_event ORDER BY id").all().then((x) => x.results);

	it("legt zwei Discs mit demselben Code in einem Zug an, erledigt je Release die Absichten", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		const wunsch = await eintrag("wunsch", { game: 2 });
		await eintrag("backlog", { release: 1 });

		const a = await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }, { spielId: 2, plattform: "PS3" }] });
		expect(a.status).toBe(201);
		const d = (await a.json()) as any;
		expect(d).toMatchObject({ id: d.discs[0].id, releaseId: 1, spiel: { spielId: 1 }, absichtenErledigt: [{ id: wunsch!.id, art: "wunsch" }] });
		expect(d.discs).toHaveLength(2);
		expect(d.discs[0]).toMatchObject({ releaseId: 1, physischStatusGesetzt: true, releaseNeu: false, absichtenErledigt: [], aufListe: true });
		expect(d.discs[1]).toMatchObject({ releaseId: 2, releaseNeu: false, absichtenErledigt: [{ id: wunsch!.id }], aufListe: false, spiel: { spielId: 2, titel: "Spiel 2", plattform: "PS3" } });

		expect(await discs()).toEqual([
			{ release_id: 1, ean: EAN },
			{ release_id: 2, ean: EAN },
		]);
		expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);
		expect(await env.DB.prepare("SELECT status FROM plan_entry WHERE id = ?").bind(wunsch!.id).first()).toEqual({ status: "erledigt" });
		const e = await ereignisse();
		expect(e.filter((x: any) => x.kind === "exemplar_angelegt")).toEqual([
			{ kind: "exemplar_angelegt", release_id: 1, detail: "scan" },
			{ kind: "exemplar_angelegt", release_id: 2, detail: "scan" },
		]);
		expect(e.filter((x: any) => x.kind === "liste_eintrag_erledigt")).toHaveLength(1);
		expect(e.filter((x: any) => x.kind === "release_geaendert")).toHaveLength(2);
	});

	it("legt ein fehlendes Release an und nennt es als neu", async () => {
		await release(1, "PS3");
		await release(2, "PS4");
		const a = await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }, { spielId: 2, plattform: "PS3" }] });
		expect(a.status).toBe(201);
		const d = (await a.json()) as any;
		expect(d.discs[1].releaseNeu).toBe(true);
		expect(d.discs[1].releaseId).not.toBe(2);
		expect(await env.DB.prepare("SELECT platform FROM release WHERE id = ?").bind(d.discs[1].releaseId).first()).toEqual({ platform: "PS3" });
	});

	it("409 an einem der beiden: nichts geschrieben, die Antwort nennt das Release", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await release(3, "PS4");
		await env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (2, ?)").bind(EAN2).run();
		await eintrag("wunsch", { release: 1 });
		const vorher = await ereignisse();

		const a = await sende("POST", `/api/scan/${EAN}/assign`, {
			ziele: [{ releaseId: 1 }, { releaseId: 2 }, { spielId: 3, plattform: "PS3" }],
		});
		expect(a.status).toBe(409);
		expect(await a.json()).toMatchObject({ releaseId: 2, title: "Spiel 2", platform: "PS3", belegt: [2] });

		expect(await discs()).toEqual([{ release_id: 2, ean: EAN2 }]);
		expect(await mappings()).toEqual([]);
		expect(await ereignisse()).toEqual(vorher);
		// Auch das Release fuer "Spiel 3 auf PS3" ist nicht entstanden.
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM release WHERE game_id = 3").first()).toEqual({ n: 1 });
		expect(await env.DB.prepare("SELECT status FROM plan_entry").first()).toEqual({ status: "offen" });
	});

	it("ein Ziel als Liste verhaelt sich wie der Einzelkoerper - auch beim 409 mit Mapping", async () => {
		await release(1);
		// Eine Disc MIT Code - eine ohne bekaeme den gescannten (Nachtrag f2a).
		await env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (1, '4000000000006')").run();
		const a = await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }] });
		expect(a.status).toBe(409);
		expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);
		const b = await sende("POST", `/api/scan/${EAN2}/assign`, { releaseId: 1 });
		expect(b.status).toBe(409);
		expect(await b.json()).toMatchObject({ releaseId: 1, game_id: 1, title: "Spiel 1", platform: "PS4" });
	});

	it("der Einzelkoerper antwortet wie bisher und traegt die Disc zusaetzlich in `discs`", async () => {
		await release(1);
		const a = await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: 1 });
		expect(a.status).toBe(201);
		const d = (await a.json()) as any;
		expect(d).toMatchObject({ ean: EAN, releaseId: 1, physischStatusGesetzt: true, spiel: { spielId: 1, titel: "Spiel 1", plattform: "PS4" }, absichtenErledigt: [], aufListe: false });
		expect(d.discs).toEqual([expect.objectContaining({ id: d.id, releaseId: 1 })]);
	});

	it("prueft die Liste", async () => {
		await release(1);
		await release(2);
		for (const koerper of [
			{ ziele: [] },
			{ ziele: "1" },
			{ ziele: [{ releaseId: 1 }], releaseId: 1 },
			{ ziele: [{ releaseId: 1 }, { releaseId: 1 }] },
			{ ziele: [{ spielId: 2, plattform: "PS4" }, { releaseId: 2 }] },
			{ ziele: [{ spielId: 2, plattform: "PS5" }, { spielId: 2, plattform: "PS5" }] },
			{ ziele: [{ releaseId: 1 }, { spielId: 2, plattform: "PC" }] },
			{ ziele: Array.from({ length: 7 }, (_, i) => ({ releaseId: i + 1 })) },
		]) {
			expect((await sende("POST", `/api/scan/${EAN}/assign`, koerper)).status, JSON.stringify(koerper)).toBe(400);
		}
		expect((await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }, { releaseId: 99 }] })).status).toBe(404);
		expect((await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }, { spielId: 99, plattform: "PS4" }] })).status).toBe(404);
		expect(await discs()).toEqual([]);
		expect(await mappings()).toEqual([]);
	});

	it("schreibt Discs, Ereignisse, erledigte Absichten und Mapping in EINEM Batch", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await eintrag("kauf", { release: 2 });
		const { db, batches } = batchProtokoll(env.DB);
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([[]], { zugang: null }).client,
		);
		const a = await app.request(
			`/api/scan/${EAN}/assign`,
			{ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ziele: [{ releaseId: 1 }, { releaseId: 2 }] }) },
			{ ...env, DB: db },
		);
		expect(a.status).toBe(201);
		const schreibend = batches.filter((b) => b.some((sql) => /^(INSERT|UPDATE|DELETE)/.test(sql)));
		expect(schreibend).toHaveLength(1);
		const b = schreibend[0];
		expect(b.filter((sql) => sql.startsWith("INSERT INTO physical_copy"))).toHaveLength(2);
		expect(b.filter((sql) => sql.startsWith("INSERT INTO game_event"))).toHaveLength(5);
		expect(b.some((sql) => sql.startsWith("UPDATE plan_entry"))).toBe(true);
		expect(b.some((sql) => sql.startsWith("INSERT INTO ean_mapping"))).toBe(true);
		// Kein Schreiben ausserhalb des Batches.
		expect(einzelnGeschrieben(db)).toEqual([]);
	});
});

describe("Ein bekannter Code zeigt die ganze Huelle (Nachtrag f1h)", () => {
	it("POST /api/scan nennt alle Spiele mit Discs dieses Codes, das Mapping-Release vorn", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 2 }, { releaseId: 1 }] });
		const t = await (await scan(EAN)).json() as any;
		expect(t.treffer).toBe("mapping");
		expect(t.release).toMatchObject({ releaseId: 2, exemplare: 1 });
		expect(t.huelle).toEqual([
			{ releaseId: 2, spielId: 2, titel: "Spiel 2", plattform: "PS3", bild: "https://bilder/2.jpg", exemplare: 1 },
			{ releaseId: 1, spielId: 1, titel: "Spiel 1", plattform: "PS3", bild: "https://bilder/1.jpg", exemplare: 1 },
		]);
	});

	it("das Spieldetail nennt am Exemplar die anderen Spiele derselben Huelle", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await release(3, "PS3");
		await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }, { releaseId: 2 }] });
		await sende("POST", `/api/scan/${EAN2}/assign`, { releaseId: 3 });
		const s = await hole("/api/games/1");
		expect(s.releases[0].exemplare[0].gleicheHuelle).toEqual([{ spielId: 2, titel: "Spiel 2", plattform: "PS3" }]);
		const drei = await hole("/api/games/3");
		expect(drei.releases[0].exemplare[0].gleicheHuelle).toEqual([]);
	});

	it("die Liste der Exemplare zaehlt Huellen neben den Zeilen", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await release(3, "PS4");
		await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }, { releaseId: 2 }] });
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (3)").run();
		expect(await hole("/api/physical-copies")).toMatchObject({ gesamt: 3, huellen: 2 });
	});
});

/**
 * Collections vollstaendig (Nachtrag f1j): Spiele einer Collection, die die
 * Sammlung nicht hat, entstehen beim Zuordnen aus IGDB - mit Disc, in EINEM
 * Schreib-Batch. Und ein bekannter Code bekommt weitere Spiele, ohne dass
 * sein Mapping wandert (`anhaengen`).
 */
describe("POST /api/scan/:ean/assign mit IGDB-Zielen und Anhaengen (Nachtrag f1j)", () => {
	// Erfundene Eintraege - Form wie /v4/games, keine echte Antwort.
	const DRITTER = spielRoh({ id: 8803, name: "Fabelreich III", slug: "fabelreich-iii", platforms: [9, 6], game_type: 9 });
	const VIERTER = spielRoh({ id: 8804, name: "Fabelreich: Bonus", slug: "fabelreich-bonus", platforms: [9], game_type: 0, cover: undefined });

	const mitIgdb = (antworten: Parameters<typeof fakeIgdb>[0], db: D1Database = env.DB, zugang?: null) => {
		const igdb = fakeIgdb(antworten, zugang === null ? { zugang: null } : {});
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => igdb.client,
		);
		return {
			igdb,
			zuordnen: (ean: string, koerper: unknown) =>
				app.request(`/api/scan/${ean}/assign`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) }, { ...env, DB: db }),
		};
	};
	const eintrag = (kind: string, release: number) =>
		env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES (?, ?, 'manuell', 'offen') RETURNING id").bind(kind, release).first<{ id: number }>();

	/** Was ein Rueckgaengig wiederherstellen muss - jede beruehrte Tabelle ausser dem Protokoll, das waechst. */
	const zustand = async () => {
		const alle = (sql: string) => env.DB.prepare(sql).all().then((r) => r.results);
		return {
			game: await alle("SELECT id, title, sort_title, igdb_id, cover_url FROM game ORDER BY id"),
			release: await alle("SELECT id, game_id, platform, physical_release_status, physical_source FROM release ORDER BY id"),
			physical_copy: await alle("SELECT id, release_id, ean FROM physical_copy ORDER BY id"),
			ean_mapping: await alle("SELECT ean, release_id, source FROM ean_mapping ORDER BY ean"),
			plan_entry: await alle("SELECT id, kind, release_id, status FROM plan_entry ORDER BY id"),
			igdb_candidate: await alle("SELECT game_id, igdb_id FROM igdb_candidate ORDER BY game_id, igdb_id"),
		};
	};

	/** Rueckgaengig wie der Scanner: die Schritte aus `scanZurueck`, je einer ein Aufruf. */
	async function zurueck(ean: string, antwort: any, vorherMapping: { releaseId: number; mitDisc: boolean } | null, anhaengen = false) {
		const e = erfassungAus(ean, antwort.discs, null, vorherMapping, anhaengen);
		for (const schritt of scanZurueck(e)) {
			const r = await SELF.fetch(`${B}${schritt.pfad}`, {
				method: schritt.methode,
				headers: { "content-type": "application/json" },
				body: schritt.koerper ? JSON.stringify(schritt.koerper) : undefined,
			});
			expect([200, 201, schritt.erwartet ?? 200], `${schritt.methode} ${schritt.pfad}`).toContain(r.status);
		}
	}

	it("legt fehlende Spiele aus IGDB an und erfasst sie mit den Sammlungsspielen in EINEM Schreib-Batch", async () => {
		await release(1, "PS3");
		await release(2, "PS4"); // vorhandenes Spiel ohne PS3-Release
		const wunsch = await eintrag("wunsch", 1);
		const { db, batches } = batchProtokoll(env.DB);
		const { zuordnen, igdb } = mitIgdb([[DRITTER, VIERTER]], db);

		const a = await zuordnen(EAN, {
			ziele: [{ releaseId: 1 }, { spielId: 2, plattform: "PS3" }, { igdbId: 8803, plattform: "PS3" }, { igdbId: 8804, plattform: "PS3" }],
		});
		expect(a.status).toBe(201);
		const d = (await a.json()) as any;
		expect(d.discs.map((x: any) => [x.spiel.titel, x.spiel.plattform, x.releaseNeu, x.spielNeu])).toEqual([
			["Spiel 1", "PS3", false, false],
			["Spiel 2", "PS3", true, false],
			["Fabelreich III", "PS3", true, true],
			["Fabelreich: Bonus", "PS3", true, true],
		]);
		expect(d.discs[0].absichtenErledigt).toEqual([{ id: wunsch!.id, art: "wunsch", titel: expect.any(String) }]);

		// Die neuen Spiele: Titel nach der Regel fuer Spiele ohne Liste, mit IGDB-Verknuepfung.
		const neu = await env.DB.prepare("SELECT g.id, g.title, g.igdb_id, g.igdb_matched_source, r.platform, r.physical_release_status FROM game g JOIN release r ON r.game_id = g.id WHERE g.igdb_id IN (8803, 8804) ORDER BY g.id").all();
		expect(neu.results).toEqual([
			{ id: d.discs[2].spiel.spielId, title: "Fabelreich III", igdb_id: 8803, igdb_matched_source: "manuell", platform: "PS3", physical_release_status: "ja" },
			{ id: d.discs[3].spiel.spielId, title: "Fabelreich: Bonus", igdb_id: 8804, igdb_matched_source: "manuell", platform: "PS3", physical_release_status: "ja" },
		]);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM physical_copy WHERE ean = ?").bind(EAN).first()).toEqual({ n: 4 });
		expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);

		// Protokoll im selben Batch: zwei neue Spiele, ein neues Release, vier Discs.
		const e = (await env.DB.prepare("SELECT kind, detail FROM game_event ORDER BY id").all()).results as Array<{ kind: string; detail: string | null }>;
		expect(e.filter((x) => x.kind === "spiel_angelegt")).toEqual([
			{ kind: "spiel_angelegt", detail: "aus einer Collection" },
			{ kind: "spiel_angelegt", detail: "aus einer Collection" },
		]);
		expect(e.filter((x) => x.kind === "igdb_verknuepft")).toHaveLength(2);
		expect(e.filter((x) => x.kind === "release_angelegt")).toEqual([{ kind: "release_angelegt", detail: "scan" }]);
		expect(e.filter((x) => x.kind === "exemplar_angelegt")).toHaveLength(4);

		const schreibend = batches.filter((b) => b.some((sql) => /^(INSERT|UPDATE|DELETE)/.test(sql)));
		expect(schreibend).toHaveLength(1);
		expect(schreibend[0].filter((sql) => sql.startsWith("INSERT INTO game ("))).toHaveLength(2);
		expect(schreibend[0].filter((sql) => sql.startsWith("INSERT INTO release ("))).toHaveLength(3);
		expect(einzelnGeschrieben(db)).toEqual([]);
		// Eine Anfrage an IGDB fuer beide neuen Spiele.
		expect(igdb.aufrufe.filter((x) => x.url.includes("api.igdb.com"))).toHaveLength(1);
	});

	it("Rueckgaengig stellt jede beruehrte Tabelle wieder her - neue Spiele, Releases, Discs, Mapping, Absichten", async () => {
		await release(1, "PS3");
		await release(2, "PS4");
		await eintrag("wunsch", 1);
		await eintrag("kauf", 2);
		const vorher = await zustand();

		const a = await mitIgdb([[DRITTER]]).zuordnen(EAN, { ziele: [{ igdbId: 8803, plattform: "PS3" }, { releaseId: 1 }, { spielId: 2, plattform: "PS3" }] });
		expect(a.status).toBe(201);
		const d = (await a.json()) as any;
		// Das Mapping zeigt auf das erste Ziel - das neue Spiel.
		expect(await mappings()).toEqual([{ ean: EAN, release_id: d.discs[0].releaseId, source: "manuell" }]);
		expect(await zustand()).not.toEqual(vorher);

		await zurueck(EAN, d, null);
		expect(await zustand()).toEqual(vorher);
	});

	it("ein IGDB-Ziel, das die Sammlung kennt, nimmt das vorhandene Spiel - ohne IGDB zu fragen", async () => {
		await release(1, "PS3");
		await env.DB.prepare("UPDATE game SET igdb_id = 8803 WHERE id = 1").run();
		const { zuordnen, igdb } = mitIgdb([[DRITTER]]);
		const a = await zuordnen(EAN, { ziele: [{ igdbId: 8803, plattform: "PS3" }] });
		expect(a.status).toBe(201);
		expect(((await a.json()) as any).discs[0]).toMatchObject({ releaseId: 1, releaseNeu: false, spielNeu: false });
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game").first()).toEqual({ n: 1 });
		expect(igdb.aufrufe.filter((x) => x.url.includes("api.igdb.com"))).toHaveLength(0);
	});

	it("je Release genau eine Disc: auch ueber ein IGDB-Ziel 409, nichts geschrieben", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await env.DB.batch([
			env.DB.prepare("UPDATE game SET igdb_id = 8803 WHERE id = 2"),
			env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (2, ?)").bind(EAN2),
		]);
		const vorher = await zustand();
		const a = await mitIgdb([[DRITTER, VIERTER]]).zuordnen(EAN, { ziele: [{ releaseId: 1 }, { igdbId: 8803, plattform: "PS3" }, { igdbId: 8804, plattform: "PS3" }] });
		expect(a.status).toBe(409);
		expect(await a.json()).toMatchObject({ releaseId: 2, belegt: [2] });
		expect(await zustand()).toEqual(vorher);
	});

	it("nur PS3, PS4, PS5 und Vita: ein IGDB-Eintrag ohne eigene Plattform ist kein Ziel", async () => {
		await release(1, "PS3");
		const vorher = await zustand();
		const nurPc = spielRoh({ id: 8805, name: "Fabelreich PC", platforms: [6] });
		const a = await mitIgdb([[nurPc]]).zuordnen(EAN, { ziele: [{ releaseId: 1 }, { igdbId: 8805, plattform: "PS3" }] });
		expect(a.status).toBe(404);
		expect((await mitIgdb([[DRITTER]]).zuordnen(EAN, { ziele: [{ igdbId: 8803, plattform: "PC" }] })).status).toBe(400);
		expect((await mitIgdb([[DRITTER]]).zuordnen(EAN, { ziele: [{ igdbId: 8803 }] })).status).toBe(400);
		expect((await mitIgdb([[DRITTER]]).zuordnen(EAN, { ziele: [{ igdbId: 8803, spielId: 1, plattform: "PS3" }] })).status).toBe(400);
		expect((await mitIgdb([[DRITTER]]).zuordnen(EAN, { ziele: [{ igdbId: 8803, plattform: "PS3" }, { igdbId: 8803, plattform: "PS3" }] })).status).toBe(400);
		expect(await zustand()).toEqual(vorher);
	});

	it("ohne IGDB-Zugang 503, ein Ziel ohne IGDB geht weiter", async () => {
		await release(1, "PS3");
		const vorher = await zustand();
		const { zuordnen } = mitIgdb([[]], env.DB, null);
		expect((await zuordnen(EAN, { ziele: [{ releaseId: 1 }, { igdbId: 8803, plattform: "PS3" }] })).status).toBe(503);
		expect(await zustand()).toEqual(vorher);
		expect((await zuordnen(EAN, { ziele: [{ releaseId: 1 }] })).status).toBe(201);
	});

	it("braeuchte der Zug mehr als 50 Anweisungen, schreibt er nichts", async () => {
		await release(1, "PS3");
		const vorher = await zustand();
		const fuenf = [8811, 8812, 8813, 8814, 8815].map((id) => spielRoh({ id, name: `Teil ${id}`, platforms: [9] }));
		const a = await mitIgdb([fuenf]).zuordnen(EAN, { ziele: [{ releaseId: 1 }, ...fuenf.map((f) => ({ igdbId: f.id, plattform: "PS3" }))] });
		expect(a.status).toBe(400);
		expect(((await a.json()) as any).fehler).toMatch(/zwei Zügen/);
		expect(await zustand()).toEqual(vorher);
	});

	describe("anhaengen: weitere Spiele an einen bekannten Code", () => {
		async function erfasst() {
			await release(1, "PS3");
			await release(2, "PS3");
			expect((await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: 1 })).status).toBe(201);
		}

		it("haengt ein Spiel an, das Mapping und das erste Spiel bleiben unberuehrt", async () => {
			await erfasst();
			const vorher = await zustand();
			const a = await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 2 }], anhaengen: true });
			expect(a.status).toBe(201);
			expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);
			expect(await env.DB.prepare("SELECT release_id FROM physical_copy WHERE ean = ? ORDER BY release_id").bind(EAN).all().then((r) => r.results)).toEqual([
				{ release_id: 1 },
				{ release_id: 2 },
			]);
			// Rueckgaengig nimmt nur das Angehaengte zurueck.
			await zurueck(EAN, await a.json(), { releaseId: 1, mitDisc: true }, true);
			expect(await zustand()).toEqual(vorher);
		});

		it("haengt ein neues Spiel aus IGDB an und nimmt es vollstaendig zurueck", async () => {
			await erfasst();
			const vorher = await zustand();
			const a = await mitIgdb([[DRITTER]]).zuordnen(EAN, { ziele: [{ igdbId: 8803, plattform: "PS3" }], anhaengen: true });
			expect(a.status).toBe(201);
			expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);
			await zurueck(EAN, await a.json(), { releaseId: 1, mitDisc: true }, true);
			expect(await zustand()).toEqual(vorher);
		});

		it("ohne Mapping setzt anhaengen es wie sonst auf das erste Ziel", async () => {
			await release(1, "PS3");
			expect((await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }], anhaengen: true })).status).toBe(201);
			expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);
		});

		it("ein 409 beim Anhaengen verschiebt das Mapping nicht - ohne anhaengen wie bisher", async () => {
			await erfasst();
			await env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (2, ?)").bind(EAN2).run();
			expect((await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 2 }], anhaengen: true })).status).toBe(409);
			expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);
			expect((await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 2 }] })).status).toBe(409);
			expect(await mappings()).toEqual([{ ean: EAN, release_id: 2, source: "manuell" }]);
		});

		it("fehlender Schluessel heisst nicht anhaengen, ein Nicht-Boolean ist 400", async () => {
			await erfasst();
			expect((await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 2 }], anhaengen: "ja" })).status).toBe(400);
			expect((await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 2 }], anhaengen: null })).status).toBe(400);
			expect((await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 2 }] })).status).toBe(201);
			expect(await mappings()).toEqual([{ ean: EAN, release_id: 2, source: "manuell" }]);
		});
	});
});

/**
 * Code an eine Disc ohne Code (Nachtrag f2a, Entscheidung des Nutzers vom
 * 11.12.2026): Steht am Ziel schon eine Disc, die keinen Code traegt, bekommt
 * sie den gescannten - keine zweite Disc, kein 409. Eine Disc mit Code bleibt
 * ein 409 wie bisher.
 */
describe("POST /api/scan/:ean/assign an eine Disc ohne Code (Nachtrag f2a)", () => {
	const ANDERER = "4000000000006";
	const discs = () => env.DB.prepare("SELECT id, release_id, ean FROM physical_copy ORDER BY id").all().then((x) => x.results);
	const discOhneCode = (r: number) => env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?) RETURNING id").bind(r).first<{ id: number }>();
	const eintrag = (kind: string, ziel: { release?: number; game?: number }) =>
		env.DB.prepare("INSERT INTO plan_entry (kind, release_id, game_id, origin, status) VALUES (?, ?, ?, 'manuell', 'offen') RETURNING id")
			.bind(kind, ziel.release ?? null, ziel.game ?? null)
			.first<{ id: number }>();
	/** Jede Tabelle, die der Zug beruehrt, ausser dem Protokoll. */
	const zustand = async () => {
		const alle = (sql: string) => env.DB.prepare(sql).all().then((r) => r.results);
		return {
			release: await alle("SELECT id, game_id, platform, physical_release_status, physical_source FROM release ORDER BY id"),
			physical_copy: await alle("SELECT id, release_id, ean FROM physical_copy ORDER BY id"),
			ean_mapping: await alle("SELECT ean, release_id, source FROM ean_mapping ORDER BY ean"),
			plan_entry: await alle("SELECT id, kind, release_id, status FROM plan_entry ORDER BY id"),
		};
	};
	async function zurueck(ean: string, antwort: any, vorherMapping: { releaseId: number; mitDisc: boolean } | null) {
		for (const schritt of scanZurueck(erfassungAus(ean, antwort.discs, null, vorherMapping))) {
			const r = await SELF.fetch(`${B}${schritt.pfad}`, {
				method: schritt.methode,
				headers: { "content-type": "application/json" },
				body: schritt.koerper ? JSON.stringify(schritt.koerper) : undefined,
			});
			expect([200, 201], `${schritt.methode} ${schritt.pfad}`).toContain(r.status);
		}
	}

	it("haengt den Code an die Disc - keine zweite Disc, Mapping, Ereignis, keine Absicht erledigt, Disc-Fassung unberuehrt", async () => {
		const r = await release(1, "PS4");
		const d = await discOhneCode(r);
		// Die Fassung bewusst 'unbekannt': Der Schritt fasst sie nicht an.
		await env.DB.prepare("UPDATE release SET physical_release_status = 'unbekannt' WHERE id = ?").bind(r).run();
		const wunsch = await eintrag("wunsch", { game: 1 });
		const kauf = await eintrag("kauf", { release: r });

		const a = await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: r });
		expect(a.status).toBe(201);
		const antwort = (await a.json()) as any;
		expect(antwort).toMatchObject({ id: d!.id, releaseId: r, physischStatusGesetzt: false, absichtenErledigt: [] });
		expect(antwort.discs).toEqual([
			expect.objectContaining({ id: d!.id, releaseId: r, codeNachgetragen: true, releaseNeu: false, spielNeu: false, absichtenErledigt: [] }),
		]);

		expect(await discs()).toEqual([{ id: d!.id, release_id: r, ean: EAN }]);
		expect(await mappings()).toEqual([{ ean: EAN, release_id: r, source: "manuell" }]);
		expect(await env.DB.prepare("SELECT physical_release_status FROM release WHERE id = ?").bind(r).first()).toEqual({ physical_release_status: "unbekannt" });
		expect(await env.DB.prepare("SELECT id, status FROM plan_entry ORDER BY id").all().then((x) => x.results)).toEqual([
			{ id: wunsch!.id, status: "offen" },
			{ id: kauf!.id, status: "offen" },
		]);
		const ereignisse = await env.DB.prepare("SELECT source, release_id, kind, field, old_value, new_value, detail FROM game_event").all().then((x) => x.results);
		expect(ereignisse).toEqual([
			{ source: "nutzer", release_id: r, kind: "exemplar_geaendert", field: "ean", old_value: null, new_value: EAN, detail: "scan" },
		]);
		const texte = ((await hole("/api/games/1/events")).ereignisse as Array<{ text: string }>).map((e) => e.text);
		expect(texte).toContain(`Disc – EAN: ohne Code → ${EAN} (per Barcode)`);
	});

	it("eine Disc mit Code bleibt ein 409 - auch wenn daneben eine ohne Code steht", async () => {
		const r = await release(1);
		await env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (?, ?)").bind(r, ANDERER).run();
		expect((await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: r })).status).toBe(409);
		await discOhneCode(r);
		const vorher = await discs();
		expect((await sende("POST", `/api/scan/${EAN2}/assign`, { releaseId: r })).status).toBe(409);
		expect(await discs()).toEqual(vorher);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game_event").first()).toEqual({ n: 0 });
	});

	it("auch ueber spielId + plattform: das vorhandene Release mit Disc ohne Code bekommt den Code", async () => {
		await release(1, "PS3");
		const d = await discOhneCode(1);
		const a = await sende("POST", `/api/scan/${EAN}/assign`, { spielId: 1, plattform: "PS3" });
		expect(a.status).toBe(201);
		expect(((await a.json()) as any).discs[0]).toMatchObject({ id: d!.id, codeNachgetragen: true });
		expect(await discs()).toEqual([{ id: d!.id, release_id: 1, ean: EAN }]);
	});

	it("Huelle: neue Disc und Code an der Disc ohne Code in EINEM Schreib-Batch; Absichten nur fuer die neue", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await release(3, "PS4"); // ohne PS3-Release
		const d = await discOhneCode(1);
		const kauf1 = await eintrag("kauf", { release: 1 });
		const wunsch2 = await eintrag("wunsch", { game: 2 });
		const { db, batches } = batchProtokoll(env.DB);
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([[]], { zugang: null }).client,
		);
		const a = await app.request(
			`/api/scan/${EAN}/assign`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ziele: [{ releaseId: 1 }, { releaseId: 2 }, { spielId: 3, plattform: "PS3" }] }),
			},
			{ ...env, DB: db },
		);
		expect(a.status).toBe(201);
		const antwort = (await a.json()) as any;
		expect(antwort.discs.map((x: any) => [x.releaseId === 1 ? "r1" : x.releaseId === 2 ? "r2" : "neu", x.codeNachgetragen, x.releaseNeu, x.absichtenErledigt.map((e: any) => e.id)])).toEqual([
			["r1", true, false, []],
			["r2", false, false, [wunsch2!.id]],
			["neu", false, true, []],
		]);
		expect(antwort.discs[0].id).toBe(d!.id);

		const alle = (await discs()) as Array<{ id: number; release_id: number; ean: string }>;
		expect(alle).toHaveLength(3);
		expect(alle.every((x) => x.ean === EAN)).toBe(true);
		expect(alle.filter((x) => x.release_id === 1)).toEqual([{ id: d!.id, release_id: 1, ean: EAN }]);
		expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);
		expect(await env.DB.prepare("SELECT status FROM plan_entry WHERE id = ?").bind(kauf1!.id).first()).toEqual({ status: "offen" });
		expect(await env.DB.prepare("SELECT status FROM plan_entry WHERE id = ?").bind(wunsch2!.id).first()).toEqual({ status: "erledigt" });

		const schreibend = batches.filter((b) => b.some((sql) => /^(INSERT|UPDATE|DELETE)/.test(sql)));
		expect(schreibend).toHaveLength(1);
		const b = schreibend[0];
		expect(b.filter((sql) => sql.startsWith("INSERT INTO physical_copy"))).toHaveLength(2);
		expect(b.filter((sql) => sql.startsWith("UPDATE physical_copy SET ean"))).toHaveLength(1);
		// Das Ereignis des Codes steht VOR seinem UPDATE (dieselbe Bedingung, alter Wert noch da).
		const ereignis = b.findIndex((sql) => sql.includes("'exemplar_geaendert', 'ean'"));
		expect(ereignis).toBeGreaterThanOrEqual(0);
		expect(ereignis).toBeLessThan(b.findIndex((sql) => sql.startsWith("UPDATE physical_copy SET ean")));
		expect(einzelnGeschrieben(db)).toEqual([]);
	});

	it("Huelle mit einem Ziel, dessen Disc einen Code traegt: 409, nichts geschrieben - auch kein Code an der Disc ohne Code", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await discOhneCode(1);
		await env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (2, ?)").bind(ANDERER).run();
		const vorher = await zustand();
		const a = await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }, { releaseId: 2 }] });
		expect(a.status).toBe(409);
		expect(await a.json()).toMatchObject({ releaseId: 2, belegt: [2] });
		expect(await zustand()).toEqual(vorher);
		expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM game_event").first()).toEqual({ n: 0 });
	});

	it("Rueckgaengig stellt den Stand vorher her: Code leer, Disc bleibt, neue Disc weg, Mapping zurueck", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		await release(3, "PS4");
		await discOhneCode(1);
		await eintrag("wunsch", { game: 2 });
		// Der Code zeigte vorher auf ein anderes Release mit Disc ohne Code -
		// Rueckgaengig darf dort keinen Code anhaengen (PUT statt Zuordnen).
		await discOhneCode(3);
		await env.DB.prepare("INSERT INTO ean_mapping (ean, release_id) VALUES (?, 3)").bind(EAN).run();
		const vorher = await zustand();

		const a = await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 1 }, { releaseId: 2 }] });
		expect(a.status).toBe(201);
		expect(await zustand()).not.toEqual(vorher);
		await zurueck(EAN, await a.json(), { releaseId: 3, mitDisc: true });
		expect(await zustand()).toEqual(vorher);
		// Die Disc ist dieselbe Zeile wie vorher, nicht geloescht und neu angelegt.
		const texte = ((await hole("/api/games/1/events")).ereignisse as Array<{ text: string }>).map((e) => e.text);
		expect(texte).toContain(`Disc – EAN: ${EAN} → ohne Code`);
		expect(texte.some((t) => t.startsWith("Disc entfernt"))).toBe(false);
	});

	it("anhaengen: der Code kommt an die Disc ohne Code, das Mapping bleibt", async () => {
		await release(1, "PS3");
		await release(2, "PS3");
		expect((await sende("POST", `/api/scan/${EAN}/assign`, { releaseId: 1 })).status).toBe(201);
		const d = await discOhneCode(2);
		const a = await sende("POST", `/api/scan/${EAN}/assign`, { ziele: [{ releaseId: 2 }], anhaengen: true });
		expect(a.status).toBe(201);
		expect(await mappings()).toEqual([{ ean: EAN, release_id: 1, source: "manuell" }]);
		expect(await env.DB.prepare("SELECT ean FROM physical_copy WHERE id = ?").bind(d!.id).first()).toEqual({ ean: EAN });
	});
});

describe("PUT /api/scan/:ean - nur das Mapping (Nachtrag f2a)", () => {
	const setze = (ean: string, koerper: unknown) =>
		SELF.fetch(`${B}/api/scan/${ean}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) });

	it("setzt oder ueberschreibt das Mapping und legt keine Disc an", async () => {
		await release(1);
		await release(2);
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (2)").run();
		expect((await setze(EAN, { releaseId: 1 })).status).toBe(200);
		expect((await setze(EAN, { releaseId: 2 })).status).toBe(200);
		expect(await mappings()).toEqual([{ ean: EAN, release_id: 2, source: "manuell" }]);
		// Die Disc ohne Code bekommt dabei keinen.
		expect(await env.DB.prepare("SELECT release_id, ean FROM physical_copy ORDER BY id").all().then((x) => x.results)).toEqual([{ release_id: 2, ean: null }]);
	});

	it("prueft EAN, Koerper und Release", async () => {
		await release(1);
		expect((await setze("12", { releaseId: 1 })).status).toBe(400);
		expect((await setze(EAN, {})).status).toBe(400);
		expect((await setze(EAN, { releaseId: "x" })).status).toBe(400);
		expect((await setze(EAN, { releaseId: 99 })).status).toBe(404);
		expect(await mappings()).toEqual([]);
	});
});

/** Zeichnet je Batch die SQL seiner Anweisungen auf - und was einzeln geschrieben wurde. */
function batchProtokoll(echt: D1Database): { db: D1Database; batches: string[][] } {
	const batches: string[][] = [];
	const sqlVon = new WeakMap<object, string>();
	const einzeln: string[] = [];
	const huelle = (st: D1PreparedStatement, sql: string): D1PreparedStatement => {
		const p = new Proxy(st, {
			get(ziel, name) {
				if (name === "bind") return (...w: unknown[]) => huelle(ziel.bind(...w), sql);
				if ((name === "run" || name === "all" || name === "first") && /^\s*(INSERT|UPDATE|DELETE)/.test(sql)) einzeln.push(sql);
				const wert = Reflect.get(ziel, name, ziel);
				return typeof wert === "function" ? wert.bind(ziel) : wert;
			},
		});
		sqlVon.set(p, sql);
		echteAnweisung.set(p, st);
		return p;
	};
	const echteAnweisung = new WeakMap<object, D1PreparedStatement>();
	const db = new Proxy(echt, {
		get(ziel, name) {
			if (name === "prepare") return (sql: string) => huelle(ziel.prepare(sql), sql.trim());
			if (name === "batch") {
				return (anweisungen: D1PreparedStatement[]) => {
					batches.push(anweisungen.map((a) => sqlVon.get(a) ?? "?"));
					return ziel.batch(anweisungen.map((a) => echteAnweisung.get(a) ?? a));
				};
			}
			const wert = Reflect.get(ziel, name, ziel);
			return typeof wert === "function" ? wert.bind(ziel) : wert;
		},
	});
	einzelnProtokolle.set(db, einzeln);
	return { db, batches };
}
const einzelnProtokolle = new WeakMap<object, string[]>();
const einzelnGeschrieben = (db: D1Database) => einzelnProtokolle.get(db) ?? [];
