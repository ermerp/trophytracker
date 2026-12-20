import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/index";
import { createRepositories } from "../src/db";
import { erstellePsnClient } from "../src/psn/client";
import { fakeFetch } from "./psn-fake";
import { automatik } from "../frontend/src/spieldetail/preisautomatik";
import { alarmPruefen, type AlarmKanal, type AlarmReihe } from "../src/domain/preisalarm";

/**
 * Der Preisverlauf, den das Diagramm liest (Stufe 20f, Abschnitt 6).
 *
 * Geprueft wird vor allem das, was man einer gruenen Oberflaeche nicht
 * ansieht: dass ein Eimer den LETZTEN Punkt liefert und nicht irgendeinen,
 * dass ein verworfenes Angebot in beiden Zweigen verschwindet, und dass die
 * Punkte ohne Kanal vom 02.10.2026 draussen bleiben.
 */

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const punkteVon = async (id: number) => (await repos().preise.verlauf(id, new Date())).punkte;

async function release(id: number, titel: string) {
	await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)").bind(id, titel, titel).run();
	await env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, 'PS4')").bind(id, id).run();
}

/** Ein Punkt, wie ihn `markt.ts` oder `store.ts` schreiben wuerde. */
async function punkt(
	releaseId: number,
	p: {
		channel?: string;
		kanal?: string | null;
		preis: number;
		am: string;
		quelle?: string;
		itemId?: string | null;
	},
) {
	await env.DB.prepare(
		"INSERT INTO price_snapshot (release_id, channel, kanal, source, price_cents, ebay_item_id, captured_at) " +
			"VALUES (?, ?, ?, ?, ?, ?, ?)",
	)
		.bind(releaseId, p.channel ?? "gebraucht", p.kanal ?? null, p.quelle ?? "ebay", p.preis, p.itemId ?? null, p.am)
		.run();
}

const verwerfen = async (releaseId: number, itemId: string, preis: number) =>
	await env.DB.prepare(
		"INSERT INTO market_offer_verworfen (release_id, ebay_item_id, titel, preis_cents, verworfen_am) " +
			"VALUES (?, ?, 'Nur Disc', ?, datetime('now'))",
	)
		.bind(releaseId, itemId, preis)
		.run();

/** Vor `tage` Tagen, als Text wie `datetime('now')` ihn schreibt. */
const vor = (tage: number, stunde = "08:00:00") =>
	new Date(Date.now() - tage * 86_400_000).toISOString().slice(0, 10) + " " + stunde;

