import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import { titelSchluessel } from "../src/domain/titel";
import { erstelleEbayClient } from "../src/ebay/client";
import { createApp } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { fakeIgdb } from "./igdb-fake";
import { fakeFetch } from "./psn-fake";
import { fakeStore, htmlAntwort } from "./store-fake";

/**
 * "Nicht im Store" als Vermerk des Nutzers (Nachtrag 20j-c-b).
 *
 * Geprueft wird vor allem die Trennung: Der Vermerk steht in eigener Spalte,
 * der Store-Lauf fasst ihn nicht an, und nur das Eintragen einer Adresse
 * durch den Nutzer loescht ihn. Alle Titel erfunden.
 */

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);

async function release(id: number, plattform = "PS4", titel = `Erfundenes Spiel ${id}`, gameId = id) {
	await env.DB.prepare("INSERT OR IGNORE INTO game (id, title, sort_title) VALUES (?, ?, ?)")
		.bind(gameId, titel, titelSchluessel(titel))
		.run();
	await env.DB.prepare(
		"INSERT INTO release (id, game_id, platform, physical_release_status, store_befund, store_geprueft_am) " +
			"VALUES (?, ?, ?, 'unbekannt', 'ohne_id', datetime('now'))",
	)
		.bind(id, gameId, plattform)
		.run();
}

const vermerk = async (id: number) =>
	(await env.DB.prepare("SELECT store_nicht_im_store_am AS am FROM release WHERE id = ?").bind(id).first<{ am: string | null }>())?.am;

const ereignisse = async () =>
	(
		await env.DB.prepare("SELECT source, release_id, kind, field, old_value, new_value, detail FROM game_event ORDER BY id").all<{
			source: string;
			release_id: number;
			kind: string;
			field: string;
			old_value: string | null;
			new_value: string | null;
			detail: string | null;
		}>()
	).results;

function app() {
	// Ein Store, der nichts kennt: Das Eintragen fragt danach den Preis, und
	// der soll hier nichts finden - geprueft wird der Vermerk, nicht der Preis.
	const { client } = fakeStore([[/./, () => htmlAntwort("", 302)]]);
	return createApp(
		() => erstellePsnClient(fakeFetch([]).fetch),
		() => fakeIgdb([[]], { zugang: null }).client,
		() => erstelleEbayClient(null),
		undefined,
		() => client,
	);
}

const ruf = async (pfad: string, methode: string, koerper?: unknown) => {
	const antwort = await app().request(
		pfad,
		{ method: methode, headers: { "content-type": "application/json" }, body: koerper === undefined ? undefined : JSON.stringify(koerper) },
		env,
	);
	return { status: antwort.status, daten: (await antwort.json()) as Record<string, unknown> };
};

beforeEach(async () => {
	for (const t of ["price_snapshot", "plan_entry", "game_event", "release", "game"]) {
		await env.DB.prepare(`DELETE FROM ${t}`).run();
	}
});

describe("Vermerken und Zuruecknehmen im Repository", () => {
	it("setzt die Spalte und schreibt genau ein Ereignis", async () => {
		await release(1);
		const a = await repos().store.nichtImStoreSetzen(1, true);
		expect(a).toMatchObject({ art: "ok", geaendert: true });
		expect(await vermerk(1)).not.toBeNull();
		expect(await ereignisse()).toEqual([
			{
				source: "nutzer",
				release_id: 1,
				kind: "release_geaendert",
				field: "store_nicht_im_store_am",
				old_value: null,
				new_value: await vermerk(1),
				detail: null,
			},
		]);
	});

	it("aendert beim zweiten Vermerken nichts und protokolliert nichts", async () => {
		await release(1);
		await repos().store.nichtImStoreSetzen(1, true);
		const vorher = await vermerk(1);
		const a = await repos().store.nichtImStoreSetzen(1, true);
		expect(a).toEqual({ art: "ok", geaendert: false, am: vorher });
		expect(await vermerk(1)).toBe(vorher);
		expect(await ereignisse()).toHaveLength(1);
	});

	it("nimmt zurueck, mit Ereignis - und ein zweites Zuruecknehmen bleibt still", async () => {
		await release(1);
		await repos().store.nichtImStoreSetzen(1, true);
		const am = await vermerk(1);
		expect(await repos().store.nichtImStoreSetzen(1, false)).toEqual({ art: "ok", geaendert: true, am: null });
		expect(await vermerk(1)).toBeNull();
		expect(await repos().store.nichtImStoreSetzen(1, false)).toEqual({ art: "ok", geaendert: false, am: null });
		const e = await ereignisse();
		expect(e).toHaveLength(2);
		expect(e[1]).toMatchObject({ field: "store_nicht_im_store_am", old_value: am, new_value: null, detail: null });
	});

	it("laesst vermerkte aus der Arbeitsliste und nennt sie im zweiten Reiter", async () => {
		await release(1, "PS4", "Alpha");
		await release(2, "PS5", "Beta");
		await repos().store.nichtImStoreSetzen(2, true);
		expect((await repos().store.ohneZuordnung()).map((e) => e.releaseId)).toEqual([1]);
		const n = await repos().store.nachpflege();
		expect(n.eintraege.map((e) => e.releaseId)).toEqual([1]);
		expect(n.vermerkt).toEqual([{ releaseId: 2, gameId: 2, titel: "Beta", plattform: "PS5", vermerktAm: await vermerk(2) }]);
	});

	it("laesst den Vermerk stehen, wenn der Store-Lauf einen Befund oder Preis schreibt", async () => {
		await release(1);
		await release(2);
		await repos().store.nichtImStoreSetzen(1, true);
		await repos().store.nichtImStoreSetzen(2, true);
		const am1 = await vermerk(1);
		const am2 = await vermerk(2);
		await repos().store.rueckmeldungenSchreiben([
			{ releaseId: 1, befund: "ohne_id", nurKatalog: false },
			{
				releaseId: 2,
				preis: {
					produktId: "EP9999-CUSA99999_00-ERFUNDEN00000000",
					produktName: "Erfundenes Spiel 2",
					preisCents: 1999,
					grundpreisCents: 1999,
					waehrung: "EUR",
					istSale: false,
					imPlusKatalog: false,
					hoeher: null,
					eigenGrundspiel: null,
				},
			},
		]);
		expect(await vermerk(1)).toBe(am1);
		expect(await vermerk(2)).toBe(am2);
		// Nur die Zuordnung der Produkt-Id aus dem Lauf, keine Zeile zum Vermerk.
		expect((await ereignisse()).filter((e) => e.source === "sync").map((e) => e.field)).toEqual(["psn_product_id"]);
		expect((await ereignisse()).filter((e) => e.field === "store_nicht_im_store_am")).toHaveLength(2);
	});
});

