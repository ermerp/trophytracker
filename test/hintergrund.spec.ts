import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import { IGDB_FELDER_BILDER, bilderAus, istBildId, waehleHintergrund, type HintergrundBild, type IgdbBilderRoh } from "../src/domain/hintergrund";
import { IGDB_FELDER, type IgdbMetadaten } from "../src/domain/igdb";
import { erstelleIgdbClient } from "../src/igdb/client";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { TWITCH_TOKEN, ZUGANG, fakeIgdb } from "./igdb-fake";
import { fakeFetch, jsonAntwort } from "./psn-fake";

/**
 * Hintergrundbild im Spieldetail (Nachtrag f2l, 7.6): Auswahl, Routen und
 * Repository gegen die lokale D1. Alle Bilder sind erfunden.
 */

const artwork = (bild: string, breite: number | null, hoehe: number | null): HintergrundBild => ({ bild, art: "artwork", breite, hoehe });
const screenshot = (bild: string): HintergrundBild => ({ bild, art: "screenshot", breite: 1920, hoehe: 1080 });

describe("waehleHintergrund", () => {
	it("nimmt das Artwork, das 16:9 am naechsten kommt - nicht das erste", () => {
		expect(waehleHintergrund([artwork("breit", 3000, 1000), artwork("passt", 1920, 1080), artwork("schmal", 1400, 1000)])).toBe("passt");
	});
	it("nimmt bei gleichem Abstand das erste", () => {
		expect(waehleHintergrund([artwork("a", 1920, 1080), artwork("b", 3840, 2160)])).toBe("a");
	});
	it("verlangt 1280 px Breite", () => {
		expect(waehleHintergrund([artwork("a", 1280, 720)])).toBe("a");
		expect(waehleHintergrund([artwork("a", 1279, 720)])).toBeNull();
	});
	it("verlangt ein Seitenverhaeltnis ab 1,3", () => {
		expect(waehleHintergrund([artwork("a", 1300, 1000)])).toBe("a");
		expect(waehleHintergrund([artwork("a", 1299, 1000)])).toBeNull();
		expect(waehleHintergrund([artwork("hochkant", 1500, 2000)])).toBeNull();
	});
	it("faellt auf den ersten Screenshot zurueck, sonst auf nichts", () => {
		expect(waehleHintergrund([artwork("klein", 800, 450), screenshot("s1"), screenshot("s2")])).toBe("s1");
		expect(waehleHintergrund([artwork("ohnemass", null, null), screenshot("s1")])).toBe("s1");
		expect(waehleHintergrund([])).toBeNull();
	});
	it("zieht ein passendes Artwork jedem Screenshot vor", () => {
		expect(waehleHintergrund([screenshot("s1"), artwork("a", 1300, 1000)])).toBe("a");
	});
});

describe("bilderAus und istBildId", () => {
	it("stellt Artworks voran und laesst Bilder ohne brauchbare Id weg", () => {
		const roh = {
			id: 1,
			screenshots: [{ image_id: "sc1", width: 1920, height: 1080 }],
			artworks: [{ image_id: "../boese" }, { id: 5 }, { image_id: "ar1", width: 0, height: 900 }],
		} as IgdbBilderRoh;
		expect(bilderAus(roh)).toEqual([artwork("ar1", null, 900), screenshot("sc1")]);
		expect(bilderAus(null)).toEqual([]);
		expect(bilderAus({ id: 1 })).toEqual([]);
	});
	it("erlaubt nur a-z, 0-9 und Unterstrich", () => {
		expect(istBildId("ar_12ab")).toBe(true);
		for (const w of ["", "AR1", "a/b", "a.jpg", "a b", "a\n", "x".repeat(65), null, undefined, 5]) expect(istBildId(w), String(w)).toBe(false);
	});
});

