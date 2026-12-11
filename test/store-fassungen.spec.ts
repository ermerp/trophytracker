import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { FassungsSammler, bloeckeAus, type StoreFassungen } from "../src/domain/store";
import type { Plattform } from "../src/domain/titel";
import { titelSchluessel } from "../src/domain/titel";
import { erstelleEbayClient } from "../src/ebay/client";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { FASSUNGEN_HOECHSTENS_BYTES, type StoreClient } from "../src/psn/store";
import { fakeIgdb } from "./igdb-fake";
import { fakeFetch } from "./psn-fake";
import { block, fakeStore, fassungsSeite, htmlAntwort, type FakeFassung } from "./store-fake";

/**
 * Die Fassungsliste im Punktmenue (Nachtrag 20j-c).
 *
 * Alle Seiten sind nachgebaut, mit erfundenen Namen und Ids - nur die FORM
 * ist die am 06.12.2026 gemessene: Produktliste im Concept-Block, Preise und
 * Inhaltslisten aller Fassungen in einem spaeteren Baustein.
 */

const PS5_GRUND = "EP9999-PPSA99001_00-ERFUNDENGRUND000";
const PS5_DELUXE = "EP9999-PPSA99001_00-ERFUNDENDELUXE00";
const PS5_GOLD = "EP9999-PPSA99001_00-ERFUNDENGOLD0000";
const PS4_GRUND = "EP9999-CUSA99002_00-ERFUNDENGRUND000";

function fassungen(seite: string, titel = "Nebelwald", plattform: Plattform = "PS5"): StoreFassungen | null {
	const sammler = new FassungsSammler(titel, plattform);
	for (const daten of bloeckeAus(seite)) sammler.aufnehmen(daten);
	return sammler.fassungen();
}

const ids = (f: StoreFassungen | null) => f?.fassungen.map((x) => x.produktId);

