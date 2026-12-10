import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import { titelSchluessel } from "../src/domain/titel";
import { erstelleIgdbClient } from "../src/igdb/client";
import { einesPruefen } from "../src/sync/store";
import { storeLauf } from "../src/sync/store-lauf";
import { createApp } from "../src/index";
import { erstelleEbayClient } from "../src/ebay/client";
import { erstellePsnClient } from "../src/psn/client";
import type { IgdbClient } from "../src/igdb/client";
import type { StoreClient } from "../src/psn/store";
import { fakeFetch } from "./psn-fake";
import { conceptSeite, fakeStore, fassungsSeite, htmlAntwort, produktSeite } from "./store-fake";

/**
 * Store-Preise: Auswahl, Aufloesung und Schreibpfad (7.4, Stufe 21).
 *
 * Geprueft wird vor allem, was NICHT passiert: kein Preis fuer dauerhaft
 * Gekauftes, kein Stempel nach einer unlesbaren Seite, kein Verlaufseintrag
 * bei unveraendertem Preis und kein Ereignis, wenn die Produkt-Id gleich
 * bleibt.
 */

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);

/** Ein Spiel mit einem Release. Ohne Absicht taucht es im Zuschnitt nicht auf. */
async function spiel(
	id: number,
	titel: string,
	optionen: { plattform?: string; conceptId?: string | null; produktId?: string | null; disc?: string; igdbId?: number } = {},
) {
	await env.DB.prepare("INSERT INTO game (id, title, sort_title, igdb_id, store_concept_id) VALUES (?, ?, ?, ?, ?)")
		.bind(id, titel, titelSchluessel(titel), optionen.igdbId ?? null, optionen.conceptId ?? null)
		.run();
	await env.DB.prepare(
		"INSERT INTO release (id, game_id, platform, physical_release_status, psn_product_id) VALUES (?, ?, ?, ?, ?)",
	)
		.bind(id, id, optionen.plattform ?? "PS4", optionen.disc ?? "unbekannt", optionen.produktId ?? null)
		.run();
}

const absicht = async (releaseId: number, art = "wunsch", status = "offen") =>
	await env.DB.prepare(
		"INSERT INTO plan_entry (release_id, kind, status, origin, created_at) VALUES (?, ?, ?, 'manuell', datetime('now'))",
	)
		.bind(releaseId, art, status)
		.run();

const berechtigung = async (releaseId: number, quelle: string) =>
	await env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (?, ?, 'psn')")
		.bind(releaseId, quelle)
		.run();

const stand = async (id: number) =>
	await env.DB.prepare(
		"SELECT psn_product_id AS produkt, store_produkt_name AS name, store_price_cents AS preis, " +
			"store_base_price_cents AS grund, store_is_sale AS sale, store_plus AS plus, store_befund AS befund, " +
			"store_geprueft_am AS wann FROM release WHERE id = ?",
	)
		.bind(id)
		.first<{
			produkt: string | null;
			name: string | null;
			preis: number | null;
			grund: number | null;
			sale: number;
			plus: number;
			befund: string | null;
			wann: string | null;
		}>();

const verlauf = async (releaseId: number) =>
	(
		await env.DB.prepare(
			"SELECT channel, kanal, source, price_cents, is_sale FROM price_snapshot WHERE release_id = ? ORDER BY id",
		)
			.bind(releaseId)
			.all()
	).results;

const ereignisse = async () =>
	(await env.DB.prepare("SELECT source, kind, field, old_value, new_value, detail FROM game_event ORDER BY id").all()).results;

/** Ein IGDB-Client, der nichts weiss - die Concept-Ids stehen dann schon in der Datenbank. */
const igdbOhne = () => erstelleIgdbClient(null);

/** Ein IGDB-Client, der zu einer igdb_id eine Concept-Id nennt. */
function igdbMit(jeId: Record<number, string | null>) {
	const hole = async (eingabe: RequestInfo | URL): Promise<Response> => {
		if (String(eingabe).includes("oauth2/token")) return Response.json({ access_token: "t", expires_in: 7200 });
		return Response.json(
			Object.entries(jeId).map(([id, concept]) => ({
				id: Number(id),
				external_games:
					concept === null
						? [{ uid: "123", external_game_source: 1, url: "https://store.steampowered.com/app/123" }]
						: [{ uid: concept, external_game_source: 36, url: `https://store.playstation.com/en-us/concept/${concept}` }],
			})),
		);
	};
	return erstelleIgdbClient({ clientId: "id", clientSecret: { offenlegen: () => "geheim" } as never }, hole as typeof fetch);
}

const fristAbgelaufen = async () =>
	await env.DB.prepare("UPDATE release SET store_geprueft_am = datetime('now', '-30 days')").run();