const BILDER: IgdbBilderRoh = {
	id: 1001,
	artworks: [
		{ image_id: "ar_hoch", width: 1500, height: 2000 },
		{ image_id: "ar_gut", width: 1920, height: 1080 },
	],
	screenshots: [{ image_id: "sc_eins", width: 1280, height: 720 }],
};

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const igdbMit = (...antworten: Array<IgdbBilderRoh[] | Response>) => fakeIgdb(antworten as Parameters<typeof fakeIgdb>[0]);
const ohneZugang = () => fakeIgdb([[]], { zugang: null });
const anfragen = (f: ReturnType<typeof fakeIgdb>) => f.aufrufe.filter((a) => a.url.includes("api.igdb.com"));

async function ruf(client: ReturnType<typeof fakeIgdb>["client"], pfad: string, method = "GET", koerper?: unknown) {
	const antwort = await createApp(() => erstellePsnClient(fakeFetch([]).fetch), () => client).request(
		pfad,
		{
			method,
			...(koerper === undefined
				? {}
				: { headers: { "content-type": "application/json" }, body: typeof koerper === "string" ? koerper : JSON.stringify(koerper) }),
		},
		env,
	);
	return { status: antwort.status, daten: (await antwort.json()) as any };
}

type Stand = { igdb: number | null; bild: string | null; wahl: string; gesucht: string | null };
const stand = (id = 1) =>
	env.DB.prepare(
		"SELECT igdb_id AS igdb, hintergrund_bild AS bild, hintergrund_wahl AS wahl, hintergrund_gesucht_am AS gesucht FROM game WHERE id = ?",
	)
		.bind(id)
		.first<Stand>();
const setze = (s: Stand) =>
	env.DB.prepare("UPDATE game SET igdb_id = ?, hintergrund_bild = ?, hintergrund_wahl = ?, hintergrund_gesucht_am = ? WHERE id = 1")
		.bind(s.igdb, s.bild, s.wahl, s.gesucht)
		.run();
const ereignisse = async () =>
	(
		await env.DB.prepare(
			"SELECT source, game_id, label, old_value, new_value, detail FROM game_event WHERE kind = 'hintergrund_geaendert' ORDER BY id",
		).all()
	).results;

const AM = "2026-12-01 10:00:00";
const AUTOMATISCH: Stand = { igdb: 1001, bild: "ar_alt", wahl: "automatisch", gesucht: AM };
const NUTZER: Stand = { igdb: 1001, bild: "ar_nutzer", wahl: "nutzer", gesucht: AM };
const KEINES: Stand = { igdb: 1001, bild: null, wahl: "keines", gesucht: AM };

beforeEach(async () => {
	await env.DB.batch([
		env.DB.prepare("DELETE FROM game_event"),
		env.DB.prepare("DELETE FROM release"),
		env.DB.prepare("DELETE FROM game"),
		env.DB.prepare("INSERT INTO game (id, title, sort_title, igdb_id) VALUES (1, 'Erfundenes Spiel', 'erfundenes spiel', 1001)"),
		env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (2, 'Ohne IGDB', 'ohne igdb')"),
	]);
});

describe("GET /api/games/:id", () => {
	it("traegt den Stand, fragt IGDB nicht und schreibt nicht", async () => {
		const f = igdbMit([BILDER]);
		const { daten } = await ruf(f.client, "/api/games/1");
		expect(daten.hintergrund).toEqual({ bild: null, wahl: "automatisch", gesuchtAm: null });
		expect(f.aufrufe).toEqual([]);
		expect(await stand()).toEqual({ igdb: 1001, bild: null, wahl: "automatisch", gesucht: null });
		await setze(NUTZER);
		expect((await ruf(f.client, "/api/games/1")).daten.hintergrund).toEqual({ bild: "ar_nutzer", wahl: "nutzer", gesuchtAm: AM });
	});
});

