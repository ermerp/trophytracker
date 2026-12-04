import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepositories } from "../src/db";
import { haengerMeldung, verdichte, VERWAIST_NACH_MS } from "../src/db/sync";
import { createScheduled } from "../src/index";
import { createExecutionContext } from "cloudflare:test";
// Als Text eingebettet: Der Workers-Test-Runtime hat kein Dateisystem.
import wranglerRoh from "../wrangler.jsonc?raw";
import { Geheimnis } from "../src/domain/secret";
import { erstellePsnClient } from "../src/psn/client";
import {
	AUFFRISCH_FRIST_TAGE,
	auffrischGrenze,
	bereichFuerAusdruck,
	BESITZ_FRIST_TAGE,
	besitzAnlass,
	besitzLauf,
	besitzStand,
	CRON_PSN,
	CRON_WARTUNG,
	cronFenster,
	cronLogzeile,
	cronSchritt,
	HAENGT_NACH_STUNDEN,
	ROHANTWORTEN_LAEUFE,
	SCHLUESSEL_AUFFRISCHEN,
} from "../src/sync/cron";
import { FEHLVERSUCHE_HOECHSTENS } from "../src/sync/run";
import { GESPIELTE_JE_SEITE, SPITZE_JE_SEITE } from "../src/sync/besitz";
import { fakeIgdb, spielRoh } from "./igdb-fake";
import { TOKEN_ANTWORT, fakeFetch, jsonAntwort, redirectAntwort, trophaeenRegeln, trophySeite } from "./psn-fake";

/**
 * Die naechtliche Automatik (Stufe 18, Abschnitt 10.1) gegen die lokale D1,
 * mit nachgebauten PSN- und IGDB-Antworten. Geprueft wird die Schrittfolge:
 * genau eine schwere Arbeit je Aufruf, ein Cron-Versuch je Nacht, Haenger
 * werden abgebrochen statt jede Nacht wiedergefunden.
 */

const repos = () => createRepositories(env.DB, env.NPSSO_KEY);
const HEUTE = new Date().toISOString().slice(0, 10);
const MORGEN = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