describe("Die Fassungen einer Concept-Seite", () => {
	it("nimmt nur die Fassungen der eigenen Plattform", () => {
		const seite = fassungsSeite("1", [
			{ id: PS5_GRUND, name: "Nebelwald" },
			{ id: PS4_GRUND, name: "Nebelwald" },
		]);
		expect(ids(fassungen(seite, "Nebelwald", "PS5"))).toEqual([PS5_GRUND]);
		expect(ids(fassungen(seite, "Nebelwald", "PS4"))).toEqual([PS4_GRUND]);
	});

	it("blendet Probespiele aus und nennt ihre Zahl", () => {
		const demo = "EP9999-PPSA99001_00-ERFUNDENDEMO0000";
		const f = fassungen(
			fassungsSeite("1", [
				{ id: PS5_GRUND, name: "Nebelwald" },
				{ id: demo, name: "Nebelwald Demo" },
			]),
		);
		expect(ids(f)).toEqual([PS5_GRUND]);
		expect(f?.probeversionen).toBe(1);
	});

	it("blendet einen Soundtrack aus, zaehlt ihn aber nicht als Probeversion (20j-g)", () => {
		const ost = "EP9999-PPSA99001_00-ERFUNDENOST00000";
		const f = fassungen(
			fassungsSeite("1", [
				{ id: PS5_GRUND, name: "Nebelwald" },
				{ id: ost, name: "Nebelwald: Original-Soundtrack" },
			]),
		);
		expect(ids(f)).toEqual([PS5_GRUND]);
		expect(f?.probeversionen).toBe(0);
	});

	it("stellt das Grundspiel vorn, auch wenn eine Edition gerade billiger ist", () => {
		// Ohne die Regel saesse die Deluxe vorn: Ihr GRUNDpreis ist niedriger
		// als der des Grundspiels - nur die Grundspiel-Regel kann das umdrehen.
		const f = fassungen(
			fassungsSeite("1", [
				{ id: PS5_DELUXE, name: "Nebelwald Deluxe Edition", grundCents: 1499 },
				{ id: PS5_GRUND, name: "Nebelwald", grundCents: 2999 },
			]),
		);
		expect(ids(f)).toEqual([PS5_GRUND, PS5_DELUXE]);
		expect(f?.fassungen.map((x) => x.grundspiel)).toEqual([true, false]);
	});

	it("ordnet die uebrigen nach Grundpreis, nicht nach dem Sale-Preis", () => {
		const f = fassungen(
			fassungsSeite("1", [
				{ id: PS5_GRUND, name: "Nebelwald", grundCents: 2999 },
				{ id: PS5_GOLD, name: "Nebelwald Gold Edition", grundCents: 7999, preisCents: 999 },
				{ id: PS5_DELUXE, name: "Nebelwald Deluxe Edition", grundCents: 4999 },
			]),
		);
		expect(ids(f)).toEqual([PS5_GRUND, PS5_DELUXE, PS5_GOLD]);
	});

	it("nennt den Sale mit Grundpreis - dieselbe Regel wie kaufpreisAus", () => {
		const f = fassungen(fassungsSeite("1", [{ id: PS5_GRUND, name: "Nebelwald", grundCents: 1499, preisCents: 299 }]));
		expect(f?.fassungen[0]?.preis).toEqual({ preisCents: 299, grundpreisCents: 1499, waehrung: "EUR", istSale: true });
	});

	it("behaelt eine Fassung ohne Kaufknopf, ohne Preis und hinten", () => {
		const f = fassungen(
			fassungsSeite("1", [
				{ id: PS5_GOLD, name: "Nebelwald Gold Edition", ohneKauf: true },
				{ id: PS5_GRUND, name: "Nebelwald", grundCents: 2999 },
				{ id: PS5_DELUXE, name: "Nebelwald Deluxe Edition", grundCents: 4999 },
			]),
		);
		expect(ids(f)).toEqual([PS5_GRUND, PS5_DELUXE, PS5_GOLD]);
		expect(f?.fassungen[2]?.preis).toBeNull();
	});

	it("fuehrt Name und Inhaltsliste aus zwei Bloecken zusammen", () => {
		// Im Editions-Baustein tragen die Produkte KEINEN Namen, im
		// Concept-Block keine Inhaltsliste.
		const f = fassungen(
			fassungsSeite("1", [{ id: PS5_DELUXE, name: "Nebelwald Deluxe Edition", inhalt: ["Nebelwald", "Laternen-Paket"] }]),
		);
		expect(f?.fassungen[0]).toMatchObject({ name: "Nebelwald Deluxe Edition", inhalt: ["Nebelwald", "Laternen-Paket"] });
	});

	it("laesst die Inhaltsliste leer, wenn Sony keine nennt oder eine leere", () => {
		const f = fassungen(
			fassungsSeite("1", [
				{ id: PS5_GRUND, name: "Nebelwald", grundCents: 1000 },
				{ id: PS5_DELUXE, name: "Nebelwald Deluxe Edition", grundCents: 2000, inhalt: [] },
			]),
		);
		expect(f?.fassungen.map((x) => x.inhalt)).toEqual([[], []]);
	});

	it("ist erst vollstaendig, wenn der Preisblock nach dem Concept-Block da ist", () => {
		const seite = fassungsSeite("1", [
			{ id: PS5_GRUND, name: "Nebelwald" },
			{ id: PS5_DELUXE, name: "Nebelwald Deluxe Edition" },
		]);
		const [name, concept, preise] = bloeckeAus(seite);
		const sammler = new FassungsSammler("Nebelwald", "PS5");
		sammler.aufnehmen(name);
		expect(sammler.fassungen()).toBeNull();
		sammler.aufnehmen(concept);
		expect(sammler.vollstaendig()).toBe(false);
		sammler.aufnehmen(preise);
		expect(sammler.vollstaendig()).toBe(true);
	});

	it("nimmt ein Cross-Gen-Produkt mit [PS4, PS5] in die PS4-Fassungen (20j-e)", () => {
		// Am Praefix allein haette die PS4-Liste nur das CUSA-Produkt.
		const crossGen = "EP9999-PPSA99003_00-ERFUNDENCROSSGEN";
		const seite = fassungsSeite("1", [
			{ id: PS4_GRUND, name: "Nebelwald Classic", grundCents: 1999 },
			{ id: crossGen, name: "Nebelwald", grundCents: 3999, plattformen: ["PS4", "PS5"] },
		]);
		const f = fassungen(seite, "Nebelwald", "PS4");
		expect(ids(f)).toEqual([crossGen, PS4_GRUND]);
		expect(f?.fassungen[0]?.grundspiel).toBe(true);
	});

	it("ist nicht vollstaendig, solange einem Produkt die platforms fehlen (20j-e)", () => {
		// Preise da, platforms fuer ein Produkt erst in einem spaeteren Block:
		// Vorher ist nicht entschieden, welche Fassungen zur Plattform gehoeren.
		const crossGen = "EP9999-PPSA99003_00-ERFUNDENCROSSGEN";
		const seite = fassungsSeite("1", [
			{ id: PS4_GRUND, name: "Nebelwald", grundCents: 1999 },
			{ id: crossGen, name: "Nebelwald Deluxe Edition", grundCents: 3999, plattformen: null },
		]);
		const sammler = new FassungsSammler("Nebelwald", "PS4");
		for (const d of bloeckeAus(seite)) sammler.aufnehmen(d);
		expect(sammler.vollstaendig()).toBe(false);
		sammler.aufnehmen({ cache: { [`Product:${crossGen}`]: { id: crossGen, platforms: ["PS4", "PS5"] } } });
		expect(sammler.vollstaendig()).toBe(true);
		expect(ids(sammler.fassungen())).toEqual([PS4_GRUND, crossGen]);
	});

	it("wartet nicht auf den Preis eines Probespiels", () => {
		const demo = "EP9999-PPSA99001_00-ERFUNDENDEMO0000";
		const seite = fassungsSeite("1", [
			{ id: PS5_GRUND, name: "Nebelwald" },
			{ id: demo, name: "Nebelwald Demo", ohneKauf: true },
		]);
		const sammler = new FassungsSammler("Nebelwald", "PS5");
		for (const d of bloeckeAus(seite).slice(0, 3)) sammler.aufnehmen(d);
		expect(sammler.vollstaendig()).toBe(true);
	});
});