describe("POST /api/games/:id/hintergrund/suchen", () => {
	const suchen = (client: ReturnType<typeof fakeIgdb>["client"], id: number | string = 1) => ruf(client, `/api/games/${id}/hintergrund/suchen`, "POST");

	it("sucht einmal, speichert das Bild und fragt danach nicht wieder", async () => {
		const f = igdbMit([BILDER]);
		const { status, daten } = await suchen(f.client);
		expect(status).toBe(200);
		expect(daten).toEqual({ hintergrund: { bild: "ar_gut", wahl: "automatisch", gesuchtAm: expect.any(String) } });
		expect(await stand()).toMatchObject({ bild: "ar_gut", gesucht: daten.hintergrund.gesuchtAm });
		expect(await suchen(f.client)).toEqual({ status: 200, daten });
		expect(anfragen(f)).toHaveLength(1);
		expect(await ereignisse()).toEqual([]);
	});

	it("stempelt auch die Suche ohne Treffer - leeres Spiel und unbekannter Eintrag", async () => {
		for (const antwort of [[{ id: 1001 }], []]) {
			await setze({ igdb: 1001, bild: null, wahl: "automatisch", gesucht: null });
			const { status, daten } = await suchen(igdbMit(antwort).client);
			expect(status).toBe(200);
			expect(daten.hintergrund).toEqual({ bild: null, wahl: "automatisch", gesuchtAm: expect.any(String) });
		}
	});

	it("laesst gesuchte, gewaehlte und abgeschaltete Bilder stehen, auch ohne IGDB-Zugang", async () => {
		for (const s of [AUTOMATISCH, { ...NUTZER, gesucht: null }, { ...KEINES, gesucht: null }]) {
			await setze(s);
			const f = ohneZugang();
			expect(await suchen(f.client)).toEqual({ status: 200, daten: { hintergrund: { bild: s.bild, wahl: s.wahl, gesuchtAm: s.gesucht } } });
			expect(f.aufrufe).toEqual([]);
			expect(await stand()).toEqual(s);
		}
	});

	it("fragt ohne Verknuepfung nicht", async () => {
		const f = igdbMit([BILDER]);
		expect((await suchen(f.client, 2)).daten).toEqual({ hintergrund: { bild: null, wahl: "automatisch", gesuchtAm: null } });
		expect(f.aufrufe).toEqual([]);
	});

	it("antwortet 503 und schreibt nichts, wenn IGDB ausfaellt, drosselt oder fehlt", async () => {
		const netzWeg = erstelleIgdbClient(
			ZUGANG,
			fakeFetch([
				[/id\.twitch\.tv/, () => jsonAntwort(TWITCH_TOKEN)],
				[
					/api\.igdb\.com/,
					() => {
						throw new TypeError("Netz weg");
					},
				],
			]).fetch,
			async () => {},
		);
		const clients = [
			igdbMit(new Response("", { status: 500 })).client,
			igdbMit(new Response("", { status: 429 })).client,
			ohneZugang().client,
			netzWeg,
		];
		for (const client of clients) {
			const { status, daten } = await suchen(client);
			expect(status).toBe(503);
			expect(daten).toEqual({ fehler: expect.any(String) });
			expect(await stand()).toEqual({ igdb: 1001, bild: null, wahl: "automatisch", gesucht: null });
		}
	});

	/** Ein Client, der waehrend der Anfrage etwas geschehen laesst. */
	const waehrenddessen = (tu: () => Promise<unknown>) => {
		const { client } = igdbMit([BILDER]);
		return {
			...client,
			bilder: async (id: number) => {
				const antwort = await client.bilder(id);
				await tu();
				return antwort;
			},
		};
	};

	it("ueberschreibt keine Wahl, die waehrend der Suche getroffen wurde", async () => {
		for (const s of [{ ...NUTZER, gesucht: null }, { ...KEINES, gesucht: null }]) {
			await setze({ igdb: 1001, bild: null, wahl: "automatisch", gesucht: null });
			const { status, daten } = await suchen(waehrenddessen(() => setze(s)));
			expect(status).toBe(200);
			expect(daten.hintergrund).toEqual({ bild: s.bild, wahl: s.wahl, gesuchtAm: null });
			expect(await stand()).toEqual(s);
		}
	});

	it("schreibt kein Bild des alten Eintrags, wenn waehrend der Suche neu zugeordnet wurde", async () => {
		const neu: Stand = { igdb: 2002, bild: null, wahl: "automatisch", gesucht: null };
		const { daten } = await suchen(waehrenddessen(() => setze(neu)));
		expect(daten.hintergrund).toEqual({ bild: null, wahl: "automatisch", gesuchtAm: null });
		expect(await stand()).toEqual(neu);
	});

	it("meldet unbekannte Spiele und ungueltige Ids", async () => {
		const { client } = igdbMit([BILDER]);
		expect((await suchen(client, 99)).status).toBe(404);
		expect((await suchen(client, "x")).status).toBe(400);
	});
});