describe("Eintragen einer Adresse loescht den Vermerk", () => {
	it("mit einer Produkt-Adresse, mit Ereignis 'adresse'", async () => {
		await release(1);
		await repos().store.nichtImStoreSetzen(1, true);
		const am = await vermerk(1);
		const { status } = await ruf("/api/sync/store/1", "POST", { adresse: "EP9999-CUSA99999_00-ERFUNDEN00000000" });
		expect(status).toBe(200);
		expect(await vermerk(1)).toBeNull();
		const zurueck = (await ereignisse()).filter((e) => e.field === "store_nicht_im_store_am");
		expect(zurueck.at(-1)).toMatchObject({ source: "nutzer", old_value: am, new_value: null, detail: "adresse" });
	});

	it("mit einer Concept-Adresse - nur an diesem Release, nicht an der anderen Plattform", async () => {
		await release(1, "PS4", "Gamma", 1);
		await release(2, "PS5", "Gamma", 1);
		await repos().store.nichtImStoreSetzen(1, true);
		await repos().store.nichtImStoreSetzen(2, true);
		await ruf("/api/sync/store/1", "POST", { adresse: "https://store.playstation.com/de-de/concept/10099999" });
		expect(await vermerk(1)).toBeNull();
		expect(await vermerk(2)).not.toBeNull();
	});

	it("schreibt ohne Vermerk kein Ereignis dazu", async () => {
		await release(1);
		await repos().games.releaseAendern(1, { psnProductId: "EP9999-CUSA99999_00-ERFUNDEN00000000" });
		expect((await ereignisse()).map((e) => e.field)).toEqual(["psn_product_id"]);
	});

	it("laesst den Vermerk beim Zuruecksetzen der Produkt-Id stehen", async () => {
		await release(1);
		await repos().store.nichtImStoreSetzen(1, true);
		await repos().games.releaseAendern(1, { psnProductId: null });
		expect(await vermerk(1)).not.toBeNull();
	});
});

describe("Die Routen", () => {
	it("vermerkt und nimmt zurueck", async () => {
		await release(1);
		const an = await ruf("/api/sync/store/1/nicht-im-store", "POST");
		expect(an.status).toBe(200);
		expect(an.daten).toMatchObject({ geaendert: true });
		expect((await ruf("/api/sync/store/offen", "GET")).daten).toMatchObject({ eintraege: [], vermerkt: [{ releaseId: 1 }] });
		const ab = await ruf("/api/sync/store/1/nicht-im-store", "DELETE");
		expect(ab).toEqual({ status: 200, daten: { geaendert: true, vermerktAm: null } });
		expect((await ruf("/api/sync/store/offen", "GET")).daten).toMatchObject({ eintraege: [{ releaseId: 1 }], vermerkt: [] });
	});

	it("weist PS3 und Vita mit 400 ab und schreibt nichts", async () => {
		await release(1, "PS3");
		await release(2, "PSVITA");
		for (const id of [1, 2]) {
			expect((await ruf(`/api/sync/store/${id}/nicht-im-store`, "POST")).status).toBe(400);
			expect((await ruf(`/api/sync/store/${id}/nicht-im-store`, "DELETE")).status).toBe(400);
			expect(await vermerk(id)).toBeNull();
		}
		expect(await ereignisse()).toEqual([]);
	});

	it("antwortet 404 fuer ein unbekanntes Release", async () => {
		expect((await ruf("/api/sync/store/999/nicht-im-store", "POST")).status).toBe(404);
		expect((await ruf("/api/sync/store/999/nicht-im-store", "DELETE")).status).toBe(404);
	});

	it("nennt den Vermerk im Spieldetail", async () => {
		await release(1);
		await repos().store.nichtImStoreSetzen(1, true);
		const { daten } = await ruf("/api/games/1", "GET");
		const r = (daten.releases as Array<Record<string, unknown>>)[0];
		expect(r?.nichtImStoreAm).toBe(await vermerk(1));
	});
});
