import { createExecutionContext, env } from "cloudflare:test";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { erstelleStoreClient } from "../src/psn/store";
import { conceptSeite, htmlAntwort, produktSeite } from "./store-fake";
import { marktLauf } from "../src/sync/markt-lauf";
import { storeLauf } from "../src/sync/store-lauf";
import { createApp, createScheduled } from "../src/index";
import { createRepositories } from "../src/db";
import { Geheimnis } from "../src/domain/secret";
import { erstelleEbayClient } from "../src/ebay/client";
import { erstelleIgdbClient } from "../src/igdb/client";
import { erstellePsnClient } from "../src/psn/client";
import { CRON_PSN, CRON_WARTUNG } from "../src/sync/cron";
import { spielRoh } from "./igdb-fake";
import { TOKEN_ANTWORT, fakeFetch, jsonAntwort, redirectAntwort, trophySeite } from "./psn-fake";

/**
 * Dichtheitspruefung.
 *
 * Weder NPSSO noch Refresh- oder Access Token noch IGDB-Client-Secret oder
 * Twitch-Token duerfen jemals in einer API-Antwort oder im Log auftauchen -
 * auch nicht gekuerzt. Der Test faehrt jede Route an, auch in den
 * Fehlerfaellen, und sucht in allen Ausgaben nach Markierungswerten.
 */

const MARKIERUNGEN = {
	npsso: "MARKIERUNG-NPSSO-7f3a91",
	ebaySecret: "MARKIERUNG-EBAYSECRET-3d9f15",
	ebayToken: "MARKIERUNG-EBAYTOKEN-8a2c76",
	refresh: "MARKIERUNG-REFRESH-2b8c04",
	access: "MARKIERUNG-ACCESS-e51d67",
	igdbSecret: "MARKIERUNG-IGDBSECRET-9c1d22",
	twitchToken: "MARKIERUNG-TWITCH-4e7a08",
	/**
	 * Der Koerper einer PSN-Fehlerantwort (Stufe 18e). Eigener Wert, damit ein
	 * Fund diesen Weg benennt und nicht den Access Token - hier geht es darum,
	 * dass aus der FREMDEN Antwort nichts in Meldung, Log oder Verlauf kommt.
	 */
	psnFehlerkoerper: "MARKIERUNG-PSNKOERPER-6b4e30",
};

const ALLE = Object.values(MARKIERUNGEN);

/** Prueft auch auf Teilzeichenketten ab acht Zeichen. */
function istDicht(text: string): { dicht: boolean; fund?: string } {
	for (const wert of ALLE) {
		if (text.includes(wert)) return { dicht: false, fund: wert };
		for (let laenge = wert.length; laenge >= 8; laenge--) {
			if (text.includes(wert.slice(0, laenge))) {
				return { dicht: false, fund: wert.slice(0, laenge) };
			}
		}
	}
	return { dicht: true };
}

const markiertesToken = {
	...TOKEN_ANTWORT,
	access_token: MARKIERUNGEN.access,
	refresh_token: MARKIERUNGEN.refresh,
};

function psnMarkiert() {
	return erstellePsnClient(
		fakeFetch([
			[/oauth\/authorize/, () => redirectAntwort("v3.code-markierung")],
			[/oauth\/token/, () => jsonAntwort(markiertesToken)],
			[/trophyTitles/, () => new Response(trophySeite(0, 5))],
		]).fetch,
	);
}

const IGDB_ZUGANG = { clientId: "igdb-client-id", clientSecret: new Geheimnis(MARKIERUNGEN.igdbSecret) };

const EBAY_ZUGANG = { clientId: "ebay-client-id", clientSecret: new Geheimnis(MARKIERUNGEN.ebaySecret) };

/** eBay-Client mit markiertem Token, Erfolgspfad. */
function ebayMarkiert() {
	return erstelleEbayClient(
		EBAY_ZUGANG,
		fakeFetch([
			[/oauth2\/token/, () => jsonAntwort({ access_token: MARKIERUNGEN.ebayToken, expires_in: 7200 })],
			[/item_summary\/search/, () => jsonAntwort({ itemSummaries: [{ title: "Killzone 3 PS3" }] })],
		]).fetch,
	);
}

/**
 * Store-Client mit gewoehnlichen Seiten.
 *
 * Der Store braucht keine Zugangsdaten, hier gibt es also nichts zu
 * markieren: Der Produktname IST Anzeigetext und soll durchgereicht werden -
 * ihn mit einer Markierung zu fuellen hiesse, das Durchreichen selbst als
 * Leck zu zaehlen. Geprueft wird stattdessen der Erfolgspfad als Ganzes
 * (nichts aus dem Zugang darf mitkommen); Fremdtext aus FEHLERN deckt
 * `storeKaputt` ab.
 */