describe("GET /api/games/:id/hintergrund/bilder", () => {
	const PFAD = "/api/games/1/hintergrund/bilder";

	it("liefert Artworks vor Screenshots in einer Anfrage und schreibt nicht", async () => {
		const ohneMass = { image_id: "sc_ohnemass" };
		const f = igdbMit([{ ...BILDER, screenshots: [...BILDER.screenshots!, ohneMass] }]);
		expect(await ruf(f.client, PFAD)).toEqual({
			status: 200,
			daten: {
				bilder: [
					{ bild: "ar_hoch", art: "artwork", breite: 1500, hoehe: 2000 },
					{ bild: "ar_gut", art: "artwork", breite: 1920, hoehe: 1080 },
					{ bild: "sc_eins", art: "screenshot", breite: 1280, hoehe: 720 },
				],
			},
		});
		expect(anfragen(f)).toHaveLength(1);
		expect(await stand()).toEqual({ igdb: 1001, bild: null, wahl: "automatisch", gesucht: null });
	});

	it("ist ohne Verknuepfung leer, sonst 503, 404 und 400", async () => {
		const ohne = ohneZugang();
		expect(await ruf(ohne.client, "/api/games/2/hintergrund/bilder")).toEqual({ status: 200, daten: { bilder: [] } });
		expect((await ruf(ohne.client, PFAD)).status).toBe(503);
		expect((await ruf(igdbMit(new Response("", { status: 429 })).client, PFAD)).status).toBe(503);
		expect((await ruf(igdbMit(new Response("", { status: 500 })).client, PFAD)).status).toBe(503);
		expect((await ruf(ohne.client, "/api/games/99/hintergrund/bilder")).status).toBe(404);
		expect((await ruf(ohne.client, "/api/games/x/hintergrund/bilder")).status).toBe(400);
	});
});