describe("Der Zuschnitt", () => {
	beforeEach(async () => {
		for (const t of ["price_snapshot", "digital_entitlement", "plan_entry", "game_event", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
	});

	it("nimmt offene Absichten", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1);
		expect((await repos().store.zuPruefen(10)).map((z) => z.releaseId)).toEqual([1]);
	});

	it("laesst ein Release ohne Absicht aus", async () => {
		await spiel(1, "Bloodborne");
		expect(await repos().store.zuPruefen(10)).toEqual([]);
	});

	it("nimmt 'nur digital' auch ohne Absicht", async () => {
		await spiel(1, "Journey", { disc: "nein" });
		expect((await repos().store.zuPruefen(10)).map((z) => z.releaseId)).toEqual([1]);
	});

	it("laesst aus, was dauerhaft gekauft ist - der Neupreis hilft dort nicht", async () => {
		// Entscheidung des Nutzers vom 02.10.2026.
		await spiel(1, "Bloodborne");
		await absicht(1);
		await berechtigung(1, "kauf");
		expect(await repos().store.zuPruefen(10)).toEqual([]);
	});

	it("nimmt einen PS-Plus-Titel trotzdem - geliehen ist nicht gekauft", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1);
		await berechtigung(1, "plus");
		expect((await repos().store.zuPruefen(10)).map((z) => z.releaseId)).toEqual([1]);
	});

	it("fragt ein heute geprueftes Release nicht noch einmal", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1);
		await repos().store.befundSchreiben(1, "delistet");
		expect(await repos().store.zuPruefen(10)).toEqual([]);
		await fristAbgelaufen();
		expect(await repos().store.zuPruefen(10)).toHaveLength(1);
	});

	it("laesst eine erledigte Absicht aus", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "wunsch", "erledigt");
		expect(await repos().store.zuPruefen(10)).toEqual([]);
	});
});

/**
 * To-Do und Backlog nur ohne Disc (Nachtrag 20j-f, Entscheidung des Nutzers
 * vom 10.12.2026). Je Fall genau ein Release, an dem nur diese Regel
 * entscheidet: ungestempelt, ohne Berechtigung `kauf`, Disc-Fassung
 * `unbekannt` - sonst nimmt ihn schon ein anderer Teil des Zuschnitts.
 */
describe("Der Zuschnitt: To-Do und Backlog nur ohne Disc", () => {
	beforeEach(async () => {
		for (const t of ["price_snapshot", "digital_entitlement", "physical_copy", "plan_entry", "game_event", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
	});

	const disc = async (releaseId: number) =>
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(releaseId).run();
	const ziele = async () => (await repos().store.zuPruefen(10)).map((z) => z.releaseId);
	const faellig = async () => (await repos().store.ausgangLage()).faellig;

	it("laesst ein Backlog-Release mit Disc aus", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "backlog");
		await disc(1);
		expect(await ziele()).toEqual([]);
		expect(await faellig()).toBe(0);
	});

	it("laesst ein To-Do-Release mit Disc aus", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "todo");
		await disc(1);
		expect(await ziele()).toEqual([]);
	});

	it("nimmt ein Backlog-Release ohne Disc", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "backlog");
		expect(await ziele()).toEqual([1]);
		expect(await faellig()).toBe(1);
	});

	it("nimmt ein To-Do-Release ohne Disc", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "todo");
		expect(await ziele()).toEqual([1]);
	});

	it("nimmt ein Backlog-Release, das nur im PS-Plus-Katalog steht - Plus ist kein eigenes Exemplar", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "backlog");
		await berechtigung(1, "plus");
		expect(await ziele()).toEqual([1]);
	});

	it("nimmt einen Wunsch trotz Disc - die Grenze gilt nur fuer To-Do und Backlog", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "wunsch");
		await disc(1);
		expect(await ziele()).toEqual([1]);
	});

	it("nimmt einen Kaufeintrag trotz Disc", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "kauf");
		await disc(1);
		expect(await ziele()).toEqual([1]);
	});

	it("nimmt ein Backlog-Release mit Disc ueber einen offenen Wunsch", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "backlog");
		await absicht(1, "wunsch");
		await disc(1);
		expect(await ziele()).toEqual([1]);
		expect(await faellig()).toBe(1);
	});

	it("zaehlt ein Backlog-Release ohne Disc und mit Wunsch einmal", async () => {
		await spiel(1, "Bloodborne");
		await absicht(1, "backlog");
		await absicht(1, "wunsch");
		expect(await ziele()).toEqual([1]);
		expect(await faellig()).toBe(1);
	});
});

/**
 * Das Sicherheitsnetz der Warnung `store_leer` (`AELTESTER_STEMPEL`) traegt
 * dieselbe Grenze in eigenem Text (Nachtrag 20j-f): Ein Backlog-Release mit
 * Disc ist kein Ziel, bekommt keinen Stempel - und zaehlte es hier mit,
 * waere der aelteste Stempel bald dauerhaft alt.
 */