function psnMit(total: number) {
	const { fetch, aufrufe } = fakeFetch([
		[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
		[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
		// Die PSN-Zusatzabrufe aus Stufe 18c antworten leer: Dieser Fake
		// dreht sich um den Sync, nicht um Spielzeit und Besitz.
		[/gamelist\/v2/, () => jsonAntwort({ totalItemCount: 0, titles: [] })],
		[
			/graphql/,
			() => jsonAntwort({ data: { purchasedTitlesRetrieve: { games: [], pageInfo: { totalCount: 0 } } } }),
		],
		[
			/trophyTitles/,
			() => {
				const letzte = aufrufe[aufrufe.length - 1].url;
				const offset = Number(new URL(letzte).searchParams.get("offset") ?? 0);
				return new Response(trophySeite(offset, total));
			},
		],
		// Die Einzeltrophaeen aus Stufe 19b: Ohne sie fiele jeder Abruf auf
		// den 404 des Fakes und saehe aus wie "PSN kennt die Liste nicht".
		...trophaeenRegeln(),
	]);
	return { psn: erstellePsnClient(fetch), aufrufe };
}

/**
 * Wie psnMit, aber die Seiten in `aussetzer` antworten beim ERSTEN Versuch
 * mit 500 - der Fall aus der Nacht zum 27.09.2026 (Stufe 18e).
 */
function psnMitAussetzer(total: number, aussetzer: number[]) {
	const offen = new Set(aussetzer);
	const { fetch, aufrufe } = fakeFetch([
		[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
		[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
		[/gamelist\/v2/, () => jsonAntwort({ totalItemCount: 0, titles: [] })],
		[
			/graphql/,
			() => jsonAntwort({ data: { purchasedTitlesRetrieve: { games: [], pageInfo: { totalCount: 0 } } } }),
		],
		[
			/trophyTitles/,
			() => {
				const letzte = aufrufe[aufrufe.length - 1].url;
				const offset = Number(new URL(letzte).searchParams.get("offset") ?? 0);
				return offen.delete(offset) ? new Response("weg", { status: 500 }) : new Response(trophySeite(offset, total));
			},
		],
	]);
	return { psn: erstellePsnClient(fetch), aufrufe };
}

/**
 * PSN, dessen ZWEITE Spielzeit-Seite die ersten `aussetzer` Male mit 403
 * antwortet - der Fall aus der Nacht zum 01.10.2026 (Stufe 18f). Der Sync
 * selbst laeuft sauber durch, nur `gamelist/v2` stolpert.
 */
function psnMitSpielzeitAussetzer(aussetzer: number) {
	let gestolpert = 0;
	const { fetch, aufrufe } = fakeFetch([
		[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
		[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
		[
			/gamelist\/v2/,
			() => {
				const letzte = new URL(aufrufe[aufrufe.length - 1].url);
				const offset = Number(letzte.searchParams.get("offset") ?? 0);
				const limit = Number(letzte.searchParams.get("limit") ?? 0);
				// 379 Titel wie in der Produktion, in Seiten zu `limit` (seit
				// 18o-b 100, also vier Seiten). Die Titel muessen echt sein, sonst
				// endet die Blaetterung nach der ersten Seite (`weiter` verlangt
				// titel.length > 0).
				const seite = (n: number) =>
					jsonAntwort({
						totalItemCount: 379,
						titles: Array.from({ length: n }, (_, i) => ({
							titleId: `CUSA${offset + i}`,
							name: `Erfundenes Spiel ${offset + i}`,
							category: "ps4_game",
							playDuration: "PT1H30M",
						})),
					});
				const n = Math.max(0, Math.min(limit, 379 - offset));
				if (offset === 0) return seite(n);
				if (gestolpert < aussetzer) {
					gestolpert++;
					return new Response("nein", { status: 403 });
				}
				return seite(n);
			},
		],
		[
			/graphql/,
			() => jsonAntwort({ data: { purchasedTitlesRetrieve: { games: [], pageInfo: { totalCount: 0 } } } }),
		],
		[/trophyTitles/, () => new Response(trophySeite(0, 0))],
	]);
	return { psn: erstellePsnClient(fetch), aufrufe };
}

/** PSN, das nur die Kaufliste verweigert - fuer den stummen Fehler aus 18c. */
const psnOhneKaufliste = (status: number) =>
	erstellePsnClient(
		fakeFetch([
			[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
			[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
			[/graphql/, () => new Response("weg", { status })],
		]).fetch,
	);

/** PSN mit leerer Kaufliste - ein vollstaendiger Durchlauf in einem Aufruf. */
const psnLeereKaufliste = () =>
	erstellePsnClient(
		fakeFetch([
			[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
			[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
			[
				/graphql/,
				() => jsonAntwort({ data: { purchasedTitlesRetrieve: { games: [], pageInfo: { totalCount: 0 } } } }),
			],
		]).fetch,
	);

/** PSN, dessen Anmeldung klappt, aber die Trophaeenliste mit 500 antwortet - ein Abruf scheitert, ohne dass der Zugang 'abgelaufen' wird. */
const psnKaputt = () =>
	erstellePsnClient(
		fakeFetch([
			[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
			[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
			[/trophyTitles/, () => new Response("weg", { status: 500 })],
		]).fetch,
	);
const psnStumm = () => erstellePsnClient(fakeFetch([]).fetch);
const igdbOhne = () => fakeIgdb([[]], { zugang: null }).client;
/** Ohne eBay-Zugangsdaten bleibt der Marktschritt stumm (Stufe 20). */

const laeufe = async () =>
	(await env.DB.prepare("SELECT id, status, phase, started_by, error_message FROM psn_sync_run ORDER BY id").all()).results;

/** Fehlversuche des juengsten Laufs (Migration 0024). */
const fehlversuche = async () =>
	(await env.DB.prepare("SELECT failed_attempts FROM psn_sync_run ORDER BY id DESC LIMIT 1").first<{ failed_attempts: number }>())
		?.failed_attempts ?? 0;

async function spielMitIgdb(id: number, igdbId: number, syncedAt: string | null) {
	await env.DB.batch([
		env.DB.prepare("INSERT INTO game (id, title, sort_title, igdb_id, igdb_synced_at) VALUES (?, ?, ?, ?, ?)").bind(
			id,
			`Spiel ${id}`,
			`spiel ${id}`,
			igdbId,
			syncedAt,
		),
		env.DB.prepare("INSERT INTO release (game_id, platform, physical_release_status, physical_checked_at) VALUES (?, 'PS4', 'ja', datetime('now'))").bind(id),
	]);
}

beforeEach(async () => {
	await env.DB.batch([
		env.DB.prepare("DELETE FROM game_event"),
		// Der Verlauf lebt in app_setting und ueberdauert sonst den Test.
		env.DB.prepare("DELETE FROM app_setting WHERE key IN ('cron_verlauf', 'cron_stand', 'trophaeen_jahre', 'trophaeen_level', 'psn_spielzeit_stand', 'psn_spielzeit_runde', 'psn_besitz_stand', 'igdb_auffrischen_nacht')"),
		// Die Marken liegen seit 18j als eine Zeile je Aufruf im Bereich
		// `cron_begonnen` bis `cron_begonnen;` (auch die im alten Format).
		env.DB.prepare("DELETE FROM app_setting WHERE key >= 'cron_begonnen' AND key < 'cron_begonnen;'"),
		env.DB.prepare("DELETE FROM psn_raw_response"),
		env.DB.prepare("DELETE FROM psn_sync_run"),
		env.DB.prepare("DELETE FROM psn_credentials"),
		env.DB.prepare("DELETE FROM trophy_progress"),
		env.DB.prepare("DELETE FROM release"),
		env.DB.prepare("DELETE FROM game"),
		// Die lokale Spielzeit-Zuordnung (18o-b) hat jedes Release dieser Tests
		// schon gesehen - sonst stuende sie in jeder Wartungskette vor IGDB.
		// Ihre eigenen Tests (test/spielzeit-zuordnung.spec.ts) setzen den Stand selbst.
		env.DB.prepare("INSERT OR REPLACE INTO app_setting (key, value) VALUES ('psn_spielzeit_zuordnung', ?)").bind(
			JSON.stringify({ release: 1_000_000_000, fertigAm: "2000-01-01" }),
		),
	]);
});

describe("cronSchritt", () => {
	it("legt ohne NPSSO keinen Lauf an, gibt aber Erschienene frei und frischt IGDB auf", async () => {
		await spielMitIgdb(1, 11, null);
		await env.DB.prepare("UPDATE game SET release_status = 'angekuendigt', release_date = '2020-01-01' WHERE id = 1").run();

		const e = await cronSchritt(repos(), psnStumm(), fakeIgdb([[spielRoh({ id: 11 })]]).client);

		expect(e).toMatchObject({ getan: "igdb_auffrischen", erschienen: 1, abgebrochen: 0 });
		expect(e.auffrischen).toMatchObject({ status: "erfolg", angefragt: 1, aktualisiert: 1 });
		expect(await laeufe()).toEqual([]);
		expect((await env.DB.prepare("SELECT release_status FROM game WHERE id = 1").first())?.release_status).toBe("erschienen");
	});

	it("faehrt einen Sync ueber mehrere Aufrufe bis zum Erfolg, als Lauf des Cron mit Quelle sync im Protokoll", async () => {
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		const { psn } = psnMit(150);

		const schritte = [];
		for (let i = 0; i < 20; i++) {
			const e = await cronSchritt(repos(), psn, igdbOhne());
			schritte.push(e);
			if (e.getan === "nichts" || e.getan === "trophaeen") break;
		}

		// 2 Seiten holen, 2 auswerten, 1 Abschluss - danach die beiden
		// PSN-Zusatzabrufe (Stufe 18c, hier leer) und dann die Einzeltrophaeen
		// (Stufe 19b), eine Liste je Aufruf. Geprueft wird der Anfang: Dass
		// der Fuellschritt 150-mal laeuft, ist Sache seines eigenen Tests.
		expect(schritte.slice(0, 8).map((s) => s.getan)).toEqual([
			"sync", "sync", "sync", "sync", "sync", "spielzeit", "besitz", "trophaeen",
		]);
		expect(schritte[4].sync).toMatchObject({ status: "erfolg", titlesSeen: 150 });
		expect(await laeufe()).toEqual([expect.objectContaining({ status: "erfolg", started_by: "cron" })]);
		expect(await repos().trophies.anzahl()).toBe(150);

		// Und die Zeilen, die davon im Verlauf stehen: Jeder Aufruf muss sich
		// vom vorigen unterscheiden, sonst ist am Morgen nicht zu sehen, ob der
		// Lauf vorankam (Befund vom 24.09.2026). Frueher lauteten die beiden
		// Normalisierungsaufrufe beide "offset=0".
		const zeilen = schritte.map(cronLogzeile);
		expect(zeilen.slice(0, 5)).toEqual([
			// Der erste Aufruf meldet sich an, hier ohne Refresh-Token (18q-c).
			"cron: sync anmeldung=npsso grund=ohne sync=laufend/abruf offset=100",
			"cron: sync sync=laufend/normalisierung offset=100",
			"cron: sync sync=laufend/normalisierung offen=1",
			"cron: sync sync=laufend/normalisierung offen=0",
			// eingereiht=0, obwohl 150 Titel neu sind: Ohne zugeordnetes
			// Release gibt es nichts durchzusehen (8.1).
			"cron: sync sync=erfolg/normalisierung offen=0 titel=150 eingereiht=0",
		]);
		expect(new Set(zeilen).size).toBe(zeilen.length);
	});

	it("startet je Nacht nur einen eigenen Lauf - am naechsten Tag wieder einen", async () => {
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		const { psn } = psnMit(10);
		for (let i = 0; i < 5; i++) await cronSchritt(repos(), psn, igdbOhne());
		expect(await laeufe()).toHaveLength(1);

		// Kein ZWEITER Lauf heute. Was der Aufruf stattdessen tut, ist offen -
		// seit Stufe 19b fuellt er Einzeltrophaeen. Geprueft wird deshalb, dass
		// er keinen Sync startet, nicht dass er nichts tut.
		expect((await cronSchritt(repos(), psn, igdbOhne(), { heute: HEUTE })).getan).not.toBe("sync");
		expect(await laeufe()).toHaveLength(1);

		expect((await cronSchritt(repos(), psn, igdbOhne(), { heute: MORGEN })).getan).toBe("sync");
		expect(await laeufe()).toHaveLength(2);
	});

	it("holt eine gescheiterte Seite im naechsten Aufruf erneut, statt die Nacht zu verlieren", async () => {
		// Die Nacht zum 27.09.2026: Die dritte von fuenf Seiten antwortete mit
		// einem Fehler, der Lauf ging auf 'fehler', und weil schon ein
		// Cron-Lauf von heute existierte, taten die restlichen 29 Aufrufe des
		// Fensters nichts - 431 Titel blieben einen Tag alt (Stufe 18e).
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		const { psn } = psnMitAussetzer(250, [100]);

		expect((await cronSchritt(repos(), psn, igdbOhne())).sync).toMatchObject({ status: "laufend", offset: 100 });

		const e = await cronSchritt(repos(), psn, igdbOhne());
		expect(e.sync).toMatchObject({
			status: "laufend",
			fehlversuche: 1,
			// Der Statuscode steht jetzt in der Meldung: Vorher lautete sie
			// einheitlich "Der Abruf ist fehlgeschlagen.", und am Morgen war
			// nicht zu unterscheiden, was PSN geantwortet hatte.
			meldung: "Trophäenabruf antwortete mit 500.",
		});
		// Der Lauf lebt - und der Zugang gilt weiter als in Ordnung, solange
		// es weitergeht.
		expect(await laeufe()).toEqual([expect.objectContaining({ status: "laufend", started_by: "cron" })]);
		expect((await repos().credentials.anzeige()).status).toBe("ok");
		expect(cronLogzeile(e)).toContain(`versuch=1/${FEHLVERSUCHE_HOECHSTENS}`);

		// Weiter bis zum Erfolg: dieselbe Seite, derselbe Lauf.
		for (let i = 0; i < 7; i++) await cronSchritt(repos(), psn, igdbOhne());
		expect(await laeufe()).toEqual([expect.objectContaining({ status: "erfolg" })]);
		expect(await repos().trophies.anzahl()).toBe(250);
		// Und der Fehlerzaehler ist mit dem Fortschritt verschwunden.
		expect(await fehlversuche()).toBe(0);
	});

	it("gibt nach drei Fehlversuchen auf und wiederholt den Lauf in derselben Nacht nicht", async () => {
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		const psn = psnKaputt();

		for (let versuch = 1; versuch <= FEHLVERSUCHE_HOECHSTENS; versuch++) {
			const e = await cronSchritt(repos(), psn, igdbOhne());
			expect(e.sync).toMatchObject({ fehlversuche: versuch });
			expect(e.sync?.status).toBe(versuch < FEHLVERSUCHE_HOECHSTENS ? "laufend" : "fehler");
		}

		expect(await laeufe()).toEqual([expect.objectContaining({ status: "fehler", started_by: "cron" })]);
		// Kein Auth-Fehler: Der Zugang steht auf 'fehler', nicht 'abgelaufen'.
		expect((await repos().credentials.anzeige()).status).toBe("fehler");

		// Kein zweiter Lauf: Der naechste Aufruf geht weiter in der Reihenfolge
		// (hier Spielzeit), statt den Sync zu wiederholen.
		expect((await cronSchritt(repos(), psnMit(10).psn, igdbOhne())).getan).not.toBe("sync");
		expect(await laeufe()).toHaveLength(1);
	});

	it("gibt bei abgelehntem Token sofort auf - ein Token wird in fuenf Minuten nicht gueltig", async () => {
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		const psn = erstellePsnClient(
			fakeFetch([
				[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
				[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
				[/trophyTitles/, () => new Response("nein", { status: 401 })],
			]).fetch,
		);

		const e = await cronSchritt(repos(), psn, igdbOhne());
		expect(e.sync).toMatchObject({ status: "fehler" });
		expect(e.sync?.fehlversuche).toBeUndefined();
		expect(await laeufe()).toEqual([expect.objectContaining({ status: "fehler" })]);
		expect((await repos().credentials.anzeige()).status).toBe("abgelaufen");
	});

	it("legt bei abgelaufenem Zugang gar keinen Lauf an", async () => {
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		await repos().credentials.statusSetzen("abgelaufen");

		expect((await cronSchritt(repos(), psnMit(10).psn, igdbOhne())).getan).toBe("nichts");
		expect(await laeufe()).toEqual([]);

		// Ein neues NPSSO setzt 'ok' - dann laeuft es wieder.
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-neu"));
		expect((await cronSchritt(repos(), psnMit(10).psn, igdbOhne())).getan).toBe("sync");
	});

	it("ein erfolgreicher Handabruf von heute ersetzt den Nachtlauf, ein fehlgeschlagener nicht", async () => {
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		await env.DB.prepare(
			"INSERT INTO psn_sync_run (started_at, finished_at, status, next_offset, started_by) VALUES (datetime('now'), datetime('now'), 'erfolg', 0, 'nutzer')",
		).run();
		expect((await cronSchritt(repos(), psnMit(10).psn, igdbOhne())).getan).not.toBe("sync");

		await env.DB.prepare("UPDATE psn_sync_run SET status = 'fehler'").run();
		expect((await cronSchritt(repos(), psnMit(10).psn, igdbOhne())).getan).toBe("sync");
		expect(await laeufe()).toEqual([
			expect.objectContaining({ status: "fehler", started_by: "nutzer" }),
			expect.objectContaining({ started_by: "cron" }),
		]);
	});

	describe("haengengebliebener Lauf (Ergaenzung des Nutzers vom 19.09.2026)", () => {
		const alterLauf = (stundenAlt: number, startedBy = "nutzer") =>
			env.DB.prepare(
				"INSERT INTO psn_sync_run (id, started_at, status, next_offset, phase, started_by) VALUES (1, datetime('now', ?), 'laufend', 0, 'abruf', ?)",
			)
				.bind(`-${stundenAlt} hours`, startedBy)
				.run();

		it("wird nach einem Fenster ohne Fortschritt abgebrochen und blockiert den Nachtlauf nicht", async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
			await alterLauf(HAENGT_NACH_STUNDEN + 2);

			const e = await cronSchritt(repos(), psnMit(10).psn, igdbOhne());

			expect(e).toMatchObject({ getan: "sync", abgebrochen: 1 });
			const alle = await laeufe();
			expect(alle[0]).toMatchObject({ id: 1, status: "fehler", error_message: haengerMeldung(HAENGT_NACH_STUNDEN) });
			expect(alle[1]).toMatchObject({ status: "laufend", started_by: "cron" });
		});

		it("wird fortgesetzt, wenn eine Rohantwort juenger als das Fenster ist", async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
			await alterLauf(HAENGT_NACH_STUNDEN + 2);
			await env.DB.prepare(
				"INSERT INTO psn_raw_response (sync_run_id, endpoint, payload, fetched_at) VALUES (1, '/x', ?, datetime('now', '-10 minutes'))",
			)
				.bind(trophySeite(0, 10))
				.run();

			const e = await cronSchritt(repos(), psnMit(10).psn, igdbOhne());

			expect(e).toMatchObject({ getan: "sync", abgebrochen: 0 });
			expect(await laeufe()).toEqual([expect.objectContaining({ id: 1, started_by: "nutzer" })]);
		});

		it("wird fortgesetzt, wenn eine Normalisierung juenger als das Fenster ist", async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
			await alterLauf(HAENGT_NACH_STUNDEN + 2);
			await env.DB.batch([
				env.DB.prepare("UPDATE psn_sync_run SET phase = 'normalisierung' WHERE id = 1"),
				env.DB.prepare(
					"INSERT INTO psn_raw_response (sync_run_id, endpoint, payload, fetched_at, normalized_at) " +
						"VALUES (1, '/x', ?, datetime('now', '-5 hours'), datetime('now', '-10 minutes'))",
				).bind(trophySeite(0, 10)),
			]);

			const e = await cronSchritt(repos(), psnStumm(), igdbOhne());

			// Nichts mehr offen: Der Aufruf schliesst den alten Lauf ab.
			expect(e).toMatchObject({ getan: "sync", abgebrochen: 0 });
			expect(e.sync).toMatchObject({ status: "erfolg" });
			expect(await laeufe()).toEqual([expect.objectContaining({ id: 1, status: "erfolg", started_by: "nutzer" })]);
		});

		it("ein abgebrochener Handlauf von heute verhindert den Nachtlauf nicht", async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
			// Ein Handlauf ohne Fortschritt seit mehr als einem Fenster. Ob sein
			// Start noch auf heute faellt, haengt von der Uhrzeit des Testlaufs
			// ab - die Regel muss in beiden Faellen einen Cron-Lauf zulassen.
			await alterLauf(HAENGT_NACH_STUNDEN + 1, "nutzer");

			const e = await cronSchritt(repos(), psnMit(10).psn, igdbOhne());
			expect(e).toMatchObject({ getan: "sync", abgebrochen: 1 });
			expect((await laeufe()).at(-1)).toMatchObject({ started_by: "cron", status: "laufend" });
		});
	});

	it("frischt nur Spiele auf, deren Stand aelter als die Frist ist, und ruht sonst", async () => {
		await spielMitIgdb(1, 11, "2020-01-01 00:00:00");
		await spielMitIgdb(2, 12, null);
		await env.DB.prepare("UPDATE game SET igdb_synced_at = datetime('now') WHERE id = 2").run();

		const { client, aufrufe } = fakeIgdb([[spielRoh({ id: 11 })]]);
		const e = await cronSchritt(repos(), psnStumm(), client);
		expect(e).toMatchObject({ getan: "igdb_auffrischen" });
		expect(e.auffrischen).toMatchObject({ angefragt: 1, aktualisiert: 1 });
		expect(String(aufrufe.at(-1)?.init?.body)).toContain("where id = (11)");

		// Beide frisch: nichts faellig, auch die Disc-Fassungen sind gestempelt.
		expect((await cronSchritt(repos(), psnStumm(), client)).getan).toBe("nichts");
		expect(AUFFRISCH_FRIST_TAGE).toBe(7);
	});

	describe("Obergrenze je Nacht (Stufe 18n)", () => {
		const nacht = async () =>
			JSON.parse(
				(await env.DB.prepare("SELECT value FROM app_setting WHERE key = ?").bind(SCHLUESSEL_AUFFRISCHEN).first<{ value: string }>())
					?.value ?? "null",
			);
		const nachtSetzen = (wert: object) =>
			env.DB.prepare("INSERT OR REPLACE INTO app_setting (key, value) VALUES (?, ?)")
				.bind(SCHLUESSEL_AUFFRISCHEN, JSON.stringify(wert))
				.run();

		it("rechnet einen Aufruf je angefangene 200 verknuepfte Spiele", () => {
			// 480 Spiele brauchen 69 je Nacht; erlaubt sind 150.
			expect([200, 201, 480, 700, 701, 1000].map(auffrischGrenze)).toEqual([1, 2, 3, 4, 4, 5]);
		});

		it("zaehlt den Aufruf und die verknuepften Spiele des Tages", async () => {
			await spielMitIgdb(1, 11, "2020-01-01 00:00:00");
			await spielMitIgdb(2, 12, "2020-01-01 00:00:00");
			await nachtSetzen({ datum: "2020-01-01", aufrufe: 9, spiele: 9 });

			const e = await cronSchritt(repos(), psnStumm(), fakeIgdb([[spielRoh({ id: 11 }), spielRoh({ id: 12 })]]).client);
			expect(e.getan).toBe("igdb_auffrischen");
			// Ein Zaehler von gestern zaehlt nicht weiter, er beginnt neu.
			expect(await nacht()).toEqual({ datum: HEUTE, aufrufe: 1, spiele: 2 });
		});

		it("ruht, wenn die Grenze der Nacht erreicht ist, und sagt es", async () => {
			await spielMitIgdb(1, 11, "2020-01-01 00:00:00");
			await nachtSetzen({ datum: HEUTE, aufrufe: 1, spiele: 1 });
			const { client, aufrufe } = fakeIgdb([[spielRoh({ id: 11 })]]);

			const e = await cronSchritt(repos(), psnStumm(), client);
			expect(e.getan).not.toBe("igdb_auffrischen");
			expect(e.auffrischenGekappt).toEqual({ aufrufe: 1, grenze: 1 });
			expect(cronLogzeile(e)).toContain("auffrischen=grenze aufrufe=1/1");
			// Kein Abruf, auch kein Token: Die Grenze greift vor jeder Arbeit.
			expect(aufrufe).toHaveLength(0);

			// Am naechsten Tag laeuft der Schritt wieder.
			const morgen = await cronSchritt(repos(), psnStumm(), client, { heute: MORGEN });
			expect(morgen.getan).toBe("igdb_auffrischen");
			expect(morgen.auffrischenGekappt).toBeUndefined();
		});

		it("zaehlt vor der Arbeit - ein Aufruf, den die Laufzeit abbricht, ist schon gezaehlt", async () => {
			// Ein Abbruch durch die Laufzeit erreicht kein catch und kein Danach.
			// Nachgestellt mit einem IGDB-Abruf, der nie antwortet: Der Aufruf
			// steht mitten in der Arbeit, und der Zaehler muss schon stehen -
			// sonst liefe genau dieser teure Aufruf die ganze Nacht erneut.
			await spielMitIgdb(1, 11, null);
			const { client } = fakeIgdb([]);
			const haengt: typeof client = { ...client, nachIds: () => new Promise(() => {}) };
			void cronSchritt(repos(), psnStumm(), haengt);
			await new Promise((r) => setTimeout(r, 200));
			expect(await nacht()).toEqual({ datum: HEUTE, aufrufe: 1, spiele: 1 });
		});

		it("zaehlt auch einen gescheiterten Aufruf - ein IGDB-Ausfall verbraucht die Grenze", async () => {
			// Ein Fehler stempelt nichts; ohne Grenze waehlte jeder Aufruf
			// der Nacht dieselben Spiele und scheiterte erneut.
			await spielMitIgdb(1, 11, null);
			const kaputt = fakeIgdb([new Response("weg", { status: 500 }), new Response("weg", { status: 500 })]).client;

			expect((await cronSchritt(repos(), psnStumm(), kaputt)).auffrischen).toMatchObject({ status: "fehler" });
			expect(await nacht()).toEqual({ datum: HEUTE, aufrufe: 1, spiele: 1 });
			const zweiter = await cronSchritt(repos(), psnStumm(), kaputt);
			expect(zweiter.getan).not.toBe("igdb_auffrischen");
			expect(zweiter.auffrischenGekappt).toEqual({ aufrufe: 1, grenze: 1 });
		});
	});

	it("stempelt Spiele, die IGDB nicht zurueckgibt - sonst dreht sich der Schritt im Kreis", async () => {
		// Gesehen am 21.09.2026: Der naechtliche Auffrisch-Schritt waehlte
		// zwei Naechte lang dieselben Spiele und kam nie voran.
		await spielMitIgdb(1, 11, "2020-01-01 00:00:00");
		await spielMitIgdb(2, 12, "2020-01-01 00:00:00");

		// IGDB liefert nur eines der beiden zurueck.
		const e = await cronSchritt(repos(), psnStumm(), fakeIgdb([[spielRoh({ id: 11 })]]).client);
		expect(e.auffrischen).toMatchObject({ angefragt: 2, aktualisiert: 1, ohneAntwort: 1 });

		// Beide trage jetzt einen frischen Stempel - der naechste Aufruf hat nichts mehr zu tun.
		const offen = await env.DB.prepare(
			"SELECT COUNT(*) AS n FROM game WHERE igdb_id IS NOT NULL AND (igdb_synced_at IS NULL OR igdb_synced_at < datetime('now','-7 days'))",
		).first<{ n: number }>();
		expect(offen?.n).toBe(0);
	});

	it("meldet einen IGDB-Ausfall, statt den Aufruf zu reissen", async () => {
		await spielMitIgdb(1, 11, null);
		const kaputt = fakeIgdb([new Response("weg", { status: 500 })]).client;

		const e = await cronSchritt(repos(), psnStumm(), kaputt);

		// Der Schritt faengt den Fehler selbst; der Aufruf laeuft zu Ende und
		// sagt in der Logzeile, was los war.
		expect(e.getan).toBe("igdb_auffrischen");
		expect(e.auffrischen).toMatchObject({ status: "fehler", aktualisiert: 0 });
		expect(cronLogzeile(e)).toContain('meldung="Der IGDB-Abruf ist fehlgeschlagen."');
	});

	it("hebt die Ausgaenge mit Zeitstempel auf, neueste zuerst", async () => {
		// Der letzte Aufruf einer Nacht lautet fast immer "nichts"; ohne Verlauf
		// waere die geleistete Arbeit nicht zu sehen (22.09.2026).
		const r = repos();
		for (const [i, zeile] of ["A", "B", "C"].entries()) {
			await r.sync.cronAusgangVermerken(`2026-09-23 03:0${i}`, zeile);
		}

		expect(await r.sync.cronVerlauf()).toEqual([
			"2026-09-23 03:02 C",
			"2026-09-23 03:01 B",
			"2026-09-23 03:00 A",
		]);
	});

	it("verdichtet aufeinanderfolgende Leerlaufaufrufe zu einer Zeile", async () => {
		// Das Cron-Fenster hat 36 Aufrufe, die Arbeit ist gegen 04:10 getan.
		// Ohne Verdichtung stuenden am Morgen nur leere Zeilen im Verlauf und
		// die Nacht waere unsichtbar - der Befund vom 23.09.2026.
		const r = repos();
		await r.sync.cronAusgangVermerken("2026-09-23 04:11", "cron: igdb_auffrischen angefragt=50 aktualisiert=49");
		for (const minute of ["16", "21", "26"]) {
			await r.sync.cronAusgangVermerken(`2026-09-23 04:${minute}`, "cron: nichts");
		}

		expect(await r.sync.cronVerlauf()).toEqual([
			"2026-09-23 04:16–04:26 cron: nichts ×3",
			"2026-09-23 04:11 cron: igdb_auffrischen angefragt=50 aktualisiert=49",
		]);
	});

	it("nennt keinen Zeitraum, wenn beide Aufrufe in dieselbe Minute fallen", async () => {
		const r = repos();
		await r.sync.cronAusgangVermerken("2026-09-23 15:28", "cron: nichts");
		await r.sync.cronAusgangVermerken("2026-09-23 15:28", "cron: nichts");

		expect(await r.sync.cronVerlauf()).toEqual(["2026-09-23 15:28 cron: nichts ×2"]);

		// Und die verdichtete Zeile laesst sich weiter verdichten.
		await r.sync.cronAusgangVermerken("2026-09-23 15:33", "cron: nichts");
		expect(await r.sync.cronVerlauf()).toEqual(["2026-09-23 15:28–15:33 cron: nichts ×3"]);
	});

	it("verdichtet nicht ueber eine wirksame Zeile hinweg", async () => {
		const r = repos();
		await r.sync.cronAusgangVermerken("2026-09-23 04:06", "cron: nichts");
		await r.sync.cronAusgangVermerken("2026-09-23 04:11", "cron: aufraeumen geloescht=30");
		await r.sync.cronAusgangVermerken("2026-09-23 04:16", "cron: nichts");

		const verlauf = await r.sync.cronVerlauf();
		expect(verlauf).toHaveLength(3);
		expect(verlauf[2]).toBe("2026-09-23 04:06 cron: nichts");
	});

	it("ein Fehler ist kein Leerlauf und bleibt stehen", async () => {
		// Seit Stufe 18e ist die Regel nicht mehr an einem eigenen
		// "wirkungslos" festgemacht, sondern an der Zeile selbst: Was eine
		// `meldung=` traegt, wird nie verdichtet.
		const r = repos();
		await r.sync.cronAusgangVermerken("2026-09-23 04:06", "cron: nichts");
		await r.sync.cronAusgangVermerken("2026-09-23 04:11", 'cron: nichts meldung="Der PSN-Abruf ist fehlgeschlagen."');
		await r.sync.cronAusgangVermerken("2026-09-23 04:16", "cron: nichts");

		expect(await r.sync.cronVerlauf()).toEqual([
			"2026-09-23 04:16 cron: nichts",
			'2026-09-23 04:11 cron: nichts meldung="Der PSN-Abruf ist fehlgeschlagen."',
			"2026-09-23 04:06 cron: nichts",
		]);
	});

	it("verdichtet gleichartige Arbeit mit Fortschritt als Spanne", async () => {
		// Der Kern von Stufe 18e: Zwanzig Eintraege fassten eine Nacht mit
		// Kaufliste nicht - einunddreissig Aufrufe, und die aeltesten elf (die
		// Sync-Zeilen) fielen weg (Rechnung vom 24.09.2026).
		const r = repos();
		for (const [i, offset] of [0, 100, 200, 300, 400].entries()) {
			await r.sync.cronAusgangVermerken(`2026-09-27 03:0${i}`, `cron: sync bereich=psn sync=laufend/abruf offset=${offset}`);
		}

		expect(await r.sync.cronVerlauf()).toEqual([
			"2026-09-27 03:00–03:04 cron: sync ×5 bereich=psn sync=laufend/abruf offset=0→400",
		]);
	});

	it("verdichtet nicht, wenn die Felder wechseln - und nicht ueber die Arbeit hinweg", async () => {
		const r = repos();
		await r.sync.cronAusgangVermerken("2026-09-27 03:00", "cron: sync sync=laufend/abruf offset=400");
		// Andere Feldfolge (offen statt offset): eigene Zeile, genau dort, wo
		// auch ein Mensch trennen wuerde.
		await r.sync.cronAusgangVermerken("2026-09-27 03:05", "cron: sync sync=laufend/normalisierung offen=4");
		await r.sync.cronAusgangVermerken("2026-09-27 03:10", "cron: sync sync=laufend/normalisierung offen=3");
		await r.sync.cronAusgangVermerken("2026-09-27 03:15", "cron: spielzeit spielzeit=erfolg geholt=200");

		expect(await r.sync.cronVerlauf()).toEqual([
			"2026-09-27 03:15 cron: spielzeit spielzeit=erfolg geholt=200",
			"2026-09-27 03:05–03:10 cron: sync ×2 sync=laufend/normalisierung offen=4→3",
			"2026-09-27 03:00 cron: sync sync=laufend/abruf offset=400",
		]);
	});

	it("verdichtet nicht ueber die Fenstergrenze hinweg", async () => {
		// Sonst stuende am Morgen "nichts ×36 bereich=psn→wartung" da, und von
		// keinem der beiden Fenster waere zu sehen, ob es gelaufen ist.
		const r = repos();
		await r.sync.cronAusgangVermerken("2026-09-28 05:55", "cron: nichts bereich=psn");
		await r.sync.cronAusgangVermerken("2026-09-28 06:00", "cron: nichts bereich=wartung");
		await r.sync.cronAusgangVermerken("2026-09-28 06:05", "cron: nichts bereich=wartung");

		expect(await r.sync.cronVerlauf()).toEqual([
			"2026-09-28 06:00–06:05 cron: nichts ×2 bereich=wartung",
			"2026-09-28 05:55 cron: nichts bereich=psn",
		]);
	});

	it("zeigt eine Seite, die dreimal an derselben Stelle scheitert, als Stillstand", async () => {
		// Die Lehre aus 18d: Was die Zeile nennt, muss sich bewegen. Ein
		// unveraenderter Offset bei ×3 ist genau das Signal.
		const r = repos();
		for (const minute of ["00", "05", "10"]) {
			await r.sync.cronAusgangVermerken(`2026-09-27 03:${minute}`, "cron: sync sync=laufend/abruf offset=200");
		}

		expect(await r.sync.cronVerlauf()).toEqual(["2026-09-27 03:00–03:10 cron: sync ×3 sync=laufend/abruf offset=200"]);
	});

	it("ein PSN-Leerlauf erneuert kein Token, wenn das Level von heute ist (Stufe 18i)", async () => {
		// Alles getan: Sync von heute, Spielzeit und Kaufliste durch, nichts zu
		// fuellen, Level von heute. Bis 18i holte der Aufruf trotzdem eine
		// Sitzung - eine Anfrage an Sony und ein neu verschluesseltes Token.
		const r = repos();
		await r.credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		await r.credentials.refreshTokenSpeichern(new Geheimnis("refresh-test"), new Date(Date.now() + 30 * 86_400_000).toISOString());
		await env.DB.prepare(
			"INSERT INTO psn_sync_run (started_at, finished_at, status, next_offset, started_by) VALUES (datetime('now'), datetime('now'), 'erfolg', 0, 'cron')",
		).run();
		const setting = env.DB.prepare("INSERT INTO app_setting (key, value) VALUES (?, ?)");
		await env.DB.batch([
			setting.bind("psn_spielzeit_stand", `${HEUTE}:-1`),
			setting.bind("psn_besitz_stand", JSON.stringify({ fertigAm: HEUTE })),
			setting.bind("trophaeen_level", JSON.stringify({ level: 514, punkte: 1, bisNaechstes: 1, prozent: 1, standAm: HEUTE })),
		]);
		const token = async () =>
			(await env.DB.prepare("SELECT refresh_ciphertext AS c FROM psn_credentials WHERE id = 1").first<{ c: string }>())?.c;
		const vorher = await token();
		const { psn, aufrufe } = psnMit(10);

		const e = await cronSchritt(r, psn, igdbOhne(), { bereich: "psn", heute: HEUTE });

		expect(e.getan).toBe("nichts");
		expect(aufrufe.filter((a) => /oauth/.test(a.url))).toHaveLength(0);
		expect(await token()).toBe(vorher);
	});

	describe("Marke begonnen (Stufe 18g)", () => {
		const um = (minuten: number) => new Date(Date.parse("2026-10-16T06:30:00Z") + minuten * 60_000);
		/** Die liegenden Marken, als Schluessel - seit 18j eine Zeile je Aufruf. */
		const marken = async () =>
			(
				await env.DB.prepare(
					"SELECT key FROM app_setting WHERE key >= 'cron_begonnen' AND key < 'cron_begonnen;' ORDER BY key",
				).all<{ key: string }>()
			).results.map((z) => z.key);

		it("ein Aufruf mit Ausgang nimmt seine Marke wieder weg", async () => {
			const r = repos();
			const m = await r.sync.cronBeginnen(um(0), "wartung");
			expect(await marken()).toEqual([m.schluessel]);
			await r.sync.cronAusgangVermerken("2026-10-16 06:30", "cron: nichts bereich=wartung", m);

			expect(await marken()).toEqual([]);
			expect(await r.sync.cronVerlauf()).toEqual(["2026-10-16 06:30 cron: nichts bereich=wartung"]);
		});

		it("der naechste regulaere Aufruf meldet einen Aufruf ohne Ausgang - unter seiner eigenen Zeile", async () => {
			const r = repos();
			await r.sync.cronAusgangVermerken("2026-10-16 06:25", "cron: markt bereich=wartung geprueft=20");
			await r.sync.cronBeginnen(um(0), "wartung"); // stirbt an der CPU-Grenze

			const m = await r.sync.cronBeginnen(um(5), "wartung");
			expect(m.verwaist).toEqual({ anzahl: 1, von: "2026-10-16 06:30", bis: "2026-10-16 06:30", bereich: "wartung" });
			await r.sync.cronAusgangVermerken("2026-10-16 06:35", "cron: markt bereich=wartung geprueft=20", m);

			// Die beiden Marktzeilen werden NICHT verdichtet: Zwischen ihnen
			// liegt ein Aufruf, und genau den darf keine Zeile verschlucken.
			expect(await r.sync.cronVerlauf()).toEqual([
				"2026-10-16 06:35 cron: markt bereich=wartung geprueft=20",
				"2026-10-16 06:30 cron: ohne_ausgang bereich=wartung",
				"2026-10-16 06:25 cron: markt bereich=wartung geprueft=20",
			]);
			expect(await marken()).toEqual([]);
		});

		it("die doppelte Ausloesung eine Minute spaeter ist kein Aufruf ohne Ausgang", async () => {
			const r = repos();
			const erster = await r.sync.cronBeginnen(um(0), "psn");
			const zweiter = await r.sync.cronBeginnen(um(1), "psn");
			expect(zweiter.verwaist).toBeNull();

			// Der erste endet zuerst und darf die Marke des zweiten nicht wegnehmen.
			await r.sync.cronAusgangVermerken("2026-10-16 06:30", "cron: nichts bereich=psn", erster);
			expect(await marken()).toEqual([zweiter.schluessel]);
			await r.sync.cronAusgangVermerken("2026-10-16 06:31", "cron: nichts bereich=psn", zweiter);

			expect(await marken()).toEqual([]);
			expect((await r.sync.cronVerlauf()).join("\n")).not.toContain("ohne_ausgang");
		});

		it("die Grenze liegt bei zwei Minuten", async () => {
			const r = repos();
			await r.sync.cronBeginnen(um(0), "wartung");
			const knapp = await r.sync.cronBeginnen(new Date(um(0).getTime() + VERWAIST_NACH_MS - 1), "wartung");
			expect(knapp.verwaist).toBeNull();

			await env.DB.prepare("DELETE FROM app_setting WHERE key >= 'cron_begonnen' AND key < 'cron_begonnen;'").run();
			await r.sync.cronBeginnen(um(0), "wartung");
			const genau = await r.sync.cronBeginnen(new Date(um(0).getTime() + VERWAIST_NACH_MS), "wartung");
			expect(genau.verwaist?.anzahl).toBe(1);
		});

		it("eine Kette toter Aufrufe erscheint als eine Zeile mit ihrer Zahl, nicht als einer", async () => {
			// Solange die CPU-Grenze greift, stirbt auch der Aufruf, der melden
			// wuerde - die Marke traegt die Kette weiter (der 16.10.2026: 18
			// Aufrufe von 06:30 bis 08:00).
			const r = repos();
			for (let i = 0; i < 3; i++) await r.sync.cronBeginnen(um(i * 5), "wartung");
			const m = await r.sync.cronBeginnen(um(15), "wartung");
			await r.sync.cronAusgangVermerken("2026-10-16 06:45", "cron: nichts bereich=wartung", m);

			expect(await r.sync.cronVerlauf()).toEqual([
				"2026-10-16 06:45 cron: nichts bereich=wartung",
				"2026-10-16 06:30–06:40 cron: ohne_ausgang ×3 bereich=wartung",
			]);
		});

		it("eine Kette ueber die Fenstergrenze nennt beide Bereiche", async () => {
			const r = repos();
			await r.sync.cronBeginnen(new Date("2026-10-16T05:55:00Z"), "psn");
			await r.sync.cronBeginnen(new Date("2026-10-16T06:00:00Z"), "wartung");
			const m = await r.sync.cronBeginnen(new Date("2026-10-16T06:05:00Z"), "wartung");
			await r.sync.cronAusgangVermerken("2026-10-16 06:05", "cron: nichts bereich=wartung", m);

			expect((await r.sync.cronVerlauf())[1]).toBe("2026-10-16 05:55–06:00 cron: ohne_ausgang ×2 bereich=psn→wartung");
		});

		it("ein Absturz mit Ausnahme zaehlt als Ausgang und meldet die Kette mit", async () => {
			const r = repos();
			await r.sync.cronBeginnen(um(0), "wartung");
			const m = await r.sync.cronBeginnen(um(5), "wartung");
			await r.sync.cronAusgangVermerken("2026-10-16 06:35", "cron: abgebrochen", m);

			expect(await r.sync.cronVerlauf()).toEqual([
				"2026-10-16 06:35 cron: abgebrochen",
				"2026-10-16 06:30 cron: ohne_ausgang bereich=wartung",
			]);
			expect(await marken()).toEqual([]);
		});

		it("eine Zeile ohne Ausgang wird nie verdichtet, auch nicht mit ihresgleichen", () => {
			// Ueber den Verlauf erreicht man das nicht - zwischen zwei solchen
			// Zeilen steht immer ein Ausgang. Die Sperre haelt trotzdem, falls
			// sich das je aendert: Ein toter Aufruf ist kein Leerlauf.
			const zeile = (z: string) => `2026-10-16 ${z} cron: ohne_ausgang bereich=wartung`;
			expect(verdichte(zeile("06:30"), zeile("06:35"))).toBeNull();
		});

		it("der Einstieg setzt die Marke vor der Arbeit und meldet den toten Vorgaenger", async () => {
			// Durch `scheduled`, nicht nur durchs Repository: Die Marke nuetzt
			// nur, wenn der Einstieg sie wirklich als Erstes setzt.
			await repos().sync.cronBeginnen(new Date(Date.now() - 5 * 60_000), "wartung");
			const ereignis = { scheduledTime: Date.now(), cron: CRON_WARTUNG, noRetry() {} };
			await createScheduled(psnStumm, () => igdbOhne())(ereignis, env, createExecutionContext());

			const verlauf = await repos().sync.cronVerlauf();
			expect(verlauf).toHaveLength(2);
			expect(verlauf[0]).toMatch(/ cron: nichts bereich=wartung$/);
			expect(verlauf[1]).toMatch(/ cron: ohne_ausgang bereich=wartung$/);
			expect(await marken()).toEqual([]);
		});
	});

	describe("Reihenfolge der Wartung (Stufe 18g)", () => {
		it("Tagesarbeiten vor IGDB und Markt - was das Fenster fuellen kann, kommt zuletzt", async () => {
			// Alles zugleich faellig: eine erspielte Trophaee (Jahre), ein Lauf
			// zu viel (Aufraeumen), ein Spiel ohne IGDB-Stand (Auffrischen) und
			// ein Release auf einer offenen Absicht (Markt).
			await spielMitIgdb(1, 101, null);
			await env.DB.batch([
				env.DB.prepare(
					"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at) " +
						"VALUES ('NPWR00001_00', 'trophy', 'Spiel 1', 'PS4', 10, datetime('now'))",
				),
				env.DB.prepare(
					"INSERT INTO trophy (np_communication_id, trophy_id, grade, name, earned, earned_at) " +
						"VALUES ('NPWR00001_00', 1, 'bronze', 'Erfunden', 1, '2026-10-01T12:00:00Z')",
				),
				env.DB.prepare(
					"INSERT INTO plan_entry (kind, release_id, origin, status) SELECT 'wunsch', id, 'manuell', 'offen' FROM release WHERE game_id = 1",
				),
			]);
			for (let i = 0; i < ROHANTWORTEN_LAEUFE + 1; i++) {
				const { results } = await env.DB.prepare(
					"INSERT INTO psn_sync_run (started_at, status, next_offset) VALUES (datetime('now'), 'erfolg', 0) RETURNING id",
				).all<{ id: number }>();
				await env.DB.prepare(
					"INSERT INTO psn_raw_response (sync_run_id, endpoint, payload, fetched_at, normalized_at) VALUES (?, '/x', '[]', datetime('now'), datetime('now'))",
				)
					.bind(results[0].id)
					.run();
			}
			const igdb = fakeIgdb([[spielRoh({ id: 101 })]]).client;
			const schritt = async () =>
				(await cronSchritt(repos(), psnStumm(), igdb, { bereich: "wartung", heute: HEUTE })).getan;

			// Aufraeumen ist seit 18j kein eigener Schritt mehr, sondern geschieht
			// im Lage-Batch jedes Wartungsaufrufs - hier also schon im ersten.
			const erster = await cronSchritt(repos(), psnStumm(), igdb, { bereich: "wartung", heute: HEUTE });
			expect([erster.getan, erster.geloescht]).toEqual(["jahre", 1]);
			expect([await schritt(), await schritt(), await schritt()]).toEqual(["igdb_auffrischen", "nichts", "nichts"]);
		});
	});

	describe("zwei Fenster (Stufe 18e)", () => {
		it("die Ausdruecke im Code und in wrangler.jsonc sagen dasselbe", () => {
			// Vorher standen die Werte hier woertlich - der Test haette eine
			// Aenderung an wrangler.jsonc ALLEIN also gar nicht bemerkt, und
			// genau das ist beim Umstellen auf drei Stunden fast passiert
			// (02.10.2026). Jetzt liest er die Datei. Nicht als JSON: Sie
			// traegt Kommentare. Die Liste reicht als Muster.
			const liste = /"crons"\s*:\s*\[([^\]]*)\]/.exec(wranglerRoh)?.[1] ?? "";
			const ausdruecke = [...liste.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
			expect(ausdruecke).toEqual([CRON_PSN, CRON_WARTUNG]);
			// Ein Auseinanderlaufen ist nicht still: Ein unbekannter Ausdruck
			// bekommt 'alles' und tut zu viel, statt eine Haelfte der Automatik
			// ausfallen zu lassen.
			expect(bereichFuerAusdruck(CRON_PSN)).toBe("psn");
			expect(bereichFuerAusdruck(CRON_WARTUNG)).toBe("wartung");
			expect(bereichFuerAusdruck("*/5 * * * *")).toBe("alles");
			expect(bereichFuerAusdruck(undefined)).toBe("alles");
		});

		it("die Anzahl der Aufrufe kommt aus dem Ausdruck, nicht aus einer Zahl im Test", () => {
			// `*/5 0-2` deckt die Stunden 0, 1 und 2 ab: zwoelf Aufrufe je
			// Stunde, also 36. Eine solche Rechnung stand bis zur Stufe
			// "Refactoring" als Literal `24` in zwei Tests (10.1).
			expect(cronFenster(CRON_PSN)).toEqual({ startStunde: 0, endStunde: 2, takt: 5, aufrufe: 36 });
			expect(cronFenster(CRON_WARTUNG)).toEqual({ startStunde: 3, endStunde: 4, takt: 5, aufrufe: 24 });
			expect(cronFenster("*/5 6-7 * * *")).toEqual({ startStunde: 6, endStunde: 7, takt: 5, aufrufe: 24 });
			expect(cronFenster("*/15 0-23 * * *")).toEqual({ startStunde: 0, endStunde: 23, takt: 15, aufrufe: 96 });
			// Raten waere schlimmer als werfen: Eine falsche Zahl haelt sich
			// jahrelang, ein Fehler faellt beim ersten Lauf auf.
			expect(() => cronFenster("*/5 * * * *")).toThrow();
			expect(() => cronFenster("0 3 * * *")).toThrow();
			expect(() => cronFenster("*/5 8-6 * * *")).toThrow();
		});

		it("das PSN-Fenster raeumt nicht auf und gibt nichts frei", async () => {
			await spielMitIgdb(1, 11, null);
			await env.DB.prepare("UPDATE game SET release_status = 'angekuendigt', release_date = '2020-01-01' WHERE id = 1").run();
			for (let i = 0; i < ROHANTWORTEN_LAEUFE + 1; i++) await lauf("erfolg", 5, true);

			const e = await cronSchritt(repos(), psnStumm(), fakeIgdb([[spielRoh({ id: 11 })]]).client, { bereich: "psn" });
			expect(e).toMatchObject({ getan: "nichts", erschienen: 0, bereich: "psn" });
			expect(cronLogzeile(e)).toBe("cron: nichts bereich=psn");
			// Nichts geloescht, nichts freigegeben, nichts aufgefrischt.
			expect(await seitenJeLauf()).toHaveLength(ROHANTWORTEN_LAEUFE + 1);
			expect(
				(await env.DB.prepare("SELECT release_status FROM game WHERE id = 1").first<{ release_status: string }>())
					?.release_status,
			).toBe("angekuendigt");
		});

		it("das Wartungsfenster legt keinen Sync-Lauf an", async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
			await spielMitIgdb(1, 11, null);
			await env.DB.prepare("UPDATE game SET release_status = 'angekuendigt', release_date = '2020-01-01' WHERE id = 1").run();

			const e = await cronSchritt(repos(), psnMit(10).psn, igdbOhne(), { bereich: "wartung" });
			expect(e).toMatchObject({ getan: "nichts", erschienen: 1, bereich: "wartung" });
			expect(cronLogzeile(e)).toBe("cron: nichts bereich=wartung erschienen=1");
			// Der Sync ist faellig - aber nicht in diesem Fenster.
			expect(await laeufe()).toEqual([]);
		});

		it("ohne Bereich tut ein Aufruf beides - so laeuft es lokal und im Test", async () => {
			await spielMitIgdb(1, 11, null);
			await env.DB.prepare("UPDATE game SET release_status = 'angekuendigt', release_date = '2020-01-01' WHERE id = 1").run();

			const e = await cronSchritt(repos(), psnStumm(), igdbOhne());
			expect(e).toMatchObject({ erschienen: 1, bereich: "alles" });
			// 'alles' steht nicht in der Zeile: Es ist kein Fenster.
			expect(cronLogzeile(e)).not.toContain("bereich=");
		});
	});

	// 20 s statt der voreingestellten 5: Dieser eine Test spielt **sechzig
	// Cron-Aufrufe** gegen die lokale D1 durch - beide Fenster einer ganzen
	// Nacht -, waehrend jeder andere Test hier einen einzelnen Aufruf prueft.
	// Lokal braucht er 546 ms, im GitHub-Runner lief er am 27.09.2026 in die
	// 5-s-Grenze und riss einen Deploy, dessen Aenderung eine einzige
	// Textzeile im Frontend war (die ganze Datei brauchte dort 13 s statt 3).
	// Die Grenze schuetzt hier vor einer Endlosschleife, nicht vor Langsamkeit
	// - dafuer ist sie mit reichlich Luft immer noch scharf.
	it("eine ganze Nacht passt in den Verlauf - der Zweck der Verdichtung", { timeout: 20_000 }, async () => {
		// Die Probe auf Stufe 18e: Vorher waren es einunddreissig Zeilen, und
		// die zwanzig aufgehobenen zeigten die Sync-Aufrufe nicht mehr. Hier
		// laeuft eine vollstaendige Nacht durch - beide Fenster, jeder Aufruf
		// mit seiner Zeile wie in src/index.ts.
		await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		const { psn } = psnMit(431);
		const r = repos();
		let aufrufe = 0;

		const nacht = async (bereich: "psn" | "wartung", stunde: number, anzahl: number) => {
			for (let i = 0; i < anzahl; i++) {
				const e = await cronSchritt(r, psn, igdbOhne(), { bereich });
				const minute = String((i * 5) % 60).padStart(2, "0");
				const h = String(stunde + Math.floor((i * 5) / 60)).padStart(2, "0");
				await r.sync.cronAusgangVermerken(`2026-09-28 ${h}:${minute}`, cronLogzeile(e));
				aufrufe++;
			}
		};

		// Startstunde und Anzahl kommen aus den Ausdruecken selbst. Sie hier
		// zu wiederholen hat zwoelf Wartungsaufrufe gekostet, als 20e das
		// Fenster erweiterte (10.1).
		const psnFenster = cronFenster(CRON_PSN);
		const wartungFenster = cronFenster(CRON_WARTUNG);
		await nacht("psn", psnFenster.startStunde, psnFenster.aufrufe);
		await nacht("wartung", wartungFenster.startStunde, wartungFenster.aufrufe);

		const verlauf = await r.sync.cronVerlauf();
		console.info(`${aufrufe} Aufrufe ergeben ${verlauf.length} Zeilen:\n` + verlauf.join("\n"));

		// Eine ganze Nacht, eine Handvoll Zeilen - und die Sync-Zeilen sind
		// noch da, statt aus dem Verlauf gedraengt zu sein.
		expect(aufrufe).toBe(psnFenster.aufrufe + wartungFenster.aufrufe);
		expect(verlauf.length).toBeLessThanOrEqual(10);
		expect(verlauf.join("\n")).toContain("cron: sync ×");
		// Der erste geloggte Aufruf hat Seite 0 schon geholt und meldet 100. Er
		// meldet sich an und steht deshalb allein (18q-c), der Rest als Spanne.
		expect(verlauf.join("\n")).toContain("anmeldung=npsso grund=ohne sync=laufend/abruf offset=100");
		expect(verlauf.join("\n")).toContain("offset=200→400");
		expect(await repos().trophies.anzahl()).toBe(431);
	});

	describe("Spielzeit: Wiederholung nach einem Abrufsfehler (Stufe 18f)", () => {
		/**
		 * Der Fall aus der Nacht zum 01.10.2026: Die erste Seite kam durch, die
		 * zweite bekam 403. Bis Stufe 18f schrieb der Schritt daraufhin `-1` -
		 * der Tag war erledigt, 179 von 379 Titeln blieben ohne frische
		 * Spielzeit, und 20 Aufrufe des Fensters liefen leer.
		 */
		beforeEach(async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		});

		async function stand() {
			const z = await env.DB.prepare(
				"SELECT value FROM app_setting WHERE key = 'psn_spielzeit_stand'",
			).first<{ value: string }>();
			return z?.value ?? null;
		}

		/**
		 * Einen erledigten Sync fuer diesen Tag voraussetzen, damit der Schritt
		 * sofort an die Spielzeit kommt. Ohne das startet `syncFaellig` in
		 * jedem Aufruf einen neuen Lauf, sobald `heute` hinter der Uhr der
		 * Datenbank liegt - und die Spielzeit kaeme nie dran.
		 */
		async function syncSchonErledigt(heute: string) {
			await env.DB.prepare(
				"INSERT INTO psn_sync_run (started_at, finished_at, status, titles_seen) VALUES (?, ?, 'erfolg', 0)",
			)
				.bind(`${heute} 03:00:00`, `${heute} 03:50:00`)
				.run();
		}

		it("holt dieselbe Seite erneut, statt den Tag zu beenden", async () => {
			const { psn } = psnMitSpielzeitAussetzer(1);
			const heute = "2026-10-01";
			await syncSchonErledigt(heute);

			const S = GESPIELTE_JE_SEITE;
			const erste = await cronSchritt(repos(), psn, igdbOhne(), { heute, bereich: "psn" });
			expect(erste).toMatchObject({ getan: "spielzeit", spielzeit: { status: "erfolg", geholt: S } });
			expect(await stand()).toBe(`${heute}:${S}:0:frist`);

			const gescheitert = await cronSchritt(repos(), psn, igdbOhne(), { heute, bereich: "psn" });
			expect(gescheitert.spielzeit).toMatchObject({ status: "fehler", versuche: 1 });
			// Der Offset bleibt stehen: Der naechste Aufruf holt dieselbe Seite.
			expect(await stand()).toBe(`${heute}:${S}:1:frist`);

			const nachgeholt = await cronSchritt(repos(), psn, igdbOhne(), { heute, bereich: "psn" });
			expect(nachgeholt.spielzeit).toMatchObject({ status: "erfolg", geholt: S });
			// Fortschritt setzt den Zaehler zurueck.
			expect(await stand()).toBe(`${heute}:${2 * S}:0:frist`);

			// Der Rest ohne Aussetzer - der Tag ist sauber durch.
			for (let i = 0; i < 5 && (await stand()) !== `${heute}:-1`; i++) {
				await cronSchritt(repos(), psn, igdbOhne(), { heute, bereich: "psn" });
			}
			expect(await stand()).toBe(`${heute}:-1`);
		});

		it("gibt nach drei Anlaeufen auf und laesst den Tag ruhen", async () => {
			const { psn } = psnMitSpielzeitAussetzer(99);
			const heute = "2026-10-01";
			await syncSchonErledigt(heute);

			await cronSchritt(repos(), psn, igdbOhne(), { heute, bereich: "psn" });
			const versuche: Array<number | undefined> = [];
			for (let i = 0; i < 5; i++) {
				const e = await cronSchritt(repos(), psn, igdbOhne(), { heute, bereich: "psn" });
				if (e.getan === "spielzeit") versuche.push(e.spielzeit?.versuche);
			}

			// Genau drei Anlaeufe an derselben Seite, dann ruht der Tag.
			expect(versuche).toEqual([1, 2, FEHLVERSUCHE_HOECHSTENS]);
			expect(await stand()).toBe(`${heute}:-1`);
		});

		it("liest einen alten Stand ohne Versuchszaehler weiter", async () => {
			const heute = "2026-10-01";
			await syncSchonErledigt(heute);
			// So steht er seit der Nacht zum 01.10.2026 in der Produktion.
			await repos().sync.fortschrittSetzenWert("psn_spielzeit_stand", `${heute}:-1`);
			const { psn } = psnMitSpielzeitAussetzer(0);

			const e = await cronSchritt(repos(), psn, igdbOhne(), { heute, bereich: "psn" });
			expect(e.getan).not.toBe("spielzeit");
		});

		describe("Spitze und Volllauf (Stufe 18o)", () => {
			const heute = "2026-10-20";
			const gestern = "2026-10-19";

			/** 379 Titel, absteigend nach "zuletzt gespielt"; `abfolge` ersetzt die Daten. */
			function psnListe(optionen: { abfolge?: (i: number) => string; fehler?: number } = {}) {
				const abfrufe: Array<{ offset: number; limit: number }> = [];
				let fehler = optionen.fehler ?? 0;
				const { fetch, aufrufe } = fakeFetch([
					[/oauth\/authorize/, () => redirectAntwort("v3.abc")],
					[/oauth\/token/, () => jsonAntwort(TOKEN_ANTWORT)],
					[
						/gamelist\/v2/,
						() => {
							const url = new URL(aufrufe[aufrufe.length - 1].url);
							const offset = Number(url.searchParams.get("offset") ?? 0);
							const limit = Number(url.searchParams.get("limit") ?? 0);
							abfrufe.push({ offset, limit });
							if (fehler-- > 0) return jsonAntwort({ error: "gesperrt" }, 403);
							const n = Math.max(0, Math.min(limit, 379 - offset));
							return jsonAntwort({
								totalItemCount: 379,
								titles: Array.from({ length: n }, (_, k) => ({
									titleId: `CUSA${offset + k}`,
									name: `Erfundenes Spiel ${offset + k}`,
									category: "ps4_game",
									playDuration: "PT1H30M",
									lastPlayedDateTime:
										optionen.abfolge?.(offset + k) ?? new Date(Date.parse("2020-01-01T10:00:00Z") - (offset + k) * 86_400_000).toISOString(),
								})),
							});
						},
					],
				]);
				return { psn: erstellePsnClient(fetch), abfrufe };
			}

			const runde = (r: { vollAm?: string; release?: number; spitzeAm?: string } = {}) =>
				repos().sync.fortschrittSetzenWert(
					"psn_spielzeit_runde",
					JSON.stringify({ vollAm: gestern, release: 999_999, spitzeAm: gestern, ...r }),
				);
			const gespeicherteRunde = async () => {
				const z = await env.DB.prepare("SELECT value FROM app_setting WHERE key = 'psn_spielzeit_runde'").first<{ value: string }>();
				return z ? JSON.parse(z.value) : null;
			};
			const schritt = (psn: ReturnType<typeof psnListe>["psn"], tag = heute) =>
				cronSchritt(repos(), psn, igdbOhne(), { heute: tag, bereich: "psn" });

			beforeEach(async () => {
				await env.DB.prepare("DELETE FROM psn_played_title").run();
				await syncSchonErledigt(heute);
			});

			it("holt in der ersten Nacht alles und merkt sich die Runde", async () => {
				const { psn, abfrufe } = psnListe();
				// Seit 18o-b in Seiten zu 100: 379 Titel sind vier Aufrufe.
				const S = GESPIELTE_JE_SEITE;
				expect(S).toBe(100);
				for (const geholt of [S, S, S, 379 - 3 * S]) {
					expect((await schritt(psn)).spielzeit).toMatchObject({ lauf: "frist", geholt });
				}
				expect(abfrufe).toEqual([0, 1, 2, 3].map((k) => ({ offset: k * S, limit: S })));
				expect(await gespeicherteRunde()).toMatchObject({ vollAm: heute, spitzeAm: heute });
			});

			it("holt danach nur die Spitze: eine Seite, ein Aufruf", async () => {
				await runde();
				const { psn, abfrufe } = psnListe();
				const e = await schritt(psn);
				expect(e.spielzeit).toMatchObject({ lauf: "spitze", geholt: 25, geschrieben: 25, weiter: false });
				expect(abfrufe).toEqual([{ offset: 0, limit: 25 }]);
				expect(await stand()).toBe(`${heute}:-1`);
				// Der Volllauf bleibt, wann er war; nur die Spitze rueckt vor.
				expect(await gespeicherteRunde()).toEqual({ vollAm: gestern, release: 999_999, spitzeAm: heute });
				expect((await schritt(psn)).getan).not.toBe("spielzeit");
			});

			it("laeuft seit 18o-b nicht mehr voll, wenn ein neues Release dazukam - das ordnet die Wartung lokal zu", async () => {
				await runde({ release: -1 });
				const { psn, abfrufe } = psnListe();
				expect((await schritt(psn)).spielzeit).toMatchObject({ lauf: "spitze", weiter: false });
				expect(abfrufe).toEqual([{ offset: 0, limit: SPITZE_JE_SEITE }]);
				// Die Spitze laesst `release` stehen; der Volllauf bleibt, wann er war.
				expect(await gespeicherteRunde()).toEqual({ vollAm: gestern, release: -1, spitzeAm: heute });
			});

			it("laesst einen gemerkten Volllauf \"neu\" von vor 18o-b als Volllauf zu Ende laufen", async () => {
				// So stuende ein Lauf, den der alte Worker in der Nacht des Deploys begann.
				await runde({ release: -1 });
				await repos().sync.fortschrittSetzenWert("psn_spielzeit_stand", `${heute}:${GESPIELTE_JE_SEITE}:0:neu`);
				const { psn, abfrufe } = psnListe();
				for (let i = 0; i < 5 && (await stand()) !== `${heute}:-1`; i++) {
					expect((await schritt(psn)).spielzeit?.lauf).toBe("neu");
				}
				expect(abfrufe.map((a) => a.offset)).toEqual([1, 2, 3].map((k) => k * GESPIELTE_JE_SEITE));
				expect(await stand()).toBe(`${heute}:-1`);
				expect(await gespeicherteRunde()).toMatchObject({ vollAm: heute, spitzeAm: heute });
			});

			it("laeuft voll, wenn der letzte Volllauf 30 Tage her ist", async () => {
				await runde({ vollAm: "2026-09-20" });
				expect((await schritt(psnListe().psn)).spielzeit?.lauf).toBe("frist");
			});

			it("beginnt den Volllauf, wenn die Spitze unsortiert kommt", async () => {
				await runde();
				const { psn, abfrufe } = psnListe({ abfolge: (i) => `2020-01-${String((i % 28) + 1).padStart(2, "0")}T10:00:00.000Z` });
				const e = await schritt(psn);
				expect(e.spielzeit).toMatchObject({ lauf: "spitze", ungeordnet: true, geschrieben: 25 });
				expect(await stand()).toBe(`${heute}:0:0:sortierung`);
				// Die Runde bleibt: Fertig ist die Nacht noch nicht.
				expect(await gespeicherteRunde()).toMatchObject({ spitzeAm: gestern });

				const S = GESPIELTE_JE_SEITE;
				for (const geholt of [S, S, S, 379 - 3 * S]) {
					expect((await schritt(psn)).spielzeit).toMatchObject({ lauf: "sortierung", geholt });
				}
				expect(abfrufe[1]).toEqual({ offset: 0, limit: S });
				expect(await gespeicherteRunde()).toMatchObject({ vollAm: heute, spitzeAm: heute });
			});

			it("blaettert weiter, solange auch der letzte Titel neu ist", async () => {
				await runde();
				// 30 Titel seit gestern, minutenweise fallend, alles danach alt.
				const neu = psnListe({
					abfolge: (i) => (i < 30 ? new Date(Date.parse("2026-10-19T23:00:00Z") - i * 60_000).toISOString() : "2020-01-01T10:00:00.000Z"),
				});
				const e = await schritt(neu.psn);
				expect(e.spielzeit).toMatchObject({ lauf: "spitze", geholt: 25, weiter: true });
				expect(await stand()).toBe(`${heute}:25:0:spitze`);
				const f = await schritt(neu.psn);
				expect(f.spielzeit).toMatchObject({ lauf: "spitze", geholt: 25, weiter: false });
				expect(neu.abfrufe).toEqual([{ offset: 0, limit: 25 }, { offset: 25, limit: 25 }]);
				expect(await stand()).toBe(`${heute}:-1`);
			});

			it("reicht nach einer verpassten Nacht entsprechend weiter zurueck", async () => {
				await runde({ spitzeAm: "2026-10-10" });
				const { psn } = psnListe({
					abfolge: (i) => new Date(Date.parse("2026-10-15T12:00:00Z") - i * 60_000).toISOString(),
				});
				expect((await schritt(psn)).spielzeit?.weiter).toBe(true);
			});

			it("bleibt nach einem Fehler bei der Spitze und laesst die Runde stehen", async () => {
				await runde();
				const { psn, abfrufe } = psnListe({ fehler: 1 });
				expect((await schritt(psn)).spielzeit).toMatchObject({ status: "fehler", lauf: "spitze", versuche: 1 });
				expect(await stand()).toBe(`${heute}:0:1:spitze`);
				expect(await gespeicherteRunde()).toMatchObject({ spitzeAm: gestern });

				expect((await schritt(psn)).spielzeit).toMatchObject({ status: "erfolg", lauf: "spitze" });
				expect(abfrufe.map((a) => a.limit)).toEqual([25, 25]);
			});

			it("laesst einen gescheiterten Volllauf faellig", async () => {
				await runde({ vollAm: "2026-09-20" });
				const { psn } = psnListe({ fehler: 99 });
				for (let i = 0; i < FEHLVERSUCHE_HOECHSTENS; i++) await schritt(psn);
				expect(await stand()).toBe(`${heute}:-1`);
				expect(await gespeicherteRunde()).toMatchObject({ vollAm: "2026-09-20" });
				await syncSchonErledigt("2026-10-21");
				expect((await schritt(psnListe().psn, "2026-10-21")).spielzeit?.lauf).toBe("frist");
			});

			it("raeumt ein altes fehler am Zugang im selben Batch weg", async () => {
				await runde();
				await repos().credentials.statusSetzen("fehler");
				await schritt(psnListe().psn);
				expect((await repos().credentials.anzeige()).status).toBe("ok");
			});

			it("nennt den Lauf in der Verlaufszeile", async () => {
				await runde();
				const e = await schritt(psnListe().psn);
				expect(cronLogzeile(e)).toContain("lauf=spitze");
				const f = { ...e, spielzeit: { ...e.spielzeit!, ungeordnet: true } };
				expect(cronLogzeile(f)).toContain("sortierung=abweichend");
			});
		});
	});

	describe("Kaufliste (7.7, Nachbesserung in Stufe 18e)", () => {
		beforeEach(async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
		});

		it("ein Fehler ist kein 'fertig' und ruht nicht sieben Tage", async () => {
			// Der Befund vom 27.09.2026: `digital_entitlement` hielt keine
			// einzige Zeile mit herkunft='psn', obwohl `psn_besitz_stand` auf
			// {"fertigAm":"2026-09-23"} stand. Beide Ausgaenge schrieben
			// dieselbe Marke - ein auf der ersten Seite gescheiterter Lauf sah
			// aus wie ein vollstaendiger und legte den Schritt fuer sieben Tage
			// still.
			const e = await besitzLauf(repos(), psnOhneKaufliste(403), "2026-09-27");
			expect(e).toMatchObject({ status: "fehler", meldung: "Abruf der Kaufliste antwortete mit 403." });
			expect(await besitzStand(repos())).toEqual({ fehlerAm: "2026-09-27" });

			// Am naechsten Abend wird es erneut versucht, nicht erst in einer Woche.
			expect(await besitzLauf(repos(), psnOhneKaufliste(403), "2026-09-28")).not.toBeNull();
		});

		it("ein geglueckter Abruf raeumt ein altes fehler am Zugang weg - auch von Hand", async () => {
			// Am 27.09.2026 holte der Knopf "Kaufliste jetzt abrufen" 210
			// Berechtigungen, und in den Einstellungen stand weiter "Fehler
			// beim letzten Versuch": Das Wegraeumen hing am Cron statt am
			// Schritt.
			await repos().credentials.statusSetzen("fehler");
			await besitzLauf(repos(), psnLeereKaufliste(), "2026-09-27", { erzwingen: true });
			expect((await repos().credentials.anzeige()).status).toBe("ok");

			// 'abgelaufen' raeumt nur ein neues NPSSO weg, kein Abruf.
			await repos().credentials.statusSetzen("abgelaufen");
			await besitzLauf(repos(), psnLeereKaufliste(), "2026-09-28", { erzwingen: true });
			expect((await repos().credentials.anzeige()).status).toBe("abgelaufen");
		});

		it("ein vollstaendiger Lauf ruht die Frist ab - und weicht dem Knopf", async () => {
			const psn = psnLeereKaufliste();
			expect(await besitzLauf(repos(), psn, "2026-09-27")).toMatchObject({ status: "erfolg", weiter: false });
			// Seit Stufe 18t mit den Listen ohne Release von jetzt - hier keine.
			expect(await besitzStand(repos())).toEqual({ fertigAm: "2026-09-27", ohneRelease: [] });

			expect(await besitzLauf(repos(), psn, "2026-09-28")).toBeNull();
			// "Kaufliste jetzt abrufen" wartet nicht bis zum naechsten Termin.
			expect(await besitzLauf(repos(), psn, "2026-09-28", { erzwingen: true })).not.toBeNull();
		});
	});

	describe("Ausloeser der Kaufliste (Stufe 18t)", () => {
		const HEUTE_T = "2026-11-27";
		const VOR = (tage: number) => new Date(Date.parse(`${HEUTE_T}T00:00:00Z`) - tage * 86_400_000).toISOString().slice(0, 10);

		it("laeuft nach der Frist als 'woche' - und ohne fertigen Lauf, auch nach einer Fehler-Marke", () => {
			expect(besitzAnlass({ fertigAm: VOR(BESITZ_FRIST_TAGE) }, HEUTE_T, [])).toBe("woche");
			expect(besitzAnlass({ fertigAm: VOR(BESITZ_FRIST_TAGE - 1) }, HEUTE_T, [])).toBeNull();
			expect(besitzAnlass({}, HEUTE_T, [])).toBe("woche");
			expect(besitzAnlass({ fehlerAm: HEUTE_T }, HEUTE_T, [])).toBe("woche");
		});

		it("laeuft als 'neu', wenn eine Liste ohne Release dazukam, die der letzte Lauf nicht kannte", () => {
			const stand = { fertigAm: VOR(2), ohneRelease: ["NPWR_ALT"] };
			expect(besitzAnlass(stand, HEUTE_T, ["NPWR_ALT", "NPWR_NEU"])).toBe("neu");
		});

		it("laeuft nicht fuer eine bekannte Liste, ohne Liste oder wenn eine Liste ein Release bekam", () => {
			const stand = { fertigAm: VOR(2), ohneRelease: ["NPWR_ALT"] };
			expect(besitzAnlass(stand, HEUTE_T, ["NPWR_ALT"])).toBeNull();
			expect(besitzAnlass(stand, HEUTE_T, [])).toBeNull();
			expect(besitzAnlass({ fertigAm: VOR(2), ohneRelease: [] }, HEUTE_T, [])).toBeNull();
		});

		it("feuert nicht, solange kein Lauf die Menge geschrieben hat - der Stand vor dem Deploy", () => {
			// Der Stand der Produktion am 27.11.2026: fertig am 22.11., ohne
			// Menge, eine Liste ohne Release. Faellig erst am 29.11.
			const stand = { fertigAm: "2026-11-22" };
			expect(besitzAnlass(stand, "2026-11-27", ["NPWR_ALT"])).toBeNull();
			expect(besitzAnlass(stand, "2026-11-28", ["NPWR_ALT"])).toBeNull();
			expect(besitzAnlass(stand, "2026-11-29", ["NPWR_ALT"])).toBe("woche");
			// Ohne gelesene Listen (der Knopf) ebenso.
			expect(besitzAnlass({ fertigAm: VOR(2), ohneRelease: [] }, HEUTE_T, undefined)).toBeNull();
		});

		it("setzt einen offenen Lauf mit seinem Anlass fort; der Knopf heisst 'hand'", () => {
			expect(besitzAnlass({ start: 50, gesehen: [], anlass: "neu" }, HEUTE_T, [])).toBe("neu");
			expect(besitzAnlass({ start: 50, gesehen: [] }, HEUTE_T, [])).toBe("woche");
			expect(besitzAnlass({ fertigAm: HEUTE_T }, HEUTE_T, [], true)).toBe("hand");
		});

		it("laeuft im Cron erst nach dem Sync, nennt den Anlass und schreibt die Menge fuer die naechste Nacht", async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
			// Eine Liste ohne Release, die der letzte Lauf nicht kannte.
			await env.DB.prepare(
				"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at) " +
					"VALUES ('NPWR_NEU', 'trophy', 'Erfunden', 'PS5', 3, datetime('now'))",
			).run();
			await env.DB.prepare(
				"INSERT INTO psn_sync_run (started_at, finished_at, status, next_offset, started_by) VALUES (datetime('now'), datetime('now'), 'erfolg', 0, 'cron')",
			).run();
			const setting = env.DB.prepare("INSERT INTO app_setting (key, value) VALUES (?, ?)");
			await env.DB.batch([
				setting.bind("psn_spielzeit_stand", `${HEUTE}:-1`),
				setting.bind("psn_besitz_stand", JSON.stringify({ fertigAm: HEUTE, ohneRelease: [] })),
			]);

			const e = await cronSchritt(repos(), psnLeereKaufliste(), igdbOhne(), { bereich: "psn", heute: HEUTE });

			expect(e.getan).toBe("besitz");
			expect(cronLogzeile(e)).toContain("lauf=neu");
			expect(cronLogzeile(e)).toContain("offen=0 konzept=0");
			expect(await besitzStand(repos())).toEqual({ fertigAm: HEUTE, ohneRelease: ["NPWR_NEU"] });
			// Die Liste ist jetzt bekannt: Die naechste Nacht laeuft nicht erneut.
			expect(besitzAnlass(await besitzStand(repos()), MORGEN, ["NPWR_NEU"])).toBeNull();
		});

		it("laeuft nicht, solange der Sync der Nacht noch aussteht", async () => {
			await repos().credentials.npssoSpeichern(new Geheimnis("npsso-test"));
			await env.DB.prepare(
				"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, progress_pct, synced_at) " +
					"VALUES ('NPWR_NEU', 'trophy', 'Erfunden', 'PS5', 3, datetime('now'))",
			).run();
			await env.DB.prepare("INSERT INTO app_setting (key, value) VALUES (?, ?)")
				.bind("psn_besitz_stand", JSON.stringify({ fertigAm: HEUTE, ohneRelease: [] }))
				.run();
			const { psn } = psnMit(10);

			const e = await cronSchritt(repos(), psn, igdbOhne(), { bereich: "psn", heute: HEUTE });

			expect(e.getan).toBe("sync");
		});
	});

	/**
	 * Rohantworten alter Laeufe (Stufe 18d). Am 23.09.2026 waren 2,31 von 3,26
	 * MB der Datenbank Rohantworten - fuenf Seiten je Nacht, immer dieselben
	 * Titel, und nichts loeschte sie je.
	 */
	async function lauf(status: string, seiten: number, normalisiert: boolean): Promise<number> {
		const { results } = await env.DB.prepare(
			"INSERT INTO psn_sync_run (started_at, status, next_offset) VALUES (datetime('now'), ?, 0) RETURNING id",
		)
			.bind(status)
			.all<{ id: number }>();
		const id = results[0].id;
		for (let i = 0; i < seiten; i++) {
			await env.DB.prepare(
				"INSERT INTO psn_raw_response (sync_run_id, endpoint, payload, fetched_at, normalized_at) " +
					"VALUES (?, ?, '[]', datetime('now'), ?)",
			)
				.bind(id, `/trophyTitles?offset=${i * 100}`, normalisiert ? "2026-09-23 03:30:00" : null)
				.run();
		}
		return id;
	}

	const seitenJeLauf = async () =>
		(
			await env.DB.prepare(
				"SELECT sync_run_id, COUNT(*) AS n FROM psn_raw_response GROUP BY sync_run_id ORDER BY sync_run_id",
			).all<{ sync_run_id: number; n: number }>()
		).results;

	it("raeumt Rohantworten alter Laeufe ab und behaelt die juengsten", async () => {
		const alt1 = await lauf("erfolg", 5, true);
		const alt2 = await lauf("erfolg", 5, true);
		const behalten: number[] = [];
		for (let i = 0; i < ROHANTWORTEN_LAEUFE; i++) behalten.push(await lauf("erfolg", 5, true));

		expect(await repos().sync.rohantwortenAufraeumen(ROHANTWORTEN_LAEUFE)).toBe(10);
		const uebrig = (await seitenJeLauf()).map((z) => z.sync_run_id);
		expect(uebrig).toEqual(behalten);
		expect(uebrig).not.toContain(alt1);
		expect(uebrig).not.toContain(alt2);
		// Die Laeufe selbst bleiben stehen - nur ihre Rohantworten gehen.
		expect(await laeufe()).toHaveLength(ROHANTWORTEN_LAEUFE + 2);
	});

	it("behaelt Nichtnormalisiertes eines laufenden Laufs unabhaengig vom Alter", async () => {
		// Unerledigte Arbeit, kein Archiv: Die Normalisierung laeuft ohne PSN
		// erneut - aber nur, solange ihre Vorlage noch da ist (Abschnitt 7.1).
		const offen = await lauf("laufend", 3, false);
		for (let i = 0; i < ROHANTWORTEN_LAEUFE; i++) await lauf("erfolg", 5, true);

		expect(await repos().sync.rohantwortenAufraeumen(ROHANTWORTEN_LAEUFE)).toBe(0);
		expect((await seitenJeLauf()).map((z) => z.sync_run_id)).toContain(offen);
	});

	it("raeumt die Waisen eines gescheiterten Laufs weg - aber erst mit dem Fenster", async () => {
		// Der Befund vom 24.09.2026, eingetreten in der Nacht zum 27.09.2026:
		// Lauf 13 scheiterte bei Offset 200, und seine zwei geholten Seiten
		// (117 KiB) wurden nie normalisiert und nie geloescht - jede Sicherung
		// trug sie mit. Sie bleiben, solange der Lauf unter den juengsten
		// dreien ist: Solange sind sie das Beweisstueck zum Fehler.
		const waise = await lauf("fehler", 2, false);
		for (let i = 0; i < ROHANTWORTEN_LAEUFE - 1; i++) await lauf("erfolg", 5, true);

		expect(await repos().sync.rohantwortenAufraeumen(ROHANTWORTEN_LAEUFE)).toBe(0);
		expect((await seitenJeLauf()).map((z) => z.sync_run_id)).toContain(waise);

		// Ein Lauf mehr, und die Waisen fallen aus dem Fenster.
		await lauf("erfolg", 5, true);
		expect(await repos().sync.rohantwortenAufraeumen(ROHANTWORTEN_LAEUFE)).toBe(2);
		expect((await seitenJeLauf()).map((z) => z.sync_run_id)).not.toContain(waise);
	});

	it("jeder Wartungsaufruf raeumt auf und nennt es nur, wenn er etwas loeschte (Stufe 18j)", async () => {
		// Seit 18j eine Daueraufgabe im Lage-Batch statt eines eigenen Schritts
		// (Entscheidung des Nutzers vom 17.10.2026): Der Aufruf tut trotzdem
		// seine Arbeit, und die Zeile traegt `geloescht=` daneben.
		for (let i = 0; i < ROHANTWORTEN_LAEUFE + 1; i++) await lauf("erfolg", 5, true);

		const e = await cronSchritt(repos(), psnStumm(), igdbOhne(), { bereich: "wartung" });
		expect(e.getan).toBe("nichts");
		expect(e.geloescht).toBe(5);
		expect(cronLogzeile(e)).toBe("cron: nichts bereich=wartung geloescht=5");

		// Nichts mehr zu loeschen: Die Zeile schweigt davon.
		const danach = await cronSchritt(repos(), psnStumm(), igdbOhne(), { bereich: "wartung" });
		expect(danach.geloescht).toBeUndefined();
		expect(cronLogzeile(danach)).toBe("cron: nichts bereich=wartung");
	});

	it("die Logzeile nennt nur Zahlen und feste Texte", () => {
		const zeile = cronLogzeile({
			getan: "sync",
			erschienen: 2,
			abgebrochen: 1,
			sync: { status: "fehler", phase: "abruf", offset: 100, seitenGeholt: 0, titlesSeen: null, weiter: false, meldung: "Der Abruf ist fehlgeschlagen." },
		});
		expect(zeile).toBe('cron: sync erschienen=2 abgebrochen=1 sync=fehler/abruf offset=100 meldung="Der Abruf ist fehlgeschlagen."');
	});

	it("nennt in der Normalisierung die offenen Seiten statt des stehenden Offsets", () => {
		// Der Offset ist in dieser Phase fest 0. In der Nacht zum 24.09.2026
		// standen fuenf gleichlautende Zeilen "laufend/normalisierung offset=0"
		// im Verlauf - ein Schritt, der immer an derselben Seite scheitert,
		// haette genau dieselben geschrieben.
		const zeilen = [4, 3].map((offen) =>
			cronLogzeile({
				getan: "sync",
				erschienen: 0,
				abgebrochen: 0,
				sync: { status: "laufend", phase: "normalisierung", offset: 0, seitenGeholt: 0, titlesSeen: 431, offeneSeiten: offen, weiter: true },
			}),
		);

		expect(zeilen[0]).toBe("cron: sync sync=laufend/normalisierung offen=4");
		expect(zeilen[1]).toBe("cron: sync sync=laufend/normalisierung offen=3");
		expect(zeilen[0]).not.toEqual(zeilen[1]);
	});

	it("nennt beim Uebergang in die Normalisierung noch den Offset des Abrufs", () => {
		// Diesen Aufruf schreibt der Abruf, nicht die Normalisierung: Er hat
		// die letzte Seite geholt und die Phase umgestellt. `offeneSeiten` ist
		// hier unbekannt, der Offset dagegen die Zahl, die sich bewegt hat.
		const zeile = cronLogzeile({
			getan: "sync",
			erschienen: 0,
			abgebrochen: 0,
			sync: { status: "laufend", phase: "normalisierung", offset: 400, seitenGeholt: 1, titlesSeen: 431, weiter: true },
		});

		expect(zeile).toBe("cron: sync sync=laufend/normalisierung offset=400");
	});

	it("nennt bei der Spielzeit den ganzen Trichter, nicht nur Anfang und Ende", () => {
		// `geholt` ist die Seite von Sony, `zugeordnet` zaehlt erst nach dem
		// Plattformfilter. Ohne die mittlere Zahl las sich die Zeile als 83
		// nicht zugeordnete Spiele - es waren die Streaming-Apps (24.09.2026).
		const zeile = cronLogzeile({
			getan: "spielzeit",
			erschienen: 0,
			abgebrochen: 0,
			spielzeit: { status: "erfolg", geholt: 200, geschrieben: 160, zugeordnet: 117, weiter: true },
		});

		expect(zeile).toBe("cron: spielzeit spielzeit=erfolg geholt=200 geschrieben=160 zugeordnet=117");
	});

	it("nennt den Fehlversuch der Spielzeit als Zahl (Stufe 18f)", () => {
		const zeile = cronLogzeile({
			getan: "spielzeit",
			erschienen: 0,
			abgebrochen: 0,
			spielzeit: {
				status: "fehler",
				geholt: 0,
				geschrieben: 0,
				zugeordnet: 0,
				weiter: false,
				versuche: 2,
				meldung: "Abruf der Spielzeiten antwortete mit 403.",
			},
		});

		expect(zeile).toBe(
			'cron: spielzeit spielzeit=fehler geholt=0 geschrieben=0 zugeordnet=0 versuch=2/3 ' +
				'meldung="Abruf der Spielzeiten antwortete mit 403."',
		);
	});
});