describe("PUT /api/games/:id/hintergrund", () => {
	const waehle = (koerper: unknown, id: number | string = 1) => ruf(ohneZugang().client, `/api/games/${id}/hintergrund`, "PUT", koerper);

	it("speichert ein eigenes Bild, schaltet ab und kehrt zur Automatik zurueck - je ein Ereignis", async () => {
		await setze(AUTOMATISCH);
		const auto = { bild: "ar_alt", wahl: "automatisch", gesuchtAm: AM };
		const eigenes = { bild: "sc_eins", wahl: "nutzer", gesuchtAm: AM };
		const aus = { bild: null, wahl: "keines", gesuchtAm: AM };
		const leer = { bild: null, wahl: "automatisch", gesuchtAm: null };
		expect(await waehle({ wahl: "nutzer", bild: "sc_eins" })).toEqual({ status: 200, daten: { hintergrund: eigenes, vorher: auto } });
		expect((await waehle({ wahl: "keines" })).daten).toEqual({ hintergrund: aus, vorher: eigenes });
		expect((await waehle({ wahl: "automatisch" })).daten).toEqual({ hintergrund: leer, vorher: aus });
		expect(await stand()).toEqual({ igdb: 1001, bild: null, wahl: "automatisch", gesucht: null });
		const e = { source: "nutzer", game_id: 1, label: "Erfundenes Spiel" };
		expect(await ereignisse()).toEqual([
			{ ...e, old_value: "automatisch", new_value: "nutzer", detail: "sc_eins" },
			{ ...e, old_value: "nutzer", new_value: "keines", detail: null },
			{ ...e, old_value: "keines", new_value: "automatisch", detail: null },
		]);
	});

	it("protokolliert einen unveraenderten Stand nicht, ein anderes eigenes Bild schon", async () => {
		await setze(NUTZER);
		await waehle({ wahl: "nutzer", bild: "ar_nutzer" });
		expect(await ereignisse()).toEqual([]);
		await waehle({ wahl: "nutzer", bild: "ar_anderes" });
		expect(await ereignisse()).toHaveLength(1);
		await setze(KEINES);
		await waehle({ wahl: "keines" });
		expect(await ereignisse()).toHaveLength(1);
	});

	it("leert bei erneutem automatisch Bild und Suchzeitpunkt, ohne Ereignis", async () => {
		await setze(AUTOMATISCH);
		expect((await waehle({ wahl: "automatisch" })).daten.hintergrund).toEqual({ bild: null, wahl: "automatisch", gesuchtAm: null });
		expect(await ereignisse()).toEqual([]);
	});

	it("stellt mit `vorher` den Stand feldgleich her, ohne IGDB zu fragen", async () => {
		const nieGesucht: Stand = { igdb: 1001, bild: null, wahl: "automatisch", gesucht: null };
		const ohneTreffer: Stand = { ...AUTOMATISCH, bild: null };
		const keinesUngesucht: Stand = { ...KEINES, gesucht: null };
		for (const start of [AUTOMATISCH, ohneTreffer, nieGesucht, NUTZER, KEINES, keinesUngesucht]) {
			for (const schritt of [{ wahl: "keines" }, { wahl: "nutzer", bild: "sc_eins" }, { wahl: "automatisch" }]) {
				await setze(start);
				const f = igdbMit([BILDER]);
				const { vorher } = (await ruf(f.client, "/api/games/1/hintergrund", "PUT", schritt)).daten;
				const zurueck = await ruf(f.client, "/api/games/1/hintergrund", "PUT", vorher);
				const fall = `${JSON.stringify(start)} ${schritt.wahl}`;
				expect(zurueck.status, fall).toBe(200);
				expect(zurueck.daten.hintergrund, fall).toEqual(vorher);
				expect(await stand(), fall).toEqual(start);
				expect(f.aufrufe, fall).toEqual([]);
			}
		}
	});

	it("leert bei automatisch beides, ob gesuchtAm fehlt oder null ist", async () => {
		for (const k of [{ wahl: "automatisch", bild: "ar_alt" }, { wahl: "automatisch", bild: "ar_alt", gesuchtAm: null }]) {
			await setze(AUTOMATISCH);
			expect((await waehle(k)).daten.hintergrund).toEqual({ bild: null, wahl: "automatisch", gesuchtAm: null });
		}
	});

	it("haelt bei nutzer und keines fehlendes gesuchtAm (bleibt) und null (leert) auseinander", async () => {
		const neu = "2026-12-05 08:30:00";
		for (const wahl of [{ wahl: "nutzer", bild: "sc_eins" }, { wahl: "keines" }]) {
			for (const [zusatz, erwartet] of [[{}, AM], [{ gesuchtAm: null }, null], [{ gesuchtAm: neu }, neu]] as const) {
				await setze(AUTOMATISCH);
				await waehle({ ...wahl, ...zusatz });
				expect((await stand())?.gesucht, JSON.stringify({ ...wahl, ...zusatz })).toBe(erwartet);
			}
		}
	});

	it("weist Ungueltiges ab und schreibt nichts", async () => {
		await setze(AUTOMATISCH);
		for (const k of [
			"{kaputt",
			"null",
			{},
			{ wahl: null },
			{ wahl: "selbst" },
			{ wahl: "nutzer" },
			{ wahl: "nutzer", bild: null },
			{ wahl: "nutzer", bild: "https://x.invalid/a.jpg" },
			{ wahl: "keines", bild: 5 },
			{ wahl: "automatisch", bild: "../x", gesuchtAm: AM },
			// Zeitpunkt ohne Schluessel `bild`: kein stilles "nichts gefunden".
			{ wahl: "automatisch", gesuchtAm: AM },
			{ wahl: "automatisch", bild: "ar_alt", gesuchtAm: "2026-12-01T10:00:00Z" },
			{ wahl: "automatisch", bild: "ar_alt", gesuchtAm: "2026-02-30 10:00:00" },
			{ wahl: "keines", gesuchtAm: "" },
			{ wahl: "nutzer", bild: "ar_alt", gesuchtAm: 5 },
		]) {
			expect((await waehle(k)).status, JSON.stringify(k)).toBe(400);
		}
		expect((await waehle({ wahl: "keines" }, "x")).status).toBe(400);
		expect((await waehle({ wahl: "keines" }, 99)).status).toBe(404);
		expect(await stand()).toEqual(AUTOMATISCH);
		expect(await ereignisse()).toEqual([]);
	});
});