describe("Preisverlauf lesen", () => {
	beforeEach(async () => {
		for (const t of ["price_snapshot", "market_offer_verworfen", "market_offer", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
		await release(1, "Tales of Arise");
	});

	it("liefert je Eimer den LETZTEN Punkt, nicht irgendeinen", async () => {
		// Drei Punkte an einem Tag: Die Treppe steht am Abend auf 9,83 EUR.
		// Das ist der Nachweis fuer die nackten Spalten neben MAX(captured_at)
		// - mit einem zweiten Aggregat waere die Garantie weg.
		await punkt(1, { kanal: "markt", preis: 700, am: vor(1, "06:05:46"), quelle: "ebay" });
		await punkt(1, { kanal: "markt", preis: 837, am: vor(1, "16:13:52"), quelle: "ebay" });
		await punkt(1, { kanal: "markt", preis: 983, am: vor(1, "16:14:22"), quelle: "rebuy" });

		const punkte = await punkteVon(1);
		expect(punkte).toHaveLength(1);
		expect(punkte[0]).toMatchObject({ reihe: "markt", preisCents: 983, quelle: "rebuy" });
		expect(punkte[0].stand).toContain("16:14:22");
	});

	it("verdichtet aelter als 90 Tage wochenweise auf den Montag", async () => {
		// Zwei Punkte derselben Woche, beide jenseits der Tagesstufe.
		await punkt(1, { kanal: "haendler", preis: 1100, am: "2026-01-06 08:00:00" }); // Dienstag
		await punkt(1, { kanal: "haendler", preis: 1200, am: "2026-01-08 08:00:00" }); // Donnerstag
		await punkt(1, { kanal: "haendler", preis: 1300, am: "2026-01-13 08:00:00" }); // naechster Dienstag

		const punkte = await punkteVon(1);
		expect(punkte.map((p) => p.preisCents)).toEqual([1200, 1300]);
	});

	it("laesst die Punkte ohne Kanal weg, Store-Punkte ohne Kanal aber nicht", async () => {
		await punkt(1, { kanal: null, preis: 698, am: vor(9) });
		await punkt(1, { channel: "psn_store", kanal: null, preis: 1399, am: vor(8), quelle: "psn" });
		await punkt(1, { kanal: "markt", preis: 700, am: vor(7) });

		const punkte = await punkteVon(1);
		expect(punkte.map((p) => p.reihe)).toEqual(["markt", "store"]);
	});

	it("streicht ein verworfenes Angebot ueber seine Kennung", async () => {
		await punkt(1, { kanal: "markt", preis: 700, am: vor(5) });
		await punkt(1, { kanal: "markt", preis: 837, am: vor(4), itemId: "236867920425" });
		await punkt(1, { kanal: "markt", preis: 837, am: vor(3), itemId: "236867920425" });
		await verwerfen(1, "236867920425", 837);

		expect((await punkteVon(1)).map((p) => p.preisCents)).toEqual([700]);
	});

	it("streicht einen Altpunkt ohne Kennung ueber seinen Preis", async () => {
		// Der Fall, der Stufe 20h ausgeloest hat: Der Punkt stammt von vor
		// Migration 0033 und traegt keine Kennung.
		await punkt(1, { kanal: "markt", preis: 700, am: vor(5) });
		await punkt(1, { kanal: "markt", preis: 702, am: vor(4) });
		await verwerfen(1, "256932142539", 702);

		expect((await punkteVon(1)).map((p) => p.preisCents)).toEqual([700]);
	});

	it("laesst den Preiszweig den Store nie treffen", async () => {
		// Verworfen wird ein eBay-Angebot; ein Store-Punkt zum selben Preis
		// hat damit nichts zu tun.
		await punkt(1, { channel: "psn_store", kanal: null, preis: 702, am: vor(4), quelle: "psn" });
		await verwerfen(1, "256932142539", 702);

		expect((await punkteVon(1)).map((p) => p.reihe)).toEqual(["store"]);
	});

	it("holt alle Punkte zurueck, wenn die Sperrliste geleert wird", async () => {
		await punkt(1, { kanal: "markt", preis: 702, am: vor(4) });
		await punkt(1, { kanal: "markt", preis: 837, am: vor(3), itemId: "236867920425" });
		await verwerfen(1, "236867920425", 837);
		await verwerfen(1, "256932142539", 702);
		expect(await punkteVon(1)).toHaveLength(0);

		await env.DB.prepare("DELETE FROM market_offer_verworfen").run();
		expect(await punkteVon(1)).toHaveLength(2);
	});

	it("ordnet nach Reihe und Zeit", async () => {
		await punkt(1, { kanal: "markt", preis: 700, am: vor(5) });
		await punkt(1, { kanal: "haendler", preis: 1100, am: vor(4), quelle: "rebuy" });
		await punkt(1, { channel: "psn_store", kanal: null, preis: 1399, am: vor(3), quelle: "psn" });
		await punkt(1, { kanal: "haendler", preis: 1200, am: vor(2), quelle: "rebuy" });

		expect((await punkteVon(1)).map((p) => p.reihe)).toEqual([
			"haendler",
			"haendler",
			"markt",
			"store",
		]);
	});
});

describe("GET /api/releases/:id/preise", () => {
	const app = () =>
		createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => ({ konfiguriert: () => false }) as never,
		);

	beforeEach(async () => {
		for (const t of ["price_snapshot", "market_offer_verworfen", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
		await release(1, "Tales of Arise");
	});

	it("liefert die Punkte und den Serverstand", async () => {
		await punkt(1, { kanal: "markt", preis: 700, am: vor(2) });

		const antwort = await app().request("/api/releases/1/preise", undefined, env);
		expect(antwort.status).toBe(200);
		const daten = (await antwort.json()) as { bis: string; punkte: unknown[] };
		expect(daten.punkte).toEqual([{ reihe: "markt", stand: vor(2), preisCents: 700, quelle: "ebay", fassung: null }]);
		expect(daten).toMatchObject({ reihen: [{ reihe: "markt", tiefCents: 700, ersterAm: vor(2), anzahl: 1, medianCents: 700, juengsterCents: 700 }] });
		expect(daten.bis).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
	});

	it("antwortet mit einer leeren Liste statt 404, wenn es keine Punkte gibt", async () => {
		const antwort = await app().request("/api/releases/4711/preise", undefined, env);
		expect(antwort.status).toBe(200);
		expect((await antwort.json() as { punkte: unknown[] }).punkte).toEqual([]);
	});

	it("weist eine unsinnige Id ab", async () => {
		const antwort = await app().request("/api/releases/0/preise", undefined, env);
		expect(antwort.status).toBe(400);
	});
});

describe("Store-Punkte vor dem letzten Zuordnungswechsel (Entscheidung vom 06.12.2026)", () => {
	beforeEach(async () => {
		for (const t of ["price_snapshot", "preis_alarm", "plan_entry", "game_event", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
		await release(1, "Resident Evil 2");
	});

	const wechsel = async (am: string, feld = "psn_product_id") =>
		await env.DB.prepare(
			"INSERT INTO game_event (release_id, source, label, kind, field, occurred_at) VALUES (1, 'nutzer', 'x', 'release_geaendert', ?, ?)",
		)
			.bind(feld, am)
			.run();
	const store = (preis: number, am: string) => punkt(1, { channel: "psn_store", preis, am, quelle: "psn" });
	const preise = async () => (await punkteVon(1)).map((p) => p.preisCents);

	it("blendet einen Store-Punkt vor dem Wechsel aus, ohne ihn zu loeschen", async () => {
		await store(25, vor(9, "22:22:10"));
		await wechsel(vor(0, "10:49:03"));
		await store(1999, vor(0, "10:49:04"));
		expect(await preise()).toEqual([1999]);
		const { n } = (await env.DB.prepare("SELECT COUNT(*) AS n FROM price_snapshot").first<{ n: number }>())!;
		expect(n).toBe(2);
	});

	it("laesst einen Punkt aus derselben Sekunde wie der Wechsel stehen - er entstand im selben Batch", async () => {
		await wechsel(vor(9, "22:22:10"));
		await store(25, vor(9, "22:22:10"));
		expect(await preise()).toEqual([25]);
	});

	it("zeigt ohne Wechsel-Ereignis alles - auch wenn andere Felder geaendert wurden", async () => {
		await store(25, vor(9));
		await wechsel(vor(0), "physical_release_status");
		await store(1999, vor(0));
		expect(await preise()).toEqual([25, 1999]);
	});

	it("blendet Gebrauchtpunkte nie aus - der Wechsel betrifft nur den Store", async () => {
		await punkt(1, { kanal: "markt", preis: 900, am: vor(9) });
		await wechsel(vor(0, "10:00:00"));
		expect((await punkteVon(1)).map((p) => p.reihe)).toEqual(["markt"]);
	});

	it("die Preisalarm-Lage liest die Punkte vor dem Wechsel nicht", async () => {
		await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', 1, 'manuell', 'offen')").run();
		await store(25, vor(40, "22:22:10"));
		await wechsel(vor(5, "10:49:03"));
		await store(1999, vor(5, "10:49:03"));
		const l = repos().preisalarm.lageAnweisungen([1], "store");
		const lage = l.lesen(await env.DB.batch(l.anweisungen)).get(1);
		expect(lage?.punkte.store?.map((p) => p.preisCents)).toEqual([1999]);
	});
});

/**
 * Der automatische Wert im Feld "Preisalarm unter" (f2l) gegen den Ausloeser,
 * ueber denselben Weg wie in der Anwendung: hier die Route, dort die Lage, die
 * der Preislauf liest. Beide sehen dieselbe Datenbank.
 */
describe("`reihen` der Preisroute gegen die Lage des Preisalarms (f2l)", () => {
	beforeEach(async () => {
		for (const t of ["price_snapshot", "market_offer_verworfen", "preis_alarm", "plan_entry", "game_event", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
		await release(1, "Glasberg");
		await env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', 1, 'manuell', 'offen')").run();
	});

	/** Der automatische Wert - und der hoechste Preis, bei dem der Ausloeser wirklich meldet. */
	async function beide(kanal: AlarmKanal, reihe: AlarmReihe) {
		await env.DB.prepare("UPDATE release SET physical_release_status = ?").bind(kanal === "gebraucht" ? "ja" : "nein").run();
		const jetzt = new Date();
		const { reihen, gemeldetCents } = await repos().preise.verlauf(1, jetzt);
		const l = repos().preisalarm.lageAnweisungen([1], kanal);
		const lage = l.lesen(await env.DB.batch(l.anweisungen)).get(1)!;
		let meldet: number | null = null;
		for (let c = 1; c <= 3000; c++) if (alarmPruefen(lage, kanal, [{ reihe, preisCents: c, ebayItemId: null }], jetzt)) meldet = c;
		return { anzeige: automatik(reihen, kanal, jetzt.toISOString().slice(0, 19).replace("T", " "), gemeldetCents[kanal]).cents, meldet, reihen, gemeldetCents, gemeldet: lage.gemeldet };
	}

	it("ein Tief, dem am selben Tag ein hoeherer Preis folgte, steht nicht im Diagramm, aber im Wert", async () => {
		await punkt(1, { kanal: "markt", preis: 1200, am: vor(40) });
		await punkt(1, { kanal: "markt", preis: 1000, am: vor(10, "06:00:00") });
		await punkt(1, { kanal: "markt", preis: 1400, am: vor(10, "16:00:00") });
		expect((await punkteVon(1)).map((p) => p.preisCents)).toEqual([1200, 1400]);
		const b = await beide("gebraucht", "markt");
		expect(b.reihen).toEqual([{ reihe: "markt", tiefCents: 1000, ersterAm: vor(40), anzahl: 3, medianCents: 1200, juengsterCents: 1400 }]);
		expect(b).toMatchObject({ anzeige: 900, meldet: 900 });
	});

	it("zwei Punkte einer Woche vor 90 Tagen: einer im Diagramm, beide zaehlen", async () => {
		const montag = new Date(Date.now() - 100 * 86_400_000);
		montag.setUTCDate(montag.getUTCDate() - ((montag.getUTCDay() + 6) % 7));
		const tag = (n: number) => new Date(montag.getTime() + n * 86_400_000).toISOString().slice(0, 10) + " 08:00:00";
		await punkt(1, { kanal: "markt", preis: 800, am: tag(0) });
		await punkt(1, { kanal: "markt", preis: 1200, am: tag(3) });
		expect((await punkteVon(1)).map((p) => p.preisCents)).toEqual([1200]);
		expect(await beide("gebraucht", "markt")).toMatchObject({ anzeige: 720, meldet: 720 });
	});

	it("ein verworfenes Angebot zaehlt in keinem von beiden", async () => {
		await punkt(1, { kanal: "markt", preis: 1500, am: vor(40), itemId: "1" });
		await punkt(1, { kanal: "markt", preis: 1400, am: vor(20), itemId: "1" });
		await punkt(1, { kanal: "markt", preis: 300, am: vor(10), itemId: "2" });
		await verwerfen(1, "2", 300);
		expect(await beide("gebraucht", "markt")).toMatchObject({ anzeige: 1260, meldet: 1260 });
	});

	it("ein Altpunkt ohne Kennung zum Preis eines verworfenen fehlt im Diagramm und zaehlt im Ausloeser", async () => {
		await punkt(1, { kanal: "markt", preis: 1100, am: vor(40) });
		await punkt(1, { kanal: "markt", preis: 700, am: vor(20) });
		await punkt(1, { kanal: "markt", preis: 1000, am: vor(10) });
		await verwerfen(1, "9", 700);
		expect((await punkteVon(1)).map((p) => p.preisCents)).toEqual([1100, 1000]);
		expect(await beide("gebraucht", "markt")).toMatchObject({ anzeige: 630, meldet: 630 });
	});

	it("der uebliche Preis (20g-b) ist auf beiden Wegen derselbe, ohne das verworfene Angebot", async () => {
		await punkt(1, { kanal: "markt", preis: 1500, am: vor(60), itemId: "1" });
		await punkt(1, { kanal: "markt", preis: 2500, am: vor(50), itemId: "1" });
		await punkt(1, { kanal: "markt", preis: 1600, am: vor(25), itemId: "2" });
		await verwerfen(1, "2", 1600);
		const b = await beide("gebraucht", "markt");
		expect(b.reihen).toMatchObject([{ medianCents: 2500, juengsterCents: 2500 }]);
		expect(b).toMatchObject({ anzeige: 1875, meldet: 1875 });
	});

	it("die Bremse: Lage und Anzeige lesen dieselben Meldungen, ohne verworfene, je Kanal", async () => {
		await punkt(1, { kanal: "markt", preis: 1500, am: vor(60) });
		await punkt(1, { kanal: "markt", preis: 2800, am: vor(50) });
		const meldung = env.DB.prepare(
			"INSERT INTO preis_alarm (release_id, kanal, art, reihe, preis_cents, vorher_cents, ebay_item_id, erstellt_am, aktualisiert_am, quittiert_am, entfallen_am) " +
				"VALUES (1, ?, ?, ?, ?, 2800, ?, ?, ?, ?, ?)",
		);
		const alt = vor(45);
		await env.DB.batch([
			meldung.bind("gebraucht", "median", "markt", 1700, null, alt, vor(31), vor(31), null), // geloest
			meldung.bind("gebraucht", "grenze", "markt", 2000, null, alt, vor(20), null, vor(19)), // entfallen, andere Art, frisch geaendert
			meldung.bind("gebraucht", "median", "markt", 1900, "weg", alt, vor(10), null, vor(9)), // verworfenes Angebot
			meldung.bind("store", "tief", "store", 1600, null, alt, vor(5), vor(4), null), // anderer Kanal
			meldung.bind("gebraucht", "median", "markt", 2050, null, alt, vor(3), vor(2), null), // quittiert, nicht die tiefste
		]);
		expect((await beide("gebraucht", "markt")).gemeldetCents).toEqual({ gebraucht: 1900, store: 1600 });
		await verwerfen(1, "weg", 1900);
		const b = await beide("gebraucht", "markt");
		expect(b.gemeldetCents).toEqual({ gebraucht: 2000, store: 1600 });
		expect(b.gemeldet).toEqual({
			gebraucht: [
				{ preisCents: 1700, am: vor(31) },
				{ preisCents: 2000, am: vor(20) },
				{ preisCents: 2050, am: vor(3) },
			],
			store: [{ preisCents: 1600, am: vor(5) }],
		});
		expect(b).toMatchObject({ anzeige: 1999, meldet: 1999 });
		// Nur die quittierte: Auch sie bremst.
		await env.DB.prepare("DELETE FROM preis_alarm WHERE preis_cents <> 2050").run();
		expect(await beide("gebraucht", "markt")).toMatchObject({ anzeige: 2049, meldet: 2049 });
	});

	it("Store-Punkte vor dem letzten Zuordnungswechsel zaehlen in keinem von beiden", async () => {
		const store = (preis: number, am: string) => punkt(1, { channel: "psn_store", preis, am, quelle: "psn" });
		await store(25, vor(60));
		await env.DB.prepare(
			"INSERT INTO game_event (release_id, source, label, kind, field, occurred_at) VALUES (1, 'nutzer', 'x', 'release_geaendert', 'psn_product_id', ?)",
		)
			.bind(vor(45))
			.run();
		await store(2000, vor(45));
		await store(2400, vor(5));
		expect(await beide("store", "store")).toMatchObject({ anzeige: 1800, meldet: 1800 });
	});
});