/** Eine Antwort, die die Seite in Stuecken liefert und mitzaehlt, wie viel abgeholt wurde. */
function stueckweise(html: string, groesse = 4_096) {
	const bytes = new TextEncoder().encode(html);
	const zaehler = { geholt: 0, gesamt: bytes.length };
	const antwort = () =>
		new Response(
			new ReadableStream<Uint8Array>({
				pull(c) {
					if (zaehler.geholt >= bytes.length) return c.close();
					c.enqueue(bytes.slice(zaehler.geholt, zaehler.geholt + groesse));
					zaehler.geholt += groesse;
				},
			}),
			{ headers: { "content-type": "text/html; charset=utf-8" } },
		);
	return { antwort, zaehler };
}

describe("Der Abruf der Fassungen", () => {
	const zwei: FakeFassung[] = [
		{ id: PS5_GRUND, name: "Nebelwald", grundCents: 2999 },
		{ id: PS5_DELUXE, name: "Nebelwald Deluxe Edition", grundCents: 4999, inhalt: ["Nebelwald", "Laternen-Paket"] },
	];

	it("liest bis zum Preisblock und hoert dann auf", async () => {
		const { antwort, zaehler } = stueckweise(fassungsSeite("1", zwei, { zwischen: 120_000, nachher: 300_000 }));
		const { client } = fakeStore([[/\/concept\/1$/, antwort]]);
		const f = await client.holeFassungen("1", "Nebelwald", "PS5");
		expect(ids(f as StoreFassungen)).toEqual([PS5_GRUND, PS5_DELUXE]);
		expect(zaehler.geholt).toBeLessThan(150_000);
		expect(zaehler.gesamt).toBeGreaterThan(400_000);
	});

	it("liest ueber 256 KB hinaus, wenn der Preisblock erst dort endet (Far Cry 6)", async () => {
		const { antwort } = stueckweise(fassungsSeite("1", zwei, { zwischen: 270_000 }));
		const { client } = fakeStore([[/\/concept\//, antwort]]);
		const f = await client.holeFassungen("1", "Nebelwald", "PS5");
		expect((f as StoreFassungen).fassungen.every((x) => x.preis !== null)).toBe(true);
	});

	it("gibt an der Lesegrenze zurueck, was da ist - die Fassung ohne Preis bleibt drin", async () => {
		const seite = fassungsSeite("1", zwei, { zwischen: FASSUNGEN_HOECHSTENS_BYTES + 50_000 });
		const { antwort, zaehler } = stueckweise(seite);
		const { client } = fakeStore([[/\/concept\//, antwort]]);
		const f = (await client.holeFassungen("1", "Nebelwald", "PS5")) as StoreFassungen;
		expect(f.fassungen.map((x) => x.preis)).toEqual([null, null]);
		expect(zaehler.geholt).toBeLessThan(zaehler.gesamt);
	});

	it("sagt 'fehlt' bei einer Weiterleitung", async () => {
		const { client } = fakeStore([[/\/concept\//, () => htmlAntwort("", 302)]]);
		await expect(client.holeFassungen("1", "Nebelwald", "PS5")).resolves.toBe("fehlt");
	});

	it("sagt null, wenn kein Concept-Block kommt", async () => {
		const seite = `<html><body>${block({}, { ROOT_QUERY: {} })}</body></html>`;
		const { client } = fakeStore([[/\/concept\//, () => htmlAntwort(seite)]]);
		await expect(client.holeFassungen("1", "Nebelwald", "PS5")).resolves.toBeNull();
	});
});

describe("GET /api/sync/store/:releaseId/fassungen", () => {
	beforeEach(async () => {
		for (const t of ["price_snapshot", "plan_entry", "game_event", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
	});

	async function release(id: number, plattform: string, conceptId: string | null, produktId: string | null = null) {
		await env.DB.batch([
			env.DB.prepare("INSERT INTO game (id, title, sort_title, store_concept_id) VALUES (?, 'Nebelwald', ?, ?)").bind(
				id,
				titelSchluessel("Nebelwald"),
				conceptId,
			),
			env.DB.prepare("INSERT INTO release (id, game_id, platform, psn_product_id) VALUES (?, ?, ?, ?)").bind(
				id,
				id,
				plattform,
				produktId,
			),
		]);
	}

	function app(store: StoreClient) {
		return createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([[]], { zugang: null }).client,
			() => erstelleEbayClient(null),
			undefined,
			() => store,
		);
	}

	const ruf = async (store: StoreClient, id: number) => {
		const antwort = await app(store).request(`/api/sync/store/${id}/fassungen`, undefined, env);
		return { status: antwort.status, daten: (await antwort.json()) as Record<string, unknown> };
	};

	const nieGefragt = () => fakeStore([[/./, () => htmlAntwort("", 500)]]);

	it("liefert die Liste und die gespeicherte Wahl - und schreibt nichts", async () => {
		await release(1, "PS5", "77", PS5_DELUXE);
		const { client } = fakeStore([
			[/\/concept\/77$/, () => htmlAntwort(fassungsSeite("77", [{ id: PS5_GRUND, name: "Nebelwald" }, { id: PS5_DELUXE, name: "Nebelwald Deluxe Edition", grundCents: 4999 }]))],
		]);
		const { status, daten } = await ruf(client, 1);
		expect(status).toBe(200);
		expect(daten.gewaehlt).toBe(PS5_DELUXE);
		expect(ids(daten.liste as StoreFassungen)).toEqual([PS5_GRUND, PS5_DELUXE]);
		const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM game_event").first<{ n: number }>();
		expect(n?.n).toBe(0);
	});

	it("gibt PS3 und Vita keine Liste und fragt den Store nicht", async () => {
		await release(1, "PS3", "77");
		const { client, aufrufe } = nieGefragt();
		expect(await ruf(client, 1)).toEqual({ status: 200, daten: { liste: null, grund: "plattform" } });
		expect(aufrufe).toHaveLength(0);
	});

	it("gibt einem Release ohne Concept-Id keine Liste", async () => {
		await release(1, "PS4", null);
		const { client, aufrufe } = nieGefragt();
		expect(await ruf(client, 1)).toEqual({ status: 200, daten: { liste: null, grund: "ohne_concept" } });
		expect(aufrufe).toHaveLength(0);
	});

	it("antwortet 502 mit Meldung, wenn der Store nicht will", async () => {
		await release(1, "PS5", "77");
		const { status, daten } = await ruf(nieGefragt().client, 1);
		expect(status).toBe(502);
		expect(daten).toEqual({ fehler: "Der Store antwortete mit 500." });
	});

	it("antwortet 404 fuer ein unbekanntes Release", async () => {
		expect((await ruf(nieGefragt().client, 999)).status).toBe(404);
	});
});