describe("Andere IGDB-Zuordnung", () => {
	const meta = (igdbId: number): IgdbMetadaten => ({
		igdbId,
		name: "Erfundenes Spiel",
		igdbSlug: `slug-${igdbId}`,
		coverUrl: null,
		releaseDate: null,
		releaseStatus: "unbekannt",
		criticScore: null,
		criticScoreCount: null,
		userScore: null,
		userScoreCount: null,
	});
	const FAELLE: Array<[Stand, string]> = [
		[AUTOMATISCH, "automatisch"],
		[NUTZER, "automatisch"],
		[KEINES, "keines"],
	];

	it("setzt beim Verknuepfen mit einem anderen Eintrag zurueck; 'keines' bleibt", async () => {
		for (const [vorher, wahl] of FAELLE) {
			await setze(vorher);
			await repos().igdb.verknuepfen(1, meta(2002), "manuell");
			expect(await stand(), vorher.wahl).toEqual({ igdb: 2002, bild: null, wahl, gesucht: null });
		}
	});

	it("laesst beim erneuten Verknuepfen mit demselben Eintrag alles stehen", async () => {
		for (const [vorher] of FAELLE) {
			await setze(vorher);
			await repos().igdb.verknuepfen(1, meta(1001), "manuell");
			expect(await stand(), vorher.wahl).toEqual(vorher);
		}
	});

	it("setzt beim Loesen zurueck; 'keines' bleibt", async () => {
		for (const [vorher, wahl] of FAELLE) {
			await setze(vorher);
			expect(await repos().igdb.verknuepfungLoesen(1)).toBe(true);
			expect(await stand(), vorher.wahl).toEqual({ igdb: null, bild: null, wahl, gesucht: null });
		}
	});

	it("laesst das Auffrischen die Wahl nicht anfassen, mit und ohne Antwort von IGDB", async () => {
		for (const [vorher] of FAELLE) {
			await setze(vorher);
			expect(await repos().igdb.auffrischenAlle([{ gameId: 1, m: meta(1001) }], [])).toBe(1);
			await repos().igdb.auffrischenAlle([], [1]);
			expect(await stand(), vorher.wahl).toEqual(vorher);
		}
	});
});

describe("IGDB-Abfrage und Sicherung", () => {
	it("fragt nur das eine Spiel, mit Zeitgrenze, und laesst Suche und Auffrischen ohne Bilder", async () => {
		const f = igdbMit([BILDER]);
		await f.client.bilder(1001);
		const [anfrage] = anfragen(f);
		expect(anfrage.init?.body).toBe(`fields ${IGDB_FELDER_BILDER}; where id = 1001; limit 1;`);
		expect(anfrage.init?.signal).toBeInstanceOf(AbortSignal);
		expect(IGDB_FELDER).not.toMatch(/artworks|screenshots/);
	});

	it("nimmt die Wahl in den Vollexport mit", async () => {
		await setze(NUTZER);
		const { tabellen } = await repos().export.alleTabellen();
		expect(tabellen.game.find((g) => g.id === 1)).toMatchObject({
			hintergrund_bild: "ar_nutzer",
			hintergrund_wahl: "nutzer",
			hintergrund_gesucht_am: AM,
		});
	});
});