function storeMarkiert() {
	const produktId = "EP9000-CUSA00001_00-X000000000000001";
	return erstelleStoreClient(
		fakeFetch([
			[/\/concept\//, () => htmlAntwort(conceptSeite("1", [{ id: produktId, name: "Bloodborne" }]))],
			[
				/\/product\//,
				() => htmlAntwort(produktSeite(produktId, [{ typ: "ADD_TO_CART", produktId }], { name: "Bloodborne" })),
			],
		]).fetch,
	);
}

/** Store-Client, der mit einem Fehlertext voller Markierungen antwortet. */
function storeKaputt() {
	return erstelleStoreClient(
		fakeFetch([[/store\.playstation\.com/, () => new Response(`Fehler ${MARKIERUNGEN.refresh}`, { status: 500 })]]).fetch,
	);
}

/** eBay-Client, der die Markierungen im Fehlertext zurueckwirft. */
function ebayKaputt(status: number) {
	return erstelleEbayClient(
		EBAY_ZUGANG,
		fakeFetch([
			[/oauth2\/token/, () =>
				status === 401
					? jsonAntwort({ error: `abgelehnt ${MARKIERUNGEN.ebaySecret}` }, 400)
					: jsonAntwort({ access_token: MARKIERUNGEN.ebayToken, expires_in: 7200 })],
			[/item_summary\/search/, () => new Response(`Fehler ${MARKIERUNGEN.ebayToken}`, { status })],
		]).fetch,
	);
}

/** IGDB-Client mit markiertem Token, Erfolgspfad. */
function igdbMarkiert() {
	return erstelleIgdbClient(
		IGDB_ZUGANG,
		fakeFetch([
			[/id\.twitch\.tv/, () => jsonAntwort({ access_token: MARKIERUNGEN.twitchToken, expires_in: 5000000 })],
			[/api\.igdb\.com/, () => jsonAntwort([spielRoh()])],
		]).fetch,
		async () => {},
	);
}

/** IGDB-Client, bei dem Twitch und IGDB die Markierungen im Fehlertext zurueckwerfen. */
function igdbKaputt(status: number) {
	return erstelleIgdbClient(
		IGDB_ZUGANG,
		fakeFetch([
			[/id\.twitch\.tv/, () => jsonAntwort({ message: `abgelehnt ${MARKIERUNGEN.igdbSecret}` }, 403)],
			[/api\.igdb\.com/, () => new Response(`Fehler ${MARKIERUNGEN.twitchToken}`, { status })],
		]).fetch,
		async () => {},
	);
}

/** IGDB-Client, bei dem Twitch das Token liefert, IGDB aber scheitert. */
function igdbAbrufKaputt(status: number) {
	return erstelleIgdbClient(
		IGDB_ZUGANG,
		fakeFetch([
			[/id\.twitch\.tv/, () => jsonAntwort({ access_token: MARKIERUNGEN.twitchToken, expires_in: 5000000 })],
			[/api\.igdb\.com/, () => new Response(`Fehler ${MARKIERUNGEN.twitchToken}`, { status })],
		]).fetch,
		async () => {},
	);
}

const IGDB_ROUTEN = (app: ReturnType<typeof createApp>) => [
	ruf(app, "/api/igdb/search?q=bloodborne"),
	ruf(app, "/api/igdb/status"),
	ruf(app, "/api/igdb/offen"),
	ruf(app, "/api/igdb/abgleich", { method: "POST" }),
	ruf(app, "/api/igdb/auffrischen", { method: "POST" }),
	ruf(app, "/api/igdb/physisch", { method: "POST" }),
	ruf(app, "/api/igdb/bundle/1001/inhalt"),
	// Nachtrag f1j: Zuordnen mit einem Spiel aus IGDB - der Abruf laeuft ueber denselben Client.
	ruf(app, "/api/scan/4006381333931/assign", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ ziele: [{ igdbId: 1001, plattform: "PS4" }], anhaengen: true }),
	}),
	ruf(app, "/api/unmatched/spiel/1/link", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ igdbId: 1001 }),
	}),
	ruf(app, "/api/unmatched/spiel/1/link", { method: "DELETE" }),
	ruf(app, "/api/plans", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ art: "wunsch", igdbId: 1001 }),
	}),
	ruf(app, "/api/unmatched/spiel/1/ablehnen", { method: "POST" }),
	ruf(app, "/api/unmatched/spiel/1/suchen", { method: "POST" }),
	// Stufe 11: Import und Nachpflege. Lauf 1 / Zeile 1 entstehen im beforeEach.
	ruf(app, "/api/unmatched?abgelehnte=1"),
	ruf(app, "/api/unmatched/plan_wunsch/1/link", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ igdbId: 1001 }),
	}),
	ruf(app, "/api/imports/wishlist"),
	ruf(app, "/api/imports/wishlist/1"),
	ruf(app, "/api/imports/wishlist/1?gruppe=unklar"),
	ruf(app, "/api/imports/wishlist/1/abgleich", { method: "POST" }),
	ruf(app, "/api/imports/wishlist/1/uebernehmen", { method: "POST" }),
	ruf(app, "/api/imports/wishlist/1/zeilen/1/entscheiden", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ aktion: "igdb", igdbId: 1001 }),
	}),
	// Stufe 18t-b: Kaeufe ohne Spiel - der Kauf entsteht im beforeEach.
	ruf(app, "/api/psn/kaeufe/kandidaten?entitlementId=E-ERFUNDEN&plattform=PS4"),
	ruf(app, "/api/psn/kaeufe/kandidaten?entitlementId=E-ERFUNDEN&plattform=PS4&q=bloodborne"),
	ruf(app, "/api/psn/kaeufe/uebernehmen", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ entitlementId: "E-ERFUNDEN", plattform: "PS4", ziel: { art: "neu", igdbId: 1001 } }),
	}),
	// Nachtrag 18t-c: Vermerken am vorhandenen Release und sein Zuruecknehmen.
	ruf(app, "/api/psn/kaeufe/uebernehmen", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ entitlementId: "E-ERFUNDEN", plattform: "PS4", ziel: { art: "vermerken", releaseId: 1 } }),
	}),
	ruf(app, "/api/psn/kaeufe/zuruecknehmen", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ entitlementId: "E-ERFUNDEN", plattform: "PS4", berechtigungId: null }),
	}),
];