describe("Aeltester Stempel: To-Do und Backlog nur ohne Disc", () => {
	beforeEach(async () => {
		for (const t of ["price_snapshot", "digital_entitlement", "physical_copy", "plan_entry", "game_event", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
	});

	const ALT = "2026-01-01 00:00:00";
	const NEU = "2026-12-01 00:00:00";
	const eintrag = async (releaseId: number, art: string, angelegt: string) =>
		await env.DB.prepare(
			"INSERT INTO plan_entry (release_id, kind, status, origin, created_at) VALUES (?, ?, 'offen', 'manuell', ?)",
		)
			.bind(releaseId, art, angelegt)
			.run();
	const disc = async (releaseId: number) =>
		await env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(releaseId).run();
	const aeltester = async () => (await repos().store.ausgangLage()).aeltester;

	it("zaehlt ein Backlog-Release mit Disc nicht", async () => {
		await spiel(1, "Bloodborne");
		await eintrag(1, "backlog", ALT);
		await disc(1);
		await spiel(2, "Journey");
		await eintrag(2, "wunsch", NEU);
		expect(await aeltester()).toBe(NEU);
	});

	it("zaehlt ein To-Do-Release mit Disc nicht", async () => {
		await spiel(1, "Bloodborne");
		await eintrag(1, "todo", ALT);
		await disc(1);
		expect(await aeltester()).toBeNull();
	});

	it("zaehlt ein Backlog-Release ohne Disc", async () => {
		await spiel(1, "Bloodborne");
		await eintrag(1, "backlog", ALT);
		await spiel(2, "Journey");
		await eintrag(2, "wunsch", NEU);
		expect(await aeltester()).toBe(ALT);
	});

	it("zaehlt einen Wunsch trotz Disc", async () => {
		await spiel(1, "Bloodborne");
		await eintrag(1, "wunsch", ALT);
		await disc(1);
		expect(await aeltester()).toBe(ALT);
	});

	it("laesst einen dauerhaften Kauf auch bei Backlog ohne Disc aus", async () => {
		await spiel(1, "Bloodborne");
		await eintrag(1, "backlog", ALT);
		await berechtigung(1, "kauf");
		expect(await aeltester()).toBeNull();
	});
});

/**
 * Ein Lauf der Store-Action gegen die ECHTEN Routen (Stufe 20j): Seit der
 * Schritt eine Action ist, schreibt er nur noch ueber den Worker - geprueft
 * wird deshalb der ganze Weg, nicht das Repository allein. Die Concept-Ids
 * holt der Worker mit seinem IGDB-Client.
 */
const schritt = (store: StoreClient, igdb: IgdbClient) => {
	const app = createApp(
		() => erstellePsnClient(fakeFetch([]).fetch),
		() => igdb,
		() => erstelleEbayClient(null),
	);
	return storeLauf((pfad, init) => Promise.resolve(app.request(pfad, init, env)), store);
};

describe("Store-Lauf (Action gegen die Routen)", () => {
	const PRODUKT = "EP9000-CUSA13323_00-GHOSTSHIP0000000";

	beforeEach(async () => {
		for (const t of ["price_snapshot", "digital_entitlement", "plan_entry", "game_event", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
	});

	/** Store mit einer Concept-Seite und einer Produktseite. */
	function storeMit(preisCents: number, optionen: { grundCents?: number; plus?: boolean; name?: string } = {}) {
		const ctas = [
			...(optionen.plus
				? [{ typ: "UPSELL_PS_PLUS_GAME_CATALOG", produktId: PRODUKT, preisCents: 0, marke: ["PS_PLUS"] }]
				: []),
			{ typ: "ADD_TO_CART", produktId: PRODUKT, grundCents: optionen.grundCents ?? preisCents, preisCents },
		];
		// Die Concept-Seite fuehrt die Fassung samt Preis (20j-d): Mit Produkt-
		// und Concept-Id liest die Action nur sie.
		const seite = fassungsSeite("235227", [
			{ id: PRODUKT, name: optionen.name ?? "Ghost of Tsushima", grundCents: optionen.grundCents ?? preisCents, preisCents, plus: optionen.plus },
		]);
		return fakeStore([
			[/\/concept\//, () => htmlAntwort(seite)],
			[/\/product\//, () => htmlAntwort(produktSeite(PRODUKT, ctas, { name: optionen.name ?? "Ghost of Tsushima" }))],
		]);
	}

	it("loest ueber das Concept auf, schreibt den Preis und merkt sich die Produkt-Id", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		const { client, aufrufe } = storeMit(1999);
		const e = await schritt(client, igdbOhne());

		expect(e).toMatchObject({ status: "erfolg", geprueft: 1, mitPreis: 1, zugeordnet: 1, anfragen: 2 });
		expect(await stand(1)).toMatchObject({ produkt: PRODUKT, preis: 1999, grund: 1999, sale: 0, befund: "preis" });
		// Zwei Anfragen beim ersten Mal: Concept und Produkt.
		expect(aufrufe).toHaveLength(2);
	});

	it("braucht beim zweiten Mal nur noch eine Anfrage", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227", produktId: PRODUKT });
		await absicht(1);
		const { client, aufrufe } = storeMit(1999);
		await schritt(client, igdbOhne());
		expect(aufrufe).toHaveLength(1);
	});

	it("protokolliert die Produkt-Id als Zuordnung, aber nicht den Preis", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		await schritt(storeMit(1999).client, igdbOhne());
		expect(await ereignisse()).toEqual([
			{
				source: "sync",
				kind: "release_geaendert",
				field: "psn_product_id",
				old_value: null,
				new_value: PRODUKT,
				detail: "store",
			},
		]);
	});

	it("schreibt kein zweites Ereignis, wenn die Produkt-Id gleich bleibt", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		await schritt(storeMit(1999).client, igdbOhne());
		await fristAbgelaufen();
		await schritt(storeMit(1499).client, igdbOhne());
		expect(await ereignisse()).toHaveLength(1);
	});

	it("schreibt den Verlauf nur bei geaendertem Preis", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		await schritt(storeMit(1999).client, igdbOhne());
		await fristAbgelaufen();
		await schritt(storeMit(1999).client, igdbOhne());
		expect(await verlauf(1)).toHaveLength(1);
		await fristAbgelaufen();
		await schritt(storeMit(1499, { grundCents: 1999 }).client, igdbOhne());
		const reihe = await verlauf(1);
		expect(reihe).toHaveLength(2);
		// Eigener Kanal, und `kanal` bleibt leer: Der trennt haendler von markt
		// INNERHALB des Gebrauchtpreises (0030).
		expect(reihe[1]).toMatchObject({ channel: "psn_store", kanal: null, source: "psn", price_cents: 1499, is_sale: 1 });
	});

	it("merkt sich den PS-Plus-Katalog und nimmt trotzdem den Kaufpreis", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		const e = await schritt(storeMit(1999, { plus: true }).client, igdbOhne());
		expect(e).toMatchObject({ imPlusKatalog: 1, mitPreis: 1 });
		expect(await stand(1)).toMatchObject({ plus: 1, preis: 1999 });
	});

	it("holt eine fehlende Concept-Id bei IGDB - eine Anfrage fuer die ganze Portion", async () => {
		await spiel(1, "Ghost of Tsushima", { igdbId: 77 });
		await spiel(2, "Ghost of Tsushima", { igdbId: 78 });
		await absicht(1);
		await absicht(2);
		const e = await schritt(storeMit(1999).client, igdbMit({ 77: "235227", 78: "235227" }));
		// 1 Concept (gepuffert, beide Spiele teilen es) + 2 Produkte; die
		// IGDB-Anfrage stellt der Worker und zaehlt hier nicht mit.
		expect(e.anfragen).toBe(3);
		expect(
			await env.DB.prepare("SELECT store_concept_id AS c, store_concept_am AS am FROM game ORDER BY id").all(),
		).toMatchObject({ results: [{ c: "235227" }, { c: "235227" }] });
	});

	it("stempelt auch ein Spiel, zu dem IGDB keinen Store-Eintrag kennt", async () => {
		// Ohne den Stempel fragte der Schritt es jede Nacht erneut.
		await spiel(1, "Ein unbekanntes Spiel", { igdbId: 77 });
		await absicht(1);
		const e = await schritt(storeMit(1999).client, igdbMit({ 77: null }));
		expect(e).toMatchObject({ mitPreis: 0, ohneTreffer: 1 });
		expect(await stand(1)).toMatchObject({ befund: "ohne_id", preis: null });
		const g = await env.DB.prepare("SELECT store_concept_id AS c, store_concept_am AS am FROM game WHERE id = 1").first<{
			c: string | null;
			am: string | null;
		}>();
		expect(g?.c).toBeNull();
		expect(g?.am).not.toBeNull();
	});

	it("laeuft weiter, wenn IGDB ausfaellt", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		const kaputt = erstelleIgdbClient({ clientId: "id", clientSecret: { offenlegen: () => "g" } as never }, (async () => {
			throw new Error("IGDB weg");
		}) as unknown as typeof fetch);
		const e = await schritt(storeMit(1999).client, kaputt);
		expect(e.mitPreis).toBe(1);
	});

	it("merkt sich 'delistet' und raeumt einen alten Preis weg", async () => {
		await spiel(1, "HITMAN 2", { conceptId: "231840" });
		await absicht(1);
		await env.DB.prepare("UPDATE release SET store_price_cents = 999 WHERE id = 1").run();
		const { client } = fakeStore([
			[/\/concept\//, () => htmlAntwort(conceptSeite("231840", [], { standard: null, angekuendigt: true }))],
		]);
		await schritt(client, igdbOhne());
		expect(await stand(1)).toMatchObject({ befund: "delistet", preis: null });
	});

	it("stempelt eine Concept-Seite, die es gar nicht gibt - statt sie ewig zu wiederholen", async () => {
		// Befund vom 08.10.2026: IGDBs Concept 201129 fuer Dying Light
		// antwortet im deutschen Store mit 302. Weil 302 und "nicht lesbar"
		// denselben Befund ergaben, blieb das Release ungestempelt und der
		// Nachtlauf versuchte es FUENF Naechte lang vergeblich.
		await spiel(1, "Dying Light", { conceptId: "201129" });
		await absicht(1);
		const { client } = fakeStore([[/\/concept\//, () => htmlAntwort("", 302)]]);
		const e = await schritt(client, igdbOhne());

		expect(e).toMatchObject({ geprueft: 1, ohneTreffer: 1 });
		expect(await stand(1)).toMatchObject({ befund: "ohne_id" });
		// Gestempelt heisst: heute nicht noch einmal.
		expect(await repos().store.zuPruefen(10)).toEqual([]);
	});

	it("erkennt einen Titel, den nur der deutsche Store nicht fuehrt", async () => {
		// Dying Light, gemessen am 08.10.2026: 302 in de-de und at-de,
		// 200 mit drei Produkten in en-gb, en-us und fr-fr. Das ist eine
		// Aussage ueber die Region, nicht ueber das Spiel - und es gehoert
		// NICHT in die Nachpflegeliste, weil es nichts einzutragen gibt.
		await spiel(1, "Dying Light", { conceptId: "201129" });
		await absicht(1);
		const { client, aufrufe } = fakeStore([
			[/en-gb\/concept\//, () => htmlAntwort(conceptSeite("201129", [{ id: "EP1018-CUSA02010_00-DL1BASEPSPLUS000", name: "Dying Light" }]))],
			[/\/concept\//, () => htmlAntwort("", 302)],
		]);
		const e = await schritt(client, igdbOhne());

		expect(e).toMatchObject({ geprueft: 1, ohneTreffer: 1 });
		expect(await stand(1)).toMatchObject({ befund: "regional" });
		expect(await repos().store.ohneZuordnung()).toEqual([]);
		// Zwei Anfragen: die deutsche Seite und die eine Gegenprobe.
		expect(aufrufe).toHaveLength(2);
	});

	it("bleibt bei 'ohne_id', wenn auch der andere Store nichts kennt", async () => {
		await spiel(1, "Kaputte Concept-Id", { conceptId: "999999" });
		await absicht(1);
		const { client } = fakeStore([[/\/concept\//, () => htmlAntwort("", 302)]]);
		await schritt(client, igdbOhne());
		expect(await stand(1)).toMatchObject({ befund: "ohne_id" });
		expect((await repos().store.ohneZuordnung()).map((x) => x.titel)).toEqual(["Kaputte Concept-Id"]);
	});

	it("unterscheidet davon eine Seite, die nur gerade nicht lesbar war", async () => {
		await spiel(1, "Irgendein Spiel", { conceptId: "99" });
		await absicht(1);
		const { client } = fakeStore([[/\/concept\//, () => htmlAntwort("<html>nichts</html>")]]);
		await schritt(client, igdbOhne());
		expect(await stand(1)).toMatchObject({ befund: null, wann: null });
		expect(await repos().store.zuPruefen(10)).toHaveLength(1);
	});

	it("behaelt 'im PS-Plus-Katalog', auch wenn es keinen Kaufknopf gibt", async () => {
		// Shadow of the Tomb Raider: Die Basisfassung wird einzeln nicht mehr
		// verkauft, liegt aber im Katalog - fuer die Kaufentscheidung die
		// wichtigere Auskunft als "kein Preis".
		const produktId = "EP0082-CUSA10872_00-SHADOWTOMBRAIDER";
		await spiel(1, "Shadow of the Tomb Raider", { produktId });
		await absicht(1);
		const { client } = fakeStore([
			[
				/\/product\//,
				() =>
					htmlAntwort(
						produktSeite(
							produktId,
							[{ typ: "UPSELL_PS_PLUS_GAME_CATALOG", produktId, preisCents: 0, grundCents: 3999, marke: ["PS_PLUS"] }],
							{ name: "Shadow of the Tomb Raider" },
						),
					),
			],
		]);
		await schritt(client, igdbOhne());
		expect(await stand(1)).toMatchObject({ befund: "ohne_kauf", preis: null, plus: 1 });
	});

	it("merkt sich 'fremd', wenn der Store kein Produkt dieser Plattform fuehrt", async () => {
		// Resident Evil 7 auf PS4: Das Concept fuehrt nur noch die PS5-Fassung
		// und eine Demo. Lieber "unbekannt" als der Preis eines anderen
		// Produkts.
		await spiel(1, "Resident Evil 7: Biohazard", { conceptId: "220037", plattform: "PS4" });
		await absicht(1);
		const { client } = fakeStore([
			[
				/\/concept\//,
				() =>
					htmlAntwort(
						conceptSeite("220037", [{ id: "EP0102-PPSA04401_00-BH70000000000001", name: "RESIDENT EVIL 7 biohazard" }]),
					),
			],
		]);
		const e = await schritt(client, igdbOhne());
		expect(e).toMatchObject({ mitPreis: 0, ohneTreffer: 1 });
		expect(await stand(1)).toMatchObject({ befund: "fremd", preis: null });
	});

	it("loest einen PS4-Release zum Cross-Gen-Produkt auf, statt 'fremd' zu sagen (20j-e)", async () => {
		// Dasselbe Concept, aber Sony nennt fuer das PPSA-Produkt PS4 UND PS5 -
		// so sahen 7 der PS4-Releases mit `fremd` am 07.12.2026 aus.
		const crossGen = "EP0102-PPSA04401_00-BH70000000000001";
		await spiel(1, "Resident Evil 7: Biohazard", { conceptId: "220037", plattform: "PS4" });
		await absicht(1);
		const { client } = fakeStore([
			[
				/\/concept\//,
				() =>
					htmlAntwort(
						conceptSeite("220037", [{ id: crossGen, name: "RESIDENT EVIL 7 biohazard", plattformen: ["PS4", "PS5"] }]),
					),
			],
			[/\/product\//, () => htmlAntwort(produktSeite(crossGen, [{ typ: "ADD_TO_CART", produktId: crossGen, grundCents: 1999 }]))],
		]);
		const e = await schritt(client, igdbOhne());
		expect(e).toMatchObject({ mitPreis: 1, zugeordnet: 1 });
		expect(await stand(1)).toMatchObject({ befund: "preis", produkt: crossGen, preis: 1999 });
	});

	it("fragt fuer PS3 und Vita gar nicht erst - der Web-Store fuehrt sie nicht", async () => {
		// Dreifach gemessen am 03.10.2026: keine PS3-/Vita-Produkte auf den
		// Concept-Seiten, und echte PS3-Produkt-Ids antworten mit 302.
		await spiel(1, "Dragon's Dogma", { plattform: "PS3", conceptId: "235227", igdbId: 77 });
		await spiel(2, "Uncharted: Golden Abyss", { plattform: "PSVITA", igdbId: 78 });
		await absicht(1);
		await absicht(2);
		const { client, aufrufe } = storeMit(1999);
		const e = await schritt(client, igdbMit({ 77: "235227", 78: "235227" }));

		expect(e).toMatchObject({ geprueft: 2, mitPreis: 0, ohneTreffer: 2, anfragen: 0 });
		// Kein einziger Abruf - weder Store noch IGDB.
		expect(aufrufe).toHaveLength(0);
		expect(await stand(1)).toMatchObject({ befund: "plattform", preis: null });
		expect(await stand(2)).toMatchObject({ befund: "plattform", preis: null });
		// Auch die Concept-Frage bleibt aus: kein Stempel am Spiel.
		const g = await env.DB.prepare("SELECT store_concept_am AS am FROM game WHERE id = 2").first<{ am: string | null }>();
		expect(g?.am).toBeNull();
	});

	it("prueft ein einzelnes Release sofort, ohne auf die Frist zu warten", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		await schritt(storeMit(1999).client, igdbOhne());
		// Die Portion sieht es jetzt nicht mehr - die Tagesfrist laeuft.
		expect(await repos().store.zuPruefen(10)).toEqual([]);

		const e = await einesPruefen(repos(), storeMit(1499, { grundCents: 1999 }).client, igdbOhne(), 1);
		expect(e).toMatchObject({ geprueft: 1, mitPreis: 1, imAngebot: 1 });
		expect(await stand(1)).toMatchObject({ preis: 1499, sale: 1 });
	});

	it("meldet null fuer ein Release, das es nicht gibt", async () => {
		await expect(einesPruefen(repos(), storeMit(1999).client, igdbOhne(), 999)).resolves.toBeNull();
	});

	it("fuehrt nur die nachpflegbaren Faelle in der Arbeitsliste", async () => {
		// `ohne_id` laesst sich mit einer Adresse loesen - die anderen nicht.
		await spiel(1, "Ohne Store-Eintrag");
		await spiel(2, "Delistet");
		await spiel(3, "PS3-Titel", { plattform: "PS3" });
		for (const [id, befund] of [[1, "ohne_id"], [2, "delistet"], [3, "plattform"]] as const) {
			await repos().store.befundSchreiben(id, befund);
		}
		const liste = await repos().store.ohneZuordnung();
		expect(liste.map((e) => e.titel)).toEqual(["Ohne Store-Eintrag"]);
	});

	it("laesst PS3 und Vita auch mit altem 'ohne_id' aus der Arbeitsliste", async () => {
		// Nach einem Lauf von vor 21d steht an den PS3-Titeln noch 'ohne_id'.
		// In der Liste waeren das unloesbare Posten - und eine Liste, an der
		// man nicht arbeiten kann, wird ignoriert (Lehre aus 17d).
		await spiel(1, "Alter PS3-Titel", { plattform: "PS3" });
		await spiel(2, "Alter Vita-Titel", { plattform: "PSVITA" });
		await spiel(3, "PS4-Titel");
		for (const id of [1, 2, 3]) await repos().store.befundSchreiben(id, "ohne_id");
		expect((await repos().store.ohneZuordnung()).map((e) => e.titel)).toEqual(["PS4-Titel"]);
	});

	it("holt dieselbe Concept-Seite nicht zweimal", async () => {
		// Cross-Gen: PS4- und PS5-Release eines Spiels teilen ein Concept.
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		await env.DB.prepare("INSERT INTO release (id, game_id, platform, physical_release_status) VALUES (2, 1, 'PS5', 'unbekannt')").run();
		await absicht(2);
		const { client, aufrufe } = storeMit(1999);
		await schritt(client, igdbOhne());
		expect(aufrufe.filter((a) => String(a.url).includes("/concept/"))).toHaveLength(1);
	});

	it("stempelt nach einer unlesbaren Seite NICHT - morgen wieder faellig", async () => {
		await spiel(1, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		const { client } = fakeStore([[/\/concept\//, () => htmlAntwort("<html>nichts</html>")]]);
		const e = await schritt(client, igdbOhne());
		expect(e.geprueft).toBe(0);
		expect(await stand(1)).toMatchObject({ befund: null, wann: null });
		expect(await repos().store.zuPruefen(10)).toHaveLength(1);
	});

	it("kostet ein Serverfehler an einem Release nicht die Portion", async () => {
		await spiel(1, "Erstes Spiel", { conceptId: "100" });
		await spiel(2, "Ghost of Tsushima", { conceptId: "235227" });
		await absicht(1);
		await absicht(2);
		const { client } = fakeStore([
			[/\/concept\/100/, () => htmlAntwort("kaputt", 500)],
			[/\/concept\//, () => htmlAntwort(conceptSeite("235227", [{ id: PRODUKT, name: "Ghost of Tsushima" }]))],
			[/\/product\//, () => htmlAntwort(produktSeite(PRODUKT, [{ typ: "ADD_TO_CART", produktId: PRODUKT }], { name: "Ghost of Tsushima" }))],
		]);
		const e = await schritt(client, igdbOhne());
		expect(e.mitPreis).toBe(1);
		// Das gescheiterte Release bleibt ungestempelt.
		expect(await stand(1)).toMatchObject({ wann: null });
	});

	it("probiert den naechsten Kandidaten, wenn das Standardprodukt nicht kaeuflich ist", async () => {
		// Mass Effect: Andromeda - das Standardprodukt antwortet UNAVAILABLE.
		const tot = "EP0006-CUSA02491_00-MASSEFFECT400000";
		const lebt = "EP0006-CUSA02491_00-ME4RECRUITSTNDRD";
		await spiel(1, "Mass Effect: Andromeda", { conceptId: "227871" });
		await absicht(1);
		const { client } = fakeStore([
			[
				/\/concept\//,
				() =>
					htmlAntwort(
						conceptSeite(
							"227871",
							[
								{ id: tot, name: "Mass Effect: Andromeda" },
								{ id: lebt, name: "Mass Effect: Andromeda Standard Recruit" },
							],
							{ standard: tot },
						),
					),
			],
			[new RegExp(tot), () => htmlAntwort(produktSeite(tot, [{ typ: "UNAVAILABLE", produktId: tot, ohnePreis: true }]))],
			[new RegExp(lebt), () => htmlAntwort(produktSeite(lebt, [{ typ: "ADD_TO_CART", produktId: lebt, grundCents: 1999 }], { name: "Mass Effect: Andromeda Standard Recruit" }))],
		]);
		const e = await schritt(client, igdbOhne());
		expect(e.mitPreis).toBe(1);
		expect(await stand(1)).toMatchObject({ produkt: lebt, preis: 1999, name: "Mass Effect: Andromeda Standard Recruit" });
	});
});

describe("Hoehere Fassung zum gleichen oder tieferen Preis (Nachtrag 20j-d)", () => {
	const EIGEN = "EP9000-PPSA01234_00-DEATHSTRANDING20";
	const DELUXE = "EP9000-PPSA01234_00-DEATHSTRANDINGDX";

	beforeEach(async () => {
		for (const t of ["price_snapshot", "preis_alarm", "digital_entitlement", "plan_entry", "game_event", "release", "game"]) {
			await env.DB.prepare(`DELETE FROM ${t}`).run();
		}
	});

	/** Die Concept-Seite mit Standard und Deluxe; `deluxe` ist [aktuell, regulaer]. */
	const storeMit = (deluxe: [number, number]) =>
		fakeStore([
			[
				/\/concept\//,
				() =>
					htmlAntwort(
						fassungsSeite("10000999", [
							{ id: EIGEN, name: "DEATH STRANDING 2: ON THE BEACH", grundCents: 7999, preisCents: 7999 },
							{ id: DELUXE, name: "DEATH STRANDING 2: ON THE BEACH Digital Deluxe Edition", grundCents: deluxe[1], preisCents: deluxe[0] },
						]),
					),
			],
			[/\/product\//, () => htmlAntwort(produktSeite(EIGEN, [{ typ: "ADD_TO_CART", produktId: EIGEN, grundCents: 7999, preisCents: 7999 }]))],
		]);

	const hoeher = async (id: number) =>
		await env.DB.prepare(
			"SELECT psn_product_id AS produkt, store_price_cents AS preis, store_base_price_cents AS grund, store_is_sale AS sale, " +
				"store_hoeher_id AS hoeherId, store_hoeher_name AS hoeherName, store_eigen_cents AS eigen, store_eigen_grundspiel AS grundspiel " +
				"FROM release WHERE id = ?",
		)
			.bind(id)
			.first();

	const punkte = async (id: number) =>
		(
			await env.DB.prepare("SELECT price_cents, product_id, product_name FROM price_snapshot WHERE release_id = ? ORDER BY id")
				.bind(id)
				.all()
		).results;

	it("nimmt den Preis der hoeheren Fassung, laesst psn_product_id stehen und schreibt kein Ereignis", async () => {
		await spiel(1, "Death Stranding 2: On the Beach", { plattform: "PS5", conceptId: "10000999", produktId: EIGEN });
		await absicht(1);
		const { client, aufrufe } = storeMit([5939, 8999]);
		const e = await schritt(client, igdbOhne());

		expect(e).toMatchObject({ geprueft: 1, mitPreis: 1, imAngebot: 1, zugeordnet: 0 });
		// Eine Seite: die Concept-Seite, keine Produktseite.
		expect(aufrufe).toHaveLength(1);
		expect(await hoeher(1)).toEqual({
			produkt: EIGEN,
			preis: 5939,
			grund: 8999,
			sale: 1,
			hoeherId: DELUXE,
			hoeherName: "DEATH STRANDING 2: ON THE BEACH Digital Deluxe Edition",
			eigen: 7999,
			grundspiel: 1,
		});
		expect(await ereignisse()).toEqual([]);
		expect(await punkte(1)).toEqual([
			{ price_cents: 5939, product_id: DELUXE, product_name: "DEATH STRANDING 2: ON THE BEACH Digital Deluxe Edition" },
		]);
	});

	it("nach dem Sale gilt von selbst wieder die eigene Fassung", async () => {
		await spiel(1, "Death Stranding 2: On the Beach", { plattform: "PS5", conceptId: "10000999", produktId: EIGEN });
		await absicht(1);
		await schritt(storeMit([5939, 8999]).client, igdbOhne());
		await fristAbgelaufen();
		await schritt(storeMit([8999, 8999]).client, igdbOhne());

		expect(await hoeher(1)).toMatchObject({ produkt: EIGEN, preis: 7999, sale: 0, hoeherId: null, hoeherName: null, eigen: null });
		expect(await punkte(1)).toEqual([
			{ price_cents: 5939, product_id: DELUXE, product_name: "DEATH STRANDING 2: ON THE BEACH Digital Deluxe Edition" },
			{ price_cents: 7999, product_id: EIGEN, product_name: null },
		]);
	});

	it("schreibt beim ersten Lauf mit Produkt-Id einen Punkt, auch wenn der Preis gleich bleibt", async () => {
		await spiel(1, "Death Stranding 2: On the Beach", { plattform: "PS5", conceptId: "10000999", produktId: EIGEN });
		await absicht(1);
		// Ein Punkt aus der Zeit vor Migration 0046 - ohne Produkt-Id.
		await env.DB.prepare(
			"INSERT INTO price_snapshot (release_id, channel, source, price_cents, is_sale, currency, captured_at) VALUES (1, 'psn_store', 'psn', 7999, 0, 'EUR', datetime('now', '-1 day'))",
		).run();
		await schritt(storeMit([8999, 8999]).client, igdbOhne());
		expect(await punkte(1)).toEqual([
			{ price_cents: 7999, product_id: null, product_name: null },
			{ price_cents: 7999, product_id: EIGEN, product_name: null },
		]);
	});

	describe("Preisalarm", () => {
		/** Drei alte Store-Punkte zu 79,99, 60 bis 40 Tage alt; `mitProdukt` setzt die Id am juengsten. */
		const alteReihe = async (mitProdukt: boolean) => {
			for (const [tage, produkt] of [[60, null], [50, null], [40, mitProdukt ? EIGEN : null]] as const) {
				await env.DB.prepare(
					"INSERT INTO price_snapshot (release_id, channel, source, price_cents, is_sale, currency, captured_at, product_id) " +
						`VALUES (1, 'psn_store', 'psn', 7999, 0, 'EUR', datetime('now', '-${tage} days'), ?)`,
				)
					.bind(produkt)
					.run();
			}
		};
		const alarme = async () =>
			(await env.DB.prepare("SELECT art, preis_cents, vorher_cents, fassung_name FROM preis_alarm").all()).results;

		beforeEach(async () => {
			// Ohne Disc alarmiert der Store-Kanal.
			await spiel(1, "Death Stranding 2: On the Beach", { plattform: "PS5", conceptId: "10000999", produktId: EIGEN, disc: "nein" });
			await absicht(1);
		});

		it("meldet beim ersten Lauf nach dem Deploy kein Allzeittief der hoeheren Fassung", async () => {
			await alteReihe(false);
			await schritt(storeMit([5939, 8999]).client, igdbOhne());
			expect(await alarme()).toEqual([]);
		});

		it("meldet es, sobald ein frueherer Punkt eine Produkt-Id traegt, und nennt die Fassung", async () => {
			await alteReihe(true);
			await schritt(storeMit([5939, 8999]).client, igdbOhne());
			expect(await alarme()).toEqual([
				{ art: "tief", preis_cents: 5939, vorher_cents: 7999, fassung_name: "DEATH STRANDING 2: ON THE BEACH Digital Deluxe Edition" },
			]);
		});

		it("faengt die Grenze nicht ab", async () => {
			await alteReihe(false);
			await env.DB.prepare("UPDATE release SET preis_grenze_cents = 6000, preis_grenze_am = datetime('now', '-1 day') WHERE id = 1").run();
			await schritt(storeMit([5939, 8999]).client, igdbOhne());
			expect(await alarme()).toMatchObject([{ art: "grenze", preis_cents: 5939, vorher_cents: 6000 }]);
		});
	});

	it("der Einzelabruf im Worker liest nur die Produktseite und nimmt die eigene Fassung", async () => {
		await spiel(1, "Death Stranding 2: On the Beach", { plattform: "PS5", conceptId: "10000999", produktId: EIGEN });
		const { client, aufrufe } = storeMit([5939, 8999]);
		await einesPruefen(repos(), client, igdbOhne(), 1);
		expect(aufrufe.map((a) => a.url)).toEqual([expect.stringContaining("/product/")]);
		expect(await hoeher(1)).toMatchObject({ produkt: EIGEN, preis: 7999, hoeherId: null, eigen: null, grundspiel: null });
	});

	it("faellt auf die Produktseite zurueck, wenn die Concept-Seite fehlt (302)", async () => {
		await spiel(1, "Death Stranding 2: On the Beach", { plattform: "PS5", conceptId: "10000999", produktId: EIGEN });
		await absicht(1);
		const { client, aufrufe } = fakeStore([
			[/\/concept\//, () => htmlAntwort("", 302)],
			[/\/product\//, () => htmlAntwort(produktSeite(EIGEN, [{ typ: "ADD_TO_CART", produktId: EIGEN, grundCents: 7999, preisCents: 7999 }]))],
		]);
		await schritt(client, igdbOhne());
		expect(aufrufe).toHaveLength(2);
		expect(await hoeher(1)).toMatchObject({ produkt: EIGEN, preis: 7999, hoeherId: null });
	});

	it("die Schreibroute nimmt hoeher fehlend und null gleich - beides heisst: die eigene gilt", async () => {
		await spiel(1, "Death Stranding 2: On the Beach", { plattform: "PS5", conceptId: "10000999", produktId: EIGEN });
		await spiel(2, "Death Stranding 2: On the Beach", { plattform: "PS4", conceptId: "10000999", produktId: EIGEN });
		await env.DB.prepare("UPDATE release SET store_hoeher_id = ?, store_eigen_cents = 1 WHERE id IN (1, 2)").bind(DELUXE).run();
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => igdbOhne(),
			() => erstelleEbayClient(null),
		);
		const preis = { produktId: EIGEN, produktName: null, preisCents: 7999, grundpreisCents: 7999, waehrung: "EUR", istSale: false, imPlusKatalog: false };
		const antwort = await app.request(
			"/api/sync/store/ergebnisse",
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ergebnisse: [{ releaseId: 1, preis }, { releaseId: 2, preis: { ...preis, hoeher: null, eigenGrundspiel: null } }] }),
			},
			env,
		);
		expect(antwort.status).toBe(200);
		expect(await hoeher(1)).toMatchObject({ hoeherId: null, eigen: null, grundspiel: null });
		expect(await hoeher(2)).toMatchObject({ hoeherId: null, eigen: null, grundspiel: null });
	});

	it("die Schreibroute weist eine hoehere Fassung mit der eigenen Id oder ohne Preis ab", async () => {
		await spiel(1, "Death Stranding 2: On the Beach", { plattform: "PS5", conceptId: "10000999", produktId: EIGEN });
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => igdbOhne(),
			() => erstelleEbayClient(null),
		);
		const preis = { produktId: EIGEN, produktName: null, preisCents: 5939, grundpreisCents: 8999, waehrung: "EUR", istSale: true, imPlusKatalog: false };
		for (const hoeher of [{ produktId: EIGEN, produktName: null, eigenCents: 7999 }, { produktId: DELUXE, produktName: null }]) {
			const antwort = await app.request(
				"/api/sync/store/ergebnisse",
				{ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ergebnisse: [{ releaseId: 1, preis: { ...preis, hoeher } }] }) },
				env,
			);
			expect(antwort.status).toBe(400);
		}
	});
});