/** PSN-Client, der ueberall scheitert - fuer die Fehlerpfade. */
function psnKaputt() {
	return erstellePsnClient(
		fakeFetch([
			[/oauth\/authorize/, () => new Response(null, { status: 403 })],
			[/oauth\/token/, () => jsonAntwort({ error: "invalid_grant" }, 400)],
			[/trophyTitles/, () => new Response(null, { status: 500 })],
		]).fetch,
	);
}

/**
 * PSN, dessen Anmeldung klappt und dessen Fehlerantworten MARKIERTEN Text im
 * Koerper tragen (Stufe 18e).
 *
 * Seit 18e geht der Text von `PsnAbrufError` woertlich in Meldung, Log und
 * Verlauf - er ist eine eigene Schablone plus Statuscode. Dieser Fake haelt
 * fest, dass dabei nichts aus der Antwort mitkommt: Wer die Schablone spaeter
 * um den Antwortkoerper erweitert, faellt hier auf.
 */
function psnFehlertextMarkiert() {
	return erstellePsnClient(
		fakeFetch([
			[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
			[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
			[/trophyTitles/, () => new Response(`Fehler: ${MARKIERUNGEN.psnFehlerkoerper}`, { status: 503 })],
			[/gamelist\/v2/, () => new Response(`Fehler: ${MARKIERUNGEN.psnFehlerkoerper}`, { status: 503 })],
			[/graphql/, () => new Response(`Fehler: ${MARKIERUNGEN.psnFehlerkoerper}`, { status: 403 })],
		]).fetch,
	);
}

/**
 * PSN, das die Erneuerung mit MARKIERTEM Koerper ablehnt (Nachtrag 18q-c) und
 * dann ueber das NPSSO anmeldet - oder auch das ablehnt.
 */
function psnRueckfallMarkiert(npssoGeht: boolean) {
	const { fetch, aufrufe } = fakeFetch([
		[
			/oauth\/authorize/,
			() =>
				npssoGeht
					? redirectAntwort("v3.code-markierung")
					: new Response(`Fehler: ${MARKIERUNGEN.psnFehlerkoerper}`, { status: 403 }),
		],
		[
			/oauth\/token/,
			() =>
				String(aufrufe[aufrufe.length - 1].init?.body).includes("grant_type=refresh_token")
					? new Response(`Fehler: ${MARKIERUNGEN.psnFehlerkoerper}`, { status: 400 })
					: jsonAntwort(markiertesToken),
		],
		[/trophyTitles/, () => new Response(trophySeite(0, 5))],
	]);
	return erstellePsnClient(fetch);
}

let ausgabe: string[] = [];

beforeEach(async () => {
	ausgabe = [];
	for (const stufe of ["log", "info", "warn", "error", "debug"] as const) {
		vi.spyOn(console, stufe).mockImplementation((...args: unknown[]) => {
			ausgabe.push(args.map((a) => String(a)).join(" "));
		});
	}
	await env.DB.batch([
		env.DB.prepare("DELETE FROM psn_raw_response"),
		env.DB.prepare("DELETE FROM psn_sync_run"),
		env.DB.prepare("DELETE FROM psn_credentials"),
		env.DB.prepare("DELETE FROM igdb_candidate"),
		env.DB.prepare("DELETE FROM wishlist_import"),
		env.DB.prepare("DELETE FROM plan_entry"),
		env.DB.prepare("DELETE FROM game"),
		env.DB.prepare("DELETE FROM release"),
		// Ein Kauf ohne Spiel (Stufe 18t-b), damit Kandidaten und Uebernehmen
		// bis zu IGDB kommen - sonst antworten sie 404 und pruefen nichts.
		env.DB.prepare("DELETE FROM psn_purchase_hidden"),
		env.DB.prepare("DELETE FROM psn_purchase_open"),
		env.DB.prepare(
			"INSERT INTO psn_purchase_open (entitlement_id, platform, title_name, first_seen_at, last_seen_at) " +
				"VALUES ('E-ERFUNDEN', 'PS4', 'Bloodborne Erfunden', '2026-11-29 01:00:00', '2026-11-29 01:00:00')",
		),
		env.DB.prepare(
			"INSERT INTO game (id, title, sort_title, store_concept_id) VALUES (1, 'Bloodborne', 'bloodborne', '1')",
		),
		// Ein Release mit offenem Wunsch, damit der Store-Schritt wirklich
		// laeuft - sonst faehrt die Route ins Leere und prueft nichts.
		env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (1, 1, 'PS4')"),
		env.DB.prepare(
			"INSERT INTO plan_entry (id, kind, release_id, origin, status) VALUES (2, 'wunsch', 1, 'manuell', 'offen')",
		),
		env.DB.prepare("INSERT INTO plan_entry (id, kind, title_raw, origin) VALUES (1, 'wunsch', 'Nur Text', 'manuell')"),
		env.DB.prepare("INSERT INTO wishlist_import (id, form) VALUES (1, 'einfach')"),
		env.DB.prepare("INSERT INTO wishlist_import_line (id, import_id, position, title, originals) VALUES (1, 1, 1, 'Bloodborne', '[\"Bloodborne\"]')"),
	]);
});

afterEach(() => vi.restoreAllMocks());

/** Ruft eine Route auf und gibt den Antworttext zurueck. */
async function ruf(
	app: ReturnType<typeof createApp>,
	pfad: string,
	init?: RequestInit,
): Promise<string> {
	const antwort = await app.request(pfad, init, env);
	return antwort.text();
}

describe("Dichtheitsprüfung", () => {
	it("erkennt eine Markierung ueberhaupt - Gegenprobe", () => {
		expect(istDicht(`etwas ${MARKIERUNGEN.npsso} hier`).dicht).toBe(false);
		expect(istDicht(`Anfang ${MARKIERUNGEN.refresh.slice(0, 10)} Rest`).dicht).toBe(false);
		expect(istDicht("voellig harmloser Text").dicht).toBe(true);
	});

	/** Hintergrundbild (Nachtrag f2l): mit Verknuepfung, sonst fragten die Routen IGDB gar nicht. */
	it("haelt die Routen des Hintergrundbilds dicht, mit und ohne Fehler", async () => {
		await env.DB.prepare("UPDATE game SET igdb_id = 1001 WHERE id = 1").run();
		const kaputt = [igdbKaputt(500), igdbAbrufKaputt(500), igdbAbrufKaputt(429), igdbAbrufKaputt(401)];
		// Der Erfolg zuletzt: Danach gilt das Spiel als gesucht.
		for (const [igdb, erwartet] of [...kaputt.map((i) => [i, 503] as const), [igdbMarkiert(), 200] as const]) {
			const app = createApp(psnMarkiert, () => igdb);
			for (const [pfad, init] of [
				["/api/games/1/hintergrund/bilder", undefined],
				["/api/games/1/hintergrund/suchen", { method: "POST" }],
			] as const) {
				const antwort = await app.request(pfad, init, env);
				expect(antwort.status, pfad).toBe(erwartet);
				expect(istDicht(await antwort.text())).toEqual({ dicht: true });
			}
		}
		const gewaehlt = await ruf(createApp(psnMarkiert, igdbMarkiert), "/api/games/1/hintergrund", {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ wahl: "nutzer", bild: "ar_erfunden" }),
		});
		expect(gewaehlt).toContain("ar_erfunden");
		expect(istDicht(gewaehlt)).toEqual({ dicht: true });
		expect(istDicht(ausgabe.join("\n"))).toEqual({ dicht: true });
	});

	it("gibt auf keiner Route ein Geheimnis heraus - Erfolgspfad", async () => {
		const igdb = igdbMarkiert();
		const ebay = ebayMarkiert();
		const store = storeMarkiert();
		const app = createApp(psnMarkiert, () => igdb, () => ebay, undefined, () => store);

		const antworten = [
			await ruf(app, "/api/sync/store", { method: "POST" }),
			await ruf(app, "/api/sync/store"),
			await ruf(app, "/api/sync/store/offen"),
			await ruf(app, "/api/sync/store/1", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ adresse: "https://store.playstation.com/de-de/concept/1" }),
			}),
			// Die Fassungsliste (Nachtrag 20j-c) reicht Produktnamen durch.
			await ruf(app, "/api/sync/store/1/fassungen"),
			await ruf(app, "/api/settings/npsso", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ npsso: MARKIERUNGEN.npsso }),
			}),
			await ruf(app, "/api/sync", { method: "POST" }),
			await ruf(app, "/api/sync/status"),
			// Die Kaeufe ohne Spiel in der Sammlung (Stufe 18t), seit 18t-b mit
			// Ausblenden, Zurueckholen und Uebernehmen.
			await ruf(app, "/api/psn/kaeufe-offen"),
			await ruf(app, "/api/psn/kaeufe/ausblenden", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ kaeufe: [{ entitlementId: "E-ERFUNDEN", plattform: "PS4" }] }),
			}),
			await ruf(app, "/api/psn/kaeufe/einblenden", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ kaeufe: [{ entitlementId: "E-ERFUNDEN", plattform: "PS4" }] }),
			}),
			await ruf(app, "/api/psn/kaeufe/kandidaten?entitlementId=E-ERFUNDEN&plattform=PS4"),
			await ruf(app, "/api/psn/kaeufe/uebernehmen", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ entitlementId: "E-ERFUNDEN", plattform: "PS4", ziel: { art: "neu", igdbId: 1001 } }),
			}),
			await ruf(app, "/api/psn/kaeufe/uebernehmen", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ entitlementId: "E-ERFUNDEN", plattform: "PS4", ziel: { art: "vermerken", releaseId: 1 } }),
			}),
			await ruf(app, "/api/psn/kaeufe/zuruecknehmen", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ entitlementId: "E-ERFUNDEN", plattform: "PS4", berechtigungId: null }),
			}),
			// Die Betriebswarnungen (Stufe 18m) tragen die Meldung des Nachtlaufs.
			await ruf(app, "/api/betrieb/warnungen"),
			await ruf(app, "/api/health"),
			await ruf(app, "/api/games?owned=physisch&search=x"),
			await ruf(app, "/api/games/1"),
			await ruf(app, "/api/physical-copies"),
			await ruf(app, "/api/physical-copies", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ releaseId: 1, zustand: "gut" }),
			}),
			await ruf(app, "/api/digital-entitlements", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ releaseId: 1, quelle: "kauf" }),
			}),
			await ruf(app, "/api/releases/1", { method: "DELETE" }),
			await ruf(app, "/api/releases/1/play-status", {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ status: "am_spielen" }),
			}),
			await ruf(app, "/api/plans?kind=wunsch&status=alle"),
			await ruf(app, "/api/plans", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ art: "wunsch", titel: "Arbeitstitel" }),
			}),
			await ruf(app, "/api/plans/1", {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ favorit: true }),
			}),
			await ruf(app, "/api/plans/reorder", {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ art: "todo", orderedIds: [1] }),
			}),
			await ruf(app, "/api/plans/1", { method: "DELETE" }),
			await ruf(app, "/api/backlog-candidates"),
			// Stufe 19a: das Dashboard liest breit - Kennzahlen, Zugang, Verlauf.
			await ruf(app, "/api/stats"),
			await ruf(app, "/api/gaps?verworfene=1&unbekannte=1"),
			await ruf(app, "/api/gaps/1/verwerfen", { method: "POST" }),
			// Nachtrag f1r: Recherche-Hinweise einlesen und zuruecknehmen, auch der Fehlerpfad.
			await ruf(app, "/api/gaps/hinweise", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					format: "trophytracker-disc-hinweise",
					version: 1,
					hinweise: [{ releaseId: 1, tendenz: "unklar", grund: "erfunden", quelle: "https://example.org/" }],
				}),
			}),
			await ruf(app, "/api/gaps/hinweise", { method: "POST", headers: { "content-type": "application/json" }, body: "{" }),
			await ruf(app, "/api/gaps/hinweise/2026-12-09T00%3A00%3A00.000Z", { method: "DELETE" }),
			await ruf(app, "/api/releases/1", {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ discFassung: "nein" }),
			}),
			await ruf(app, "/api/export/luecken.csv"),
			// Barcode (Stufe 17): Treffer, unbekannter Code, Zuordnen und die Fehlerpfade.
			await ruf(app, "/api/scan", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ean: "4006381333931" }),
			}),
			await ruf(app, "/api/scan", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ean: "4006381333913" }),
			}),
			// Stufe 17c: die Live-Aufloesung, Erfolg und Fehlerpfade.
			await ruf(app, "/api/scan/4006381333931/online"),
			await ruf(app, "/api/scan/4006381333931/assign", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ releaseId: 1 }),
			}),
			await ruf(app, "/api/scan/4006381333931/assign", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ spielId: 999, plattform: "PS4" }),
			}),
			await ruf(app, "/api/scan/4006381333931", { method: "DELETE" }),
			await ruf(app, "/api/deviations"),
			await ruf(app, "/api/review/queue"),
			await ruf(app, "/api/review/progress"),
			await ruf(app, "/api/review/1/decide", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ aktion: "unveraendert" }),
			}),
			await ruf(app, "/api/export/backup.json"),
			await ruf(app, "/api/export/sammlung.csv"),
			await ruf(app, "/api/export/trophaeen.csv"),
			// Angebotskorrektur (Stufe 20h), auch die Fehlerpfade: 409 ohne
			// vorliegendes Angebot, 404 ohne Sperrlisteneintrag, 400 bei
			// unbrauchbarer Kennung.
			await ruf(app, "/api/sync/markt/verwerfen", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ releaseId: 1, itemId: "110000000001" }),
			}),
			await ruf(app, "/api/sync/markt/verwerfen", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ releaseId: 1, itemId: "keine-kennung" }),
			}),
			await ruf(app, "/api/sync/markt/verwerfen/ruecknahme", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ releaseId: 1, itemId: "110000000001" }),
			}),
			await ruf(app, "/api/sync/markt/verwerfen/1"),
			// Die Routen der Markt-Action (Stufe 20i), mit Fehlerpfaden.
			await ruf(app, "/api/sync/markt/lage"),
			await ruf(app, "/api/sync/markt/ergebnisse", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ergebnisse: [{ releaseId: 1, rohangebote: 0, angebote: { markt: { preis: null, beleg: null } } }] }),
			}),
			await ruf(app, "/api/sync/markt/ergebnisse", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ergebnisse: "kaputt" }),
			}),
			await ruf(app, "/api/sync/markt/ausgang", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ art: "ende", geprueft: 0, mitPreis: 0, discBelegt: 0, ohneAngebot: 0, fehler: "zugang" }),
			}),
			// Die Routen der Store-Action (Stufe 20j), mit Fehlerpfaden - die
			// Concept-Route ruft IGDB und ist damit auch ein IGDB-Pfad.
			await ruf(app, "/api/sync/store/lage"),
			await ruf(app, "/api/sync/store/concepts", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ releaseIds: [1, 2, 3] }),
			}),
			await ruf(app, "/api/sync/store/ergebnisse", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ergebnisse: [{ releaseId: 1, befund: "delistet", nurKatalog: false }] }),
			}),
			await ruf(app, "/api/sync/store/ergebnisse", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ ergebnisse: "kaputt" }),
			}),
			await ruf(app, "/api/sync/store/ausgang", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ art: "ende", geprueft: 0, mitPreis: 0, imAngebot: 0, imPlusKatalog: 0, zugeordnet: 0, ohneTreffer: 0, fehler: "app" }),
			}),
			// Der Preisverlauf (Stufe 20f): die eine lesende Route auf price_snapshot.
			await ruf(app, "/api/releases/1/preise"),
			await ruf(app, "/api/releases/0/preise"),
			await ruf(app, "/api/backup/status"),
			await ruf(app, "/api/backup/vermerk", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ zeitpunkt: "2026-09-14T03:17:00Z", commit: "abc1234" }),
			}),
			...(await Promise.all(IGDB_ROUTEN(app))),
		];

		for (const text of antworten) {
			expect(istDicht(text), `Leck in: ${text.slice(0, 200)}`).toMatchObject({ dicht: true });
		}
	});

	it("schreibt aus dem Cron kein Geheimnis ins Log - Erfolg und Fehlerpfade (Stufe 18)", async () => {
		// Der Cron ist der einzige Pfad, der von sich aus console.log ruft
		// (observability.logs ist an). Erst ein voller Lauf mit markierten
		// Token, dann PSN und IGDB, die Markierungen im Fehlertext zurueckwerfen.
		await createRepositories(env.DB, env.NPSSO_KEY).credentials.npssoSpeichern(new Geheimnis(MARKIERUNGEN.npsso));
		const ctx = createExecutionContext();
		const ereignis = { scheduledTime: Date.now(), cron: CRON_PSN, noRetry() {} };

		const gut = createScheduled(psnMarkiert, () => igdbMarkiert());
		for (let i = 0; i < 6; i++) await gut(ereignis, env, ctx);

		await env.DB.prepare("DELETE FROM psn_sync_run").run();
		// Beide Fenster: Der PSN-Eintrag fasst IGDB gar nicht an (Stufe 18e),
		// die Fehlerpfade von IGDB gehoeren also an den Wartungs-Eintrag.
		const wartung = { ...ereignis, cron: CRON_WARTUNG };
		for (const igdb of [() => igdbKaputt(500), () => igdbAbrufKaputt(429)]) {
			await createScheduled(psnKaputt, igdb)(ereignis, env, ctx);
			await createScheduled(psnKaputt, igdb)(wartung, env, ctx);
		}

		// Der Store laeuft seit 20j als Action und wirft hier einen Fehlertext
		// voller Markierungen zurueck (Stufe 21). In Ergebnis und Verlauf darf
		// davon nichts - ein Abruffehler laesst das Release nur faellig.
		await env.DB.batch([
			env.DB.prepare("INSERT OR IGNORE INTO game (id, title, sort_title, store_concept_id) VALUES (9002, 'Erfunden', 'erfunden', '1')"),
			env.DB.prepare("INSERT OR IGNORE INTO release (id, game_id, platform) VALUES (9002, 9002, 'PS4')"),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', 9002, 'manuell', 'offen')"),
		]);
		const storeApp = createApp(psnKaputt, () => igdbMarkiert());
		const storeErgebnis = await storeLauf((pfad, init) => Promise.resolve(storeApp.request(pfad, init, env)), storeKaputt());
		// Sonst bewiese der Lauf nichts: Der Store muss gefragt und gescheitert sein.
		expect(storeErgebnis.uebersprungen).toBeGreaterThan(0);
		ausgabe.push(JSON.stringify(storeErgebnis));

		// Und der Fall, um den es in 18e geht: Fehlerantworten mit markiertem
		// Koerper, deren Statuscode jetzt woertlich in Meldung und Verlauf
		// steht. Drei Aufrufe, damit auch der dritte Fehlversuch dabei ist.
		await env.DB.prepare("DELETE FROM psn_sync_run").run();
		// Die Fehlerpfade oben haben den Zugang auf 'abgelaufen' gesetzt; ohne
		// gueltigen Zugang legt der Cron gar keinen Lauf an (10.1, Schritt 3).
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		await repos.credentials.npssoSpeichern(new Geheimnis(MARKIERUNGEN.npsso));
		for (let i = 0; i < 3; i++) {
			await createScheduled(psnFehlertextMarkiert, () => igdbMarkiert())(ereignis, env, ctx);
		}
		const verlauf = await repos.sync.cronVerlauf();
		expect(verlauf.join("\n")).toContain("Trophäenabruf antwortete mit 503.");

		expect(ausgabe.length).toBeGreaterThan(6);
		const alles = [...ausgabe, ...verlauf].join("\n");
		expect(istDicht(alles), alles).toMatchObject({ dicht: true });
	});

	it("nennt den Anmeldeweg im Cron ohne Geheimnis - Rueckfall und Scheitern (Nachtrag 18q-c)", async () => {
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		const ereignis = { scheduledTime: Date.now(), cron: CRON_PSN, noRetry() {} };
		const lauf = async (npssoGeht: boolean) => {
			// NPSSO neu (Status 'ok'), Refresh-Token markiert und gueltig, kein
			// Access Token: Der Aufruf muss anmelden.
			await env.DB.prepare("DELETE FROM psn_sync_run").run();
			await env.DB.prepare("DELETE FROM psn_credentials").run();
			await repos.credentials.npssoSpeichern(new Geheimnis(MARKIERUNGEN.npsso));
			await repos.credentials.refreshTokenSpeichern(
				new Geheimnis(MARKIERUNGEN.refresh),
				new Date(Date.now() + 86_400_000).toISOString(),
			);
			await createScheduled(() => psnRueckfallMarkiert(npssoGeht), () => igdbMarkiert())(
				ereignis,
				env,
				createExecutionContext(),
			);
		};
		await lauf(true);
		await lauf(false);

		const alles = [...ausgabe, ...(await repos.sync.cronVerlauf())].join("\n");
		// Sonst bewiese der Lauf nichts: Beide Wege muessen gelaufen sein.
		expect(alles).toContain("anmeldung=npsso grund=400");
		expect(alles).toContain("anmeldung=gescheitert grund=400");
		expect(istDicht(alles), alles).toMatchObject({ dicht: true });
		expect(alles).not.toContain("code-markierung");
	});

	/** Ein Lauf der Action mit einem faelligen Release, damit eBay wirklich gefragt wird. */
	async function marktLaufKaputt(app: ReturnType<typeof createApp>, status: number) {
		await env.DB.batch([
			env.DB.prepare("INSERT OR IGNORE INTO game (id, title, sort_title) VALUES (9001, 'Erfunden', 'erfunden')"),
			env.DB.prepare("INSERT OR IGNORE INTO release (id, game_id, platform) VALUES (9001, 9001, 'PS4')"),
			env.DB.prepare("UPDATE release SET markt_geprueft_am = NULL WHERE id = 9001"),
			env.DB.prepare(
				"INSERT INTO plan_entry (kind, release_id, origin, status) SELECT 'wunsch', 9001, 'manuell', 'offen' " +
					"WHERE NOT EXISTS (SELECT 1 FROM plan_entry WHERE release_id = 9001 AND status = 'offen')",
			),
		]);
		const e = await marktLauf((pfad, init) => Promise.resolve(app.request(pfad, init, env)), ebayKaputt(status));
		// Sonst bewiese der Lauf nichts: eBay muss gefragt und gescheitert sein.
		expect(e.status === "fehler" || e.uebersprungen > 0, JSON.stringify(e)).toBe(true);
		return e;
	}

	it("gibt auf keiner eBay-Route ein Geheimnis heraus - Fehlerpfade (Stufe 17c)", async () => {
		for (const status of [401, 429, 500]) {
			const app = createApp(psnKaputt, () => igdbMarkiert(), () => ebayKaputt(status));
			const texte = [
				await ruf(app, "/api/scan/4006381333931/online"),
				await ruf(app, "/api/scan/5026555403719/online"),
				// Die Angebotskorrektur (Stufe 20h) laeuft ueber denselben
				// Client: Sie holt nach jeder Entscheidung neu ab, und ihre
				// Meldung landet in der Antwort.
				await ruf(app, "/api/sync/markt/verwerfen", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ releaseId: 1, itemId: "110000000001" }),
				}),
				await ruf(app, "/api/sync/markt/verwerfen/ruecknahme", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ releaseId: 1, itemId: "110000000001" }),
				}),
				await ruf(app, "/api/sync/markt/verwerfen/1"),
				// Seit 20i fragt die Action eBay und schreibt ihren Ausgang ueber
				// die Routen: Was dabei zurueckkommt und im Verlauf landet, muss
				// genauso dicht sein.
				JSON.stringify(await marktLaufKaputt(app, status)),
				(await createRepositories(env.DB, env.NPSSO_KEY).sync.cronVerlauf()).join("\n"),
			];
			for (const text of texte) {
				expect(istDicht(text), `Leck in: ${text.slice(0, 200)}`).toMatchObject({ dicht: true });
			}
		}
		expect(istDicht(ausgabe.join("\n"))).toMatchObject({ dicht: true });
	});

	it("gibt auf keiner IGDB-Route ein Geheimnis heraus - Fehlerpfade", async () => {
		for (const igdb of [igdbKaputt(500), igdbAbrufKaputt(500), igdbAbrufKaputt(429), igdbAbrufKaputt(401)]) {
			const app = createApp(psnKaputt, () => igdb);
			for (const text of await Promise.all(IGDB_ROUTEN(app))) {
				expect(istDicht(text), `Leck in: ${text.slice(0, 200)}`).toMatchObject({ dicht: true });
			}
		}
		expect(istDicht(ausgabe.join("\n"))).toMatchObject({ dicht: true });
	});

	it("gibt auf keiner Route ein Geheimnis heraus - Fehlerpfade", async () => {
		// Erst gueltig hinterlegen, dann alles scheitern lassen
		await createRepositories(env.DB, env.NPSSO_KEY).credentials.npssoSpeichern(
			new Geheimnis(MARKIERUNGEN.npsso),
		);
		const app = createApp(psnKaputt, undefined, undefined, undefined, storeKaputt);

		const antworten = [
			// Der Store wirft einen Fehlertext voller Markierungen zurueck
			// (Nachtrag 20j-c): Die 502-Meldung darf ihn nicht zitieren.
			await ruf(app, "/api/sync/store/1/fassungen"),
			await ruf(app, "/api/settings/npsso", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ npsso: MARKIERUNGEN.npsso }),
			}),
			await ruf(app, "/api/sync", { method: "POST" }),
			await ruf(app, "/api/sync/status"),
			// Die Betriebswarnungen (Stufe 18m) tragen die Meldung des Nachtlaufs.
			await ruf(app, "/api/betrieb/warnungen"),
			await ruf(app, "/api/settings/npsso", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "kaputt",
			}),
			await ruf(app, "/api/export/backup.json"),
			await ruf(app, "/api/export/quatsch.csv"),
			await ruf(app, "/api/backup/vermerk", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "kaputt",
			}),
		];

		// Sonst bewiese die Fassungsliste nichts: Der Store muss gefragt sein.
		expect(antworten[0]).toContain("antwortete mit 500");
		for (const text of antworten) {
			expect(istDicht(text), `Leck in: ${text.slice(0, 200)}`).toMatchObject({ dicht: true });
		}
	});

	it("protokolliert kein Geheimnis", async () => {
		const app = createApp(psnMarkiert);
		await ruf(app, "/api/settings/npsso", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ npsso: MARKIERUNGEN.npsso }),
		});
		await ruf(app, "/api/sync", { method: "POST" });

		const kaputt = createApp(psnKaputt);
		await ruf(kaputt, "/api/sync", { method: "POST" });

		expect(istDicht(ausgabe.join("\n"))).toMatchObject({ dicht: true });
	});

	/**
	 * Inhaltlich dasselbe wie `wrangler d1 export`, nur ohne Wrangler: jede
	 * Tabelle der Datenbank vollstaendig gelesen und serialisiert. Was hier
	 * nicht auftaucht, steht auch im Dump nicht - und der Dump landet ab
	 * Stufe 8 woechentlich im privaten Backup-Repo (Abschnitt 14.2).
	 *
	 * Bewusst ueber sqlite_master statt ueber eine Liste: Eine Tabelle, die
	 * eine kuenftige Migration anlegt, ist damit automatisch mitgeprueft.
	 */
	it("legt in KEINER Tabelle der Datenbank Klartext ab", async () => {
		const igdb = igdbMarkiert();
		const ebay = ebayMarkiert();
		const app = createApp(psnMarkiert, () => igdb, () => ebay);
		await ruf(app, "/api/settings/npsso", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ npsso: MARKIERUNGEN.npsso }),
		});
		await ruf(app, "/api/sync", { method: "POST" });
		await ruf(app, "/api/igdb/abgleich", { method: "POST" });

		const { results: tabellen } = await env.DB.prepare(
			"SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' " +
				"AND name NOT LIKE '_cf_%' ORDER BY name",
		).all<{ name: string }>();
		expect(tabellen.length).toBeGreaterThan(10);

		for (const { name } of tabellen) {
			const { results } = await env.DB.prepare(`SELECT * FROM ${name}`).all();
			expect(istDicht(JSON.stringify(results)), `Leck in Tabelle ${name}`).toMatchObject({
				dicht: true,
			});
		}
	});

	it("gibt in backup.json kein Geheimnis heraus", async () => {
		const app = createApp(psnMarkiert);
		await ruf(app, "/api/settings/npsso", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ npsso: MARKIERUNGEN.npsso }),
		});
		await ruf(app, "/api/sync", { method: "POST" });

		const sicherung = await ruf(app, "/api/export/backup.json");
		expect(istDicht(sicherung)).toMatchObject({ dicht: true });
		// Gegenprobe: Die Chiffrate sind gar nicht erst dabei.
		expect(sicherung).not.toContain("npsso_ciphertext");
		expect(sicherung).not.toContain("psn_raw_response");
	});

	it("speichert ein ungueltiges NPSSO nicht", async () => {
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		await repos.credentials.npssoSpeichern(new Geheimnis("bestehender-wert"));

		const app = createApp(psnKaputt);
		const antwort = await app.request(
			"/api/settings/npsso",
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ npsso: MARKIERUNGEN.npsso }),
			},
			env,
		);

		expect(antwort.status).toBe(400);
		expect((await repos.credentials.npsso())?.offenlegen()).toBe("bestehender-wert");
	});
});
