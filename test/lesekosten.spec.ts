import { env, SELF } from "cloudflare:test";
import { BACKLOG_KANDIDATEN, OFFENE_WUNSCHTITEL, PLAN_AUSWAHL } from "../src/db/plan";
import { describe, it, expect, beforeAll } from "vitest";
import { EREIGNIS_AUSWAHL } from "../src/db/events";
import { FEED_HOECHSTENS } from "../src/api/feed";
import {
	AUFFRISCH_FRIST_TAGE,
	CRON_PSN,
	CRON_WARTUNG,
	cronFenster,
	cronSchritt,
	SCHLUESSEL_AUFFRISCHEN,
	SCHLUESSEL_SPIELZEIT_ZUORDNUNG,
} from "../src/sync/cron";
import { createExecutionContext } from "cloudflare:test";
import { createRepositories } from "../src/db";
import { GLEICHE_HUELLE_SQL, IM_BESITZ_SQL, bestandNachIgdbSql } from "../src/db/ownership";
import { HUELLE_SQL, NAECHSTE_IDS_SQL, ZIEL_IGDB_SQL, ZIEL_SPIEL_SQL, zielReleasesSql } from "../src/db/scan";
import { einzeln, type Baustein } from "../src/db/baustein";
import { Geheimnis } from "../src/domain/secret";
import { createApp, createScheduled } from "../src/index";
import { erstellePsnClient } from "../src/psn/client";
import { zaehlendeDb } from "./d1-zaehler";
import { OFFENER_DER_ANDEREN_ART } from "../src/db/kopplung";
import { LUECKEN_AUSWAHL, OFFENER_KAUF, VERWORFENER_KAUF } from "../src/db/gaps";
import { KAUF_VERWORFEN } from "../src/db/preisalarm";
import { fakeIgdb, spielRoh } from "./igdb-fake";
import { AUFFRISCHEN_JE_AUFRUF, igdbAuffrischSchritt, igdbPhysischSchritt } from "../src/sync/igdb";
import { fakeFetch, jsonAntwort } from "./psn-fake";
import { besitzSchritt, GESPIELTE_JE_SEITE, KAEUFE_JE_SEITE, spielzeitSchritt, SPITZE_JE_SEITE } from "../src/sync/besitz";
import { MARKT_JE_POST } from "../src/sync/markt";
import { ZEILEN_JE_AUFRUF } from "../src/sync/wunschliste";
import { spieleNachIgdbSql, spieleNachSchluesselnSql, spieleNachTitelSql } from "../src/db/games";
import { RUECKGAENGIG_LAGE, UMZUG_LAGE } from "../src/db/plattformumzug";
import { STORE_JE_POST } from "../src/sync/store";
import { NACHPFLEGE_OFFEN_SQL, NACHPFLEGE_VERMERKT_SQL, ZU_PRUEFEN_SQL } from "../src/db/store";
import { fakeStore, fassungsSeite, htmlAntwort } from "./store-fake";

/** Das UTC-Datum, mit dem die Staende als "heute" gelten. */
const HEUTE_UTC = new Date().toISOString().slice(0, 10);
import { EXPORT_ORDNUNG, EXPORT_TABELLEN } from "../src/db/export";
import { GEMELDET_SQL, ROHPUNKTE_SQL } from "../src/db/preise";
import { FAELLIG_IN_AUSWAHL } from "../src/db/markt";
import {
	LETZTE_TROPHAEE_SQL,
	LETZTES_PLATIN_SQL,
	LISTEN_SQL,
	HUELLEN_SQL,
	AUSSER_SAMMLUNG_GEJOINT,
	PLATTFORM_SQL,
	SPIELE_SQL,
	STATUS_SQL,
	TROPHAEEN_SQL,
} from "../src/db/stats";

/**
 * Zeilenlese-Kosten der heissen Abfragen.
 *
 * D1 zaehlt gelesene Zeilen, und der Free Tier erlaubt 5 Millionen am Tag.
 * Am 13.09.2026 hat die Sammlungsansicht mit korrelierten Unterabfragen
 * ohne Indizes 11,7 Millionen Zeilen an einem Vormittag gelesen und die
 * Anwendung fuer den Rest des Tages lahmgelegt. Dieser Test misst die
 * Kosten gegen einen Bestand in Produktionsgroesse ueber meta.rows_read der
 * lokalen D1 und haelt sie unter einer Grenze.
 *
 * Der Bestand (seit Stufe 18s) hat die Zahlen der Produktion (16.2) -
 * nachgebaut, nichts kopiert: 479 Spiele, davon 478 mit IGDB
 * verknuepft, 431 Trophaeenlisten, 490 Releases. Elf Spiele haben zwei
 * Releases, 48 keine Liste; diese 59 Releases ohne Liste kommen nie in die
 * Marktauswahl und bleiben ungestempelt. 165 Releases sind `unbekannt`.
 * Release-Ids sind absichtlich nicht die Spiel-Ids (`releaseVon`).
 */

const SPIELE = 479;
const LISTEN = 431;
/** Spiele mit einem zweiten Release (PS3 neben PS Vita) - alle tragen eine Liste am ersten. */
const ZWEITE = Array.from({ length: 11 }, (_, k) => 36 * (k + 1) - 1);
const RELEASES = SPIELE + ZWEITE.length;
/** Releases ohne Trophaeenliste: nie in der Marktauswahl (FAELLIG_IN_AUSWAHL). */
const OHNE_LISTE = RELEASES - LISTEN;
const UNBEKANNT = 165;
/** Das eine Spiel ohne IGDB-Verknuepfung. */
const OHNE_IGDB = SPIELE;
const RELEASE_BASIS = 2_000;
/** Das (erste) Release eines Spiels; die zweiten stehen dahinter. */
const releaseVon = (spiel: number) => RELEASE_BASIS + spiel;
/** Plattform des Releases an Stelle `i` von RELEASE_IDS - wie im Aufbau unten: rotierend, die zweiten PS3. */
const plattformVon = (i: number) => (i < SPIELE ? ["PS3", "PS4", "PS5", "PSVITA"][(i + 1) % 4] : "PS3");
const RELEASE_IDS = Array.from({ length: RELEASES }, (_, k) => RELEASE_BASIS + k + 1);
/** Gleichmaessig verteilt, genau UNBEKANNT von RELEASES - die Regel gibt es in JS und SQL. */
const istUnbekannt = (release: number) => ((release - RELEASE_BASIS) * UNBEKANNT) % RELEASES < UNBEKANNT;

/**
 * IGDB- und Disc-Stand der Produktion im Leerlauf: verknuepft, vor hoechstens
 * sechs Tagen aufgefrischt (Frist sieben), `unbekannt` vor hoechstens 27
 * Tagen geprueft (Frist dreissig). Tests, die ihn aendern, stellen ihn damit
 * wieder her.
 */
const grundzustand = () => [
	env.DB.prepare(
		`UPDATE game SET igdb_id = CASE WHEN id = ${OHNE_IGDB} THEN NULL ELSE id + 1000 END, ` +
			`igdb_synced_at = CASE WHEN id = ${OHNE_IGDB} THEN NULL ELSE datetime('now', '-' || (id % 6) || ' days') END`,
	),
	env.DB.prepare(
		`UPDATE release SET physical_release_status = CASE WHEN (id - ${RELEASE_BASIS}) * ${UNBEKANNT} % ${RELEASES} < ${UNBEKANNT} THEN 'unbekannt' ELSE 'ja' END, ` +
			`physical_source = CASE WHEN (id - ${RELEASE_BASIS}) * ${UNBEKANNT} % ${RELEASES} < ${UNBEKANNT} THEN NULL ELSE 'igdb' END, ` +
			"physical_checked_at = datetime('now', '-' || (id % 28) || ' days')",
	),
];

/** Der Stand nach dem Lauf der Markt-Action: alles in der Auswahl heute gestempelt, der Rest nie. */
const marktGestempelt = () =>
	env.DB.prepare(
		"UPDATE release SET markt_geprueft_am = CASE WHEN EXISTS (SELECT 1 FROM trophy_progress t WHERE t.release_id = release.id) " +
			"THEN datetime('now') ELSE NULL END",
	);
const B = "https://example.com";

beforeAll(async () => {
	await env.DB.batch(
		["review_queue", "play_status", "physical_copy", "digital_entitlement", "trophy_progress", "release", "game"].map(
			(t) => env.DB.prepare(`DELETE FROM ${t}`),
		),
	);
	const spiele = env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)");
	const releases = env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)");
	const listen = env.DB.prepare(
		"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, icon_url, " +
			"progress_pct, defined_platinum, earned_platinum, last_played_at, synced_at, release_id) " +
			"VALUES (?, 'trophy', ?, ?, ?, ?, 1, ?, ?, '2026-01-01', ?)",
	);
	const status = env.DB.prepare("INSERT INTO play_status (release_id, status) VALUES (?, 'am_spielen')");
	const queue = env.DB.prepare("INSERT INTO review_queue (release_id, reason) VALUES (?, 'erstimport')");
	const anweisungen: D1PreparedStatement[] = [];
	for (let i = 1; i <= SPIELE; i++) {
		const plattform = ["PS3", "PS4", "PS5", "PSVITA"][i % 4];
		anweisungen.push(spiele.bind(i, `Spiel ${i}`, `spiel ${String(i).padStart(4, "0")}`));
		anweisungen.push(releases.bind(releaseVon(i), i, plattform));
		if (i > LISTEN) continue;
		anweisungen.push(
			listen.bind(`NPWR${i}`, `Spiel ${i}`, plattform, `https://x.invalid/${i}.png`, 1 + (i % 100), i % 5 === 0 ? 1 : 0, `2025-01-${String((i % 28) + 1).padStart(2, "0")}T00:00:00Z`, releaseVon(i)),
		);
		anweisungen.push(status.bind(releaseVon(i)));
		anweisungen.push(queue.bind(releaseVon(i)));
	}
	ZWEITE.forEach((spiel, k) => anweisungen.push(releases.bind(RELEASE_BASIS + SPIELE + k + 1, spiel, "PS3")));
	anweisungen.push(...grundzustand());
	for (let i = 0; i < anweisungen.length; i += 200) {
		await env.DB.batch(anweisungen.slice(i, i + 200));
	}
});

/** Gelesene Zeilen einer Abfrage, gemessen an der lokalen D1. */
async function zeilenGelesen(sql: string, ...werte: unknown[]): Promise<number> {
	const r = await env.DB.prepare(sql).bind(...werte).all();
	return r.meta.rows_read ?? -1;
}

/** Gelesene Zeilen eines Bausteins - die Abfrage aus dem Code, keine Abschrift. */
async function bausteinGelesen(b: Baustein<unknown>): Promise<number> {
	const ergebnisse = await env.DB.batch(b.anweisungen);
	return ergebnisse.reduce((n, e) => n + (e.meta.rows_read ?? 0), 0);
}

/**
 * Zeilen, die eine ganze Route liest - gemessen wird die Route, nicht die
 * Abfrage, und nie eine Abschrift von ihr (Stufe 20e-b: die Luecken-Messung
 * las bis dahin eine Kopie der SQL, die mit dem Join auf `game` still
 * auseinandergelaufen waere).
 */
async function routeGelesen(pfad: string): Promise<number> {
	const app = createApp(
		() => erstellePsnClient(fakeFetch([]).fetch),
		() => fakeIgdb([[]], { zugang: null }).client,
	);
	const zaehler = zaehlendeDb(env.DB);
	const antwort = await app.request(pfad, undefined, { ...env, DB: zaehler.db });
	expect(antwort.status, pfad).toBe(200);
	return zaehler.gelesen();
}

/** Wie routeGelesen, aber mit allem, was die Route tut (Stufe 18t-b): Status, Aufrufe, Anweisungen, Zeilen. */
async function routeGemessen(
	pfad: string,
	optionen: { method?: string; body?: unknown; igdb?: ReturnType<typeof fakeIgdb>["client"] } = {},
): Promise<{ status: number; aufrufe: number; anweisungen: number; gelesen: number; geschrieben: number }> {
	const app = createApp(
		() => erstellePsnClient(fakeFetch([]).fetch),
		() => optionen.igdb ?? fakeIgdb([[]], { zugang: null }).client,
	);
	const zaehler = zaehlendeDb(env.DB);
	const antwort = await app.request(
		pfad,
		optionen.method === undefined
			? undefined
			: {
					method: optionen.method,
					...(optionen.body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(optionen.body) }),
				},
		{ ...env, DB: zaehler.db },
	);
	expect(antwort.status, pfad).toBeLessThan(300);
	return { status: antwort.status, aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
}

describe("Der Testbestand selbst (Stufe 18s)", () => {
	it("hat die Zahlen der Produktion", async () => {
		await marktGestempelt().run();
		const z = await env.DB.prepare(
			"SELECT (SELECT COUNT(*) FROM game) AS spiele, (SELECT COUNT(*) FROM game WHERE igdb_id IS NOT NULL) AS verknuepft, " +
				"(SELECT COUNT(*) FROM trophy_progress) AS listen, (SELECT COUNT(*) FROM release) AS releases, " +
				"(SELECT COUNT(*) FROM release WHERE physical_release_status = 'unbekannt') AS unbekannt, " +
				"(SELECT COUNT(*) FROM release WHERE markt_geprueft_am IS NULL) AS nieGeprueft, " +
				`(SELECT COUNT(*) FROM release r ${FAELLIG_IN_AUSWAHL}) AS faellig`,
		).first();
		await env.DB.prepare("UPDATE release SET markt_geprueft_am = NULL").run();
		expect(z).toEqual({ spiele: SPIELE, verknuepft: SPIELE - 1, listen: LISTEN, releases: RELEASES, unbekannt: UNBEKANNT, nieGeprueft: OHNE_LISTE, faellig: 0 });
		expect([RELEASES, OHNE_LISTE]).toEqual([490, 59]);
	});
});

describe("Grenzen der Sammlungsabfrage", () => {
	/**
	 * Die Release-Abfrage bindet eine Id je Spiel der Seite; D1 erlaubt 100
	 * gebundene Werte je Statement. Ein groesseres `limit` wird deshalb
	 * gekappt, statt mit D1_ERROR zu antworten (Produktion am 18.09.2026:
	 * limit=150 ergab 500).
	 */
	it("kappt limit auf 100 statt mit einem D1-Fehler zu antworten", async () => {
		for (const limit of [100, 150, 200, 1000]) {
			const antwort = await SELF.fetch(`${B}/api/games?limit=${limit}`);
			expect(antwort.status, `limit=${limit}`).toBe(200);
			const daten = (await antwort.json()) as { spiele: unknown[]; limit: number };
			expect(daten.spiele.length, `limit=${limit}`).toBeLessThanOrEqual(100);
		}
	});
});

describe("Live-Aufloesung beim Scannen (Stufe 17c/17d)", () => {
	/**
	 * Die Route zerlegt die Sammlung einmal (nicht je Angebot) und holt die
	 * Releases nur fuer die Treffer. Gemessen wird beides einzeln.
	 */
	it(`liest die Sammlung einmal, nicht ${SPIELE} Unterabfragen`, async () => {
		const sammlung = await zeilenGelesen("SELECT id AS spielId, title AS titel FROM game");
		// Der Sperrlisten-Lookup des Schritts (Stufe 20h): EINMAL je Portion
		// ueber den Primaerschluessel, nicht je Release. Er laeuft 24-mal je
		// Nacht mit, also auch im LEERLAUF - deshalb steht er hier und nicht
		// nur im Schreibpfad.
		const sperrliste = await zeilenGelesen(
			`SELECT release_id, ebay_item_id FROM market_offer_verworfen WHERE release_id IN (${Array.from({ length: 20 }, () => "?").join(",")})`,
			...Array.from({ length: 20 }, (_, i) => releaseVon(i + 1)),
		);
		// Die Tafel am Preis holt die Titel erst beim Aufklappen - ein
		// Index-Lookup auf eine kleine Tabelle.
		const tafel = await zeilenGelesen(
			"SELECT ebay_item_id AS itemId, titel, preis_cents AS preisCents, verworfen_am AS verworfenAm " +
				"FROM market_offer_verworfen WHERE release_id = ? ORDER BY verworfen_am DESC, ebay_item_id",
			releaseVon(1),
		);
		// Die Pruefung der Route vor dem Verwerfen: Liegt dieses Angebot
		// ueberhaupt noch vor (sonst 409)? Ueber idx_market_offer_kanal.
		const kennungspruefung = await zeilenGelesen(
			"SELECT title_raw AS titel, price_cents AS preisCents FROM market_offer " +
				"WHERE release_id = ? AND ebay_item_id = ? AND source = 'ebay' AND in_stock = 1 ORDER BY kanal LIMIT 1",
			releaseVon(1),
			`12${1_000_001}`,
		);
		// Und das Ziel des Einzelabrufs - eine Zeile ueber den Primaerschluessel.
		const eines = await zeilenGelesen(
			"SELECT r.id AS releaseId, r.game_id AS gameId, g.title AS titel, r.platform AS plattform, " +
				"r.physical_release_status AS discFassung FROM release r JOIN game g ON g.id = r.game_id WHERE r.id = ?",
			releaseVon(1),
		);
		const jeTreffer = await zeilenGelesen(
			"SELECT r.id, r.platform, g.cover_url, (SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare " +
				"FROM release r JOIN game g ON g.id = r.game_id WHERE r.game_id = ? ORDER BY r.id",
			1,
		);
		console.info({ sammlung, jeTreffer });

		expect(sammlung).toBeLessThan(600);
		expect(jeTreffer).toBeLessThan(50);
	});
});

describe(`Zeilenlese-Kosten bei ${LISTEN} Listen`, () => {
	it("Sammlung, eine Seite nach Titel", async () => {
		const antwort = await SELF.fetch(`${B}/api/games?limit=50`);
		expect(antwort.status).toBe(200);
	});

	/**
	 * Kritikerwertung und Erscheinungsdatum (Stufe 20e-b) stehen in `game`
	 * selbst und brauchen keinen Unterselect wie "zuletzt gespielt" - sie
	 * duerfen deshalb nicht teurer sein. Gefuellt wie in der Produktion, wo
	 * die meisten Spiele beides tragen; ohne Werte waere die Sortierung trivial.
	 */
	it("misst die Sortierungen der Sammlung als Route (Stufe 20e-b)", async () => {
		await env.DB.prepare(
			"UPDATE game SET critic_score = CASE WHEN id % 10 = 0 THEN NULL ELSE 60 + id % 35 END, " +
				"user_score = CASE WHEN id % 25 = 0 THEN NULL ELSE 55 + id % 40 END, " +
				"release_date = CASE WHEN id % 12 = 0 THEN NULL ELSE printf('%04d-%02d-15', 2006 + id % 19, 1 + id % 12) END",
		).run();
		const gelesen: Record<string, number> = {};
		for (const sort of ["titel", "zuletzt", "spielzeit", "wertung", "kritik", "release"]) {
			gelesen[sort] = await routeGelesen(`/api/games?limit=50&sort=${sort}`);
		}
		gelesen["release auf"] = await routeGelesen("/api/games?limit=50&sort=release&richtung=auf");
		await env.DB.prepare("UPDATE game SET critic_score = NULL, user_score = NULL, release_date = NULL").run();
		console.info({ sammlungSortierung: gelesen });

		expect(gelesen.wertung).toBeLessThanOrEqual(gelesen.zuletzt!);
		expect(gelesen.kritik).toBeLessThanOrEqual(gelesen.zuletzt!);
		expect(gelesen.release).toBeLessThanOrEqual(gelesen.zuletzt!);
		// Bis f1p 5 000 (gemessen 4 928): Seitdem fragt die Sammlung bei einem
		// Release ohne Liste, Besitz und Wunsch auch Eintrag, Spielzeit und
		// Bewertung (leerer Release, Abschnitt 3) - hier 59 solche, in der
		// Produktion am 07.12.2026 zwei. Gemessen 5 037.
		expect(gelesen.wertung).toBeLessThan(5_300);
	});

	/**
	 * Endlos-Scrollen (Stufe 22): Die Sammlung laedt Block fuer Block nach,
	 * `OFFSET` liest die uebersprungenen Zeilen mit. Gemessen wird ein ganzer
	 * Durchlauf - alle Bloecke bis zum Ende - nach Titel und nach Wertung,
	 * jeweils als Route. Dasselbe kostet das stille Neuholen des geladenen
	 * Bereichs nach der Rueckkehr aus dem Spieldetail.
	 */
	it("misst einen ganzen Durchlauf der Sammlung in Bloecken zu 50 (Stufe 22)", async () => {
		await env.DB.prepare(
			"UPDATE game SET user_score = CASE WHEN id % 25 = 0 THEN NULL ELSE 55 + id % 40 END",
		).run();
		const gesamt = (await env.DB.prepare("SELECT COUNT(*) AS n FROM game").first<{ n: number }>())!.n;
		const durchlauf: Record<string, { bloecke: number; gelesen: number; ersterBlock: number; letzterBlock: number }> = {};
		for (const sort of ["titel", "wertung"]) {
			const je: number[] = [];
			for (let offset = 0; offset < gesamt; offset += 50) {
				je.push(await routeGelesen(`/api/games?limit=50&offset=${offset}&sort=${sort}`));
			}
			durchlauf[sort] = {
				bloecke: je.length,
				gelesen: je.reduce((a, b) => a + b, 0),
				ersterBlock: je[0],
				letzterBlock: je.at(-1)!,
			};
		}
		await env.DB.prepare("UPDATE game SET user_score = NULL").run();
		console.info({ gesamt, durchlauf });
		// Gemessen am 24.10.2026: 24 315 nach Titel, 54 908 nach Wertung - der
		// Grundpreis jedes Blocks (Zaehlung, Sortierung ueber den Bestand),
		// nicht das OFFSET. Bei 5 Mio. am Tag rund 1 % je ganzem Durchlauf.
		// Mit 479 statt 430 Spielen (18s) zehn Bloecke: 28 563 und 66 171.
		expect(durchlauf.titel.gelesen).toBeLessThan(30_000);
		expect(durchlauf.wertung.gelesen).toBeLessThan(72_000);
	});

	/**
	 * Der Chip-Filter der Sammlung erlaubt seit Stufe 19 mehrere Plattformen.
	 * Aus `r.platform = ?` wird `r.platform IN (?,?,?,?)` - hoechstens vier
	 * Werte, derselbe Plan, kein zusaetzlicher Scan. Gemessen, weil ein `IN`
	 * ueber eine indizierte Spalte in SQLite leicht auf einen Tabellenscan
	 * umkippt, wenn die Liste waechst.
	 */
	it("misst den Plattformfilter mit mehreren Werten (Stufe 19)", async () => {
		const einer = await zeilenGelesen(
			"SELECT COUNT(*) AS n FROM game g WHERE EXISTS (SELECT 1 FROM release r WHERE r.game_id = g.id AND (r.platform = ?))",
			"PS4",
		);
		const vier = await zeilenGelesen(
			"SELECT COUNT(*) AS n FROM game g WHERE EXISTS (SELECT 1 FROM release r WHERE r.game_id = g.id " +
				"AND (r.platform IN ('PS3','PS4','PS5','PSVITA')))",
		);
		console.info({ einePlattform: einer, vierPlattformen: vier });

		// Vier Werte duerfen nicht teurer sein als ein Vielfaches der Treffer:
		// Der Filter laeuft ueber idx_release_game, nicht ueber die Tabelle.
		expect(vier).toBeLessThan(einer * 4 + 500);
		expect(await SELF.fetch(`${B}/api/games?platform=PS4,PS5&limit=50`)).toHaveProperty("status", 200);
	});

	it("misst die Sortierung nach Spielzeit (Stufe 18c)", async () => {
		// Spielzeit fuer jedes zweite Release, wie bei einem Bestand mit PS3
		// und Vita ohne Spielzeit.
		const einfuegen = env.DB.prepare(
			"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) " +
				"VALUES (?, ?, 'PS4', ?, ?, datetime('now'))",
		);
		const anweisungen: D1PreparedStatement[] = [];
		for (let i = 1; i <= LISTEN; i += 2) anweisungen.push(einfuegen.bind(`CUSA${i}`, `Spiel ${i}`, i * 60, releaseVon(i)));
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));

		const spielzeit =
			"(SELECT SUM(p2.play_duration_s) FROM psn_played_title p2 JOIN release r4 ON r4.id = p2.release_id WHERE r4.game_id = g.id)";
		const gelesen = await zeilenGelesen(
			`SELECT g.id, g.title, ${spielzeit} AS spielzeit_s FROM game g
			 ORDER BY ${spielzeit} IS NULL, ${spielzeit} DESC, g.sort_title LIMIT 20 OFFSET 0`,
		);
		// Die umgekehrte Richtung (Stufe 20e): Nur DESC wird zu ASC, das
		// `IS NULL` bleibt vorn. Gemessen, weil ein geaenderter ORDER BY den
		// Abfrageplan kippen kann - genau das war am 13.09.2026 der Fall, als
		// "zuletzt gespielt" 741 000 Zeilen las.
		const umgekehrt = await zeilenGelesen(
			`SELECT g.id, g.title, ${spielzeit} AS spielzeit_s FROM game g
			 ORDER BY ${spielzeit} IS NULL, ${spielzeit} ASC, g.sort_title LIMIT 20 OFFSET 0`,
		);
		const titelAb = await zeilenGelesen(
			"SELECT g.id, g.title FROM game g ORDER BY g.sort_title DESC LIMIT 20 OFFSET 0",
		);
		console.info({ sortierungSpielzeit: gelesen, umgekehrt, titelAb });

		// Zwei Index-Lookups je Ergebniszeile (idx_played_release), keine
		// Tabellenscans - dieselbe Groessenordnung wie "zuletzt gespielt".
		expect(gelesen).toBeLessThan(6_000);
		expect(umgekehrt).toBeLessThan(6_000);
		// Absteigend nach Titel laeuft rueckwaerts ueber denselben Index.
		expect(titelAb).toBeLessThan(500);

		await env.DB.prepare("DELETE FROM psn_played_title").run();
	});

	it("misst den Titelabgleich der Sync-Schritte (Nachbesserung zu 18c)", async () => {
		// Diese eine Abfrage sucht das Release zu einem PSN-Titel
		// (GamesRepository.releasesNachSchluessel). Sie ist fuer sich winzig und
		// deshalb hier lange gar nicht gemessen worden - sie laeuft aber in einer
		// Schleife: 303-mal je Nacht im Spielzeit-Schritt und 730-mal je
		// woechentlichem Kaufliste-Durchlauf (7.7). Ohne Index war sie ein
		// Tabellenscan ueber game, gemessen 480 Zeilen je Aufruf gegen die
		// Produktion - also rund 145 000 Zeilen je Nacht und 350 000 je
		// Kaufliste. Migration 0025 legt idx_game_sort_title an.
		//
		// Seit Stufe 18k fragt der Spielzeit-Schritt alle Titel einer Seite in
		// `IN`-Listen (`releasesNachSchluesseln`, gemessen im naechsten Test);
		// die Kaufliste seit 18k-b ebenso; die Zuordnung fragt weiter einzeln.
		//
		// Die Lehre steckt in der Zeile darunter: Dieser Test hat bis zum
		// 28.09.2026 nur Leseansichten gemessen. Ein Schreibschritt, der je
		// Eintrag eine Abfrage macht, gehoert genauso hierher.
		const treffer = await zeilenGelesen(
			"SELECT r.id, r.platform FROM release r JOIN game g ON g.id = r.game_id WHERE g.sort_title = ?",
			"spiel 0215",
		);
		const danebenObwohlVorhanden = await zeilenGelesen(
			"SELECT r.id, r.platform FROM release r JOIN game g ON g.id = r.game_id WHERE g.sort_title = ?",
			"gibt es nicht",
		);
		console.info({ titelabgleich: treffer, titelabgleichOhneTreffer: danebenObwohlVorhanden });

		// Ein Index-Lookup plus die Releases des Treffers. Der Schwellwert ist
		// bewusst klein: Bei 430 Spielen waere ein Scan sofort dreistellig, und
		// genau das soll hier nie wieder unbemerkt passieren.
		expect(treffer).toBeLessThan(10);
		expect(danebenObwohlVorhanden).toBeLessThan(10);
	});

	it("misst die Sammlungstreffer eines Wunschlisten-Abgleichschritts in einer Abfrage (Nachtrag f1f)", async () => {
		// Bis f1f fragte der Abgleich je Zeile einzeln (spieleNachSchluessel);
		// jetzt alle Zeilen des Schritts in einem IN - fuenf Treffer, drei daneben.
		const schluessel = ["spiel 0011", "spiel 0215", "spiel 0302", "spiel 0399", "spiel 0420", "gibt es nicht", "auch nicht", "nirgends"];
		expect(schluessel).toHaveLength(ZEILEN_JE_AUFRUF);
		const gelesen = await zeilenGelesen(spieleNachSchluesselnSql(schluessel.length), ...schluessel);
		console.info({ sammlungstrefferJeSchritt: gelesen, schluessel: schluessel.length });
		// Je Schluessel ein Index-Lookup, je Treffer seine Releases ueber idx_release_game.
		expect(gelesen).toBeLessThan(schluessel.length * 5);
	});

	it("misst eine ganze Spielzeit-Seite als Schritt (Stufe 18k)", async () => {
		// Gemessen wird der Schritt, nicht die Abfrage: eine volle Seite von
		// Sony (GESPIELTE_JE_SEITE, seit 18o-b 100), die Haelfte mit passender
		// Plattform. Bis 18k
		// fragte der Schritt je Titel einzeln und schrieb je zwoelf Titel einen
		// Batch - 217 D1-Aufrufe je Seite (16.2).
		await env.DB.prepare("DELETE FROM psn_played_title").run();
		const titel = Array.from({ length: GESPIELTE_JE_SEITE }, (_, k) => {
			const i = k + 1;
			const passt = i % 4 === 1 || i % 4 === 2;
			return {
				titleId: `CUSA${String(i).padStart(5, "0")}_00`,
				name: `Spiel ${String(i).padStart(4, "0")}`,
				category: i % 4 === 2 ? "ps5_native_game" : "ps4_game",
				playDuration: passt ? "PT3H" : "PT1H",
				playCount: 1,
			};
		});
		const psn = erstellePsnClient(
			fakeFetch([[/gamelist\/v2/, () => jsonAntwort({ totalItemCount: titel.length, titles: titel })]]).fetch,
		);
		const schritt = async () => {
			const zaehler = zaehlendeDb(env.DB);
			const e = await spielzeitSchritt(
				createRepositories(zaehler.db, env.NPSSO_KEY),
				psn,
				new Geheimnis("access-token-test"),
				0,
			);
			return { e, aufrufe: zaehler.aufrufe(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		};

		// Erste Nacht: alles neu. Zweite: dieselben Titel, nur Updates - der
		// Normalfall jeder weiteren Nacht.
		const neu = await schritt();
		const wieder = await schritt();
		console.info({ spielzeitSeite: { neu: { ...neu, e: undefined }, wieder: { ...wieder, e: undefined } } });

		// Seit 18o-b 100 Titel je Seite; die Haelfte passt.
		const S = GESPIELTE_JE_SEITE;
		expect(neu.e).toMatchObject({ status: "erfolg", geholt: S, geschrieben: S, zugeordnet: S / 2 });
		expect(wieder.e).toMatchObject({ status: "erfolg", geschrieben: S, zugeordnet: S / 2 });
		// Ein Lese- und ein Schreib-Batch, gleich wie viele Titel.
		expect(neu.aufrufe).toBe(2);
		expect(wieder.aufrufe).toBe(2);
		// Je Titel ein Index-Lookup plus seine Releases - kein Scan ueber game.
		expect(neu.gelesen).toBeLessThan(1_500);
		expect(wieder.gelesen).toBeLessThan(1_500);

		await env.DB.prepare("DELETE FROM psn_played_title").run();
	});

	it("misst die lokale Spielzeit-Zuordnung als Schritt (Nachtrag 18o-b)", async () => {
		// Wie in der Produktion am 04.12.2026: 304 gespielte Titel, 64 davon
		// ohne Release. Hier passen 16 der 64 zu genau einem Release (PS4,
		// `i % 4 === 1`), die uebrigen 48 kennt die Sammlung nicht. Gemessen
		// durch `cronSchritt` mit dem Lage-Batch der Wartung - der ganze Aufruf.
		await env.DB.prepare("DELETE FROM psn_played_title").run();
		const gespielt = env.DB.prepare(
			"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) VALUES (?, ?, ?, 3600, ?, datetime('now'))",
		);
		const zeilen: D1PreparedStatement[] = [];
		for (let k = 1; k <= 240; k++) {
			// Zugeordnete: an ein beliebiges Release der Sammlung, Plattform egal.
			zeilen.push(gespielt.bind(`CUSA${String(k).padStart(5, "0")}_00`, `Spiel ${String(k).padStart(4, "0")}`, "PS4", releaseVon(k)));
		}
		for (let k = 1; k <= 64; k++) {
			const treffer = k <= 16;
			const spiel = 4 * k + 1; // i % 4 === 1: PS4
			zeilen.push(
				gespielt.bind(
					`PPSA${String(k).padStart(5, "0")}_00`,
					treffer ? `Spiel ${String(spiel).padStart(4, "0")}` : `Unbekanntes Spiel ${k}`,
					"PS4",
					null,
				),
			);
		}
		for (let i = 0; i < zeilen.length; i += 100) await env.DB.batch(zeilen.slice(i, i + 100));
		await env.DB.batch([
			env.DB.prepare("INSERT OR REPLACE INTO app_setting (key, value) VALUES ('trophaeen_jahre', ?), (?, ?)").bind(
				JSON.stringify({ standAm: HEUTE_UTC, jahre: [] }),
				SCHLUESSEL_SPIELZEIT_ZUORDNUNG,
				JSON.stringify({ release: RELEASE_BASIS, fertigAm: "2026-12-01" }),
			),
		]);

		const zaehler = zaehlendeDb(env.DB);
		const e = await cronSchritt(createRepositories(zaehler.db, env.NPSSO_KEY), erstellePsnClient(fakeFetch([]).fetch), fakeIgdb([[]], { zugang: null }).client, {
			heute: HEUTE_UTC,
			bereich: "wartung",
		});
		const schritt = { aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		const ereignisse = (await env.DB.prepare("SELECT COUNT(*) AS n FROM game_event WHERE detail = 'spielzeit'").first<{ n: number }>())!.n;
		await env.DB.batch([
			env.DB.prepare("DELETE FROM game_event WHERE detail = 'spielzeit'"),
			env.DB.prepare("DELETE FROM psn_played_title"),
			env.DB.prepare("DELETE FROM app_setting WHERE key IN ('trophaeen_jahre', ?)").bind(SCHLUESSEL_SPIELZEIT_ZUORDNUNG),
		]);
		console.info({ spielzeitZuordnung: { ...schritt, zuordnung: e.zuordnung, ereignisse } });

		expect(e).toMatchObject({ getan: "spielzeit_zuordnen", zuordnung: { status: "erfolg", geprueft: 64, zugeordnet: 16 } });
		expect(ereignisse).toBe(16);
		// Lage-Batch, Titel lesen, Kandidaten, Schreib-Batch.
		expect(schritt.aufrufe).toBe(4);
		// Ueber idx_played_release nur die 64, nicht die 304; je Schluessel ein
		// Index-Lookup; im Schreib-Batch je Treffer ein Lookup ueber den
		// Primaerschluessel. Dazu der Lage-Batch der Wartung (77 im Leerlauf).
		// Gemessen am 04.12.2026: 406. Ohne das `+` vor `release_id IS NULL`
		// (src/db/besitz.ts) waeren es 1 463.
		expect(schritt.gelesen).toBeLessThan(500);
		expect(schritt.anweisungen).toBeLessThan(50);
	});

	it("misst die naechtliche Spitze als Schritt (Stufe 18o)", async () => {
		const titel = Array.from({ length: SPITZE_JE_SEITE }, (_, k) => ({
			titleId: `CUSA${String(k + 1).padStart(5, "0")}_00`,
			name: `Spiel ${String(k + 1).padStart(4, "0")}`,
			category: "ps4_game",
			playDuration: "PT3H",
			playCount: 1,
			lastPlayedDateTime: new Date(Date.parse("2026-11-03T22:00:00Z") - k * 86_400_000).toISOString(),
		}));
		const psn = erstellePsnClient(
			fakeFetch([[/gamelist\/v2/, () => jsonAntwort({ totalItemCount: 379, titles: titel })]]).fetch,
		);
		const zaehler = zaehlendeDb(env.DB);
		const repos = createRepositories(zaehler.db, env.NPSSO_KEY);
		const e = await spielzeitSchritt(repos, psn, new Geheimnis("access-token-test"), 0, {
			spitzeBis: "2026-11-02T00:00:00Z",
			abschluss: () => [repos.sync.fortschrittAnweisung("psn_spielzeit_stand", "2026-11-04:-1"), repos.credentials.fehlerStatusLoeschenAnweisung()],
		});
		await env.DB.prepare("DELETE FROM app_setting WHERE key = 'psn_spielzeit_stand'").run();
		console.info({ spielzeitSpitze: { aufrufe: zaehler.aufrufe(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() } });

		expect(e).toMatchObject({ status: "erfolg", geholt: SPITZE_JE_SEITE, geschrieben: SPITZE_JE_SEITE, weiter: false });
		// Ein Lese- und ein Schreib-Batch, der Stand steckt im zweiten.
		expect(zaehler.aufrufe()).toBe(2);
		expect(zaehler.gelesen()).toBeLessThan(200);
		expect(zaehler.geschrieben()).toBeLessThan(120);
	});

	it("misst eine ganze Kaufliste-Seite als Schritt (Stufe 18k-b)", async () => {
		// Wie die Spielzeit-Seite: 50 Kaeufe wie eine volle Seite von Sony, die
		// Haelfte mit passender Plattform, jeder dritte im Abo. Bis 18k-b fragte
		// der Schritt je Eintrag einzeln - zwei bis drei D1-Aufrufe, bis zu 150
		// Abfragen je Aufruf gegen die dokumentierten 50 (16.2).
		await env.DB.prepare("DELETE FROM digital_entitlement").run();
		const kaeufe = Array.from({ length: KAEUFE_JE_SEITE }, (_, k) => {
			const i = k + 1;
			const plattform = i % 4 === 1 ? "PS4" : i % 4 === 2 ? "PS5" : "PS4";
			return {
				titleId: `CUSA${String(i).padStart(5, "0")}_00`,
				name: `Spiel ${String(i).padStart(4, "0")}`,
				platform: plattform,
				subscriptionService: i % 3 === 0 ? "PS_PLUS" : "NONE",
				// Seit Stufe 18t: Kaeufe ohne passendes Release werden gemerkt -
				// hier die 16 mit falscher Plattform, jeder zweite mit conceptId.
				entitlementId: `EP0000-CUSA${String(i).padStart(5, "0")}_00-ERFUNDEN`,
				productId: `EP0000-CUSA${String(i).padStart(5, "0")}_00-ERFUNDEN`,
				...(i % 2 === 0 ? { conceptId: 100_000 + i } : {}),
			};
		});
		const psn = erstellePsnClient(
			fakeFetch([
				[
					/graphql/,
					() =>
						jsonAntwort({
							data: { purchasedTitlesRetrieve: { games: kaeufe, pageInfo: { totalCount: kaeufe.length } } },
						}),
				],
			]).fetch,
		);
		const schritt = async () => {
			const zaehler = zaehlendeDb(env.DB);
			// Mit Laufbeginn: Die eine Seite ist die letzte, ihr Batch raeumt also
			// auch Ungesehenes auf (Stufe 18t) - gemessen wird der volle Batch.
			const e = await besitzSchritt(createRepositories(zaehler.db, env.NPSSO_KEY), psn, new Geheimnis("access-token-test"), 0, [], {
				begonnen: "2026-01-01 00:00:00",
			});
			return {
				e,
				aufrufe: zaehler.aufrufe(),
				anweisungen: zaehler.anweisungen(),
				gelesen: zaehler.gelesen(),
				geschrieben: zaehler.geschrieben(),
			};
		};

		// Erste Woche: alles neu. Zweite: dieselben Kaeufe, nichts mehr anzulegen.
		const neu = await schritt();
		const wieder = await schritt();
		console.info({ kauflisteSeite: { neu: { ...neu, e: undefined }, wieder: { ...wieder, e: undefined } } });

		expect(neu.e).toMatchObject({ status: "erfolg", geholt: 50, kauf: 18, plus: 8, gemerkt: 16, mitKonzept: 8, weiter: false });
		expect(wieder.e).toMatchObject({ status: "erfolg", kauf: 0, plus: 0, gemerkt: 16 });
		// Ein Lese- und ein Schreib-Batch; das Aufraeumen am Ende des
		// Durchlaufs ist ein dritter (weiter=false, eine Seite). Bis f1p kam in
		// der ersten Woche die Frage "nur digital?" als vierter dazu (gemessen
		// 07.12.2026: 4 -> 3 Aufrufe, 12 -> 15 Anweisungen, gelesen neu
		// 650 -> 670, wieder 520 -> 576).
		expect(neu.aufrufe).toBeLessThanOrEqual(3);
		expect(wieder.aufrufe).toBeLessThanOrEqual(3);
		// Weit unter den 50 Abfragen je Aufruf, gleich wie viele Eintraege. Seit
		// 18t haengen die offenen Kaeufe im Schreib-Batch der Seite: zwei
		// Upserts (zwoelf je Anweisung), ein DELETE der Treffer, das Aufraeumen
		// - vier Anweisungen mehr, kein Aufruf mehr (gemessen 27.11.2026: 8 -> 12).
		expect(neu.anweisungen).toBeLessThanOrEqual(16);
		expect(wieder.anweisungen).toBeLessThanOrEqual(16);
		expect(neu.gelesen).toBeLessThan(1_500);
		expect(wieder.gelesen).toBeLessThan(1_500);

		// Nachtrag f1p: Dieselbe Seite, alles neu, aber jedes getroffene
		// Release auf `nein` mit offenem Wunsch - der teuerste Fall: Jeder
		// Kauf und jedes (gespielte) PS Plus erledigt seinen Wunsch, im
		// Schreib-Batch der Seite. Kein Aufruf mehr als ohne.
		const getroffen = (await env.DB.prepare("SELECT release_id FROM digital_entitlement").all<{ release_id: number }>()).results.map((z) => z.release_id);
		await env.DB.batch([
			env.DB.prepare("DELETE FROM digital_entitlement"),
			env.DB.prepare(`UPDATE release SET physical_release_status = 'nein', physical_source = 'manuell' WHERE id IN (${getroffen.join(",")})`),
			...getroffen.map((r) => env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status, origin) VALUES ('wunsch', ?, 'offen', 'manuell')").bind(r)),
		]);
		const erfuellt = await schritt();
		console.info({ kauflisteSeiteErfuellt: { ...erfuellt, e: undefined } });
		expect(erfuellt.e).toMatchObject({ status: "erfolg", kauf: 18, plus: 8, erledigt: 26 });
		expect(erfuellt.aufrufe).toBeLessThanOrEqual(3);
		expect(erfuellt.anweisungen).toBeLessThanOrEqual(16);
		expect(erfuellt.gelesen).toBeLessThan(1_500);
		await env.DB.batch([env.DB.prepare("DELETE FROM plan_entry"), ...grundzustand()]);

		// Die Route der Liste (Glocke und Einstellungen) mit den 16 gemerkten
		// Kaeufen: Die Tabelle ist klein und wird ganz gelesen. Seit 18t-b
		// kommt "Spiel schon da" dazu - ein zweiter Aufruf, der die frisch
		// berechneten Schluessel ueber idx_game_sort_title nachschlaegt. Hier
		// trifft JEDER der 16 Schluessel ein Spiel (der teuerste Fall): rund
		// sieben Zeilen je Kauf (gemessen 29.11.2026: 114, vor 18t-b unter 40).
		const kaeufeOffen = await routeGemessen("/api/psn/kaeufe-offen");
		console.info({ kaeufeOffen });
		expect(kaeufeOffen.aufrufe).toBe(2);
		expect(kaeufeOffen.gelesen).toBeLessThan(8 * 16);

		// Stufe 18t-b: Ausblenden, Liste mit Ausgeblendeten, Zurueckholen,
		// Uebernehmen, Kandidaten und das Rueckgaengig - als Route gemessen.
		const offen = await env.DB.prepare("SELECT entitlement_id, platform FROM psn_purchase_open ORDER BY entitlement_id").all<{ entitlement_id: string; platform: string }>();
		expect(offen.results).toHaveLength(16);
		const acht = { kaeufe: offen.results.slice(0, 8).map((z) => ({ entitlementId: z.entitlement_id, plattform: z.platform })) };
		const ausblenden = await routeGemessen("/api/psn/kaeufe/ausblenden", { method: "POST", body: acht });
		const mitAusgeblendeten = await routeGemessen("/api/psn/kaeufe-offen");
		const einblenden = await routeGemessen("/api/psn/kaeufe/einblenden", { method: "POST", body: acht });
		console.info({ ausblenden, mitAusgeblendeten, einblenden });
		// Ein Batch je Weg, ein Protokoll-INSERT und ein Schreiber je Stueck.
		expect([ausblenden.aufrufe, ausblenden.anweisungen]).toEqual([1, 2]);
		expect([einblenden.aufrufe, einblenden.anweisungen]).toEqual([1, 2]);
		expect(ausblenden.gelesen).toBeLessThan(60);
		expect(einblenden.gelesen).toBeLessThan(60);
		// Je Kauf sechs Zeilen: die Sperrzeile mit ihrem Primaerschluessel und
		// das Ereignis mit seinen drei Indizes (gemessen 29.11.2026: 48).
		expect(ausblenden.geschrieben).toBeLessThanOrEqual(8 * 6);
		expect(mitAusgeblendeten.gelesen).toBeLessThan(8 * 16 + 20);

		// Spiel 4 (PS3) bekommt sein PS4-Release aus dem gemerkten Kauf.
		const kauf4 = "EP0000-CUSA00004_00-ERFUNDEN";
		const uebernehmen = await routeGemessen("/api/psn/kaeufe/uebernehmen", {
			method: "POST",
			body: { entitlementId: kauf4, plattform: "PS4", ziel: { art: "ergaenzen", gameId: 4 } },
		});
		expect(uebernehmen.status).toBe(201);
		const neuesRelease = (await env.DB.prepare("SELECT release_id FROM psn_purchase_open WHERE entitlement_id = ?").bind(kauf4).first<{ release_id: number }>())!.release_id;
		const zurueck = await routeGemessen(`/api/releases/${neuesRelease}`, { method: "DELETE" });
		expect(await env.DB.prepare("SELECT release_id FROM psn_purchase_open WHERE entitlement_id = ?").bind(kauf4).first("release_id")).toBeNull();
		const kandidaten = await routeGemessen(`/api/psn/kaeufe/kandidaten?entitlementId=${kauf4}&plattform=PS4`, {
			igdb: fakeIgdb([[spielRoh({ id: 5004, name: "Spiel 0004", platforms: [48] })]]).client,
		});
		expect(kandidaten.status).toBe(200);
		console.info({ uebernehmen, zurueck, kandidaten });
		// Lage-Batch, Schreib-Batch - ohne wartende Liste keine Vorbelegung.
		// Der Schreib-Batch: Release, Ereignis, Berechtigung mit Ereignis,
		// Marke. Die Absichten am Spiel fragt es seit f1p nicht mehr: Ein neues
		// Release steht auf `unbekannt`, ein Kauf erfuellt dort nichts.
		expect(uebernehmen.aufrufe).toBeLessThanOrEqual(2);
		expect(uebernehmen.anweisungen).toBeLessThanOrEqual(12);
		// Die wartenden Listen kommen ueber den Teilindex, die naechsten Ids
		// ueber die Primaerschluessel - kein Scan ueber 490 Releases.
		expect(uebernehmen.gelesen).toBeLessThan(100);
		expect(kandidaten.aufrufe).toBeLessThanOrEqual(3);
		expect(kandidaten.gelesen).toBeLessThan(40);

		// Nachtrag 18t-c: "Release schon da". Die Kandidaten treffen zwei Spiele
		// der Sammlung, eines mit PS4-Release - derselbe eine Lookup wie
		// vorher, jetzt mit den Releases der Plattform und ihrer Berechtigung.
		// Dann das Vermerken an diesem Release und sein Zuruecknehmen.
		const ps4 = (await env.DB.prepare(
			"SELECT r.id, g.igdb_id FROM release r JOIN game g ON g.id = r.game_id WHERE r.platform = 'PS4' AND g.igdb_id IS NOT NULL " +
				// Ohne Berechtigung, wie Auto Chess: sonst misst es nur den Zweig "schon Kauf".
				"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id) ORDER BY r.id LIMIT 1",
		).first<{ id: number; igdb_id: number }>())!;
		const kandidatenDa = await routeGemessen(`/api/psn/kaeufe/kandidaten?entitlementId=${kauf4}&plattform=PS4`, {
			igdb: fakeIgdb([[spielRoh({ id: ps4.igdb_id, name: "Spiel mit PS4", platforms: [48] }), spielRoh({ id: 1004, name: "Spiel 0004", platforms: [48] })]]).client,
		});
		// Die Absichten kommen im Lese-Batch ueber eine skalare Unterabfrage
		// fuer das Spiel - mit 300 offenen Eintraegen anderer Spiele muss es
		// bei zwei Index-Lookups bleiben (kein Ausweichen auf idx_plan_offen).
		const planVorher = (await env.DB.prepare("SELECT COALESCE(MAX(id), 0) AS n FROM plan_entry").first<{ n: number }>())!.n;
		await env.DB.prepare(
			"WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300) " +
				"INSERT INTO plan_entry (id, kind, status, game_id, title_raw) SELECT ? + i, CASE WHEN i % 2 = 0 THEN 'wunsch' ELSE 'kauf' END, 'offen', NULL, 'Erfunden ' || i FROM n",
		)
			.bind(planVorher)
			.run();
		const vermerken = await routeGemessen("/api/psn/kaeufe/uebernehmen", {
			method: "POST",
			body: { entitlementId: kauf4, plattform: "PS4", ziel: { art: "vermerken", releaseId: ps4.id } },
		});
		const vermerkt = (await env.DB.prepare("SELECT id FROM digital_entitlement WHERE release_id = ? AND source = 'kauf'").bind(ps4.id).first<{ id: number }>())!;
		const zuruecknehmen = await routeGemessen("/api/psn/kaeufe/zuruecknehmen", {
			method: "POST",
			body: { entitlementId: kauf4, plattform: "PS4", berechtigungId: vermerkt.id },
		});
		console.info({ kandidatenDa, vermerken, zuruecknehmen });
		expect(vermerken.geschrieben).toBeGreaterThan(2);
		await env.DB.prepare("DELETE FROM plan_entry WHERE id > ?").bind(planVorher).run();
		expect(await env.DB.prepare("SELECT release_id FROM psn_purchase_open WHERE entitlement_id = ?").bind(kauf4).first("release_id")).toBeNull();
		expect(kandidatenDa.aufrufe).toBeLessThanOrEqual(3);
		expect(kandidatenDa.gelesen).toBeLessThan(40);
		// Ein Lese-Batch (Kauf, Release, Absichten), ein Schreib-Batch
		// (Berechtigung mit Ereignis, Marke).
		expect(vermerken.aufrufe).toBe(2);
		expect(vermerken.anweisungen).toBeLessThanOrEqual(8);
		expect(vermerken.gelesen).toBeLessThan(40);
		expect(zuruecknehmen.aufrufe).toBe(2);
		expect(zuruecknehmen.anweisungen).toBeLessThanOrEqual(5);
		expect(zuruecknehmen.gelesen).toBeLessThan(40);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM digital_entitlement"),
			env.DB.prepare("DELETE FROM psn_purchase_hidden"),
			env.DB.prepare("DELETE FROM psn_purchase_open"),
		]);
	});

	/**
	 * Nachtrag f1p: die Wege der Nutzer zu "erfuellt" (Abschnitt 5) - die
	 * Disc-Fassung auf `nein` an einem Release mit Kauf, und PS Plus von Hand
	 * an einem gespielten Release auf `nein`. Beide mit offenem Wunsch, also
	 * mit Wirkung. Die Kaufliste von Sony misst der Test davor.
	 */
	it("misst die Wege zu erfuellt: Disc-Fassung nein und Berechtigung von Hand (Nachtrag f1p)", async () => {
		const [mitKauf, mitListe] = [releaseVon(7), releaseVon(11)];
		const wunsch = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status, origin) VALUES (?, ?, 'offen', 'manuell')");
		await env.DB.batch([
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (?, 'kauf', 'psn')").bind(mitKauf),
			wunsch.bind("wunsch", mitKauf),
			wunsch.bind("kauf", mitKauf),
			env.DB.prepare("UPDATE release SET physical_release_status = 'nein', physical_source = 'manuell' WHERE id = ?").bind(mitListe),
			wunsch.bind("wunsch", mitListe),
		]);
		try {
			const nein = await routeGemessen(`/api/releases/${mitKauf}`, { method: "PATCH", body: { discFassung: "nein" } });
			const plus = await routeGemessen("/api/digital-entitlements", { method: "POST", body: { releaseId: mitListe, quelle: "plus" } });
			console.info({ erfuelltWege: { nein, plus } });
			const offen = await env.DB.prepare("SELECT COUNT(*) AS n FROM plan_entry WHERE status = 'offen'").first<{ n: number }>();
			expect(offen?.n).toBe(0);
			// Lesen, ein Batch mit Ereignis, UPDATE und den zwei Anweisungen
			// des Erledigens, Lesen.
			expect(nein.aufrufe).toBe(3);
			expect(nein.anweisungen).toBeLessThanOrEqual(6);
			expect(nein.gelesen).toBeLessThan(60);
			// Die Route von Hand: Pruefen, Anlegen, die Regel, die Eintraege.
			expect(plus.gelesen).toBeLessThan(80);
		} finally {
			await env.DB.batch([
				env.DB.prepare("DELETE FROM plan_entry"),
				env.DB.prepare("DELETE FROM digital_entitlement"),
				env.DB.prepare("DELETE FROM game_event"),
				...grundzustand(),
			]);
		}
	});

	it("misst die Kaufliste-Seite mit Cross-Gen-Kaeufen: kein D1-Aufruf mehr (Nachtrag f1o)", async () => {
		// 25 PS5-Spiele, je ein PS5-Kauf und eine PS4-Meldung desselben Namens.
		// Die Vergleichsseite traegt PS4-Produkte (CUSA, gemerkt wie bis f1o),
		// die f1o-Seite PS5-Produkte (PPSA, als Cross-Gen-Kauf erfasst). Der
		// PS5-Kauf steht auf derselben Seite - der teuerste Fall: Anlegen und
		// Vermerk in einem Batch.
		const seite = (produkt: "CUSA" | "PPSA") =>
			Array.from({ length: KAEUFE_JE_SEITE / 2 }, (_, k) => {
				const spiel = 4 * (k + 1) - 2;
				const name = `Spiel ${String(spiel).padStart(4, "0")}`;
				const nr = String(spiel).padStart(5, "0");
				return [
					{ titleId: `PPSA${nr}_00`, name, platform: "PS5", subscriptionService: "NONE", entitlementId: `EP0000-PPSA${nr}_00-ERFUNDEN5`, productId: `EP0000-PPSA${nr}_00-ERFUNDEN5` },
					{ titleId: `${produkt}${nr}_00`, name, platform: "PS4", subscriptionService: "NONE", entitlementId: `EP0000-${produkt}${nr}_00-ERFUNDEN4`, productId: `EP0000-${produkt}${nr}_00-ERFUNDEN4` },
				];
			}).flat();
		const lauf = async (produkt: "CUSA" | "PPSA") => {
			await env.DB.batch([env.DB.prepare("DELETE FROM digital_entitlement"), env.DB.prepare("DELETE FROM psn_purchase_open")]);
			const kaeufe = seite(produkt);
			const psn = erstellePsnClient(
				fakeFetch([
					[/graphql/, () => jsonAntwort({ data: { purchasedTitlesRetrieve: { games: kaeufe, pageInfo: { totalCount: kaeufe.length } } } })],
				]).fetch,
			);
			const schritt = async () => {
				const zaehler = zaehlendeDb(env.DB);
				const e = await besitzSchritt(createRepositories(zaehler.db, env.NPSSO_KEY), psn, new Geheimnis("access-token-test"), 0, [], {
					begonnen: "2026-01-01 00:00:00",
				});
				return { e, aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
			};
			return { neu: await schritt(), wieder: await schritt() };
		};

		const vorher = await lauf("CUSA");
		const nachher = await lauf("PPSA");
		const ereignisse = await env.DB.prepare("SELECT COUNT(*) AS n FROM game_event WHERE kind = 'berechtigung_geaendert'").first<{ n: number }>();
		const ohne = (m: typeof vorher.neu) => ({ ...m, e: undefined });
		console.info(JSON.stringify({ crossGen: { vorher: { neu: ohne(vorher.neu), wieder: ohne(vorher.wieder) }, nachher: { neu: ohne(nachher.neu), wieder: ohne(nachher.wieder) } } }));

		expect(vorher.neu.e).toMatchObject({ status: "erfolg", kauf: 25, gemerkt: 25, auchPlattform: 0 });
		expect(nachher.neu.e).toMatchObject({ status: "erfolg", kauf: 25, gemerkt: 0, auchPlattform: 25 });
		expect(nachher.wieder.e).toMatchObject({ status: "erfolg", kauf: 0, gemerkt: 0, auchPlattform: 25 });
		// 25 Vermerke, je ein Ereignis - der zweite Lauf schreibt keines.
		expect(ereignisse?.n).toBe(25);
		// Die Zahl der D1-Aufrufe je Seite steigt nicht: Lese-Batch, Schreib-Batch,
		// "nur digital?" (nur in der ersten Woche) und das Aufraeumen.
		expect(nachher.neu.aufrufe).toBe(vorher.neu.aufrufe);
		expect(nachher.wieder.aufrufe).toBe(vorher.wieder.aufrufe);
		expect(nachher.neu.aufrufe).toBeLessThanOrEqual(4);
		expect(nachher.wieder.aufrufe).toBeLessThanOrEqual(3);
		// Zwei Anweisungen mehr (Protokoll und UPDATE), eine weniger (kein Upsert
		// offener Kaeufe); weit unter 50.
		expect(nachher.neu.anweisungen).toBeLessThanOrEqual(vorher.neu.anweisungen + 2);
		expect(nachher.neu.anweisungen).toBeLessThanOrEqual(16);
		// Gelesen je Cross-Gen-Kauf: Protokoll und UPDATE gehen ueber
		// `json_each` und schlagen den Kauf ueber UNIQUE(release_id, source)
		// nach, das Protokoll dazu Release und Spiel (gemessen 07.12.2026:
		// +275 bei 25 neuen, +76 bei 25 schon vermerkten). Wirklich erwartet
		// sind zwei Faelle im ganzen Lauf.
		expect(nachher.neu.gelesen).toBeLessThanOrEqual(vorher.neu.gelesen + 25 * 12);
		expect(nachher.wieder.gelesen).toBeLessThanOrEqual(vorher.wieder.gelesen + 25 * 4);
		// Der zweite Lauf schreibt nichts mehr: kein Vermerk, kein Ereignis.
		expect(nachher.wieder.geschrieben).toBe(0);

		// "gilt nicht fuer PS4" und das Rueckgaengig (f1o) als Route: EIN Batch
		// - der alte Stand per Primaerschluessel, zwei Protokoll-Anweisungen,
		// das UPDATE.
		const kauf = (await env.DB.prepare("SELECT id FROM digital_entitlement WHERE auch_plattform = 'PS4' ORDER BY id LIMIT 1").first<{ id: number }>())!.id;
		const ablehnen = await routeGemessen(`/api/digital-entitlements/${kauf}/auch-plattform`, {
			method: "PUT",
			body: { auchPlattform: null, auchPlattformNein: "PS4" },
		});
		const rueckgaengig = await routeGemessen(`/api/digital-entitlements/${kauf}/auch-plattform`, {
			method: "PUT",
			body: { auchPlattform: "PS4", auchPlattformNein: null },
		});
		console.info(JSON.stringify({ vermerkAblehnen: ablehnen, vermerkRueckgaengig: rueckgaengig }));
		for (const m of [ablehnen, rueckgaengig]) {
			expect([m.aufrufe, m.anweisungen]).toEqual([1, 4]);
			expect(m.gelesen).toBeLessThan(20);
		}
		// Nach der Ablehnung findet der Lauf die Meldung wieder als offen -
		// derselbe Lookup, kein Aufruf mehr.
		await routeGemessen(`/api/digital-entitlements/${kauf}/auch-plattform`, {
			method: "PUT",
			body: { auchPlattform: null, auchPlattformNein: "PS4" },
		});
		const psnNachher = erstellePsnClient(
			fakeFetch([
				[/graphql/, () => jsonAntwort({ data: { purchasedTitlesRetrieve: { games: seite("PPSA"), pageInfo: { totalCount: KAEUFE_JE_SEITE } } } })],
			]).fetch,
		);
		const zaehler = zaehlendeDb(env.DB);
		const abgelehnt = await besitzSchritt(createRepositories(zaehler.db, env.NPSSO_KEY), psnNachher, new Geheimnis("access-token-test"), 0, [], {
			begonnen: "2026-01-01 00:00:00",
		});
		expect(abgelehnt).toMatchObject({ status: "erfolg", auchPlattform: 24, gemerkt: 1 });
		expect(zaehler.aufrufe()).toBe(nachher.wieder.aufrufe);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM digital_entitlement"),
			env.DB.prepare("DELETE FROM psn_purchase_open"),
			env.DB.prepare("DELETE FROM game_event WHERE kind = 'berechtigung_geaendert'"),
		]);
	});

	it("misst einen Auffrisch-Aufruf als Schritt (Nachtrag 18n-c)", async () => {
		// Eine volle Portion wie nachts: 50 verknuepfte Spiele, IGDB liefert 49
		// (eines wird nur gestempelt), eines wechselt angekuendigt -> erschienen.
		// Bis 18n-c schrieb der Schritt je Spiel einen eigenen Batch - 50
		// D1-Aufrufe nacheinander, ueber 100 Anweisungen je Aufruf (16.2).
		const ids = Array.from({ length: AUFFRISCHEN_JE_AUFRUF }, (_, k) => k + 1);
		await env.DB.batch([
			env.DB.prepare(`UPDATE game SET igdb_id = 5000 + id, igdb_synced_at = NULL WHERE id <= ${AUFFRISCHEN_JE_AUFRUF}`),
			env.DB.prepare("UPDATE game SET release_status = 'angekuendigt' WHERE id = 1"),
		]);
		const { client } = fakeIgdb([ids.slice(0, -1).map((i) => spielRoh({ id: 5000 + i, name: `Spiel ${i}` }))]);
		const zaehler = zaehlendeDb(env.DB);
		const e = await igdbAuffrischSchritt(createRepositories(zaehler.db, env.NPSSO_KEY), client);
		const messung = { aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		console.info({ auffrischAufruf: messung });

		expect(e).toEqual({ status: "erfolg", angefragt: 50, aktualisiert: 49, ohneAntwort: 1 });
		// Ein Lese- und ein Schreibaufruf, gleich wie viele Spiele.
		expect(messung.aufrufe).toBe(2);
		expect(messung.anweisungen).toBeLessThanOrEqual(5);
		// Je Spiel Index-Lookups, kein Scan ueber game. Vor 18s las der Test 450,
		// weil nur die 50 Spiele der Portion verknuepft waren; mit allen 478
		// verknuepft, wie in der Produktion, 1 306, seit die Auswahl ueber den
		// Teilindex aus 0036 laeuft 400.
		expect(messung.gelesen).toBeLessThan(500);

		await env.DB.batch([
			env.DB.prepare("UPDATE game SET igdb_slug = NULL, cover_url = NULL, release_date = NULL, release_status = 'unbekannt', critic_score = NULL, critic_score_count = NULL, critic_source = NULL, critic_updated_at = NULL, user_score = NULL, user_score_count = NULL"),
			...grundzustand(),
			env.DB.prepare("DELETE FROM game_event WHERE source = 'igdb' AND kind = 'erschienen'"),
		]);
	});

	it("misst die Routen der Markt-Action als Route (Stufe 20i)", async () => {
		// Die Lage holt die Action einmal je Lauf: alle faelligen Releases, die
		// Sammlung, die Sperrliste. Die Schreibroute laeuft einmal je Portion -
		// bei 431 Faelligen rund 72-mal je Nacht.
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([[]], { zugang: null }).client,
		);
		const route = async (pfad: string, koerper?: unknown) => {
			const zaehler = zaehlendeDb(env.DB);
			const antwort = await app.request(
				pfad,
				koerper === undefined
					? undefined
					: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) },
				{ ...env, DB: zaehler.db },
			);
			return { antwort: (await antwort.json()) as Record<string, unknown>, aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		};
		const lage = await route("/api/sync/markt/lage");
		const ziele = lage.antwort.ziele as Array<{ releaseId: number }>;
		const preis = (cents: number) => ({
			anbieter: "x",
			angebot: { titel: "Spiel PS4", preisCents: cents, zustand: "Gut", verkaeufer: null, url: "https://www.ebay.de/itm/1", itemId: "110000000001" },
		});
		const portion = await route("/api/sync/markt/ergebnisse", {
			ergebnisse: ziele.slice(0, MARKT_JE_POST).map((z) => ({
				releaseId: z.releaseId,
				rohangebote: 3,
				angebote: { markt: { preis: preis(1099), beleg: preis(1099) } },
			})),
		});
		console.info({ marktLage: { ...lage, antwort: undefined, ziele: ziele.length }, marktPortion: { ...portion, antwort: undefined } });

		expect(ziele.length).toBe(LISTEN);
		expect(lage.aufrufe).toBe(1);
		expect(portion.antwort).toMatchObject({ geprueft: MARKT_JE_POST });
		expect(portion.aufrufe).toBe(2);
		expect(portion.anweisungen).toBeLessThanOrEqual(50);
		expect(lage.gelesen).toBeLessThan(5_000);
		expect(portion.gelesen).toBeLessThan(500);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM price_snapshot"),
			env.DB.prepare("DELETE FROM market_offer"),
			env.DB.prepare("DELETE FROM game_event"),
			env.DB.prepare("UPDATE release SET markt_geprueft_am = NULL, markt_rohangebote = NULL"),
			...grundzustand(),
		]);
	});

	it("misst die Abfragen der Sammlung einzeln", async () => {
		const zuletzt =
			"(SELECT MAX(t2.last_played_at) FROM trophy_progress t2 JOIN release r2 ON r2.id = t2.release_id WHERE r2.game_id = g.id)";
		// Releases nur aus Wunsch bleiben aussen vor (Stufe 10) - drei Index-Lookups je Release.
		// Die Bedingung aus dem Code, keine Abschrift (bis 24d stand hier eine).
		const nurWunsch = AUSSER_SAMMLUNG_GEJOINT;
		const seite = await zeilenGelesen(
			`SELECT g.id, g.title, g.sort_title, g.cover_url,
			  (SELECT t3.icon_url FROM trophy_progress t3 JOIN release r3 ON r3.id = t3.release_id
			    WHERE r3.game_id = g.id AND t3.icon_url IS NOT NULL ORDER BY r3.platform DESC LIMIT 1) AS icon_url,
			  ${zuletzt} AS zuletzt_gespielt
			 FROM game g WHERE EXISTS (SELECT 1 FROM release r LEFT JOIN trophy_progress t ON t.release_id = r.id
			   LEFT JOIN play_status ps ON ps.release_id = r.id WHERE r.game_id = g.id AND (NOT ${nurWunsch}))
			 ORDER BY g.sort_title LIMIT 50 OFFSET 0`,
		);
		const sortiertNachZuletzt = await zeilenGelesen(
			`SELECT g.id FROM game g WHERE EXISTS (SELECT 1 FROM release r LEFT JOIN trophy_progress t ON t.release_id = r.id
			   WHERE r.game_id = g.id AND (NOT ${nurWunsch}))
			 ORDER BY ${zuletzt} IS NULL, ${zuletzt} DESC, g.sort_title LIMIT 50`,
		);
		const releasesDerSeite = await zeilenGelesen(
			`SELECT r.id, ps.status,
			  (SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare,
			  (SELECT GROUP_CONCAT(d.source) FROM digital_entitlement d WHERE d.release_id = r.id) AS digital
			 FROM release r LEFT JOIN trophy_progress t ON t.release_id = r.id
			 LEFT JOIN play_status ps ON ps.release_id = r.id
			 WHERE r.game_id IN (${Array.from({ length: 50 }, (_, i) => i + 1).join(",")}) AND NOT ${nurWunsch}`,
		);
		const pruefliste = await zeilenGelesen("SELECT release_id FROM v_review_offen LIMIT 1 OFFSET 0");
		const uebersicht = await zeilenGelesen(
			`SELECT g.id, r.id, t.np_communication_id,
			  (SELECT COUNT(*) FROM release r2 WHERE r2.game_id = g.id) AS releases_im_spiel
			 FROM game g JOIN release r ON r.game_id = g.id LEFT JOIN trophy_progress t ON t.release_id = r.id
			 ORDER BY g.sort_title, r.platform`,
		);

		console.info({ seite, sortiertNachZuletzt, releasesDerSeite, pruefliste, uebersicht });

		// Grenzen: grosszuegig gegenueber dem, was mit Indizes noetig ist,
		// aber Groessenordnungen unter dem, was ohne Indizes anfaellt.
		expect(seite).toBeLessThan(20_000);
		expect(sortiertNachZuletzt).toBeLessThan(20_000);
		expect(releasesDerSeite).toBeLessThan(5_000);
		expect(pruefliste).toBeLessThan(10_000);
		expect(uebersicht).toBeLessThan(20_000);
	});

	/**
	 * Export (Stufe 8). Er laeuft einmal die Woche, darf aber trotzdem nicht
	 * quadratisch werden: Ein Vollexport ohne Indizes waere derselbe Fehler
	 * wie die Sammlungsansicht vom 13.09.2026, nur seltener sichtbar.
	 *
	 * Anspruch: jede Tabelle genau einmal gelesen. Bei 430 Listen sind das
	 * rund 1.300 Fachzeilen; alles deutlich darueber heisst, dass irgendwo
	 * ein Scan je Zeile steckt.
	 */
	it("misst den Export", async () => {
		const sammlungCsv = await zeilenGelesen(
			`SELECT g.title, r.platform, r.physical_release_status,
			        (SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare,
			        (SELECT GROUP_CONCAT(d.source) FROM digital_entitlement d WHERE d.release_id = r.id) AS digital,
			        t.progress_pct, t.defined_platinum, t.earned_platinum, t.last_played_at,
			        ps.status, ps.rating
			 FROM release r
			 JOIN game g ON g.id = r.game_id
			 LEFT JOIN trophy_progress t ON t.release_id = r.id
			 LEFT JOIN play_status ps ON ps.release_id = r.id
			 ORDER BY g.sort_title, r.platform`,
		);
		const trophaeenCsv = await zeilenGelesen(
			`SELECT t.title_name, t.platform, g.title, t.progress_pct, t.release_id
			 FROM trophy_progress t
			 LEFT JOIN release r ON r.id = t.release_id
			 LEFT JOIN game g ON g.id = r.game_id
			 ORDER BY t.title_name`,
		);

		// Tabellenliste aus der Konstante, nicht abgeschrieben: kommt eine
		// Tabelle dazu, misst dieser Test sie automatisch mit.
		const ergebnisse = await env.DB.batch(
			EXPORT_TABELLEN.map((t) => env.DB.prepare(`SELECT * FROM ${t} ORDER BY ${EXPORT_ORDNUNG[t] ?? "rowid"}`)),
		);
		const backupJson = ergebnisse.reduce((summe, r) => summe + (r.meta.rows_read ?? 0), 0);

		console.info({ sammlungCsv, trophaeenCsv, backupJson });

		expect(sammlungCsv).toBeLessThan(10_000);
		expect(trophaeenCsv).toBeLessThan(10_000);
		expect(backupJson).toBeLessThan(10_000);
	});

	/**
	 * IGDB-Abgleich (Stufe 9). Der Abgleich laeuft in rund 55 Aufrufen ueber
	 * alle Spiele; jeder Aufruf waehlt die naechsten acht aus, und die
	 * Pruefansicht liest ihre Seite samt Kandidaten. Beides darf je Aufruf
	 * nur die Groessenordnung der game-Tabelle lesen.
	 */
	it("misst den IGDB-Abgleich und die Pruefansicht", async () => {
		// Haelfte der Spiele wartet auf die Pruefung, mit je drei Kandidaten.
		await env.DB.prepare("UPDATE game SET igdb_id = NULL, igdb_synced_at = NULL, igdb_checked_at = CASE WHEN id % 2 = 0 THEN datetime('now') END").run();
		const einfuegen = env.DB.prepare(
			"INSERT INTO igdb_candidate (game_id, igdb_id, name, position, fetched_at) VALUES (?, ?, ?, ?, datetime('now'))",
		);
		const anweisungen: D1PreparedStatement[] = [];
		for (let i = 2; i <= SPIELE; i += 2) {
			for (let k = 0; k < 3; k++) anweisungen.push(einfuegen.bind(i, i * 10 + k, `Kandidat ${i}-${k}`, k));
		}
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));

		const naechste = await zeilenGelesen(
			`SELECT g.id, g.title, g.sort_title,
			  (SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen
			 FROM game g WHERE igdb_id IS NULL AND igdb_checked_at IS NULL AND igdb_declined_at IS NULL
			 ORDER BY g.id LIMIT 8`,
		);
		const offenSeite = await zeilenGelesen(
			`SELECT g.id, g.title, g.sort_title, g.igdb_checked_at,
			  (SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen,
			  (SELECT t.icon_url FROM trophy_progress t JOIN release r2 ON r2.id = t.release_id
			    WHERE r2.game_id = g.id AND t.icon_url IS NOT NULL ORDER BY r2.platform DESC LIMIT 1) AS icon_url
			 FROM game g WHERE igdb_id IS NULL AND igdb_checked_at IS NOT NULL AND igdb_declined_at IS NULL
			 ORDER BY g.sort_title LIMIT 20 OFFSET 0`,
		);
		const kandidatenDerSeite = await zeilenGelesen(
			`SELECT game_id, igdb_id, name, position FROM igdb_candidate
			 WHERE game_id IN (${Array.from({ length: 20 }, (_, i) => (i + 1) * 2).join(",")}) ORDER BY game_id, position`,
		);
		const zaehlung = await zeilenGelesen(
			"SELECT COUNT(*) AS gesamt, SUM(igdb_id IS NOT NULL) AS verknuepft, MAX(igdb_synced_at) FROM game",
		);

		console.info({ naechste, offenSeite, kandidatenDerSeite, zaehlung });

		expect(naechste).toBeLessThan(2_000);
		expect(offenSeite).toBeLessThan(5_000);
		expect(kandidatenDerSeite).toBeLessThan(500);
		expect(zaehlung).toBeLessThan(1_000);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM igdb_candidate"),
			env.DB.prepare("UPDATE game SET igdb_checked_at = NULL"),
			...grundzustand(),
		]);
	});

	it("misst die Wunschliste und die Absichten eines Spiels (Stufe 10)", async () => {
		// 300 Wuensche wie nach dem Import (8.2): zwei Drittel am Spiel, ein
		// Drittel am Release, dazu ein paar erledigte und Freitext.
		await env.DB.prepare("DELETE FROM plan_entry").run();
		const amSpiel = env.DB.prepare("INSERT INTO plan_entry (kind, game_id, origin) VALUES ('wunsch', ?, 'import')");
		const amRelease = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('wunsch', ?, 'import')");
		const anweisungen: D1PreparedStatement[] = [];
		for (let i = 1; i <= 300; i++) anweisungen.push(i % 3 === 0 ? amRelease.bind(releaseVon(i)) : amSpiel.bind(i));
		anweisungen.push(env.DB.prepare("INSERT INTO plan_entry (kind, title_raw, origin) VALUES ('wunsch', 'Freitext', 'manuell')"));
		anweisungen.push(env.DB.prepare("UPDATE plan_entry SET status = 'erledigt' WHERE id % 10 = 0"));
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));

		// Seit Stufe 15 mit zwei weiteren Unterabfragen je Zeile (Kaufeintrag, Besitz) - dieselbe Abfrage wie im Repository.
		const auswahl = PLAN_AUSWAHL;
		const wunschliste = await zeilenGelesen(
			auswahl + "WHERE pe.kind = ? AND pe.status = ? ORDER BY pe.position IS NULL, pe.position, pe.id",
			"wunsch",
			"offen",
		);
		const fuerSpiel = await zeilenGelesen(
			auswahl +
				"WHERE pe.status = 'offen' AND (pe.game_id = ? OR pe.release_id IN (SELECT id FROM release WHERE game_id = ?)) ORDER BY pe.id",
			200,
			200,
		);
		const duplikat = await zeilenGelesen(
			"SELECT id FROM plan_entry WHERE kind = ? AND status = 'offen' AND release_id = ?",
			"wunsch",
			releaseVon(3),
		);
		const nachIgdb = await zeilenGelesen("SELECT id FROM game WHERE igdb_id = ?", 1001);

		console.info({ wunschliste, fuerSpiel, duplikat, nachIgdb });

		// Je Eintrag Index-Lookups auf release, game, plan_entry (Kaufeintrag), physical_copy und digital_entitlement.
		expect(wunschliste).toBeLessThan(2_000);
		expect(fuerSpiel).toBeLessThan(50);
		expect(duplikat).toBeLessThan(50);
		expect(nachIgdb).toBeLessThan(50);

		const antwort = await SELF.fetch(`${B}/api/plans?kind=wunsch`);
		expect(antwort.status).toBe(200);
		await env.DB.prepare("DELETE FROM plan_entry").run();
	});

	it("misst den Wunschlisten-Import und die Ansicht Ohne Zuordnung (Stufe 11)", async () => {
		// Ein Lauf in Produktionsgroesse: 320 Zeilen, je zehn Kandidaten bei den unklaren.
		await env.DB.prepare("INSERT INTO wishlist_import (id, form) VALUES (1, 'jahresliste')").run();
		const zeile = env.DB.prepare(
			"INSERT INTO wishlist_import_line (id, import_id, position, title, originals, checked_at, match_kind, game_id, igdb_id, decision) VALUES (?, 1, ?, ?, '[]', '2026-09-15', ?, ?, ?, 'offen')",
		);
		const kandidat = env.DB.prepare(
			"INSERT INTO wishlist_import_candidate (line_id, igdb_id, name, position) VALUES (?, ?, ?, ?)",
		);
		const anweisungen: D1PreparedStatement[] = [];
		for (let i = 1; i <= 320; i++) {
			const art = i % 3 === 0 ? "mehrdeutig" : i % 10 === 0 ? "sammlung" : "eindeutig";
			anweisungen.push(zeile.bind(i, i, `Titel ${i}`, art, art === "sammlung" ? i : null, art === "eindeutig" ? 100000 + i : null));
			if (art === "mehrdeutig") for (let k = 0; k < 10; k++) anweisungen.push(kandidat.bind(i, 200000 + i * 10 + k, `Kandidat ${k}`, k));
		}
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));

		const auswahl = `SELECT l.id, l.title, g.title AS spiel_titel, r.platform AS release_plattform
			 FROM wishlist_import_line l LEFT JOIN game g ON g.id = l.game_id LEFT JOIN release r ON r.id = l.release_id `;
		const zaehler = await zeilenGelesen("SELECT COUNT(*) AS n, SUM(decision = 'offen') AS o FROM wishlist_import_line WHERE import_id = ?", 1);
		const naechste = await zeilenGelesen(auswahl + "WHERE l.import_id = ? AND l.checked_at IS NULL AND l.decision = 'offen' ORDER BY l.position, l.id LIMIT 8", 1);
		const unklarSeite = await zeilenGelesen(
			auswahl + "WHERE l.import_id = ? AND l.decision = 'offen' AND l.match_kind IN ('mehrdeutig','ohne_treffer') ORDER BY l.position, l.id LIMIT 20 OFFSET 0",
			1,
		);
		const kandidatenSeite = await zeilenGelesen(
			`SELECT line_id, igdb_id, name FROM wishlist_import_candidate WHERE line_id IN (${Array.from({ length: 20 }, (_, i) => (i + 1) * 3).join(",")}) ORDER BY line_id, position`,
		);
		const ohneZuordnung = await zeilenGelesen("SELECT quelle, ref_id, title, zustand FROM v_ohne_igdb WHERE zustand <> 'abgelehnt' ORDER BY quelle, title");

		console.info({ zaehler, naechste, unklarSeite, kandidatenSeite, ohneZuordnung });

		// Ein Lauf wird ueber idx_wl_line_import einmal durchgesehen (320 Zeilen);
		// die Kandidaten einer Seite kommen als Index-Lookup je Zeile (rund zwei
		// gelesene Zeilen je Ergebniszeile bei 200 Kandidaten).
		expect(zaehler).toBeLessThan(400);
		expect(naechste).toBeLessThan(400);
		expect(unklarSeite).toBeLessThan(500);
		expect(kandidatenSeite).toBeLessThan(600);
		// v_ohne_igdb sucht die Spiele ohne Verknuepfung ueber idx_game_igdb - im
		// Grundzustand eines (18s; vorher war keines verknuepft: 861 Zeilen).
		expect(ohneZuordnung).toBeLessThan(100);

		for (const pfad of ["/api/imports/wishlist/1?gruppe=unklar", "/api/imports/wishlist/1?gruppe=klar", "/api/unmatched"]) {
			expect((await SELF.fetch(`${B}${pfad}`)).status, pfad).toBe(200);
		}
		await env.DB.prepare("DELETE FROM wishlist_import").run();
	});

	it("misst die Besitzpruefung des Wunschlisten-Imports (Nachtrag f1a)", async () => {
		// Je Importzeile mit bekanntem Release einmal, im Abgleich und in der
		// Uebernahme. Ein eigenes Spiel im Bestand in Produktionsgroesse: ein
		// Release mit Disc und Kauf, eines ohne. Danach faellt es samt Releases.
		await env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (999999, 'Messung', 'messung')").run();
		const mit = (await env.DB.prepare("INSERT INTO release (game_id, platform) VALUES (999999, 'PS4') RETURNING id").first<{ id: number }>())!.id;
		const ohne = (await env.DB.prepare("INSERT INTO release (game_id, platform) VALUES (999999, 'PS5') RETURNING id").first<{ id: number }>())!.id;
		await env.DB.batch([
			env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)").bind(mit),
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'kauf')").bind(mit),
		]);
		const besitz = await zeilenGelesen(IM_BESITZ_SQL, mit);
		const keiner = await zeilenGelesen(IM_BESITZ_SQL, ohne);
		console.info({ besitz, keiner });
		// Zwei Index-Lookups: physical_copy.release_id und UNIQUE (release_id, source).
		expect(besitz).toBeLessThan(10);
		expect(keiner).toBeLessThan(10);
		await env.DB.prepare("DELETE FROM game WHERE id = 999999").run();
	});

	it("misst den Bestand zu den Treffern einer Suche (Nachtrag f1d)", async () => {
		// Je Suche mit wunsch=1 einmal, mit bis zu 90 IGDB-Ids. Spiele ohne Id
		// bekommen fuer die Messung eine und verlieren sie danach wieder.
		const spiele = await env.DB.prepare("SELECT id FROM game ORDER BY id LIMIT 90").all<{ id: number }>();
		await env.DB.batch(spiele.results.map((g) => env.DB.prepare("UPDATE game SET igdb_id = COALESCE(igdb_id, ?) WHERE id = ?").bind(900000 + g.id, g.id)));
		const ids = (await env.DB.prepare("SELECT igdb_id FROM game WHERE igdb_id IS NOT NULL ORDER BY id LIMIT 90").all<{ igdb_id: number }>()).results.map((x) => x.igdb_id);
		const gelesen = await zeilenGelesen(bestandNachIgdbSql(ids.length), ...ids);
		console.info({ bestandNachIgdb: gelesen, ids: ids.length });
		// Je Id ein Index-Lookup auf game, je Release vier EXISTS ueber release_id-Indizes.
		expect(gelesen).toBeLessThan(ids.length * 15);
		await env.DB.prepare("UPDATE game SET igdb_id = NULL WHERE igdb_id >= 900000").run();
	});

	it("misst die offenen Wunschtitel fuer den Aehnlichkeits-Hinweis (Nachtrag f1b)", async () => {
		// Je Suche mit wunsch=1 und je Seite der Import-Durchsicht einmal. 400
		// offene Wuensche an Releases - mehr als nach dem Import der neun Listen.
		const r = await env.DB.prepare("SELECT id FROM release ORDER BY id LIMIT 400").all<{ id: number }>();
		const anlegen = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('wunsch', ?, 'import')");
		await env.DB.batch(r.results.map((x) => anlegen.bind(x.id)));
		const gelesen = await zeilenGelesen(OFFENE_WUNSCHTITEL);
		console.info({ offeneWunschtitel: gelesen, wuensche: r.results.length });
		// idx_plan_offen, dann Release und Spiel je Zeile per Primaerschluessel.
		expect(gelesen).toBeLessThan(3 * r.results.length + 50);
		await env.DB.prepare("DELETE FROM plan_entry").run();
	});

	it("misst Backlog-Kandidaten, To-Do-Liste und Umsortieren (Stufe 12)", async () => {
		// Regal-Erfassung in Produktionsgroesse: jedes Release im Besitz, dazu
		// 50 To-Do- und 100 Backlog-Eintraege. Der Grundbestand hat ueberall
		// Trophaeenfortschritt und 'am_spielen'; Kandidaten sind die Releases ohne
		// Liste und 20 der 40 zusaetzlichen (10 haben einen offenen Wunsch, 5
		// Spielzeit, 5 nur PS Plus mit verworfenem Wunsch).
		// Nachtrag f2g: Die 40 zusaetzlichen sind je ein zweites Release der
		// Spiele ohne Liste (LISTEN + i), damit der Geschwister-Zweig laeuft.
		// Heraus fallen damit die 11 zweiten Releases (ZWEITE, Geschwister mit
		// Liste) und die 5 ersten Releases neben einem zusaetzlichen mit
		// Spielzeit (Geschwister mit Spielzeit, ohne Liste).
		await env.DB.prepare("DELETE FROM plan_entry").run();
		const disc = env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)");
		const digital = env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'kauf')");
		const release = env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, 'PS5')");
		const todo = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, position) VALUES ('todo', ?, 'triage', ?)");
		const backlog = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('backlog', ?, 'triage')");
		const zusaetzlich = RELEASE_BASIS + RELEASES;
		const anweisungen: D1PreparedStatement[] = [];
		RELEASE_IDS.forEach((id) => anweisungen.push(id % 2 === 0 ? disc.bind(id) : digital.bind(id)));
		// Nachtrag f1e-b: 20 der zusaetzlichen nur ueber PS Plus, 10 davon mit
		// offenem Wunsch am selben Release - die fallen aus den Kandidaten.
		const plus = env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'plus')");
		const wunsch = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('wunsch', ?, 'import')");
		const verworfen = env.DB.prepare(
			"INSERT INTO plan_entry (kind, release_id, origin, status, resolved_at) VALUES ('wunsch', ?, 'import', 'verworfen', '2026-12-07')",
		);
		for (let i = 1; i <= 40; i++) {
			anweisungen.push(release.bind(zusaetzlich + i, LISTEN + i), i <= 20 ? disc.bind(zusaetzlich + i) : plus.bind(zusaetzlich + i));
			if (i > 30) anweisungen.push(wunsch.bind(zusaetzlich + i));
			// Nachtrag f1q: ein verworfener Wunsch an 5 der Plus-Releases (die
			// fallen heraus) und an 5 mit Disc (die bleiben Kandidaten).
			if ((i > 20 && i <= 25) || (i > 5 && i <= 10)) anweisungen.push(verworfen.bind(zusaetzlich + i));
		}
		// Nachtrag f1n: Spielzeit an jedem PS4- und PS5-Release mit Liste (wie
		// in der Produktion, 300 Titel am 07.12.2026) und an 5 der zusaetzlichen
		// mit Disc - die fallen aus den Kandidaten.
		const zeit = env.DB.prepare(
			"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) " +
				"VALUES (?, 'x', ?, 3600, ?, '2026-12-01')",
		);
		for (let i = 0; i < LISTEN; i++) {
			const plattform = plattformVon(i);
			if (plattform === "PS4" || plattform === "PS5") anweisungen.push(zeit.bind(`BACKLOG${i}`, plattform, RELEASE_IDS[i]));
		}
		for (let i = 1; i <= 5; i++) anweisungen.push(zeit.bind(`BACKLOG-ZUSATZ${i}`, "PS5", zusaetzlich + i));
		for (let i = 1; i <= 50; i++) anweisungen.push(todo.bind(releaseVon(i), i));
		for (let i = 51; i <= 150; i++) anweisungen.push(backlog.bind(releaseVon(i)));
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));

		const kandidaten = await zeilenGelesen(BACKLOG_KANDIDATEN);
		// Nachtrag f1q: die Pruefung wie in 24d - idx_plan_offen erzwungen, und
		// der verworfene Wunsch darf darin nur scannen, nicht suchen. Ohne das
		// unaere + an kind und status SUCHTE SQLite darin, und D1 in der
		// Produktion nimmt diesen Weg auch ohne Zwang (siehe 24d unten).
		const erzwungen = BACKLOG_KANDIDATEN.replace("FROM plan_entry wv WHERE", "FROM plan_entry wv INDEXED BY idx_plan_offen WHERE");
		expect(erzwungen).toContain("wv INDEXED BY");
		const plan = (await env.DB.prepare(`EXPLAIN QUERY PLAN ${erzwungen}`).all<{ detail: string }>()).results.map((z) => z.detail);
		const wv = plan.filter((d) => / wv /.test(d));
		expect(wv.some((d) => d.includes("idx_plan_offen")), plan.join("\n")).toBe(true);
		expect(wv.filter((d) => d.includes("idx_plan_offen (")), plan.join("\n")).toEqual([]);
		const todoListe = await zeilenGelesen(
			`SELECT pe.id FROM plan_entry pe LEFT JOIN release r ON r.id = pe.release_id
			 LEFT JOIN game g ON g.id = COALESCE(pe.game_id, r.game_id)
			 LEFT JOIN play_status ps ON ps.release_id = pe.release_id
			 WHERE pe.kind = ? AND pe.status = ? ORDER BY pe.position IS NULL, pe.position, pe.id`,
			"todo",
			"offen",
		);
		const pruefung = await zeilenGelesen(
			`SELECT id FROM plan_entry WHERE kind = ? AND status = 'offen' AND id IN (${Array.from({ length: 50 }, () => "?").join(", ")})`,
			"todo",
			...Array.from({ length: 50 }, (_, i) => i + 1),
		);
		const ansEnde = await zeilenGelesen(
			"SELECT COALESCE(MAX(position), 0) + 1 AS p FROM plan_entry WHERE kind = 'todo' AND status = 'offen'",
		);
		const umsortieren = await env.DB.batch(
			Array.from({ length: 50 }, (_, i) => env.DB.prepare("UPDATE plan_entry SET position = ? WHERE id = ?").bind(50 - i, i + 1)),
		);
		const geschrieben = umsortieren.reduce((n, r) => n + (r.meta.rows_read ?? 0), 0);

		console.info({ kandidaten, todoListe, pruefung, ansEnde, umsortieren: geschrieben });

		// Je Release vier korrelierte Index-Lookups; die View liest jedes
		// Release einmal, nicht die Tabellen quer.
		expect(kandidaten).toBeLessThan(3_000);
		expect(todoListe).toBeLessThan(500);
		expect(pruefung).toBeLessThan(200);
		expect(ansEnde).toBeLessThan(200);
		expect(geschrieben).toBeLessThan(200);

		for (const pfad of ["/api/backlog-candidates", "/api/plans?kind=todo", "/api/plans?kind=backlog"]) {
			const antwort = await SELF.fetch(`${B}${pfad}`);
			expect(antwort.status, pfad).toBe(200);
		}
		const antwort = await SELF.fetch(`${B}/api/backlog-candidates`);
		const k = (await antwort.json()) as { anzahl: number; kandidaten: Array<{ nurPlus: boolean }> };
		expect(k.anzahl).toBe(30 - 5 - 5 + OHNE_LISTE - ZWEITE.length - 5);
		expect(k.kandidaten.filter((x) => x.nurPlus)).toHaveLength(5);
		// Die ganze Route (Kandidaten und Zahl der Abgelehnten), Nachtrag f1e-b.
		const route = await routeGelesen("/api/backlog-candidates");
		console.info({ backlogKandidatenRoute: route });
		expect(route).toBeLessThan(3_200);

		await env.DB.batch(
			["plan_entry", "physical_copy", "digital_entitlement", "psn_played_title"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
		);
		await env.DB.prepare("DELETE FROM release WHERE id > ?").bind(zusaetzlich).run();
	});

	it("misst die Lueckenliste und die Auswahl des Disc-Schritts (Stufe 14)", async () => {
		// Nach dem IGDB-Lauf: der Grundzustand, dazu 30 verworfene
		// Kaufeintraege. Die View laeuft einmal ueber trophy_progress; je Zeile
		// drei Index-Lookups (physical_copy, plan_entry zweimal, market_offer).
		const belegt = RELEASE_IDS.slice(0, LISTEN).filter((id) => !istUnbekannt(id));
		await env.DB.prepare("DELETE FROM plan_entry").run();
		const verworfen = env.DB.prepare(
			"INSERT INTO plan_entry (kind, release_id, origin, status, resolved_at) VALUES ('kauf', ?, 'luecke', 'verworfen', '2026-09-16')",
		);
		await env.DB.batch(belegt.slice(0, 30).map((id) => verworfen.bind(id)));

		// Die ganze Route, nicht eine Abschrift ihrer Abfrage (seit 20e-b).
		const luecken = await routeGelesen("/api/gaps?verworfene=1&unbekannte=1");
		// Die Auswahl aus dem Code (seit 18s), mit Arbeit: alles `unbekannt` faellig.
		await env.DB.prepare("UPDATE release SET physical_checked_at = NULL").run();
		const auswahl = await bausteinGelesen(
			createRepositories(env.DB, env.NPSSO_KEY).igdb.zurDiscPruefungBaustein(AUFFRISCHEN_JE_AUFRUF),
		);
		console.info({ luecken, auswahl });

		expect(luecken).toBeLessThan(4_000);
		expect(auswahl).toBeLessThan(320);

		const antwort = await SELF.fetch(`${B}/api/gaps?verworfene=1&unbekannte=1`);
		expect(antwort.status).toBe(200);
		const daten = (await antwort.json()) as { anzahl: number; verworfen: number; unbekannt: number };
		expect(daten).toMatchObject({ anzahl: belegt.length - 30, verworfen: 30, unbekannt: LISTEN - belegt.length });

		await env.DB.batch([env.DB.prepare("DELETE FROM plan_entry"), ...grundzustand()]);
	});

	/**
	 * Der offene Kaufeintrag je Luecke (Nachtrag f2m): 200 offene Kaeufe, 100
	 * davon an Luecken und 100 an Releases ohne Liste und am Spiel. Ein
	 * Lookup je Zeile ueber idx_plan_release. Die lokale D1 nimmt ihn auch
	 * ohne `+`, nur die Produktion weicht auf idx_plan_offen aus - deshalb wie
	 * in 24d der Plan mit erzwungenem idx_plan_offen: Darin darf SQLite nur
	 * scannen, nicht suchen.
	 */
	it("misst die Lueckenliste mit vielen offenen Kaeufen (Nachtrag f2m)", async () => {
		await env.DB.prepare("DELETE FROM plan_entry").run();
		const ohneKaeufe = await routeGelesen("/api/gaps?verworfene=1&unbekannte=1");

		const amRelease = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('kauf', ?, 'luecke')");
		const amSpiel = env.DB.prepare("INSERT INTO plan_entry (kind, game_id, origin) VALUES ('kauf', ?, 'manuell')");
		await env.DB.batch([
			...RELEASE_IDS.slice(0, 100).map((id) => amRelease.bind(id)),
			...Array.from({ length: 100 }, (_, k) => amSpiel.bind(k + 1)),
		]);
		try {
			const luecken = await routeGemessen("/api/gaps?verworfene=1&unbekannte=1");
			console.info({ offeneKaeufe: 200, ohneKaeufe, luecken });
			expect(luecken.gelesen).toBeLessThan(5_000);

			const d = (await (await SELF.fetch(`${B}/api/gaps?verworfene=1&unbekannte=1`)).json()) as Record<
				"luecken" | "moeglich",
				Array<{ aufKaufliste: number | null }>
			>;
			expect([...d.luecken, ...d.moeglich].filter((l) => l.aufKaufliste !== null)).toHaveLength(100);

			const erzwungen = LUECKEN_AUSWAHL.replace(OFFENER_KAUF, OFFENER_KAUF.replace("FROM plan_entry pe WHERE", "FROM plan_entry pe INDEXED BY idx_plan_offen WHERE"));
			// Liegt die Probe am falschen Pfad, bliebe alles gruen.
			expect(erzwungen).toContain("pe INDEXED BY idx_plan_offen");
			const plan = async (sql: string) =>
				(await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).all<{ detail: string }>()).results.map((z) => z.detail);
			const mitZwang = await plan(erzwungen);
			expect(mitZwang.some((x) => x.includes("idx_plan_offen")), mitZwang.join("\n")).toBe(true);
			expect(mitZwang.filter((x) => x.includes("idx_plan_offen (")), mitZwang.join("\n")).toEqual([]);
			// Ohne Zwang: der Release-Index, und idx_plan_offen gar nicht.
			const frei = await plan(LUECKEN_AUSWAHL);
			expect(frei.filter((x) => x.includes("pe") && x.includes("idx_plan_release")).length, frei.join("\n")).toBeGreaterThan(0);
			expect(frei.filter((x) => x.includes("idx_plan_offen")), frei.join("\n")).toEqual([]);
		} finally {
			await env.DB.prepare("DELETE FROM plan_entry").run();
		}
	});

	/**
	 * Verworfene Kaeufe (26.12.2026): 70 Stueck wie in der Produktion. Dort las
	 * jede der drei Stellen ueber idx_plan_offen alle 70 je Zeile, die
	 * Lueckenliste 15 679 statt 2 921 Zeilen. Lokal waehlt SQLite den
	 * Release-Index auch ohne `+`, deshalb zaehlt der Plan mit erzwungenem
	 * idx_plan_offen: Darin darf SQLite nur scannen, nicht suchen. Die View
	 * kommt aus sqlite_master, also aus der Migration, nicht aus einer Abschrift.
	 */
	it("sucht verworfene Kaeufe nicht ueber idx_plan_offen", async () => {
		const view = await env.DB.prepare("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_luecken'").first<{ sql: string }>();
		const faelle = {
			view: view!.sql.replace(/^CREATE VIEW v_luecken AS/, ""),
			liste: `SELECT ${VERWORFENER_KAUF} AS plan_id FROM (SELECT id AS release_id FROM release) l`,
			alarm: `SELECT ${KAUF_VERWORFEN} AS v FROM release r`,
		};
		for (const [name, sql] of Object.entries(faelle)) {
			const erzwungen = sql.replace(/FROM plan_entry (pe|k) WHERE/g, "FROM plan_entry $1 INDEXED BY idx_plan_offen WHERE");
			// Liegt die Probe am falschen Pfad, bliebe alles gruen.
			expect(erzwungen.match(/INDEXED BY idx_plan_offen/g), name).toHaveLength(1);
			const plan = (await env.DB.prepare(`EXPLAIN QUERY PLAN ${erzwungen}`).all<{ detail: string }>()).results.map((z) => z.detail);
			expect(plan.some((x) => x.includes("idx_plan_offen")), `${name}: ${plan.join(" | ")}`).toBe(true);
			expect(plan.filter((x) => x.includes("idx_plan_offen (")), name).toEqual([]);
		}
		expect(LUECKEN_AUSWAHL).toContain(VERWORFENER_KAUF);

		await env.DB.prepare("DELETE FROM plan_entry").run();
		const ohne = await routeGelesen("/api/gaps?verworfene=1&unbekannte=1");
		const verworfen = env.DB.prepare(
			"INSERT INTO plan_entry (kind, release_id, origin, status, resolved_at) VALUES ('kauf', ?, 'luecke', 'verworfen', '2026-12-23')",
		);
		await env.DB.batch(RELEASE_IDS.slice(0, 70).map((id) => verworfen.bind(id)));
		try {
			const luecken = await routeGelesen("/api/gaps?verworfene=1&unbekannte=1");
			console.info({ verworfeneKaeufe: 70, ohne, luecken });
			// Je verworfenem Kauf wenige Zeilen, nicht je Luecke alle 70.
			expect(luecken - ohne).toBeLessThan(70 * 6);
		} finally {
			await env.DB.prepare("DELETE FROM plan_entry").run();
		}
	});

	/**
	 * Recherche-Hinweise (Nachtrag f1r): `/api/gaps` traegt je Zeile mit
	 * unbekannter Disc-Fassung einen Lookup ueber den Primaerschluessel von
	 * `disc_hinweis` (`HINWEIS_JOIN`, aus dem Code). Bestand wie am 09.12.2026:
	 * 141 Hinweise, dazu fuer 30 davon ein aelterer aus einer frueheren
	 * Einlesung. Dazu der Schreibweg mit einer vollen Portion und das
	 * Rueckgaengig.
	 */
	it("misst die Lueckenliste mit Recherche-Hinweisen und ihren Schreibweg (Nachtrag f1r)", async () => {
		await env.DB.prepare("DELETE FROM disc_hinweis").run();
		const ohne = await routeGelesen("/api/gaps?unbekannte=1");

		const offen = RELEASE_IDS.slice(0, LISTEN).filter(istUnbekannt).slice(0, 141);
		expect(offen).toHaveLength(141);
		const hinweis = env.DB.prepare(
			"INSERT INTO disc_hinweis (release_id, einlesung, tendenz, grund, quelle, sonderfall) VALUES (?, ?, 'keine_disc', ?, 'https://example.org/q', NULL)",
		);
		await env.DB.batch([
			...offen.map((id) => hinweis.bind(id, "2026-12-09T10:00:00.000Z", `Erfundener Grund ${id}`.padEnd(300, "."))),
			...offen.slice(0, 30).map((id) => hinweis.bind(id, "2026-12-01T10:00:00.000Z", "aelter")),
		]);
		const mit = await routeGelesen("/api/gaps?unbekannte=1");
		const antwort = (await (await SELF.fetch(`${B}/api/gaps?unbekannte=1`)).json()) as { mitHinweis: number; moeglich: Array<{ hinweis: { grund: string } | null }> };
		expect(antwort.mitHinweis).toBe(141);
		expect(antwort.moeglich.filter((l) => l.hinweis?.grund === "aelter")).toEqual([]);

		// Die Suche (Nachtrag f1s) filtert nach dem Lesen: dieselben Zeilen mit
		// Treffern ("Spiel 1…") wie ohne einen.
		const mitSuche = await routeGelesen("/api/gaps?unbekannte=1&suche=spiel%201");
		const ohneTreffer = await routeGelesen("/api/gaps?unbekannte=1&suche=zzz");
		const gefiltert = (await (await SELF.fetch(`${B}/api/gaps?unbekannte=1&suche=spiel%201`)).json()) as { moeglich: unknown[] };
		expect(gefiltert.moeglich.length).toBeGreaterThan(0);
		expect(gefiltert.moeglich.length).toBeLessThan(antwort.moeglich.length);
		expect([mitSuche, ohneTreffer]).toEqual([mit, mit]);

		// Eine volle Portion: 40 Anweisungen in EINEM Batch.
		await env.DB.prepare("DELETE FROM disc_hinweis").run();
		const portion = {
			format: "trophytracker-disc-hinweise",
			version: 1,
			hinweise: offen.slice(0, 40).map((releaseId) => ({ releaseId, tendenz: "disc", grund: "Erfunden.", quelle: "https://example.org/q" })),
		};
		const einlesen = await routeGemessen("/api/gaps/hinweise", { method: "POST", body: portion });
		const { results } = await env.DB.prepare("SELECT DISTINCT einlesung FROM disc_hinweis").all<{ einlesung: string }>();
		const zuruecknehmen = await routeGemessen(`/api/gaps/hinweise/${encodeURIComponent(results[0].einlesung)}`, { method: "DELETE" });
		console.info({ hinweiseOhne: ohne, hinweiseMit: mit, hinweiseMitSuche: mitSuche, hinweiseOhneTreffer: ohneTreffer, einlesen, zuruecknehmen });

		// Je Zeile mit Hinweis zwei Index-Lookups; ohne Hinweis ein leerer.
		expect(mit - ohne).toBeLessThan(2 * 141 + 50);
		expect(einlesen).toMatchObject({ aufrufe: 1, anweisungen: 40 });
		expect(einlesen.gelesen).toBeLessThan(200);
		expect(zuruecknehmen).toMatchObject({ aufrufe: 1, anweisungen: 1 });
		expect(zuruecknehmen.gelesen).toBeLessThan(100);

		await env.DB.prepare("DELETE FROM disc_hinweis").run();
	});

	it("misst den Schreibschritt der Disc-Pruefung mit einer vollen Portion (Nachtrag 18p-b)", async () => {
		// Der Grundzustand, alle 'unbekannt' ungeprueft - nach Ablauf der Frist. Die
		// Portion kommt wie nachts aus der Lage (hier ungezaehlt), IGDB nennt 49
		// der 50 physisch auf ihren Plattformen, eines gibt es nicht zurueck.
		// Bis 18p-b ein Batch je Spiel und die Zaehlung als eigene Abfrage: rund
		// 51 D1-Aufrufe und 100-150 Anweisungen je Aufruf (Nacht zum 16.11.2026).
		await env.DB.prepare("UPDATE release SET physical_checked_at = NULL").run();
		const portion = await createRepositories(env.DB, env.NPSSO_KEY).igdb.zurDiscPruefung(AUFFRISCHEN_JE_AUFRUF);
		const { discOffen } = await createRepositories(env.DB, env.NPSSO_KEY).igdb.discZaehlung();
		// PS3 und Vita zusammen: Die Spiele mit zwei Releases haben beide.
		const igdbPlattformen: Record<number, number[]> = { 0: [9], 1: [48], 2: [167], 3: [46, 9] };
		const inPortion = new Set(portion.slice(0, -1).map((s) => s.id));
		const zuSetzen = RELEASE_IDS.filter(
			(id, k) => istUnbekannt(id) && inPortion.has(k < SPIELE ? k + 1 : ZWEITE[k - SPIELE]!),
		).length;
		const { client } = fakeIgdb([
			portion.slice(0, -1).map((s) => ({ id: s.igdb_id, external_games: igdbPlattformen[s.id % 4]!.map((platform) => ({ media: 2, platform })) }) as any),
		]);
		const zaehler = zaehlendeDb(env.DB);
		const e = await igdbPhysischSchritt(createRepositories(zaehler.db, env.NPSSO_KEY), client, AUFFRISCHEN_JE_AUFRUF, portion);
		const messung = { aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		console.info({ discSchreibschritt: messung });

		expect(portion).toHaveLength(AUFFRISCHEN_JE_AUFRUF);
		expect(e).toEqual({ status: "erfolg", angefragt: 50, gesetzt: zuSetzen, nochOffen: discOffen - 50, weiter: true });
		// Ein Schreib-Batch mit vier Anweisungen, gleich wie viele Spiele.
		expect(messung.aufrufe).toBe(1);
		expect(messung.anweisungen).toBe(4);
		// Je Paar und je Spiel Index-Lookups; die Zaehlung liest release einmal
		// (discBelegt) und die offenen ueber den Teilindex aus 0039 - 1 912 statt 2 901.
		expect(messung.gelesen).toBeLessThan(2_200);
		expect(messung.geschrieben).toBeLessThan(270);

		// Der Normalfall nach der ersten Runde: IGDB nennt nichts Neues, die
		// Portion wird nur gestempelt. Der Stempel steht seit 0039 im Teilindex,
		// das kostet je Release eine Index-Schreibung.
		await env.DB.batch(grundzustand());
		await env.DB.prepare("UPDATE release SET physical_checked_at = NULL").run();
		const stempelZaehler = zaehlendeDb(env.DB);
		const nurGestempelt = await igdbPhysischSchritt(
			createRepositories(stempelZaehler.db, env.NPSSO_KEY),
			fakeIgdb([portion.map((s) => ({ id: s.igdb_id, external_games: [] }) as any)]).client,
			AUFFRISCHEN_JE_AUFRUF,
			portion,
		);
		const nurStempel = { gelesen: stempelZaehler.gelesen(), geschrieben: stempelZaehler.geschrieben() };
		console.info({ discNurStempel: nurStempel });
		expect(nurGestempelt).toMatchObject({ gesetzt: 0, nochOffen: discOffen - 50 });
		expect(nurStempel.geschrieben).toBeLessThan(130);

		await env.DB.batch([env.DB.prepare("DELETE FROM game_event WHERE kind = 'disc_fassung_belegt'"), ...grundzustand()]);
	});

	/**
	 * Gebrauchtpreise und Disc-Nachweis aus eBay (Stufe 20).
	 *
	 * Gemessen wird die ROUTE, nicht nur die Abfrage: `/api/gaps` macht genau
	 * eine (gaps.liste), und die traegt jetzt zwei zusaetzliche korrelierte
	 * Unterabfragen je Zeile. Dazu der SCHREIBSCHRITT - bis zum 28.09.2026
	 * mass diese Datei nur Leseansichten, und ein Sync-Schritt mit einer
	 * Abfrage je Eintrag lief acht Tage ungemessen.
	 */
	it("misst Preisspalte, Auswahl und Schreibpfad der Marktdaten (Stufe 20)", async () => {
		await env.DB.prepare("DELETE FROM plan_entry").run();
		await env.DB.prepare("DELETE FROM market_offer").run();
		await env.DB.batch([
			env.DB.prepare("UPDATE release SET markt_geprueft_am = NULL, markt_rohangebote = NULL"),
		]);
		// Zwei Zeilen je Release fuer vier Fuenftel des Bestands - so sieht es
		// nach einem vollen Durchlauf aus.
		const angebot = env.DB.prepare(
			"INSERT INTO market_offer (source, source_product_id, anbieter, kanal, title_raw, platform_raw, " +
				"condition, price_cents, currency, in_stock, ebay_item_id, imported_at, release_id) " +
				"VALUES ('ebay', ?, ?, ?, ?, 'PS4', 'Gut', ?, 'EUR', 1, ?, datetime('now'), ?)",
		);
		const zeilen: D1PreparedStatement[] = [];
		for (let i = 1; i <= Math.floor(LISTEN * 0.8); i++) {
			zeilen.push(angebot.bind(`haendler:${i}`, "rebuy", "haendler", `Spiel ${i}`, 1200 + i, `11${1_000_000 + i}`, releaseVon(i)));
			zeilen.push(angebot.bind(`markt:${i}`, "eBay", "markt", `Spiel ${i}`, 900 + i, `12${1_000_000 + i}`, releaseVon(i)));
		}
		await env.DB.batch(zeilen);
		// Die Sperrliste in der Groesse, die sie realistisch erreicht: 13 % der
		// Markttreffer liegen unter der Haelfte des Haendlerpreises und sind
		// damit Kandidaten fuers Verwerfen (16.2). Vierzig Zeilen ist das
		// Mehrfache dessen, was nach Monaten zu erwarten ist.
		const verworfen = env.DB.prepare(
			"INSERT INTO market_offer_verworfen (release_id, ebay_item_id, titel, preis_cents, verworfen_am) " +
				"VALUES (?, ?, ?, ?, datetime('now'))",
		);
		await env.DB.batch(Array.from({ length: 40 }, (_, i) => verworfen.bind(releaseVon(i + 1), `12${1_000_000 + i + 1}`, `Spiel ${i + 1}`, 500)));

		// Die ganze Route, nicht eine Abschrift ihrer Abfrage (seit 20e-b).
		const luecken = await routeGelesen("/api/gaps?verworfene=1&unbekannte=1");
		// Die Auswahl des Schritts. Erste Fassung las ueber v_luecken 3 424
		// Zeilen fuer zehn Releases - die View rechnete die Preis-Unterabfragen
		// fuer alle 430 Zeilen aus, nur um Ids zu liefern. Jetzt ueber
		// idx_release_markt mit Abbruch nach LIMIT.
		//
		// Seit Stufe 18g mit DER Bedingung des Codes statt einer Abschrift:
		// Die Abschrift stand noch auf der 14-Tage-Frist aus Stufe 20, waehrend
		// der Code seit 20e taeglich fragt - gemessen wurde also eine Abfrage,
		// die so nie lief. Und mit zwanzig je Aufruf, nicht zehn.
		const auswahl = await zeilenGelesen(
			"SELECT r.id, r.game_id, g.title, r.platform, r.physical_release_status " +
				"FROM release r JOIN game g ON g.id = r.game_id " +
				FAELLIG_IN_AUSWAHL +
				"ORDER BY r.markt_geprueft_am, r.id LIMIT 20",
		);
		// Der Schreibpfad eines Releases: UPSERT je Kanal, Verlauf nur bei
		// Aenderung, Protokoll und Stempel - alles in einem Batch.
		const schreiben = await env.DB.batch([
			env.DB.prepare(
				"INSERT INTO market_offer (source, source_product_id, anbieter, kanal, title_raw, platform_raw, condition, " +
					"price_cents, currency, in_stock, imported_at, release_id) " +
					`VALUES ('ebay', 'markt:1', 'eBay', 'markt', 'Spiel 1', 'PS4', 'Gut', 777, 'EUR', 1, datetime('now'), ${releaseVon(1)}) ` +
					"ON CONFLICT (source, source_product_id) DO UPDATE SET price_cents = excluded.price_cents",
			),
			env.DB.prepare(
				"INSERT INTO price_snapshot (release_id, channel, source, condition, price_cents, currency, captured_at) " +
					`SELECT ${releaseVon(1)}, 'gebraucht', 'ebay', 'Gut', 777, 'EUR', datetime('now') WHERE NOT EXISTS ` +
					`(SELECT 1 FROM price_snapshot p WHERE p.release_id = ${releaseVon(1)} AND p.channel = 'gebraucht' AND p.price_cents = 777 ` +
					`AND p.captured_at = (SELECT MAX(q.captured_at) FROM price_snapshot q WHERE q.release_id = ${releaseVon(1)} AND q.channel = 'gebraucht'))`,
			),
			env.DB.prepare(`UPDATE release SET markt_geprueft_am = datetime('now'), markt_rohangebote = 7 WHERE id = ${releaseVon(1)}`),
		]);
		const schreibkosten = schreiben.reduce((n, r) => n + (r.meta.rows_read ?? 0), 0);

		// Der GANZE Aufruf, nicht nur seine Hauptabfrage: Der Schritt liest
		// ausserdem die Sammlung (einmal, fuer den Titelabgleich) und am Ende
		// seinen Stand. Genau das war der Fehler vom 01.10.2026 - gemessen
		// wurde die Abfrage, gezahlt hat die Route.
		const sammlung = await zeilenGelesen("SELECT id AS spielId, title AS titel FROM game");
		// Der Sperrlisten-Lookup des Schritts (Stufe 20h): EINMAL je Portion
		// ueber den Primaerschluessel, nicht je Release. Er laeuft 24-mal je
		// Nacht mit, also auch im LEERLAUF - deshalb steht er hier und nicht
		// nur im Schreibpfad.
		const sperrliste = await zeilenGelesen(
			`SELECT release_id, ebay_item_id FROM market_offer_verworfen WHERE release_id IN (${Array.from({ length: 20 }, () => "?").join(",")})`,
			...Array.from({ length: 20 }, (_, i) => releaseVon(i + 1)),
		);
		// Die Tafel am Preis holt die Titel erst beim Aufklappen - ein
		// Index-Lookup auf eine kleine Tabelle.
		const tafel = await zeilenGelesen(
			"SELECT ebay_item_id AS itemId, titel, preis_cents AS preisCents, verworfen_am AS verworfenAm " +
				"FROM market_offer_verworfen WHERE release_id = ? ORDER BY verworfen_am DESC, ebay_item_id",
			releaseVon(1),
		);
		// Die Pruefung der Route vor dem Verwerfen: Liegt dieses Angebot
		// ueberhaupt noch vor (sonst 409)? Ueber idx_market_offer_kanal.
		const kennungspruefung = await zeilenGelesen(
			"SELECT title_raw AS titel, price_cents AS preisCents FROM market_offer " +
				"WHERE release_id = ? AND ebay_item_id = ? AND source = 'ebay' AND in_stock = 1 ORDER BY kanal LIMIT 1",
			releaseVon(1),
			`12${1_000_001}`,
		);
		// Und das Ziel des Einzelabrufs - eine Zeile ueber den Primaerschluessel.
		const eines = await zeilenGelesen(
			"SELECT r.id AS releaseId, r.game_id AS gameId, g.title AS titel, r.platform AS plattform, " +
				"r.physical_release_status AS discFassung FROM release r JOIN game g ON g.id = r.game_id WHERE r.id = ?",
			releaseVon(1),
		);
		// Der Schritt fragt nur noch den einen Zaehler, den die Verlaufszeile
		// braucht. Die vier Zaehler von `stand()` kosteten 1 549 Zeilen - drei
		// Viertel eines ganzen Aufrufs fuer eine Anzeigezahl.
		const stand = await zeilenGelesen("SELECT COUNT(*) AS n FROM release WHERE markt_geprueft_am IS NULL");
		// Seit Stufe 18g zaehlt die Verlaufszeile das FAELLIGE in der Auswahl
		// (`faelligeAnzahl`). Die Kosten wachsen mit dem Faelligen: gemessen
		// im teuersten Fall (alles faellig, der erste Aufruf der Nacht) und
		// im Leerlauf (nichts faellig, jeder Aufruf danach).
		const faelligVoll = await zeilenGelesen("SELECT COUNT(*) AS n FROM release r " + FAELLIG_IN_AUSWAHL);
		const standVoll = await zeilenGelesen(
			"SELECT (SELECT COUNT(*) FROM market_offer WHERE source = 'ebay' AND in_stock = 1) AS mitPreis, " +
				"(SELECT COUNT(*) FROM release WHERE markt_geprueft_am IS NOT NULL) AS geprueft, " +
				"(SELECT COUNT(*) FROM release WHERE markt_rohangebote = 0) AS ohneAngebot, " +
				"(SELECT COUNT(*) FROM release WHERE markt_geprueft_am IS NULL) AS offen",
		);
		// Die Absichten tragen seit Stufe 20e denselben Preis-Join. Gemessen
		// wird er HIER, mit gefuellter market_offer - im Stufe-15-Block ist die
		// Tabelle leer, und die Joins kosteten dort nichts.
		const kauf = env.DB.prepare(
			"INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('kauf', ?, 'luecke', 'offen')",
		);
		await env.DB.batch(Array.from({ length: 60 }, (_, i) => kauf.bind(releaseVon(i + 1))));
		const absichtenMitPreis = await zeilenGelesen(`${PLAN_AUSWAHL}WHERE pe.kind = ? AND pe.status = ?`, "kauf", "offen");
		await env.DB.prepare("DELETE FROM plan_entry").run();

		// Der Leerlauf des Schritts: alles gestempelt, nichts faellig. So laeuft
		// jeder Wartungsaufruf nach getaner Arbeit - bis zu 36-mal je Nacht. Die
		// 59 Releases ausserhalb der Auswahl bleiben ungestempelt (Stufe 18s) und
		// kosten in jeder Abfrage ihre Lookups.
		await marktGestempelt().run();
		const auswahlLeer = await zeilenGelesen(
			"SELECT r.id FROM release r JOIN game g ON g.id = r.game_id " + FAELLIG_IN_AUSWAHL + "ORDER BY r.markt_geprueft_am, r.id LIMIT 20",
		);
		const faelligLeer = await zeilenGelesen("SELECT COUNT(*) AS n FROM release r " + FAELLIG_IN_AUSWAHL);
		const zuschnitt = (
			await env.DB.prepare(
				"SELECT COUNT(*) AS n FROM release r " + FAELLIG_IN_AUSWAHL.replace("WHERE (r.markt_geprueft_am IS NULL OR", "WHERE (1 OR"),
			).first<{ n: number }>()
		)?.n;

		const jeAufruf = auswahl + sammlung + sperrliste + schreibkosten * 20 + faelligVoll;
		// Der Einzelabruf nach einem Verwerfen: dieselbe Portion mit EINEM
		// Release, ohne den Zaehler fuer die Verlaufszeile.
		const verwerfenRoute = tafel + kennungspruefung + eines + sammlung + sperrliste + schreibkosten;
		console.info({
			luecken, auswahl, sammlung, sperrliste, tafel, kennungspruefung, eines,
			stand, standVoll, schreibkosten, jeAufruf, verwerfenRoute, absichtenMitPreis,
			faelligVoll, faelligLeer, auswahlLeer, zuschnitt,
		});

		// Vor Stufe 20 las dieselbe Abfrage 2 620 Zeilen mit leerer
		// market_offer; mit den beiden LEFT JOINs sind es dort 2 194 und mit
		// 688 Angebotszeilen 3 497. Eine Fassung mit korrelierten
		// Unterabfragen kam auf 5 712 - deshalb die Joins.
		expect(luecken).toBeLessThan(4_500);
		expect(auswahl).toBeLessThan(200);
		// Zehn Releases je Aufruf, also das Zehnfache - und das bleibt weit
		// unter dem, was eine Nacht vertraegt.
		expect(schreibkosten).toBeLessThan(200);
		// Ein ganzer Cron-Aufruf des Schritts. Gemessen am 09.10.2026 bei 940
		// Zeilen, mit dem Sperrlisten-Lookup aus Stufe 20h bei 1 000 - die 60
		// Zeilen sind der Lookup, und er laeuft 24-mal je Nacht mit: 1 440
		// Zeilen je Nacht gegen ein Tageskontingent von 5 Millionen.
		//
		// Seit Stufe 18g 1 514 im teuersten Aufruf: zwanzig Schreibpfade statt
		// der zehn, mit denen die Summe seit 20e falsch rechnete, und der
		// Zaehler des Faelligen (864 bei allem faellig) statt der 430 fuer
		// "nie gestempelt". Ueber die Nacht gleicht sich das aus: Das Faellige
		// sinkt von 431 auf 0, im Mittel sind es rund 430 Zeilen je Aufruf -
		// dieselbe Summe wie vorher, nur eine Zahl, die sich bewegt.
		//
		// Mit dem Bestand aus 18s 1 620: 479 statt 430 Spiele in der Sammlung und
		// 59 nie geprueften Releases ausserhalb der Auswahl, die jeder Zaehler
		// mitliest - deshalb auch im Leerlauf 61 statt einer Zeile.
		expect(jeAufruf).toBeLessThan(1_700);
		expect(faelligLeer).toBeLessThan(80);
		expect(zuschnitt).toBe(LISTEN);
		// Der Lookup selbst: 20 Index-Treffer auf eine Sperrliste von 40
		// Zeilen, kein Scan. In der Produktion steht dort heute nichts, die
		// 40 sind das Mehrfache des Erwarteten.
		expect(sperrliste).toBeLessThan(80);
		// Die Routen der Angebotskorrektur (Stufe 20h) - gemessen wird die
		// ROUTE, also alles, was ein Aufruf tut.
		expect(tafel).toBeLessThan(50);
		expect(kennungspruefung).toBeLessThan(50);
		expect(verwerfenRoute).toBeLessThan(1_000);
		// Die Einstellungen duerfen die vier Zaehler haben - sie werden selten geoeffnet.
		expect(standVoll).toBeLessThan(3_000);
		// 60 offene Kaufeintraege mit Preis-Join. Zwei Index-Lookups je Zeile
		// ueber idx_market_offer_kanal, dieselbe Form wie in v_luecken.
		expect(absichtenMitPreis).toBeLessThan(1_500);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM price_snapshot"),
			env.DB.prepare("DELETE FROM market_offer_verworfen"),
			env.DB.prepare("DELETE FROM market_offer"),
			env.DB.prepare("UPDATE release SET markt_geprueft_am = NULL, markt_rohangebote = NULL"),
			...grundzustand(),
		]);
	});

	/**
	 * Der Zuschnitt der Store-Messungen. Rund 90 offene Wuensche, ein Teil
	 * davon schon dauerhaft gekauft und deshalb ausgenommen. Dazu To-Do und
	 * Backlog (Nachtrag 20j-f), damit der Teil "nur ohne Disc" mitgelesen
	 * wird: 30 Backlog-Releases, 20 davon mit Disc (kein Ziel), fuenf To-Do
	 * ohne Disc, und zehn Backlog-Eintraege mit Disc auf Releases, die schon
	 * ein Wunsch zum Ziel macht. Ziele: 70 Wuensche + 10 Backlog + 5 To-Do.
	 */
	const STORE_ZIELE = 85;
	const storeZuschnitt = (): D1PreparedStatement[] => {
		const eintrag = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES (?, ?, 'manuell', 'offen')");
		const gekauft = env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (?, 'kauf', 'psn')");
		const disc = env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)");
		const anweisungen: D1PreparedStatement[] = [
			env.DB.prepare("DELETE FROM plan_entry"),
			env.DB.prepare("DELETE FROM digital_entitlement"),
			env.DB.prepare("DELETE FROM physical_copy"),
			env.DB.prepare("UPDATE release SET store_geprueft_am = NULL, psn_product_id = NULL"),
		];
		for (let i = 1; i <= 90; i++) anweisungen.push(eintrag.bind("wunsch", releaseVon(i)));
		for (let i = 1; i <= 20; i++) anweisungen.push(gekauft.bind(releaseVon(i)));
		for (let i = 91; i <= 120; i++) anweisungen.push(eintrag.bind("backlog", releaseVon(i)));
		for (let i = 91; i <= 110; i++) anweisungen.push(disc.bind(releaseVon(i)));
		for (let i = 121; i <= 125; i++) anweisungen.push(eintrag.bind("todo", releaseVon(i)));
		for (let i = 21; i <= 30; i++) anweisungen.push(eintrag.bind("backlog", releaseVon(i)), disc.bind(releaseVon(i)));
		return anweisungen;
	};

	it("misst Auswahl, Schreibpfad und Preisspalte der Store-Preise (Stufe 21)", async () => {
		// Gemessen wird die ROUTE, nicht die Abfrage: alles, was ein Aufruf
		// tut, auch den Zaehler fuer die Verlaufszeile (die Lehre vom
		// 01.10.2026, als der Feed mit 183 Zeilen in der Messung stand und
		// 18 500 las).
		await env.DB.batch(storeZuschnitt());

		// Die Auswahl aus dem Code (seit 20j-f), keine Abschrift mehr.
		const auswahl = await zeilenGelesen(ZU_PRUEFEN_SQL, 10);

		// Der Schreibpfad eines Releases: Protokollzeile, Preis, Verlauf.
		const protokoll = await zeilenGelesen(
			"SELECT 'sync', r.game_id, r.id, g.title, 'release_geaendert', 'psn_product_id', r.psn_product_id, ?, 'store' " +
				"FROM release r JOIN game g ON g.id = r.game_id " +
				"WHERE r.id = ? AND (r.psn_product_id IS NULL OR r.psn_product_id <> ?)",
			"EP9000-X",
			releaseVon(21),
			"EP9000-X",
		);
		const verlaufsschreiben = await zeilenGelesen(
			"SELECT ?, 'psn_store', 'psn', ?, 0, 'EUR', datetime('now') " +
				"WHERE NOT EXISTS (SELECT 1 FROM price_snapshot p WHERE p.release_id = ? AND p.channel = 'psn_store' " +
				"AND p.price_cents = ? AND p.captured_at = " +
				"(SELECT MAX(q.captured_at) FROM price_snapshot q WHERE q.release_id = ? AND q.channel = 'psn_store'))",
			releaseVon(21),
			1999,
			releaseVon(21),
			1999,
			releaseVon(21),
		);
		const offen = await zeilenGelesen(
			"SELECT COUNT(*) AS n FROM release WHERE store_geprueft_am IS NULL AND psn_product_id IS NOT NULL",
		);
		// Die Nachpflegeliste haengt an der Glocke und wird damit bei JEDEM
		// Oeffnen des Dashboards geholt (Stufe 21d) - sie gehoert deshalb
		// gemessen, nicht nur der Nachtschritt. Ein Tabellenscan ueber
		// `release`; ein eigener Index dafuer lohnt bei 430 Zeilen nicht,
		// aber die Zahl soll sichtbar bleiben.
		// Die Abfrage aus dem Code (seit 20j-c-b), keine Abschrift mehr.
		const nachpflege = await zeilenGelesen(NACHPFLEGE_OFFEN_SQL);
		const standVoll = await zeilenGelesen(
			"SELECT SUM(store_price_cents IS NOT NULL) AS mitPreis, SUM(store_is_sale = 1) AS imAngebot, " +
				"SUM(store_plus = 1) AS imPlusKatalog, SUM(store_geprueft_am IS NOT NULL) AS geprueft, " +
				"SUM(store_befund = 'ohne_id') AS ohneId FROM release",
		);

		// Die Listen tragen den Store-Preis als weitere Spalten aus `release r`,
		// das in PLAN_AUSWAHL schon LEFT JOINed ist - also keine zusaetzliche
		// gelesene Zeile. Der Test haelt genau das fest.
		const absichten = await zeilenGelesen(`${PLAN_AUSWAHL}WHERE pe.kind = ? AND pe.status = ?`, "wunsch", "offen");

		const jeAufruf = auswahl + (protokoll + verlaufsschreiben) * 10 + offen;
		console.info({ auswahl, protokoll, verlaufsschreiben, offen, nachpflege, standVoll, jeAufruf, absichten });

		// Die Zielmenge kommt aus plan_entry und dem Teilindex (0032), nicht
		// aus einem Scan ueber release - gemessen 341 statt 431 mit `IN`
		// (90 Wuensche). Seit 20j-f mit To-Do und Backlog im Bestand und dem
		// Teil "nur ohne Disc": 572 fuer 85 Ziele (die alte Auswahl las im
		// selben Bestand 491 fuer 105). Der Zuwachs sind die Disc-Lookups und
		// das Sortieren fuer die `UNION` - mit `UNION ALL` waren es im Bestand
		// ohne To-Do und Backlog rund 90 Zeilen weniger (345 statt 436), aber ein Release mit Wunsch und Backlog ohne Disc
		// stuende doppelt in der Lage. Zweimal am Tag, nicht im Cron.
		expect(auswahl).toBeLessThan(700);
		// Je Release zwei Index-Lookups - nichts, was mit dem Bestand waechst.
		expect(protokoll).toBeLessThan(20);
		expect(verlaufsschreiben).toBeLessThan(20);
		// Ein ganzer Aufruf des Schritts mit zehn Releases. Im Dauerbetrieb
		// sind das bei 79 Releases im Zuschnitt rund acht Aufrufe je Nacht.
		expect(jeAufruf).toBeLessThan(1_500);
		// Die Einstellungen duerfen die fuenf Zaehler haben - ein Tabellenscan
		// ueber release, selten geoeffnet.
		expect(standVoll).toBeLessThan(1_000);
		// Beim Oeffnen des Dashboards, also oft - daher die eigene Grenze.
		expect(nachpflege).toBeLessThan(1_000);
		expect(absichten).toBeLessThan(2_000);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM plan_entry"),
			env.DB.prepare("DELETE FROM digital_entitlement"),
			env.DB.prepare("DELETE FROM physical_copy"),
			env.DB.prepare("DELETE FROM price_snapshot"),
			env.DB.prepare("UPDATE release SET store_geprueft_am = NULL, psn_product_id = NULL"),
		]);
	});

	it("misst die Routen der Store-Action als Route, mit Arbeit und im Leerlauf (Stufe 20j)", async () => {
		// Die Lage holt die Action zweimal je Tag (Lauf und Rueckfall), den
		// Ausgang ebenso; die Schreibroute laeuft je Portion - bei 79 Faelligen
		// acht Mal. Der Rueckfall findet nichts: Er ist der Leerlauf.
		await env.DB.batch(storeZuschnitt());
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([[]], { zugang: null }).client,
		);
		const route = async (pfad: string, koerper?: unknown) => {
			const zaehler = zaehlendeDb(env.DB);
			const antwort = await app.request(
				pfad,
				koerper === undefined
					? undefined
					: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) },
				{ ...env, DB: zaehler.db },
			);
			return { antwort: (await antwort.json()) as Record<string, unknown>, aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		};
		const zahlen = { geprueft: STORE_JE_POST, mitPreis: STORE_JE_POST, imAngebot: 0, imPlusKatalog: 0, zugeordnet: STORE_JE_POST, ohneTreffer: 0 };

		const lage = await route("/api/sync/store/lage");
		const ziele = lage.antwort.ziele as Array<{ releaseId: number }>;
		const portion = await route("/api/sync/store/ergebnisse", {
			ergebnisse: ziele.slice(0, STORE_JE_POST).map((z) => ({
				releaseId: z.releaseId,
				preis: { produktId: "EP9000-CUSA13323_00-GHOSTSHIP0000000", produktName: "Spiel", preisCents: 1999, grundpreisCents: 1999, waehrung: "EUR", istSale: false, imPlusKatalog: false },
			})),
		});
		const ausgang = await route("/api/sync/store/ausgang", { art: "ende", ...zahlen });

		// Der Rueckfall: alles ist gestempelt, nichts faellig.
		await env.DB.prepare("UPDATE release SET store_geprueft_am = datetime('now')").run();
		const lageLeer = await route("/api/sync/store/lage");
		const ausgangLeer = await route("/api/sync/store/ausgang", { art: "ende", ...zahlen, geprueft: 0, mitPreis: 0, zugeordnet: 0 });
		const ohne = (r: Awaited<ReturnType<typeof route>>) => ({ ...r, antwort: undefined });
		console.info({
			storeLage: { ...ohne(lage), ziele: ziele.length },
			storePortion: ohne(portion),
			storeAusgang: ohne(ausgang),
			storeLageLeer: ohne(lageLeer),
			storeAusgangLeer: ohne(ausgangLeer),
		});

		expect(ziele.length).toBe(STORE_ZIELE);
		expect(lage.aufrufe).toBe(1);
		expect(lage.anweisungen).toBe(1);
		expect(lage.gelesen).toBeLessThan(1_000);
		expect(portion.antwort).toMatchObject({ geprueft: STORE_JE_POST });
		expect(portion.aufrufe).toBe(2);
		expect(portion.anweisungen).toBeLessThanOrEqual(50);
		expect(portion.gelesen).toBeLessThan(500);
		expect(ausgang.gelesen).toBeLessThan(1_000);
		expect((lageLeer.antwort.ziele as unknown[]).length).toBe(0);
		expect(lageLeer.gelesen).toBeLessThan(500);
		expect(ausgangLeer.gelesen).toBeLessThan(1_000);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM plan_entry"),
			env.DB.prepare("DELETE FROM digital_entitlement"),
			env.DB.prepare("DELETE FROM physical_copy"),
			env.DB.prepare("DELETE FROM price_snapshot"),
			env.DB.prepare("DELETE FROM game_event"),
			env.DB.prepare("DELETE FROM app_setting WHERE key = 'cron_stand' OR key = 'cron_verlauf'"),
			env.DB.prepare("UPDATE release SET store_geprueft_am = NULL, psn_product_id = NULL, store_price_cents = NULL, store_base_price_cents = NULL, store_befund = NULL, store_produkt_name = NULL"),
		]);
	});

	it("misst die Fassungsliste als Route - ein Release, keine Schreibung (Nachtrag 20j-c)", async () => {
		// Gemessen wird die Route mit einer nachgebauten Concept-Seite, im
		// Zustand der Produktion: Spiel mit Concept-Id, Release mit Produkt-Id.
		const release = releaseVon(1);
		await env.DB.batch([
			env.DB.prepare("UPDATE game SET store_concept_id = '77' WHERE id = (SELECT game_id FROM release WHERE id = ?)").bind(release),
			env.DB.prepare("UPDATE release SET psn_product_id = 'EP9999-PPSA99001_00-ERFUNDENGRUND000' WHERE id = ?").bind(release),
		]);
		const seite = fassungsSeite("77", [
			{ id: "EP9999-PPSA99001_00-ERFUNDENGRUND000", name: "Spiel" },
			{ id: "EP9999-CUSA99001_00-ERFUNDENGRUND000", name: "Spiel" },
		]);
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([[]], { zugang: null }).client,
			undefined,
			undefined,
			() => fakeStore([[/\/concept\//, () => htmlAntwort(seite)]]).client,
		);
		const zaehler = zaehlendeDb(env.DB);
		const antwort = await app.request(`/api/sync/store/${release}/fassungen`, undefined, { ...env, DB: zaehler.db });
		const messung = { aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		console.info({ storeFassungen: messung });

		expect(antwort.status).toBe(200);
		expect(((await antwort.json()) as { liste: { fassungen: unknown[] } }).liste.fassungen.length).toBeGreaterThan(0);
		expect(messung.aufrufe).toBe(1);
		expect(messung.anweisungen).toBe(1);
		expect(messung.gelesen).toBeLessThan(10);
		expect(messung.geschrieben).toBe(0);

		await env.DB.batch([
			env.DB.prepare("UPDATE game SET store_concept_id = NULL"),
			env.DB.prepare("UPDATE release SET psn_product_id = NULL"),
		]);
	});

	it("misst Kaufliste, Erscheint bald und das Erledigen beim Erfassen (Stufe 15)", async () => {
		// Die belegten Luecken des Grundzustands, dazu 300 Wuensche wie nach dem
		// Import, 30 davon schon als Kopie auf der Kaufliste, 20 angekuendigt.
		await env.DB.batch([
			env.DB.prepare("DELETE FROM plan_entry"),
			env.DB.prepare(`UPDATE game SET release_status = 'angekuendigt', release_date = '2099-01-01' WHERE id > ${SPIELE - 20}`),
		]);
		const amSpiel = env.DB.prepare("INSERT INTO plan_entry (kind, game_id, origin) VALUES ('wunsch', ?, 'import')");
		const amRelease = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('wunsch', ?, 'import')");
		const kauf = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('kauf', ?, 'wunsch')");
		const anweisungen: D1PreparedStatement[] = [];
		for (let i = 1; i <= 300; i++) anweisungen.push(i % 3 === 0 ? amRelease.bind(releaseVon(i)) : amSpiel.bind(i));
		for (let i = 3; i <= 90; i += 3) anweisungen.push(kauf.bind(releaseVon(i)));
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));

		const kaufliste = await zeilenGelesen(
			PLAN_AUSWAHL + "WHERE pe.kind = ? AND pe.status = ? ORDER BY pe.position IS NULL, pe.position, pe.id",
			"kauf",
			"offen",
		);
		const bald = await zeilenGelesen(
			"SELECT game_id, title, cover_url, release_date, release_id, platform, plan_id, kind, is_favorite FROM v_erscheint_bald",
		);
		const amZiel = await zeilenGelesen(
			PLAN_AUSWAHL +
				"WHERE pe.id IN (SELECT id FROM plan_entry WHERE release_id = ? AND status = 'offen' AND kind IN (?, ?) " +
				"UNION SELECT id FROM plan_entry WHERE game_id = ? AND status = 'offen' AND kind IN (?, ?)) ORDER BY pe.id",
			releaseVon(6), "kauf", "wunsch", 6, "kauf", "wunsch",
		);
		console.info({ kaufliste, bald, amZiel });

		expect(kaufliste).toBeLessThan(500);
		expect(bald).toBeLessThan(2_000);
		expect(amZiel).toBeLessThan(50);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM plan_entry"),
			env.DB.prepare("UPDATE game SET release_status = 'erschienen', release_date = NULL"),
		]);
	});

	it("misst Verlauf je Spiel, Aenderungen mit Quellenfilter und die Protokollzeilen des Syncs (Stufe 16)", async () => {
		// 4 000 Ereignisse, wie nach einem Jahr Nutzung: je Spiel rund neun,
		// drei Viertel davon vom Nutzer, ein Viertel vom Sync.
		await env.DB.prepare("DELETE FROM game_event").run();
		const ereignis = env.DB.prepare(
			"INSERT INTO game_event (source, game_id, release_id, label, kind, field, old_value, new_value) " +
				"VALUES (?, ?, ?, ?, 'status_geaendert', 'status', 'am_spielen', 'pausiert')",
		);
		const anweisungen: D1PreparedStatement[] = [];
		for (let i = 1; i <= 4_000; i++) {
			const spiel = (i % SPIELE) + 1;
			anweisungen.push(ereignis.bind(i % 4 === 0 ? "sync" : "nutzer", spiel, releaseVon(spiel), `Spiel ${spiel} (PS4)`));
		}
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));

		const verlauf = await zeilenGelesen(`SELECT ${EREIGNIS_AUSWAHL} FROM game_event WHERE game_id = ? ORDER BY id DESC LIMIT ?`, 7, 21);
		const alle = await zeilenGelesen(`SELECT ${EREIGNIS_AUSWAHL} FROM game_event WHERE 1 = 1 ORDER BY id DESC LIMIT ?`, 51);
		const zweiteSeite = await zeilenGelesen(`SELECT ${EREIGNIS_AUSWAHL} FROM game_event WHERE 1 = 1 AND id < ? ORDER BY id DESC LIMIT ?`, 2_000, 51);
		const nachQuelle = await zeilenGelesen(
			`SELECT ${EREIGNIS_AUSWAHL} FROM game_event WHERE source = ? AND id < ? ORDER BY id DESC LIMIT ?`,
			"sync", 2_000, 51,
		);
		console.info({ verlauf, alle, zweiteSeite, nachQuelle });

		expect(verlauf).toBeLessThan(30);
		expect(alle).toBeLessThan(60);
		expect(zweiteSeite).toBeLessThan(60);
		expect(nachQuelle).toBeLessThan(60);

		// Die Protokollzeilen des Syncs lesen den Bestand hoechstens ein
		// zweites Mal: dieselbe Auswahl wie das UPDATE, davor im Batch, alles
		// ueber Primaerschluessel und idx_trophy_release / idx_review_release.
		const vorbelegt = await zeilenGelesen(
			"SELECT 'sync', r.game_id, t.release_id, g.title || ' (' || r.platform || ')', 'status_vorbelegt', 'status', " +
				"ps.status, CASE WHEN t.progress_pct >= 100 THEN 'komplettiert' ELSE 'am_spielen' END, NULL " +
				"FROM trophy_progress t JOIN release r ON r.id = t.release_id JOIN game g ON g.id = r.game_id " +
				"LEFT JOIN play_status ps ON ps.release_id = t.release_id " +
				"WHERE t.release_id IS NOT NULL AND t.progress_pct > 0 AND (ps.release_id IS NULL OR ps.status = 'nicht_gespielt')",
		);
		const eingereiht = await zeilenGelesen(
			"SELECT t.release_id FROM trophy_progress t JOIN play_status ps ON ps.release_id = t.release_id " +
				"JOIN release r ON r.id = t.release_id JOIN game g ON g.id = r.game_id " +
				"WHERE t.release_id IS NOT NULL AND t.reviewed_at IS NOT NULL " +
				"AND ((t.defined_bronze + t.defined_silver + t.defined_gold + t.defined_platinum) > t.reviewed_defined_total " +
				"OR ((t.earned_bronze + t.earned_silver + t.earned_gold + t.earned_platinum) > t.reviewed_earned_total AND ps.status <> 'am_spielen')) " +
				"AND NOT EXISTS (SELECT 1 FROM review_queue q WHERE q.release_id = t.release_id)",
		);
		console.info({ vorbelegt, eingereiht });
		expect(vorbelegt).toBeLessThan(4 * LISTEN + 100);
		expect(eingereiht).toBeLessThan(4 * LISTEN + 100);

		const antwort = await SELF.fetch(`${B}/api/events?limit=5`);
		expect(antwort.status).toBe(200);
		await env.DB.prepare("DELETE FROM game_event").run();
	});

	/**
	 * Stufe 19a: das Dashboard. Es ist die erste Seite nach jedem Start der
	 * App und laeuft bei jedem Aufruf - teurer als eine Listenseite darf es
	 * deshalb nicht sein. Gemessen wird die SQL aus src/db/stats.ts selbst,
	 * damit Test und Repository nicht auseinanderlaufen.
	 */
	it("misst die Kennzahlen des Dashboards (Stufe 19a)", async () => {
		// Besitz und Listeneintraege, damit die Zaehler nicht auf 0 messen:
		// jedes dritte Release eine Disc, jedes siebte ein Download, dazu ein
		// Wunsch auf einem Release ohne alles (das faellt aus der Sammlung).
		const anweisungen: D1PreparedStatement[] = [];
		const disc = env.DB.prepare("INSERT INTO physical_copy (release_id, condition) VALUES (?, 'gut')");
		const dl = env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'kauf')");
		for (let i = 0; i < RELEASES; i += 3) anweisungen.push(disc.bind(RELEASE_IDS[i]));
		for (let i = 1; i < RELEASES; i += 7) anweisungen.push(dl.bind(RELEASE_IDS[i]));
		// Stufe 24: PS Plus wie in der Produktion (159 von 215 digital nur im
		// Abo, 07.11.2026) - sonst messen die beiden Plus-Unterabfragen nichts.
		const plus = env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'plus')");
		for (let i = 2; i < RELEASES; i += 3) anweisungen.push(plus.bind(RELEASE_IDS[i]));
		// Nachtrag f1n: Spielzeit wie in der Produktion (300 Titel, 07.12.2026) -
		// an jedem zweiten Plus-Release auf PS4 und PS5, sonst misst die
		// Spielzeit-Unterabfrage nichts. Ein Plus-Release ohne Liste, Disc, Kauf
		// und Spielzeit faellt aus der Sammlung (`ausserSammlung`).
		const zeit = env.DB.prepare(
			"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, release_id, synced_at) " +
				"VALUES (?, 'x', ?, 3600, ?, '2026-12-01')",
		);
		for (let i = 2; i < RELEASES; i += 3) {
			const plattform = plattformVon(i);
			if (i % 2 === 0 && (plattform === "PS4" || plattform === "PS5")) {
				anweisungen.push(zeit.bind(`DASHBOARD${i}`, plattform, RELEASE_IDS[i]));
			}
		}
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));
		// Die Regel gibt es hier in JS und im Code in SQL, wie bei istUnbekannt:
		// ohne Liste (Index ab LISTEN), keine Disc (i % 3 = 0), kein Kauf
		// (i % 7 = 1), Plus (i % 3 = 2) und keine Spielzeit.
		// Seit f1p faellt auch ein leerer Release heraus: ohne Liste, Disc und
		// Berechtigung (i % 3 = 1, i % 7 != 1), ohne Bewertung (die tragen
		// nur Releases mit Liste) und ohne offenen Eintrag.
		const ausserSammlung = Array.from({ length: RELEASES }, (_, i) => i).filter(
			(i) =>
				(i >= LISTEN && i % 3 === 2 && i % 7 !== 1 &&
					!(i % 2 === 0 && ["PS4", "PS5"].includes(plattformVon(i)))) ||
				(i >= LISTEN && i % 3 === 1 && i % 7 !== 1),
		).length;
		// Liegt die Probe am falschen Pfad, bliebe alles gruen: Es muss
		// ausgeblendete und gespielte Plus-Releases ohne Liste geben.
		expect(ausserSammlung).toBeGreaterThan(0);
		expect(ausserSammlung).toBeLessThan(40);
		await env.DB.batch([
			env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (9001, 'Wunschspiel', 'wunschspiel')"),
			env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (9001, 9001, 'PS5')"),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status, origin) VALUES ('wunsch', 9001, 'offen', 'manuell')"),
			env.DB.prepare(`INSERT INTO plan_entry (kind, release_id, status, origin) VALUES ('backlog', ${releaseVon(1)}, 'offen', 'manuell')`),
			env.DB.prepare(`INSERT INTO plan_entry (kind, release_id, status, origin, position) VALUES ('todo', ${releaseVon(2)}, 'offen', 'manuell', 1)`),
		]);

		const plattform = await zeilenGelesen(PLATTFORM_SQL);
		const status = await zeilenGelesen(STATUS_SQL);
		const trophaeen = await zeilenGelesen(TROPHAEEN_SQL);
		const listen = await zeilenGelesen(LISTEN_SQL);
		const spiele = await zeilenGelesen(SPIELE_SQL);
		const letztesPlatin = await zeilenGelesen(LETZTES_PLATIN_SQL);
		// Stufe 24: die letzte Trophaee jeder Stufe, derselbe Rueckwaertslauf
		// ueber den Teilindex wie beim Platin.
		const letzteTrophaee = await zeilenGelesen(LETZTE_TROPHAEE_SQL);
		const summe = plattform + status + trophaeen + listen + spiele + letztesPlatin + letzteTrophaee;
		console.info({ plattform, status, trophaeen, listen, spiele, letztesPlatin, letzteTrophaee, summe });

		// Groessenordnung: Die Plattformabfrage laeuft einmal ueber release und
		// macht je Zeile fuenf Index-Lookups (Migration 0008); die uebrigen
		// lesen eine Tabelle einmal. Nichts davon skaliert quadratisch - das
		// waere der Fehler vom 13.09.2026. Zum Vergleich: ein Leerlauf-Aufruf
		// des Crons liegt bei 2 241, und den gibt es 36-mal je Nacht.
		expect(plattform).toBeLessThan(12 * LISTEN);
		expect(status).toBeLessThan(6 * LISTEN);
		expect(trophaeen).toBeLessThan(LISTEN + 100);
		expect(listen).toBeLessThan(500);
		expect(letztesPlatin).toBeLessThan(2 * LISTEN);
		expect(letzteTrophaee).toBeLessThan(2 * LISTEN);
		expect(summe).toBeLessThan(25 * LISTEN);

		const antwort = await SELF.fetch(`${B}/api/stats`);
		expect(antwort.status).toBe(200);
		const d = (await antwort.json()) as any;
		// Die Releases rotieren ueber vier Plattformen; das Wunschrelease
		// zaehlt nicht mit, obwohl es in der Tabelle steht, und die
		// ungespielten Plus-Releases auch nicht (f1n).
		expect(d.releases).toBe(RELEASES - ausserSammlung);
		expect(d.plattformen.reduce((s: number, p: any) => s + p.releases, 0)).toBe(RELEASES - ausserSammlung);
		// Jede fuenfte Liste traegt ein erspieltes Platin, alle kennen eines.
		expect(d.trophaeen.platinErspielt).toBe(Math.floor(LISTEN / 5));
		expect(d.trophaeen.platinMoeglich).toBe(LISTEN);
		expect(d.listen).toEqual({ backlog: 1, todo: 1 });

		await env.DB.batch([
			env.DB.prepare("DELETE FROM physical_copy"),
			env.DB.prepare("DELETE FROM digital_entitlement"),
			env.DB.prepare("DELETE FROM psn_played_title"),
			env.DB.prepare("DELETE FROM plan_entry"),
			env.DB.prepare("DELETE FROM release WHERE id = 9001"),
			env.DB.prepare("DELETE FROM game WHERE id = 9001"),
		]);
	});

	/**
	 * Nachtrag 24c: das Oeffnen der Startseite als Ganzes. Die Kennzahlen oben
	 * messen die SQL von /api/stats einzeln; die Startseite laedt aber
	 * dreizehn Routen je Geraet, und erst ihre Summe ist, was ein Oeffnen kostet:
	 *
	 * - `Kennzahlen.tsx`: /api/stats und /api/stats/jahre,
	 * - `Neu.tsx`: /api/feed, am Desktop mit `?anzahl=` (`FEED_DESKTOP` im
	 *   Frontend, dieselbe Zahl wie `FEED_HOECHSTENS`),
	 * - `Offenes.tsx` (`useOffenePosten`, von `Start.tsx` immer geladen, auch
	 *   bei geschlossener Glocke): die uebrigen zehn.
	 *
	 * `Start.tsx` und `Kopfzeile.tsx` laden selbst nichts. Die Routenliste ist
	 * eine ABSCHRIFT der Frontend-Aufrufe - das Frontend ist im Worker-Test
	 * nicht importierbar. Wer der Startseite einen Abruf hinzufuegt, traegt ihn
	 * hier ein; sonst misst dieser Test still zu wenig.
	 *
	 * Bewertung vom 27.11.2026: rund 11 000 Zeilen je Oeffnen sind 0,2 % der
	 * 5 Mio. Tageslesungen. Nicht umgebaut (Entscheidung des Nutzers vom
	 * 27.11.2026). Die Grenzen sollen auffallen lassen, wenn eine neue Abfrage
	 * die Startseite verteuert.
	 */
	it("misst das Oeffnen der Startseite als Summe ihrer Routen (Nachtrag 24c)", async () => {
		const feedHandy = "/api/feed";
		const feedDesktop = `/api/feed?anzahl=${FEED_HOECHSTENS}`;
		const gemeinsam = [
			"/api/stats",
			"/api/stats/jahre",
			"/api/review/progress",
			"/api/betrieb/warnungen",
			"/api/zuordnung/offen?limit=1",
			"/api/igdb/status",
			"/api/preisalarme",
			"/api/sync/store/offen",
			"/api/imports/wishlist",
			"/api/unmatched",
			"/api/backlog-candidates",
			"/api/psn/kaeufe-offen",
		];
		const jeRoute: Record<string, number> = {};
		for (const pfad of [...gemeinsam, feedHandy, feedDesktop]) jeRoute[pfad] = await routeGelesen(pfad);
		const basis = gemeinsam.reduce((n, pfad) => n + jeRoute[pfad], 0);
		const handy = basis + jeRoute[feedHandy];
		const desktop = basis + jeRoute[feedDesktop];
		console.info({ startseite: jeRoute, handy, desktop });

		// Grenzen mit rund 13-14 % Luft ueber dem Messwert vom 27.11.2026 im
		// vollen Lauf der Datei: /api/stats 6 305 (die teuerste Route, mehr als
		// die Haelfte), Summe 10 925 an beiden Geraeten - der Feed liest mit und
		// ohne `anzahl` dieselben 432 Zeilen.
		expect(jeRoute["/api/stats"]).toBeLessThan(16.5 * LISTEN);
		// Der Desktop holt den laengeren Feed und ist damit die obere Summe.
		expect(handy).toBeLessThanOrEqual(desktop);
		expect(desktop).toBeLessThan(29 * LISTEN);
	});

	/**
	 * Nachtrag 24d: die Wunsch-Pruefung in AUSSER_SAMMLUNG ueber den Release-Index.
	 *
	 * Bis 24d hatte dieser Bestand keine offenen Wuensche in Produktionsgroesse,
	 * und SQLite nahm fuer `pe0.kind = 'wunsch' AND pe0.status = 'offen'`
	 * unbemerkt idx_plan_offen statt idx_plan_release: Je Release ohne Liste,
	 * Disc und Berechtigung las jede Abfrage ALLE offenen Wuensche. Nach dem
	 * Wunschlisten-Import waren das am 05.12.2026 in der Produktion 295, und
	 * PLATTFORM_SQL las 43 946 Zeilen statt 4 394. Hier deshalb 300 offene
	 * Wuensche an eigenen Releases ohne Liste, Disc und Berechtigung - wie in
	 * der Produktion.
	 *
	 * **Die Zeilenzahlen allein fangen den Ausweg hier nicht.** Die lokale D1
	 * (SQLite in workerd) waehlt fuer dieselbe Abfrage idx_plan_release auch
	 * ohne `+`, bei jedem Bestand und auch mit ANALYZE; nur D1 in der
	 * Produktion weicht aus (gemessen am 05.12.2026, Schema identisch, keine
	 * sqlite_stat1). Die Defektprobe blieb deshalb bei den Zeilen gruen. Was
	 * den Ausweg lokal zeigt, ist der Plan mit erzwungenem idx_plan_offen:
	 * Ist `kind` oder `status` ein Indexterm, SUCHT SQLite darin
	 * (`idx_plan_offen (kind=? AND status=?)`), sonst bleibt nur ein SCAN.
	 * Das haengt nicht am Kostenmodell und gilt damit fuer beide Fassungen
	 * von SQLite. Die Zeilengrenzen bleiben als Messung der Routen in
	 * Produktionsgroesse.
	 */
	it("misst Dashboard und Sammlung mit 300 offenen Wuenschen (Nachtrag 24d)", async () => {
		const WUENSCHE = 300;
		const BASIS = 30_000;
		const anweisungen: D1PreparedStatement[] = [];
		const spiel = env.DB.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)");
		const release = env.DB.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)");
		const wunsch = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status, origin) VALUES ('wunsch', ?, 'offen', 'import')");
		for (let i = 1; i <= WUENSCHE; i++) {
			anweisungen.push(spiel.bind(BASIS + i, `Wunsch ${i}`, `wunsch ${String(i).padStart(4, "0")}`));
			anweisungen.push(release.bind(BASIS + i, BASIS + i, ["PS3", "PS4", "PS5", "PSVITA"][i % 4]));
			anweisungen.push(wunsch.bind(BASIS + i));
		}
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));

		// Aufraeumen auch nach einem Fehlschlag: Die 300 Spiele verfaelschten
		// sonst jede spaetere Messung dieser Datei.
		try {
			// Kein Indexterm auf Art und Status: idx_plan_offen erzwungen, und
			// SQLite darf darin nur noch scannen. Die Sammlungsfassung steht in
			// einer Zaehlung wie der von /api/games, mit ihrem Join auf `t`.
			const erzwungen = (sql: string) => {
				// Seit f1p auch pe1: der offene Eintrag beliebiger Art, der einen
				// leeren Release in der Sammlung haelt.
				const neu = sql
					.replaceAll("FROM plan_entry pe0 WHERE", "FROM plan_entry pe0 INDEXED BY idx_plan_offen WHERE")
					.replaceAll("FROM plan_entry pe1 WHERE", "FROM plan_entry pe1 INDEXED BY idx_plan_offen WHERE");
				// Liegt die Probe am falschen Pfad, bliebe alles gruen.
				expect(neu).toContain("pe0 INDEXED BY");
				expect(neu).toContain("pe1 INDEXED BY");
				return neu;
			};
			const sammlungZaehlung =
				"SELECT COUNT(*) AS n FROM release r LEFT JOIN trophy_progress t ON t.release_id = r.id " +
				`WHERE NOT ${AUSSER_SAMMLUNG_GEJOINT}`;
			for (const sql of [PLATTFORM_SQL, STATUS_SQL, SPIELE_SQL, sammlungZaehlung]) {
				const plan = await env.DB.prepare(`EXPLAIN QUERY PLAN ${erzwungen(sql)}`).all<{ detail: string }>();
				const details = plan.results.map((z) => z.detail);
				expect(details.some((d) => d.includes("idx_plan_offen")), sql).toBe(true);
				expect(details.filter((d) => d.includes("idx_plan_offen (")), sql).toEqual([]);
			}

			const plattform = await zeilenGelesen(PLATTFORM_SQL);
			const status = await zeilenGelesen(STATUS_SQL);
			const spiele = await zeilenGelesen(SPIELE_SQL);
			const stats = await routeGelesen("/api/stats");
			const sammlung = await routeGemessen("/api/games?limit=50");
			console.info({ wuensche: WUENSCHE, plattform, status, spiele, stats, sammlung });

			// Die Wunsch-Releases zaehlen nicht mit - sonst misst der Test eine
			// andere Menge als die Produktion. Seit f1p auch die Releases ohne
			// Liste nicht: Hier traegt keiner Besitz, Bewertung oder Eintrag, sie
			// sind leer - und mit ihnen die Spiele ohne Liste.
			const d = (await (await SELF.fetch(`${B}/api/stats`)).json()) as any;
			expect(d.releases).toBe(RELEASES - OHNE_LISTE);
			const g = (await (await SELF.fetch(`${B}/api/games?limit=1`)).json()) as any;
			expect(g.gesamt).toBe(LISTEN);

			// Grenzen mit rund 50 % Luft ueber dem Messwert vom 05.12.2026
			// (Plattform 3 648, Status 2 501, Spiele 1 521, /api/stats 8 107,
			// /api/games 3 442) - der Ausweg laege bei jeder einzelnen Abfrage
			// ueber 100 000.
			expect(plattform).toBeLessThan(5_500);
			expect(status).toBeLessThan(4_000);
			expect(spiele).toBeLessThan(2_500);
			expect(stats).toBeLessThan(12_000);
			// Seite und Zaehlung der Sammlung in einer Route.
			expect(sammlung.gelesen).toBeLessThan(5_500);
		} finally {
			await env.DB.batch([
				env.DB.prepare("DELETE FROM plan_entry"),
				env.DB.prepare(`DELETE FROM release WHERE id > ${BASIS}`),
				env.DB.prepare(`DELETE FROM game WHERE id > ${BASIS}`),
			]);
		}
	});

	/**
	 * Nachtrag f1m: der offene Eintrag der anderen Art am Release, den
	 * `POST /api/plans` umhaengt. Dieselbe Falle wie 24d - die Produktion
	 * waehlte ohne `+` idx_plan_offen (kind=? AND status=?) und las am
	 * 07.12.2026 34 Zeilen statt 2. Die lokale D1 nimmt idx_plan_release
	 * auch ohne `+`, deshalb prueft der Test den Plan mit erzwungenem
	 * idx_plan_offen: Darin darf SQLite nur scannen, nicht suchen.
	 */
	/**
	 * Plattform umstellen (Nachtrag f1z): ein Schreibschritt auf Knopfdruck -
	 * gemessen als Route, Umzug mit neuem Ziel-Release und sein Rueckgaengig,
	 * im Bestand der Produktion. Je zwei D1-Aufrufe (Lage, Batch).
	 */
	it("misst Plattform umstellen und Rueckgaengig als Route (Nachtrag f1z)", async () => {
		const alt = releaseVon(1);
		expect(plattformVon(0)).toBe("PS4");
		await env.DB.batch([
			env.DB.prepare("UPDATE trophy_progress SET platform = 'PS3,PSVITA,PS4' WHERE release_id = ?").bind(alt),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, position) VALUES ('todo', ?, 'manuell', 1)").bind(alt),
			env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin) VALUES ('wunsch', ?, 'manuell')").bind(alt),
			env.DB.prepare("INSERT INTO digital_entitlement (release_id, source) VALUES (?, 'kauf')").bind(alt),
		]);
		try {
			const lage = await zeilenGelesen(UMZUG_LAGE, "PS3", alt);
			const umzug = await routeGemessen(`/api/releases/${alt}/plattform`, { method: "POST", body: { plattform: "PS3" } });
			const ziel = await env.DB.prepare("SELECT id FROM release WHERE game_id = 1 AND platform = 'PS3'").first<{ id: number }>();
			expect(ziel).not.toBeNull();
			const rueckLage = await zeilenGelesen(RUECKGAENGIG_LAGE, ziel!.id, alt);
			const umgezogen = { trophaeen: ["NPWR1"], bewertung: true, eintraege: [] as number[], durchsicht: true, vermerk: false, berechtigungen: [] as number[] };
			const ids = await env.DB.prepare("SELECT id FROM plan_entry WHERE release_id = ? AND kind = 'todo'").bind(ziel!.id).all<{ id: number }>();
			umgezogen.eintraege = ids.results.map((z) => z.id);
			const kauf = await env.DB.prepare("SELECT id FROM digital_entitlement WHERE release_id = ?").bind(ziel!.id).all<{ id: number }>();
			umgezogen.berechtigungen = kauf.results.map((z) => z.id);
			const zurueck = await routeGemessen(`/api/releases/${alt}/plattform/rueckgaengig`, { method: "POST", body: { zielId: ziel!.id, umgezogen } });
			console.info({ plattformUmzug: { lage, umzug, rueckLage, zurueck } });
			const weg = await env.DB.prepare("SELECT COUNT(*) AS n FROM release WHERE id = ?").bind(ziel!.id).first<{ n: number }>();
			expect(weg?.n).toBe(0);
			// Lage und Batch - nie eine Abfrage je Tabelle.
			expect(umzug.aufrufe).toBe(2);
			expect(zurueck.aufrufe).toBe(2);
			expect(umzug.anweisungen).toBeLessThanOrEqual(11);
			// Index-Lookups am Release, nicht der Bestand.
			expect(lage).toBeLessThan(30);
			expect(rueckLage).toBeLessThan(30);
			expect(umzug.gelesen).toBeLessThan(100);
			expect(zurueck.gelesen).toBeLessThan(100);
		} finally {
			await env.DB.batch([
				env.DB.prepare("UPDATE trophy_progress SET platform = 'PS4', release_id = ? WHERE np_communication_id = 'NPWR1'").bind(alt),
				env.DB.prepare("UPDATE play_status SET release_id = ? WHERE release_id IN (SELECT id FROM release WHERE game_id = 1)").bind(alt),
				env.DB.prepare("UPDATE review_queue SET release_id = ? WHERE release_id IN (SELECT id FROM release WHERE game_id = 1)").bind(alt),
				env.DB.prepare("DELETE FROM plan_entry"),
				env.DB.prepare("DELETE FROM digital_entitlement"),
				env.DB.prepare("DELETE FROM release WHERE game_id = 1 AND id <> ?").bind(alt),
				env.DB.prepare("DELETE FROM game_event"),
			]);
		}
	});

	/** Die Lage des Umzugs sucht den offenen Eintrag am Ziel ueber den Release-Index (f1z, wie f1m). */
	it("sucht in der Lage des Umzugs nicht ueber idx_plan_offen (Nachtrag f1z)", async () => {
		for (const sql of [UMZUG_LAGE, RUECKGAENGIG_LAGE]) {
			const plan = await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).bind(1, 1).all<{ detail: string }>();
			const details = plan.results.map((z) => z.detail).join(" | ");
			expect(details).not.toContain("idx_plan_offen");
			expect(details).toContain("idx_plan_release");
			expect(details).not.toMatch(/SCAN (pe|d|t|p|s|q|o)\b/);
		}
	});

	it("sucht den umzuhaengenden Eintrag nicht ueber idx_plan_offen (Nachtrag f1m)", async () => {
		const erzwungen = OFFENER_DER_ANDEREN_ART.replace("FROM plan_entry WHERE", "FROM plan_entry INDEXED BY idx_plan_offen WHERE");
		// Liegt die Probe am falschen Pfad, bliebe alles gruen.
		expect(erzwungen).not.toBe(OFFENER_DER_ANDEREN_ART);
		const plan = await env.DB.prepare(`EXPLAIN QUERY PLAN ${erzwungen}`).bind(1, "backlog").all<{ detail: string }>();
		const details = plan.results.map((z) => z.detail);
		expect(details.some((d) => d.includes("idx_plan_offen")), details.join(" | ")).toBe(true);
		expect(details.filter((d) => d.includes("idx_plan_offen (")), details.join(" | ")).toEqual([]);
		// Ohne Zwang: der Release-Index.
		const frei = await env.DB.prepare(`EXPLAIN QUERY PLAN ${OFFENER_DER_ANDEREN_ART}`).bind(1, "backlog").all<{ detail: string }>();
		expect(frei.results.map((z) => z.detail).join(" | ")).toContain("idx_plan_release");
	});

	/**
	 * Einzeltrophaeen (Stufe 19b). Gemessen wird BEIDES - die Leseansicht und
	 * der Schreibschritt. Bis zum 28.09.2026 mass diese Datei ausschliesslich
	 * Leseansichten, und ein Sync-Schritt mit einer Abfrage je Eintrag lief
	 * deshalb acht Tage lang ungemessen (Abschnitt 2).
	 */
	it("misst die Trophaeen eines Spiels und die Auswahl des Fuellschritts (Stufe 19b)", async () => {
		// Ein Bestand in Produktionsgroesse: 431 Listen mit je 43 Trophaeen
		// sind rund 18 500 Zeilen - die Sammlung des Nutzers hat 18 355.
		const listen = (
			await env.DB.prepare("SELECT np_communication_id FROM trophy_progress ORDER BY np_communication_id").all<{
				np_communication_id: string;
			}>()
		).results;

		// Die Zeitpunkte ueber dreizehn Jahre verteilt, nicht alle auf heute:
		// Der Nutzer sammelt seit 2012, und das Zeitfenster des Feeds soll
		// einen kleinen Ausschnitt treffen und nicht den ganzen Bestand -
		// sonst misst dieser Test eine Lage, die es nie gibt.
		const tagVor = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 19).replace("T", " ");
		for (let i = 0; i < listen.length; i += 10) {
			await env.DB.batch(
				listen.slice(i, i + 10).flatMap((l, j) =>
					Array.from({ length: 43 }, (_, n) =>
						env.DB.prepare(
							"INSERT INTO trophy (np_communication_id, trophy_id, grade, name, earned, earned_at, earned_rate) " +
								"VALUES (?, ?, 'bronze', 'Trophäe', ?, ?, 12.5)",
						).bind(l.np_communication_id, n, n % 2, n % 2 ? tagVor(((i + j) * 43 + n) % 4_800) : null),
					),
				),
			);
		}

		// Die Trophaeen EINES Spiels. Der Primaerschluessel beginnt mit der
		// Listen-Id, das ist ein Bereich statt eines Scans ueber alle 18 000.
		const spiel = await env.DB.prepare("SELECT game_id FROM release WHERE game_id IS NOT NULL LIMIT 1").first<{
			game_id: number;
		}>();
		const jeSpiel = await zeilenGelesen(
			"SELECT t.trophy_id, t.grade, t.name, t.earned, t.earned_at, t.earned_rate FROM trophy t " +
				"JOIN trophy_progress tp ON tp.np_communication_id = t.np_communication_id " +
				"JOIN release r ON r.id = tp.release_id WHERE r.game_id = ? ORDER BY t.np_communication_id, t.trophy_id",
			spiel?.game_id ?? 0,
		);

		// Die Auswahl des Fuellschritts laeuft in JEDEM Aufruf des
		// PSN-Fensters, auch wenn nichts offen ist.
		const summe =
			"(earned_bronze + earned_silver + earned_gold + earned_platinum + " +
			"defined_bronze + defined_silver + defined_gold + defined_platinum)";
		const auswahlSql =
			"SELECT np_communication_id, np_service_name FROM trophy_progress " +
			`WHERE trophies_synced_at IS NULL OR trophies_synced_sum <> ${summe} ` +
			"ORDER BY np_communication_id LIMIT 1";
		const auswahlOffen = await zeilenGelesen(auswahlSql);

		// Und derselbe Fall im DAUERBETRIEB: Ist nichts offen, muss die
		// Abfrage alle Listen ansehen, um das festzustellen - und genau diese
		// Lage laeuft 36-mal je Nacht, waehrend die obere nur waehrend der
		// Erstbefuellung auftritt. Nur den guenstigen Fall zu messen waere
		// derselbe Fehler wie "nur den Leerlauf zaehlen" (10.1).
		await env.DB.prepare(`UPDATE trophy_progress SET trophies_synced_at = datetime('now'), trophies_synced_sum = ${summe}`).run();
		const auswahlLeer = await zeilenGelesen(auswahlSql);

		// Der Feed liest die erspielten Trophaeen eines Zeitfensters. Ohne den
		// Teilindex aus Migration 0027 waere das ein Scan ueber alles - und
		// der Feed ist die erste Seite nach jedem Start der App (8.5).
		const feed = await zeilenGelesen(
			"SELECT t.np_communication_id, date(t.earned_at) AS tag, COUNT(*) AS n FROM trophy t " +
				"WHERE t.earned = 1 AND t.earned_at >= datetime('now', '-30 days') " +
				"GROUP BY t.np_communication_id, tag ORDER BY MAX(t.earned_at) DESC LIMIT 8",
		);

		// Die Jahre laufen bei JEDEM Aufruf des Dashboards mit (Stufe 19b) -
		// das ist die erste Seite nach jedem Start der App.
		const jahre = await zeilenGelesen(
			"SELECT strftime('%Y', earned_at) AS jahr, COUNT(*) AS anzahl FROM trophy " +
				"WHERE earned = 1 AND earned_at IS NOT NULL GROUP BY jahr ORDER BY jahr",
		);
		const jahreIndex = await zeilenGelesen(
			"SELECT strftime('%Y', earned_at) AS jahr, COUNT(*) AS anzahl FROM trophy INDEXED BY idx_trophy_erspielt " +
				"WHERE earned = 1 AND earned_at IS NOT NULL GROUP BY jahr ORDER BY jahr",
		);

		// Das LAUFENDE Jahr allein - die einzige Zahl, die sich noch aendert.
		// Vergangene Jahre stehen seit der Nachbesserung vom 01.10.2026 im
		// Zwischenspeicher, und nur diese Abfrage laeuft beim Dashboard mit.
		const jahrLaufend = await zeilenGelesen(
			"SELECT COUNT(*) AS n FROM trophy WHERE earned = 1 AND earned_at >= ? AND earned_at < ?",
			"2026-01-01",
			"2027-01-01",
		);

		/*
		 * Die GANZE Feed-Route, nicht nur ihre Abfrage.
		 *
		 * Am 01.10.2026 war genau das der Fehler: Gemessen war die
		 * Feed-Abfrage (183 Zeilen), die Route machte aber noch eine zweite -
		 * "ist die Erstbefuellung durch?" - und die las mit `COUNT(*) FROM
		 * trophy` den ganzen Bestand mit. Bei jedem Oeffnen des Dashboards.
		 * Auf der Uhr standen 4,16 von 5 Mio. gelesenen Zeilen.
		 */
		const feedStand = await zeilenGelesen(
			"SELECT COUNT(*) AS gesamt, " +
				`SUM(trophies_synced_at IS NULL OR trophies_synced_sum <> ${summe}) AS offen ` +
				"FROM trophy_progress",
		);
		const feedRoute = feed + feedStand;

		/*
		 * Und die Route selbst, ueber `routeGelesen` (Stufe f2d): Die Summe
		 * oben ist eine Abschrift und kennt weder die Platin-Abfrage noch das
		 * Aenderungsprotokoll. Dazu 4 000 Ereignisse wie in der Messung von
		 * Stufe 16, die das Protokoll danach wieder leert.
		 */
		const ereignis = env.DB.prepare(
			"INSERT INTO game_event (source, game_id, release_id, label, kind, field, old_value, new_value) " +
				"VALUES ('nutzer', ?, ?, 'Spiel', 'status_geaendert', 'status', 'am_spielen', 'pausiert')",
		);
		const ereignisse = Array.from({ length: 4_000 }, (_, i) => ereignis.bind((i % listen.length) + 1, releaseVon((i % listen.length) + 1)));
		for (let i = 0; i < ereignisse.length; i += 200) await env.DB.batch(ereignisse.slice(i, i + 200));
		const feedGanz = await routeGelesen("/api/feed");
		// Der Desktop fragt nach der Obergrenze (Stufe f2d), und mehr als die
		// gibt es nicht - auch wenn jemand mehr verlangt.
		const feedDesktop = await routeGelesen(`/api/feed?anzahl=${FEED_HOECHSTENS}`);
		const feedUeber = await routeGelesen("/api/feed?anzahl=500");
		await env.DB.prepare("DELETE FROM game_event").run();

		console.info({ jeSpiel, auswahlOffen, auswahlLeer, feed, feedRoute, feedGanz, feedDesktop, feedUeber, jahre, jahreIndex, jahrLaufend });

		// Je Spiel die Groessenordnung einer Liste, nicht der Tabelle.
		expect(jeSpiel).toBeLessThan(300);
		// Die Auswahl liest trophy_progress, nicht trophy - im Dauerbetrieb
		// einmal die Listentabelle, 36-mal je Nacht also rund 15 000 Zeilen.
		expect(auswahlOffen).toBeLessThan(50);
		expect(auswahlLeer).toBeLessThan(listen.length + 50);
		expect(auswahlLeer * cronFenster(CRON_PSN).aufrufe).toBeLessThan(20_000);
		// Der Feed bleibt im Fenster statt im Bestand - und die Route auch:
		// Sie darf den Bestand nicht ein zweites Mal durchzaehlen.
		expect(feed).toBeLessThan(2_000);
		expect(feedRoute).toBeLessThan(2_000);
		// Die ganze Route, am Handy und am Desktop. Die Trophaeen-Abfrage liest
		// ihr Zeitfenster ohnehin ganz (GROUP BY vor dem LIMIT); mit der
		// Anzahl wachsen nur Protokoll und Platin, um je eine Zeile.
		expect(feedGanz).toBeLessThan(2_000);
		expect(feedDesktop).toBeLessThan(feedGanz + 100);
		expect(feedUeber).toBe(feedDesktop);
		/*
		 * Die Jahre muessen jede erspielte Trophaee ansehen - das ist der Zweck
		 * der Zahl, und ein Indexhinweis aendert daran nichts (beides gemessen
		 * am 01.10.2026: 18 060 so wie so). Genau deshalb haengen sie an einer
		 * EIGENEN Route und werden erst beim Aufklappen geholt: Im Batch des
		 * Dashboards waeren sie die teuerste Abfrage der ersten Seite nach
		 * jedem Start (die uebrigen zusammen lesen 6 840).
		 */
		expect(jahre).toBeGreaterThan(listen.length * 20);
		expect(jahreIndex).toBe(jahre);
		// Das laufende Jahr bleibt dagegen ein Bereich, kein Lauf ueber alles.
		expect(jahrLaufend).toBeLessThan(jahre / 4);
	});

	it("misst Auffrisch- und Disc-Auswahl mit Arbeit und ihre Zaehlungen (Stufe 18s)", async () => {
		// 150 Spiele faellig: drei Portionen Auffrischen, darunter nie gestempelte.
		const repos = createRepositories(env.DB, env.NPSSO_KEY).igdb;
		const mitZaehler = async (f: (r: typeof repos) => Promise<unknown>) => {
			const zaehler = zaehlendeDb(env.DB);
			await f(createRepositories(zaehler.db, env.NPSSO_KEY).igdb);
			return zaehler.gelesen();
		};
		const leer = { discZaehlung: await mitZaehler((r) => r.discZaehlung()) };
		await env.DB.batch([
			env.DB.prepare("UPDATE game SET igdb_synced_at = CASE WHEN id % 10 = 0 THEN NULL ELSE datetime('now', '-9 days') END WHERE id <= 150"),
			env.DB.prepare("UPDATE release SET physical_checked_at = NULL"),
		]);
		const auffrischen = repos.zumAuffrischenBaustein(AUFFRISCHEN_JE_AUFRUF, AUFFRISCH_FRIST_TAGE);
		expect(await einzeln(env.DB, auffrischen)).toHaveLength(AUFFRISCHEN_JE_AUFRUF);
		const arbeit = {
			auffrischen: await bausteinGelesen(auffrischen),
			auffrischenOhneFrist: await bausteinGelesen(repos.zumAuffrischenBaustein(AUFFRISCHEN_JE_AUFRUF)),
			auffrischenVonHand: await mitZaehler((r) => r.zumAuffrischenVor("2099-01-01 00:00:00", AUFFRISCHEN_JE_AUFRUF)),
			auffrischOffen: await mitZaehler((r) => r.auffrischOffen("2099-01-01 00:00:00")),
			disc: await bausteinGelesen(repos.zurDiscPruefungBaustein(AUFFRISCHEN_JE_AUFRUF)),
			discZaehlung: await mitZaehler((r) => r.discZaehlung()),
		};
		console.info({ auswahlenArbeit: arbeit, leer });

		// Vor 18s: 628, 956, 956, 399 und im Leerlauf der Zaehlung 1 935. Was an
		// der Zaehlung bleibt, ist `discBelegt` - ein Scan ueber 490 Releases.
		expect(arbeit.auffrischen).toBeLessThan(200);
		expect(arbeit.auffrischenOhneFrist).toBeLessThan(80);
		expect(arbeit.auffrischenVonHand).toBeLessThan(200);
		expect(arbeit.disc).toBeLessThan(320);
		expect(arbeit.discZaehlung).toBeLessThan(1_100);
		expect(leer.discZaehlung).toBeLessThan(550);

		await env.DB.batch(grundzustand());
	});

	it("misst einen Leerlauf-Aufruf der Automatik (Stufe 18)", async () => {
		// Alles verknuepft und frisch, fuenf Laeufe in der Historie: Der Cron
		// findet nichts zu tun. 36 Aufrufe je Nacht - die Summe der Abfragen
		// eines Leerlaufs mal 36 muss weit unter dem Tagesbudget bleiben.
		await env.DB.batch([
			// Seit 18s mit dem Grundzustand statt lauter 'ja' und Stempeln von
			// heute: 165 'unbekannt', alle Stempel jung - nichts faellig, aber die
			// Auswahlen sehen, was sie in der Produktion sehen.
			...grundzustand(),
			// Auch der Marktschritt hat nichts zu tun: alles heute gestempelt.
			marktGestempelt(),
			// Store, Einzeltrophaeen: alles gestempelt, nichts offen (Stufe 18j -
			// bis dahin lief die Messung ohne Zugang und kam gar nicht bis zu den
			// Einzeltrophaeen; die lasen in der Produktion 430 Zeilen je Aufruf).
			env.DB.prepare("UPDATE release SET store_geprueft_am = datetime('now')"),
			env.DB.prepare(
				"UPDATE trophy_progress SET trophies_synced_at = datetime('now'), trophies_synced_sum = " +
					"earned_bronze + earned_silver + earned_gold + earned_platinum + defined_bronze + defined_silver + defined_gold + defined_platinum",
			),
			// Die Einstellungen, die jeder Aufruf liest, stehen in der Produktion
			// immer da - ohne sie laesen sie hier null Zeilen. Alle Staende von
			// heute: Die Kette hat ihre Arbeit getan.
			env.DB.prepare("INSERT OR REPLACE INTO app_setting (key, value) VALUES (?, ?), (?, ?), (?, ?), (?, ?), (?, ?), (?, ?), (?, ?)").bind(
				"cron_verlauf",
				"",
				"cron_stand",
				"{}",
				"trophaeen_jahre",
				JSON.stringify({ standAm: HEUTE_UTC, jahre: [] }),
				"trophaeen_level",
				JSON.stringify({ level: 1, punkte: 1, bisNaechstes: 1, prozent: 1, standAm: HEUTE_UTC }),
				"psn_spielzeit_stand",
				`${HEUTE_UTC}:-1`,
				"psn_besitz_stand",
				// Seit Stufe 18t mit der Menge der Listen ohne Release, die der
				// letzte Lauf sah - sonst waere die Kaufliste faellig.
				JSON.stringify({ fertigAm: HEUTE_UTC, ohneRelease: ["NPWR1"] }),
				// Seit 18o-b: Die lokale Spielzeit-Zuordnung hat jedes Release
				// gesehen. Der Lage-Batch liest dafuer die hoechste Release-Id.
				SCHLUESSEL_SPIELZEIT_ZUORDNUNG,
				JSON.stringify({ release: Math.max(...RELEASE_IDS), fertigAm: HEUTE_UTC }),
			),
			// Wie in der Produktion am 27.11.2026: eine Liste ohne Release. Der
			// Ausloeser der Kaufliste (Stufe 18t) liest sie in jedem PSN-Aufruf.
			env.DB.prepare("UPDATE trophy_progress SET release_id = NULL WHERE np_communication_id = 'NPWR1'"),
			env.DB.prepare("DELETE FROM psn_sync_run"),
			...Array.from({ length: 5 }, (_, i) =>
				env.DB.prepare(
					"INSERT INTO psn_sync_run (started_at, finished_at, status, next_offset, started_by) VALUES (datetime('now', ?), datetime('now', ?), 'erfolg', 0, 'cron')",
				).bind(`-${i} days`, `-${i} days`),
			),
		]);
		// Fuenf Seiten je Lauf, alle normalisiert - der Stand einer echten Nacht.
		await env.DB.batch(
			(await env.DB.prepare("SELECT id FROM psn_sync_run").all<{ id: number }>()).results.flatMap((l) =>
				Array.from({ length: 5 }, (_, i) =>
					env.DB.prepare(
						"INSERT INTO psn_raw_response (sync_run_id, endpoint, payload, fetched_at, normalized_at) " +
							"VALUES (?, ?, '[]', datetime('now'), datetime('now'))",
					).bind(l.id, `/trophyTitles?offset=${i * 100}`),
				),
			),
		);

		// Die beiden Auswahlen einzeln, aus dem Code. Die Produktion las vor 18s
		// im Leerlauf 479 (Auffrischen) und 1 445 (Disc), dieser Test 479 und 1 446.
		const igdbRepo = createRepositories(env.DB, env.NPSSO_KEY).igdb;
		const auffrischen = igdbRepo.zumAuffrischenBaustein(AUFFRISCHEN_JE_AUFRUF, AUFFRISCH_FRIST_TAGE);
		const disc = igdbRepo.zurDiscPruefungBaustein(AUFFRISCHEN_JE_AUFRUF);
		expect(await einzeln(env.DB, auffrischen)).toEqual([]);
		expect(await einzeln(env.DB, disc)).toEqual([]);
		const auswahlen = { auffrischen: await bausteinGelesen(auffrischen), disc: await bausteinGelesen(disc) };
		console.info({ auswahlenLeerlauf: auswahlen });
		expect(auswahlen.auffrischen).toBeLessThan(10);
		expect(auswahlen.disc).toBeLessThan(10);

		// Der Ausloeser der Kaufliste (Stufe 18t) aus dem Code: ueber den
		// Teilindex `idx_trophy_unmatched` so viele Zeilen wie Listen ohne
		// Release, nicht 431.
		const ohneReleaseBaustein = createRepositories(env.DB, env.NPSSO_KEY).trophaeen.listenOhneReleaseBaustein();
		expect(await einzeln(env.DB, ohneReleaseBaustein)).toEqual(["NPWR1"]);
		const ohneRelease = await bausteinGelesen(ohneReleaseBaustein);
		console.info({ ohneReleaseLeerlauf: ohneRelease });
		expect(ohneRelease).toBeLessThanOrEqual(3);

		// Mit Zugang, sonst kaeme der PSN-Leerlauf nicht bis Spielzeit, Kaufliste,
		// Einzeltrophaeen und Level.
		await createRepositories(env.DB, env.NPSSO_KEY).credentials.npssoSpeichern(new Geheimnis("npsso-test"));

		// Seit Stufe 18j durch den ECHTEN Einstieg gemessen, mit einer D1, die
		// `meta.rows_read` aller Anweisungen summiert - nicht als Summe
		// nachgebauter Einzelabfragen. Die Summe fehlte bis 18g die
		// Marktauswahl, bis 18j die Einzeltrophaeen; beide liefen in jedem
		// Leerlauf mit. "Gemessen wird die Route, nicht die Abfrage."
		const aufruf = async (cron: string) => {
			const zaehler = zaehlendeDb(env.DB);
			await createScheduled(
				() => erstellePsnClient(fakeFetch([]).fetch),
				() => fakeIgdb([[]], { zugang: null }).client,
			)({ scheduledTime: Date.now(), cron, noRetry() {} }, { ...env, DB: zaehler.db }, createExecutionContext());
			return { aufrufe: zaehler.aufrufe(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		};
		// Der erste Wartungsaufruf der Nacht raeumt die Rohantworten der aelteren
		// Laeufe ab (geloescht=10) - das ist Arbeit. Gemessen wird der danach.
		await aufruf(CRON_WARTUNG);
		const psn = await aufruf(CRON_PSN);
		const wartung = await aufruf(CRON_WARTUNG);
		const verlauf = await createRepositories(env.DB, env.NPSSO_KEY).sync.cronVerlauf();
		// Beide waren wirklich Leerlauf - sonst misst die Zahl etwas anderes.
		expect(verlauf.slice(0, 2).map((z) => z.replace(/^\S+ \S+ /, ""))).toEqual([
			"cron: nichts bereich=wartung",
			"cron: nichts bereich=psn",
		]);

		const leerlaufPsn = psn.gelesen;
		const leerlaufWartung = wartung.gelesen;
		const nacht = leerlaufPsn * cronFenster(CRON_PSN).aufrufe + leerlaufWartung * cronFenster(CRON_WARTUNG).aufrufe;
		// Geschrieben wird je Aufruf: Marke setzen, Verlauf, Marke weg, Stand -
		// die Schreibgrenze von 100 000 Zeilen am Tag ist die engere (CLAUDE.md).
		const geschriebenJeNacht =
			psn.geschrieben * cronFenster(CRON_PSN).aufrufe + wartung.geschrieben * cronFenster(CRON_WARTUNG).aufrufe;
		console.info({ psn, wartung, leerlaufPsn, leerlaufWartung, nacht, geschriebenJeNacht });

		// Zwei D1-Aufrufe je Leerlauf: der Lage-Batch und der Ausgang (18j).
		expect(psn.aufrufe).toBe(2);
		expect(wartung.aufrufe).toBe(2);
		// Gemessen bis Stufe 18d: 2 241 Zeilen in einem Aufruf, der alles tat;
		// die Aufteilung in 18e nahm dem PSN-Fenster die drei teuren Abfragen.
		// Seit 18g zaehlt die Summe die Marktauswahl mit (430 Zeilen, obwohl
		// nichts faellig ist - ein Fall fuer den Markt-Nachtrag 20i), seit 18j
		// den PSN-Leerlauf mit Zugang, und die Einzeltrophaeen-Auswahl liest
		// ueber die Teilindizes aus Migration 0034 nichts mehr. Seit 18s tun es
		// Auffrischen und Disc ebenso (0036, 0039): 74 statt 1 995 Zeilen je
		// Wartungsaufruf, 3 288 statt 49 392 je Nacht. Die Grenzen reissen, wenn
		// eine der beiden auf die alte Abfrage zurueckfaellt. Seit 18o-b liest
		// die Wartung dazu die hoechste Release-Id fuer die Spielzeit-Zuordnung:
		// 77 statt 74 Zeilen, weiter zwei Aufrufe (gemessen am 04.12.2026).
		expect(leerlaufPsn).toBeLessThan(100);
		expect(leerlaufWartung).toBeLessThan(100);
		expect(nacht).toBeLessThan(4_000);
		expect(geschriebenJeNacht).toBeLessThan(1_000);

		// Die Betriebswarnungen (Stufe 18m) laufen bei JEDEM Oeffnen des
		// Dashboards - gemessen als Route, im Stand nach einer Nacht: Stand des
		// Crons geschrieben, Zugang da, fuenf Nacht-Syncs. Die Zeitreihe der
		// Zugaenge liest sie seit 18m-c nicht mehr (Lebensdauer entfallen).
		const warnZaehler = zaehlendeDb(env.DB);
		const warnAntwort = await createApp().request("/api/betrieb/warnungen", undefined, { ...env, DB: warnZaehler.db });
		expect(warnAntwort.status).toBe(200);
		const betrieb = { aufrufe: warnZaehler.aufrufe(), gelesen: warnZaehler.gelesen() };
		console.info({ betrieb });
		expect(betrieb.aufrufe).toBe(1);
		expect(betrieb.gelesen).toBeLessThan(30);

		// Der Zaehler des IGDB-Auffrischens (Stufe 18n) laeuft vor jedem
		// arbeitenden Aufruf und zaehlt die verknuepften Spiele - ueber den
		// Teilindex aus 0036, also hoechstens so viele Zeilen wie Spiele,
		// nie die ganze Tabelle doppelt. Die Warnung oben liest den aeltesten
		// Stempel ueber denselben Index: eine Zeile, deshalb blieb sie unter 30.
		const verknuepft = (await env.DB.prepare("SELECT COUNT(*) AS n FROM game WHERE igdb_id IS NOT NULL").first<{ n: number }>())!.n;
		const zaehlZaehler = zaehlendeDb(env.DB);
		await createRepositories(zaehlZaehler.db, env.NPSSO_KEY).igdb.auffrischAufrufZaehlen(SCHLUESSEL_AUFFRISCHEN, "2026-10-24");
		const auffrischZaehler = { aufrufe: zaehlZaehler.aufrufe(), gelesen: zaehlZaehler.gelesen(), verknuepft };
		console.info({ auffrischZaehler });
		expect(auffrischZaehler.aufrufe).toBe(1);
		expect(auffrischZaehler.gelesen).toBeLessThanOrEqual(verknuepft + 2);
		await env.DB.prepare("DELETE FROM app_setting WHERE key = ?").bind(SCHLUESSEL_AUFFRISCHEN).run();

		await env.DB.batch([
			env.DB.prepare("DELETE FROM psn_zugang"),
			env.DB.prepare("UPDATE release SET markt_geprueft_am = NULL"),
			...grundzustand(),
			env.DB.prepare("DELETE FROM psn_raw_response"),
			env.DB.prepare("DELETE FROM psn_sync_run"),
			env.DB.prepare(
				"DELETE FROM app_setting WHERE key IN ('cron_verlauf', 'cron_stand', 'trophaeen_jahre', 'trophaeen_level', 'psn_spielzeit_stand', 'psn_spielzeit_runde', 'psn_besitz_stand', 'psn_spielzeit_zuordnung')",
			),
			env.DB.prepare("DELETE FROM app_setting WHERE key >= 'cron_begonnen' AND key < 'cron_begonnen;'"),
			env.DB.prepare("DELETE FROM psn_credentials"),
			env.DB.prepare("UPDATE release SET store_geprueft_am = NULL"),
			env.DB.prepare("UPDATE trophy_progress SET trophies_synced_at = NULL, trophies_synced_sum = NULL"),
			env.DB.prepare("UPDATE trophy_progress SET release_id = ? WHERE np_communication_id = 'NPWR1'").bind(releaseVon(1)),
		]);
	});

	it("misst die Wiederholung der Normalisierung (Refactoring o)", async () => {
		// Rund ein Jahr Laeufe, Rohseiten nur noch bei den juengsten drei.
		await env.DB.batch([
			env.DB.prepare("DELETE FROM psn_raw_response"),
			env.DB.prepare("DELETE FROM psn_sync_run"),
			...Array.from({ length: 400 }, (_, i) =>
				env.DB.prepare(
					"INSERT INTO psn_sync_run (id, started_at, finished_at, status, phase, next_offset) VALUES (?, datetime('now'), datetime('now'), 'erfolg', 'normalisierung', 0)",
				).bind(i + 1),
			),
			...Array.from({ length: 15 }, (_, i) =>
				env.DB.prepare(
					"INSERT INTO psn_raw_response (sync_run_id, endpoint, payload, fetched_at, normalized_at) VALUES (?, '/x', '[]', datetime('now'), datetime('now'))",
				).bind(398 + (i % 3)),
			),
		]);
		try {
			const r = await routeGemessen("/api/sync/normalize", { method: "POST" });
			console.info({ normalisierungWiederholen: r });
			expect(r.aufrufe).toBe(1);
			expect(r.anweisungen).toBe(3);
			// Dreimal "laeuft schon einer?" ueber alle Laeufe, dazu die Rohseiten.
			expect(r.gelesen).toBeLessThan(1_400);
			expect(r.geschrieben).toBeLessThan(10);
		} finally {
			await env.DB.batch([env.DB.prepare("DELETE FROM psn_raw_response"), env.DB.prepare("DELETE FROM psn_sync_run")]);
		}
	});

	/**
	 * Der Preisverlauf des Diagramms (Stufe 20f).
	 *
	 * Gemessen wird gegen den Stand in EINEM JAHR, nicht gegen den von
	 * heute: Am 11.10.2026 hat die groesste Reihe 7 Punkte, bei 157 neuen
	 * Zeilen je Tag ueber 366 Reihen sind es in einem Jahr rund 150 je
	 * Reihe (Abschnitt 6). Die Verdichtung aendert daran nichts - sie
	 * verkleinert die ANTWORT, nicht die gelesenen Zeilen.
	 */
	it("misst den Preisalarm: Portionen mit Lage, Glocke und Spieldetail (Stufe 20g)", async () => {
		// Der Stand in einem Jahr, grosszuegig: 60 offene Wuensche (heute 60)
		// mit je drei Reihen zu 120 Punkten, dazu 200 quittierte Meldungen und
		// fuenf offene. Die Schreibrouten laufen je Portion - bei 431 Faelligen
		// rund 87-mal je Tag; die Glocke bei jedem Oeffnen des Dashboards.
		await env.DB.batch([
			env.DB.prepare("DELETE FROM plan_entry"),
			env.DB.prepare("DELETE FROM price_snapshot"),
			env.DB.prepare("DELETE FROM preis_alarm"),
		]);
		const wunsch = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, origin, status) VALUES ('wunsch', ?, 'manuell', 'offen')");
		// Store-Punkte mit Produkt-Id (20j-d): der Stand nach dem ersten Lauf.
		const punkt = env.DB.prepare(
			"INSERT INTO price_snapshot (release_id, channel, kanal, source, price_cents, ebay_item_id, captured_at, product_id) " +
				"VALUES (?, ?, ?, 'ebay', ?, ?, datetime('now', '-' || ? || ' days'), CASE WHEN ?2 = 'psn_store' THEN 'EP9000-CUSA13323_00-GHOSTSHIP0000000' END)",
		);
		const alarm = env.DB.prepare(
			"INSERT INTO preis_alarm (release_id, kanal, art, reihe, preis_cents, vorher_cents, erstellt_am, aktualisiert_am, quittiert_am) " +
				"VALUES (?, 'gebraucht', 'tief', 'markt', 900, 1000, datetime('now'), datetime('now'), ?)",
		);
		const anweisungen: D1PreparedStatement[] = [];
		for (let spiel = 1; spiel <= 60; spiel++) {
			const r = releaseVon(spiel);
			anweisungen.push(wunsch.bind(r));
			for (let t = 0; t < 120; t++) {
				anweisungen.push(punkt.bind(r, "gebraucht", "haendler", 3_000 - t, `22${r}${t}`, t * 3));
				anweisungen.push(punkt.bind(r, "gebraucht", "markt", 3_000 - t, `11${r}${t}`, t * 3));
				anweisungen.push(punkt.bind(r, "psn_store", null, 6_000 - t, null, t * 3));
			}
		}
		// Je Release zwei alte Zuordnungswechsel und zehn andere Ereignisse:
		// Die Lage blendet Store-Punkte vor dem letzten Wechsel aus (06.12.2026)
		// und liest dafuer die Ereignisse des Release ueber idx_event_release.
		const ereignis = env.DB.prepare(
			"INSERT INTO game_event (release_id, source, label, kind, field, occurred_at) VALUES (?, 'sync', 'x', ?, ?, datetime('now', '-' || ? || ' days'))",
		);
		for (let spiel = 1; spiel <= 60; spiel++) {
			anweisungen.push(ereignis.bind(releaseVon(spiel), "release_geaendert", "psn_product_id", 400));
			anweisungen.push(ereignis.bind(releaseVon(spiel), "release_geaendert", "psn_product_id", 380));
			for (let i = 0; i < 10; i++) anweisungen.push(ereignis.bind(releaseVon(spiel), "status_geaendert", "play_status", i));
		}
		for (let i = 0; i < 200; i++) anweisungen.push(alarm.bind(releaseVon((i % 60) + 1), "2026-01-01 00:00:00"));
		for (let r = 1; r <= 5; r++) anweisungen.push(alarm.bind(releaseVon(r), null));
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));
		await env.DB.prepare("UPDATE release SET physical_release_status = 'ja' WHERE game_id <= 30").run();
		await env.DB.prepare("UPDATE release SET physical_release_status = 'nein' WHERE game_id > 30 AND game_id <= 60").run();

		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([[]], { zugang: null }).client,
		);
		const route = async (pfad: string, koerper?: unknown) => {
			const zaehler = zaehlendeDb(env.DB);
			const antwort = await app.request(
				pfad,
				koerper === undefined
					? undefined
					: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) },
				{ ...env, DB: zaehler.db },
			);
			return { antwort: (await antwort.json()) as Record<string, unknown>, aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
		};
		const preis = (cents: number, item: string) => ({
			anbieter: "x",
			angebot: { titel: "Spiel PS4", preisCents: cents, zustand: "Gut", verkaeufer: null, url: "https://www.ebay.de/itm/1", itemId: item },
		});
		const markt = (ids: number[], cents: number) =>
			route("/api/sync/markt/ergebnisse", {
				ergebnisse: ids.map((id) => ({
					releaseId: id,
					rohangebote: 3,
					angebote: {
						haendler: { preis: preis(cents, `33${id}`), beleg: preis(cents, `33${id}`) },
						markt: { preis: preis(cents, `44${id}`), beleg: preis(cents, `44${id}`) },
					},
				})),
			});
		// Mit Absicht und Geschichte, jede meldet (Allzeittief): der teuerste Fall.
		const mitAlarm = await markt([6, 7, 8, 9, 10].map(releaseVon), 1_000);
		// Ohne Absicht: der haeufige Fall, 371 von 431 - die Lage darf nichts kosten.
		const ohneAbsicht = await markt([101, 102, 103, 104, 105].map(releaseVon), 1_000);
		const store = await route("/api/sync/store/ergebnisse", {
			// Die Haelfte mit einer hoeheren Fassung (20j-d) - der teurere Fall.
			ergebnisse: [31, 32, 33, 34, 35, 36, 37, 38, 39, 40].map((id) => ({
				releaseId: releaseVon(id),
				preis: {
					produktId: "EP9000-CUSA13323_00-GHOSTSHIP0000000",
					produktName: "Spiel",
					preisCents: 1999,
					grundpreisCents: id % 2 === 0 ? 4999 : 1999,
					waehrung: "EUR",
					istSale: id % 2 === 0,
					imPlusKatalog: false,
					...(id % 2 === 0 ? { hoeher: { produktId: "EP9000-CUSA13323_00-GHOSTSHIPDELUXE0", produktName: "Spiel Deluxe", eigenCents: 2999 }, eigenGrundspiel: true } : {}),
				},
			})),
		});
		const glocke = await route("/api/preisalarme");
		const detail = await route("/api/games/6");
		// Das Feld "Preisalarm unter": Verlauf und frueher Gemeldetes in einem Batch.
		const preise = await route(`/api/releases/${releaseVon(6)}/preise`);
		const gemeldet = await zeilenGelesen(GEMELDET_SQL, releaseVon(6));
		const gemeldetLeer = await zeilenGelesen(GEMELDET_SQL, 4711);
		const ohne = (r: Awaited<ReturnType<typeof route>>) => ({ ...r, antwort: undefined });
		console.info({
			preisalarmMarkt: ohne(mitAlarm),
			preisalarmMarktOhneAbsicht: ohne(ohneAbsicht),
			preisalarmStore: ohne(store),
			preisalarmGlocke: ohne(glocke),
			preisalarmDetail: ohne(detail),
			preisalarmPreise: ohne(preise),
			gemeldet,
			gemeldetLeer,
		});

		expect(mitAlarm.antwort).toMatchObject({ geprueft: 5, preisalarme: 5 });
		expect(mitAlarm.aufrufe).toBe(2);
		expect(mitAlarm.anweisungen).toBeLessThanOrEqual(50);
		expect(store.antwort).toMatchObject({ geprueft: 10, preisalarme: 10 });
		expect(store.aufrufe).toBe(2);
		expect(store.anweisungen).toBeLessThanOrEqual(50);
		// Fuenf schon offene, fuenf aus dem Markt, zehn aus dem Store.
		expect((glocke.antwort.alarme as unknown[]).length).toBe(20);
		// Gemessen am 30.10.2026 in diesem Bestand: 1 400 (Markt, fuenf
		// Releases zu je 240 Gebrauchtpunkten - die Lage liest die Punkte der
		// Reihen, und die wachsen mit jedem Preiswechsel), 130 ohne Absicht,
		// 1 500 Store, 100 Glocke, 42 Spieldetail. Heute (30.10.) haben die
		// Reihen der offenen Absichten im Mittel 13 Punkte, nicht 120.
		expect(mitAlarm.gelesen).toBeLessThan(2_000);
		// Dieselbe Grenze wie die Portion aus Stufe 20i: Ohne offene Absicht
		// kostet die Lage praktisch nichts.
		expect(ohneAbsicht.gelesen).toBeLessThan(500);
		expect(store.gelesen).toBeLessThan(2_000);
		expect(glocke.gelesen).toBeLessThan(300);
		expect(detail.gelesen).toBeLessThan(100);
		expect(preise.aufrufe).toBe(1);
		expect(gemeldet).toBeLessThan(30);
		expect(gemeldetLeer).toBeLessThan(5);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM plan_entry"),
			env.DB.prepare("DELETE FROM price_snapshot"),
			env.DB.prepare("DELETE FROM preis_alarm"),
			env.DB.prepare("DELETE FROM market_offer"),
			env.DB.prepare("DELETE FROM game_event"),
			env.DB.prepare(
				"UPDATE release SET markt_geprueft_am = NULL, markt_rohangebote = NULL, " +
					"store_geprueft_am = NULL, psn_product_id = NULL, store_price_cents = NULL, store_base_price_cents = NULL, store_befund = NULL, store_produkt_name = NULL",
			),
			...grundzustand(),
		]);
	});

	it("misst den Preisverlauf eines Release (Stufe 20f)", async () => {
		await env.DB.prepare("DELETE FROM price_snapshot").run();
		await env.DB.prepare("DELETE FROM market_offer_verworfen").run();
		// Drei Reihen à 150 Punkte an EINEM Release - der Stand in einem Jahr.
		// Dazu Punkte an 40 weiteren Releases, damit der Index etwas zu
		// trennen hat und die Messung nicht nur eine leere Tabelle sieht.
		const punkte: D1PreparedStatement[] = [];
		for (let t = 0; t < 150; t++) {
			for (const [kanal, channel] of [["haendler", "gebraucht"], ["markt", "gebraucht"], [null, "psn_store"]] as const) {
				punkte.push(
					env.DB.prepare(
						"INSERT INTO price_snapshot (release_id, channel, kanal, source, price_cents, ebay_item_id, captured_at) " +
							`VALUES (${releaseVon(1)}, ?, ?, 'ebay', ?, ?, datetime('now', '-' || ? || ' days'))`,
					).bind(channel, kanal, 1_000 + t, kanal === null ? null : `11${1_000_000 + t}`, t * 2),
				);
			}
		}
		for (let i = 2; i <= 41; i++) {
			punkte.push(
				env.DB.prepare(
					"INSERT INTO price_snapshot (release_id, channel, kanal, source, price_cents, captured_at) " +
						"VALUES (?, 'gebraucht', 'markt', 'ebay', 999, datetime('now', '-1 days'))",
				).bind(releaseVon(i)),
			);
		}
		for (let i = 0; i < punkte.length; i += 200) await env.DB.batch(punkte.slice(i, i + 200));
		// Eine Sperrliste, die weit ueber dem liegt, was nach Monaten zu
		// erwarten ist - am 11.10.2026 stehen dort zwei Zeilen.
		const sperren: D1PreparedStatement[] = [];
		for (let i = 0; i < 40; i++) {
			sperren.push(
				env.DB.prepare(
					"INSERT INTO market_offer_verworfen (release_id, ebay_item_id, titel, preis_cents, verworfen_am) " +
						`VALUES (${releaseVon(1)}, ?, 'Nur Disc', ?, datetime('now'))`,
				).bind(`99${1_000_000 + i}`, 500 + i),
			);
		}
		await env.DB.batch(sperren);
		// Ausblenden vor dem letzten Zuordnungswechsel (06.12.2026): Das
		// Release traegt drei Wechsel und 60 andere Ereignisse - die
		// Unterabfrage liest sie ueber idx_event_release, einmal, nicht je Punkt.
		const ereignis = env.DB.prepare(
			"INSERT INTO game_event (release_id, source, label, kind, field, occurred_at) VALUES (?, 'nutzer', 'x', ?, ?, datetime('now', '-' || ? || ' days'))",
		);
		await env.DB.batch([
			...[400, 350, 310].map((t) => ereignis.bind(releaseVon(1), "release_geaendert", "psn_product_id", t)),
			...Array.from({ length: 60 }, (_, i) => ereignis.bind(releaseVon(1), "status_geaendert", "play_status", i)),
		]);

		const verlauf = await zeilenGelesen(ROHPUNKTE_SQL, releaseVon(1), releaseVon(1));
		const verlaufLeer = await zeilenGelesen(ROHPUNKTE_SQL, 4711, 4711);
		console.info({ verlauf, verlaufLeer });
		// Der letzte Zuordnungswechsel (06.12.2026) ist eine NICHT korrelierte
		// Unterabfrage ueber idx_event_release: einmal je Aufruf, nicht je
		// Punkt. Gegen die Produktion am 06.12.2026 derselbe Plan.
		const plan = (await env.DB.prepare(`EXPLAIN QUERY PLAN ${ROHPUNKTE_SQL}`).bind(1, 1).all<{ detail: string }>()).results.map((z) => z.detail);
		expect(plan).toContain("SEARCH e USING INDEX idx_event_release (release_id=?)");
		expect(plan.some((z) => /^SCALAR SUBQUERY \d+$/.test(z))).toBe(true);

		// 450 Punkte, und je Punkt zwei Index-Lookups auf die Sperrliste.
		// Heute gegen die Produktion gemessen: 38 Zeilen fuer das Release
		// mit den meisten Punkten (12 Punkte in 3 Reihen). Die Route wird
		// nur im Spieldetail aufgerufen, auf Klick, nicht im Cron.
		expect(verlauf).toBeLessThan(2_500);
		// Ein Release ohne Punkte darf nichts kosten - das ist der haeufigere
		// Fall (225 von 490 am 11.10.2026).
		expect(verlaufLeer).toBeLessThan(20);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM price_snapshot"),
			env.DB.prepare("DELETE FROM market_offer_verworfen"),
			env.DB.prepare("DELETE FROM game_event"),
		]);
	});

	it(`beantwortet die Exportrouten bei ${LISTEN} Listen`, async () => {
		for (const pfad of ["/api/export/backup.json", "/api/export/sammlung.csv", "/api/export/trophaeen.csv"]) {
			const antwort = await SELF.fetch(`${B}${pfad}`);
			expect(antwort.status, pfad).toBe(200);
		}
	});
});

/**
 * Eine Huelle, mehrere Spiele (Nachtrag f1h): der Lookup nach `ean`
 * (idx_physical_copy_ean, Migration 0042), die Lage vor dem Zuordnen, das
 * Spieldetail mit "gleiche Huelle wie" und die Huellenzaehlung des
 * Dashboards. Bestand: 150 Discs mit eigenem Code, dazu drei Collections mit
 * je zwei Spielen - mehr als die 53 der Produktion vom 28.11.2026.
 */
describe("Huellen mit mehreren Spielen (Nachtrag f1h)", () => {
	/** Ein EAN-13 mit gueltiger Pruefziffer - die Route prueft sie. */
	const ean = (n: number) => {
		const basis = `4000000${String(n).padStart(5, "0")}`;
		const summe = basis.split("").reduce((a, z, i) => a + Number(z) * (i % 2 ? 3 : 1), 0);
		return basis + ((10 - (summe % 10)) % 10);
	};
	const COLLECTION = [ean(90001), ean(90002), ean(90003)];

	const route = async (pfad: string, koerper?: unknown) => {
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([[]], { zugang: null }).client,
		);
		const zaehler = zaehlendeDb(env.DB);
		const antwort = await app.request(
			pfad,
			koerper === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) },
			{ ...env, DB: zaehler.db },
		);
		return { status: antwort.status, antwort: (await antwort.json()) as any, aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
	};

	it("liest beim Scan, beim Zuordnen und im Spieldetail nur die Huelle, nicht alle Discs", async () => {
		const disc = env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (?, ?)");
		const anweisungen: D1PreparedStatement[] = [];
		for (let i = 1; i <= 150; i++) anweisungen.push(disc.bind(releaseVon(i), ean(i)));
		COLLECTION.forEach((code, k) => {
			anweisungen.push(disc.bind(releaseVon(201 + 2 * k), code), disc.bind(releaseVon(202 + 2 * k), code));
		});
		anweisungen.push(env.DB.prepare("INSERT INTO ean_mapping (ean, release_id) VALUES (?, ?)").bind(COLLECTION[0], releaseVon(201)));
		await env.DB.batch(anweisungen);

		const huelle = await zeilenGelesen(HUELLE_SQL, COLLECTION[0]);
		const huelleUnbekannt = await zeilenGelesen(HUELLE_SQL, ean(99999));
		const lageReleases = await zeilenGelesen(zielReleasesSql(2), releaseVon(301), releaseVon(302));
		const lageSpiel = await zeilenGelesen(ZIEL_SPIEL_SQL, 303, "PS3");
		const gleicheHuelle = await zeilenGelesen(GLEICHE_HUELLE_SQL, 201);
		const gleicheHuelleOhne = await zeilenGelesen(GLEICHE_HUELLE_SQL, 400);
		const huellenZaehlung = await zeilenGelesen(HUELLEN_SQL);

		// Die Routen, im Zustand der Produktion: ein bekannter Code mit
		// Collection, ein unbekannter, das Zuordnen zweier Spiele, das Detail.
		const scanBekannt = await route("/api/scan", { ean: COLLECTION[0] });
		const scanUnbekannt = await route("/api/scan", { ean: ean(99999) });
		const zuordnen = await route(`/api/scan/${ean(90004)}/assign`, { ziele: [{ releaseId: releaseVon(301) }, { releaseId: releaseVon(302) }] });
		const detail = await route("/api/games/201");
		const ohne = (r: Awaited<ReturnType<typeof route>>) => ({ ...r, antwort: undefined });
		console.info({
			huelle, huelleUnbekannt, lageReleases, lageSpiel, gleicheHuelle, gleicheHuelleOhne, huellenZaehlung,
			scanBekannt: ohne(scanBekannt), scanUnbekannt: ohne(scanUnbekannt), zuordnen: ohne(zuordnen), detail: ohne(detail),
		});

		expect(scanBekannt.antwort.huelle).toHaveLength(2);
		expect(zuordnen.status).toBe(201);
		expect(detail.antwort.releases[0].exemplare[0].gleicheHuelle).toEqual([expect.objectContaining({ spielId: 202 })]);

		// Index-Lookups: zwei Zeilen der Huelle und ihre Releases, kein Lauf
		// ueber die 156 Discs.
		expect(huelle).toBeLessThan(20);
		expect(huelleUnbekannt).toBeLessThan(5);
		expect(lageReleases).toBeLessThan(10);
		expect(lageSpiel).toBeLessThan(10);
		expect(gleicheHuelle).toBeLessThan(20);
		expect(gleicheHuelleOhne).toBeLessThan(10);
		// Ein Lauf ueber physical_copy mit einem Lookup je Disc - einmal je
		// Dashboard-Aufruf.
		expect(huellenZaehlung).toBeLessThan(3 * 160);
		expect(scanBekannt.aufrufe).toBe(1);
		expect(scanBekannt.gelesen).toBeLessThan(30);
		expect(scanUnbekannt.gelesen).toBeLessThan(10);
		// Lage, Absichten, Schreiben - je ein Batch, der Kopf kommt aus der Lage.
		expect(zuordnen.aufrufe).toBe(3);
		expect(zuordnen.anweisungen).toBeLessThanOrEqual(50);
		expect(zuordnen.gelesen).toBeLessThan(200);

		await env.DB.batch([env.DB.prepare("DELETE FROM physical_copy"), env.DB.prepare("DELETE FROM ean_mapping"), env.DB.prepare("DELETE FROM game_event")]);
	});
});

describe("Inhalt eines IGDB-Bundles (Nachtrag f1i)", () => {
	it("liest je Spiel des Bundles nur sein Release und dessen Discs", async () => {
		// Im Zustand der Produktion: mit IGDB-Zugang, eine Collection mit vier
		// Einzelspielen, drei davon in der Sammlung (eines mit zwei Releases),
		// dazu Discs im Regal. Dazu die groesste Antwort, die IGDB liefern darf.
		const spiele = [ZWEITE[0], 201, 202];
		const ids = (
			await env.DB.prepare(`SELECT igdb_id FROM game WHERE id IN (${spiele.join(",")}) AND igdb_id IS NOT NULL`).all<{ igdb_id: number }>()
		).results.map((x) => x.igdb_id);
		expect(ids).toHaveLength(3);
		const disc = env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)");
		await env.DB.batch(Array.from({ length: 150 }, (_, i) => disc.bind(releaseVon(i + 1))));

		const roh = [...ids, 990001].map((id) => spielRoh({ id, name: `Teil ${id}`, platforms: [9] }));
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([roh]).client,
		);
		const zaehler = zaehlendeDb(env.DB);
		const antwort = await app.request("/api/igdb/bundle/990000/inhalt", undefined, { ...env, DB: zaehler.db });
		expect(antwort.status).toBe(200);
		const body = (await antwort.json()) as any;
		expect(body.spiele).toHaveLength(3);
		const route = { aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };

		// Die Abfrage aus dem Code: vier Ids und die Obergrenze von 50.
		const vier = await zeilenGelesen(spieleNachIgdbSql(4), ...ids, 990001);
		const alle = (await env.DB.prepare("SELECT igdb_id FROM game WHERE igdb_id IS NOT NULL ORDER BY id LIMIT 50").all<{ igdb_id: number }>()).results.map((x) => x.igdb_id);
		const fuenfzig = await zeilenGelesen(spieleNachIgdbSql(alle.length), ...alle);
		console.info({ bundleRoute: route, bundleVier: vier, bundleFuenfzig: fuenfzig, ids: alle.length });

		// Ein Aufruf, nichts geschrieben; je Id ein Lookup ueber idx_game_igdb,
		// je Spiel seine Releases (Autoindex game_id, platform), je Release
		// seine Discs (idx_physical_copy_release) - kein Lauf ueber game.
		// Gemessen am 28.11.2026: 23 Zeilen fuer vier Ids, 402 fuer 50. Seit
		// Nachtrag f2a (11.12.2026) 25 und 502: `ohne_code` liest je Disc ihre
		// Tabellenzeile (ean steht nicht in idx_physical_copy_release), zwei
		// Zeilen mehr je Release mit Disc - linear, kein Lauf.
		expect(route.aufrufe).toBe(1);
		expect(route.geschrieben).toBe(0);
		expect(route.gelesen).toBeLessThan(40);
		expect(vier).toBeLessThan(40);
		expect(fuenfzig).toBeLessThan(alle.length * 12);

		await env.DB.prepare("DELETE FROM physical_copy").run();
	});
});

/**
 * Collections vollstaendig (Nachtrag f1j): der Bundle-Inhalt mit den Spielen,
 * die die Sammlung nicht hat (dazu der Lookup nach Titelschluessel), und das
 * Zuordnen mit einem neuen Spiel aus IGDB und mit `anhaengen` - im Zustand
 * der Produktion, mit IGDB-Zugang und Discs im Regal.
 */
describe("Collections vollstaendig (Nachtrag f1j)", () => {
	const ean = (n: number) => {
		const basis = `4000000${String(n).padStart(5, "0")}`;
		const summe = basis.split("").reduce((a, z, i) => a + Number(z) * (i % 2 ? 3 : 1), 0);
		return basis + ((10 - (summe % 10)) % 10);
	};
	const anfrage = async (pfad: string, roh: unknown[], koerper?: unknown) => {
		const app = createApp(
			() => erstellePsnClient(fakeFetch([]).fetch),
			() => fakeIgdb([roh as never]).client,
		);
		const zaehler = zaehlendeDb(env.DB);
		const antwort = await app.request(
			pfad,
			koerper === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(koerper) },
			{ ...env, DB: zaehler.db },
		);
		return { status: antwort.status, antwort: (await antwort.json()) as any, aufrufe: zaehler.aufrufe(), anweisungen: zaehler.anweisungen(), gelesen: zaehler.gelesen(), geschrieben: zaehler.geschrieben() };
	};

	it("liest beim Bundle-Inhalt mit fehlenden Spielen und beim Zuordnen nur, was der Zug braucht", async () => {
		const disc = env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (?, ?)");
		await env.DB.batch(Array.from({ length: 150 }, (_, i) => disc.bind(releaseVon(i + 1), ean(i + 1))));

		// Vier Eintraege: zwei in der Sammlung (igdb_id = id + 1000), einer mit
		// dem Titel eines Spiels der Sammlung, einer ganz neu.
		const roh = [
			spielRoh({ id: 1201, name: "Teil 1201", platforms: [9] }),
			spielRoh({ id: 1202, name: "Teil 1202", platforms: [9] }),
			spielRoh({ id: 990101, name: "Spiel 203", platforms: [9] }),
			spielRoh({ id: 990102, name: "Ganz Neu", platforms: [9] }),
		];
		const bundle = await anfrage("/api/igdb/bundle/990100/inhalt", roh);
		expect(bundle.status).toBe(200);
		expect(bundle.antwort.spiele).toHaveLength(2);
		expect(bundle.antwort.fehlend).toHaveLength(2);

		// Die Abfragen aus dem Code: der Titel-Lookup mit vier und mit 50 Schluesseln.
		const titelVier = await zeilenGelesen(spieleNachTitelSql(4), "teil 1201", "teil 1202", "spiel 0203", "ganz neu");
		const fuenfzig = Array.from({ length: 50 }, (_, k) => `spiel ${String(k + 1).padStart(4, "0")}`);
		const titelFuenfzig = await zeilenGelesen(spieleNachTitelSql(50), ...fuenfzig);
		const zielIgdb = await zeilenGelesen(ZIEL_IGDB_SQL, 1300, "PS3");
		const zielIgdbNeu = await zeilenGelesen(ZIEL_IGDB_SQL, 990102, "PS3");
		const naechste = await zeilenGelesen(NAECHSTE_IDS_SQL);

		// Zuordnen: ein Sammlungsspiel, ein neues Release, ein neues Spiel aus IGDB.
		const zuordnen = await anfrage(`/api/scan/${ean(90101)}/assign`, [roh[3]], {
			ziele: [{ releaseId: releaseVon(301) }, { spielId: 302, plattform: ["PS3", "PS4", "PS5", "PSVITA"][(302 + 1) % 4] }, { igdbId: 990102, plattform: "PS3" }],
		});
		expect(zuordnen.status).toBe(201);
		const neuesSpiel = zuordnen.antwort.discs[2].spiel.spielId;
		// Anhaengen an einen bekannten Code (der erste mit Disc und Mapping).
		await env.DB.prepare("INSERT INTO ean_mapping (ean, release_id) VALUES (?, ?)").bind(ean(1), releaseVon(1)).run();
		const anhaengen = await anfrage(`/api/scan/${ean(1)}/assign`, [], { ziele: [{ releaseId: releaseVon(303) }], anhaengen: true });
		expect(anhaengen.status).toBe(201);

		const ohne = (r: Awaited<ReturnType<typeof anfrage>>) => ({ ...r, antwort: undefined });
		console.info({ bundle: ohne(bundle), titelVier, titelFuenfzig, zielIgdb, zielIgdbNeu, naechste, zuordnen: ohne(zuordnen), anhaengen: ohne(anhaengen) });

		// Bundle: weiter EIN D1-Aufruf (zwei Anweisungen), nichts geschrieben.
		expect(bundle.aufrufe).toBe(1);
		expect(bundle.anweisungen).toBe(2);
		expect(bundle.geschrieben).toBe(0);
		expect(bundle.gelesen).toBeLessThan(40);
		// Je Schluessel ein Lookup ueber idx_game_sort_title - kein Lauf ueber game.
		expect(titelVier).toBeLessThan(20);
		// Gemessen am 29.11.2026: 351 Zeilen fuer 50 Treffer mit Release und Discs;
		// seit Nachtrag f2a 551 - zwei Zeilen je Disc fuer `ohne_code`.
		expect(titelFuenfzig).toBeLessThan(50 * 12);
		expect(zielIgdb).toBeLessThan(10);
		expect(zielIgdbNeu).toBeLessThan(5);
		expect(naechste).toBeLessThan(5);
		// Zuordnen: Lage, Absichten, Schreiben - drei Aufrufe, auch mit neuem
		// Spiel und neuem Release (bis f1i kostete jedes neue Release drei mehr).
		expect(zuordnen.aufrufe).toBe(3);
		expect(zuordnen.anweisungen).toBeLessThanOrEqual(50);
		expect(zuordnen.gelesen).toBeLessThan(200);
		expect(anhaengen.aufrufe).toBe(3);
		expect(anhaengen.gelesen).toBeLessThan(100);

		await env.DB.batch([
			env.DB.prepare("DELETE FROM physical_copy"),
			env.DB.prepare("DELETE FROM ean_mapping"),
			env.DB.prepare("DELETE FROM game_event"),
			env.DB.prepare("DELETE FROM release WHERE game_id = ? OR (game_id = 302 AND id <> ?)").bind(neuesSpiel, releaseVon(302)),
			env.DB.prepare("DELETE FROM game WHERE id = ?").bind(neuesSpiel),
			...grundzustand(),
		]);
	});
});

/**
 * Code an eine Disc ohne Code (Nachtrag f2a): das Zuordnen, wenn am Ziel
 * schon eine Disc ohne Code steht, allein und in einer Huelle mit einem
 * neuen Ziel, dazu das Mapping-Setzen fuer Rueckgaengig und die Listen, die
 * dem Scanner `ohneCode` nennen. Im Bestand der Produktion vom 11.12.2026:
 * 126 Discs, 9 davon ohne Code.
 */
describe("Code an eine Disc ohne Code (Nachtrag f2a)", () => {
	const ean = (n: number) => {
		const basis = `4000000${String(n).padStart(5, "0")}`;
		const summe = basis.split("").reduce((a, z, i) => a + Number(z) * (i % 2 ? 3 : 1), 0);
		return basis + ((10 - (summe % 10)) % 10);
	};

	it("liest beim Zuordnen an eine Disc ohne Code nur die Ziele, und die Listen bleiben Index-Lookups", async () => {
		const mitCode = env.DB.prepare("INSERT INTO physical_copy (release_id, ean) VALUES (?, ?)");
		const ohneCode = env.DB.prepare("INSERT INTO physical_copy (release_id) VALUES (?)");
		await env.DB.batch([
			...Array.from({ length: 117 }, (_, i) => mitCode.bind(releaseVon(i + 1), ean(i + 1))),
			...Array.from({ length: 9 }, (_, i) => ohneCode.bind(releaseVon(151 + i))),
		]);
		try {
			const discOhne = (r: number) => env.DB.prepare("SELECT id FROM physical_copy WHERE release_id = ?").bind(r).first<{ id: number }>();
			// Die Lage aus dem Code: ein Release mit Disc ohne Code, eines mit Code.
			const lageOhneCode = await zeilenGelesen(zielReleasesSql(1), releaseVon(151));
			const lageMitCode = await zeilenGelesen(zielReleasesSql(1), releaseVon(1));
			const lageSpielOhneCode = await zeilenGelesen(ZIEL_SPIEL_SQL, 152, plattformVon(151));

			// Die Routen: ein Ziel mit Disc ohne Code (kein Absichten-Aufruf),
			// eine Huelle aus Disc ohne Code und neuer Disc, das Mapping fuer Rueckgaengig.
			const einzeln = await routeGemessen(`/api/scan/${ean(90201)}/assign`, { method: "POST", body: { releaseId: releaseVon(153) } });
			const huelle = await routeGemessen(`/api/scan/${ean(90202)}/assign`, {
				method: "POST",
				body: { ziele: [{ releaseId: releaseVon(154) }, { releaseId: releaseVon(301) }] },
			});
			const mappingZurueck = await routeGemessen(`/api/scan/${ean(90201)}`, { method: "PUT", body: { releaseId: releaseVon(1) } });
			// Die Listen mit `ohneCode`: eine Seite der Sammlung und die Suche des Scanners.
			const sammlung = await routeGemessen("/api/games?limit=50");
			const suche = await routeGemessen("/api/games?search=spiel%2001&limit=10");
			console.info({ lageOhneCode, lageMitCode, lageSpielOhneCode, einzeln, huelle, mappingZurueck, sammlung, suche });

			expect(await discOhne(releaseVon(153))).toBeTruthy();
			expect(await env.DB.prepare("SELECT ean FROM physical_copy WHERE release_id = ?").bind(releaseVon(153)).first()).toEqual({ ean: ean(90201) });

			// Je Release ein Lookup ueber idx_physical_copy_release - kein Lauf ueber die Discs.
			expect(lageOhneCode).toBeLessThan(10);
			expect(lageMitCode).toBeLessThan(10);
			expect(lageSpielOhneCode).toBeLessThan(10);
			// Nur Code nachtragen: Lage und Schreiben, der Absichten-Aufruf entfaellt.
			expect(einzeln.aufrufe).toBe(2);
			expect(einzeln.gelesen).toBeLessThan(50);
			// Gemischte Huelle: Lage, Absichten (nur fuer die neue Disc), Schreiben.
			expect(huelle.aufrufe).toBe(3);
			expect(huelle.anweisungen).toBeLessThanOrEqual(50);
			expect(huelle.gelesen).toBeLessThan(200);
			expect(mappingZurueck.aufrufe).toBe(2);
			expect(mappingZurueck.gelesen).toBeLessThan(10);
			// `ohneCode` in der Sammlung: gemessen am 11.12.2026 im unberuehrten
			// Stand 2 438 und 958 Zeilen, mit f2a 2 538 und 958 - zwei Zeilen je
			// Release mit Disc auf der Seite.
			expect(sammlung.gelesen).toBeLessThan(3_000);
			expect(suche.gelesen).toBeLessThan(1_200);
		} finally {
			await env.DB.batch([
				env.DB.prepare("DELETE FROM physical_copy"),
				env.DB.prepare("DELETE FROM ean_mapping"),
				env.DB.prepare("DELETE FROM game_event"),
				...grundzustand(),
			]);
		}
	});
});

/**
 * Nachtrag 20j-c-b: die Nachpflegeliste mit dem Reiter "Nicht im Store" und
 * das Vermerken selbst. Die Route haengt an der Glocke und laeuft bei jedem
 * Oeffnen der Startseite. Gemessen mit 161 Releases `ohne_id` auf PS4/PS5
 * (die Zahl der Produktion vor dem Nachpflegen, Migration 0045) und 20
 * vermerkten - mehr, als es je werden duerften.
 */
describe("Nachpflege und 'Nicht im Store' (Nachtrag 20j-c-b)", () => {
	it("liest die vermerkten ueber den Teilindex, nicht ueber den Bestand", async () => {
		await env.DB.prepare(
			"UPDATE release SET store_befund = 'ohne_id' WHERE id IN (SELECT id FROM release WHERE platform IN ('PS4','PS5') ORDER BY id LIMIT 161)",
		).run();
		// Ohne Vermerk: vor 20j-c-b las die Route hier 812 Zeilen in einer
		// Anweisung (gemessen am 06.12.2026 im unberuehrten Stand).
		const ohneVermerk = await routeGemessen("/api/sync/store/offen");
		await env.DB.batch([
			env.DB.prepare(
				"UPDATE release SET store_nicht_im_store_am = datetime('now') WHERE id IN " +
					"(SELECT id FROM release WHERE store_befund = 'ohne_id' ORDER BY id LIMIT 20)",
			),
		]);
		const ziel = await env.DB.prepare(
			"SELECT id FROM release WHERE store_befund = 'ohne_id' AND store_nicht_im_store_am IS NULL ORDER BY id LIMIT 1",
		).first<{ id: number }>();
		try {
			const offen = await zeilenGelesen(NACHPFLEGE_OFFEN_SQL);
			const vermerkt = await zeilenGelesen(NACHPFLEGE_VERMERKT_SQL);
			const route = await routeGemessen("/api/sync/store/offen");
			const vermerken = await routeGemessen(`/api/sync/store/${ziel!.id}/nicht-im-store`, { method: "POST" });
			const zuruecknehmen = await routeGemessen(`/api/sync/store/${ziel!.id}/nicht-im-store`, { method: "DELETE" });
			console.info({ nichtImStore: { ohneVermerk, offen, vermerkt, route, vermerken, zuruecknehmen } });

			// Der offene Teil bleibt der Scan ueber release, wie vor 20j-c-b.
			expect(offen).toBeLessThan(1_000);
			// Teilindex: rund zwei Zeilen je Vermerk (Index und Spiel), nicht 490.
			expect(vermerkt).toBeLessThan(100);
			// Ein D1-Aufruf fuer beide Reiter; ohne Vermerk kostet der zweite fast nichts.
			expect(route.aufrufe).toBe(1);
			expect(ohneVermerk.gelesen).toBeLessThan(820);
			expect(route.gelesen).toBeLessThan(offen + 100);
			// Lesen per Primaerschluessel, dann EIN Batch mit Ereignis und UPDATE.
			for (const w of [vermerken, zuruecknehmen]) {
				expect(w.aufrufe).toBe(2);
				expect(w.gelesen).toBeLessThan(20);
			}
		} finally {
			await env.DB.batch([
				env.DB.prepare("UPDATE release SET store_befund = NULL, store_nicht_im_store_am = NULL WHERE store_befund = 'ohne_id' OR store_nicht_im_store_am IS NOT NULL"),
				env.DB.prepare("DELETE FROM game_event WHERE field = 'store_nicht_im_store_am'"),
			]);
		}
	});
});

/** Hintergrundbild (Nachtrag f2l): nur Lookups ueber den Primaerschluessel, ein Lese- und ein Schreib-Batch. */
describe("Lesekosten des Hintergrundbilds (f2l)", () => {
	it("misst Suche, gespeicherten Stand und Wahl", async () => {
		const { id } = (await env.DB.prepare("SELECT id FROM game ORDER BY id LIMIT 1 OFFSET 50").first<{ id: number }>())!;
		const vorher = (await env.DB.prepare("SELECT igdb_id FROM game WHERE id = ?").bind(id).first<{ igdb_id: number | null }>())!.igdb_id;
		await env.DB.prepare("UPDATE game SET igdb_id = 990001 WHERE id = ?").bind(id).run();
		const pfad = `/api/games/${id}/hintergrund`;
		const bilder = [{ id: 990001, screenshots: [{ image_id: "sc_erfunden", width: 1920, height: 1080 }] }];
		const igdb = fakeIgdb([bilder as Parameters<typeof fakeIgdb>[0][number]]).client;
		try {
			const suchen = await routeGemessen(`${pfad}/suchen`, { method: "POST", igdb });
			const nochmal = await routeGemessen(`${pfad}/suchen`, { method: "POST", igdb });
			const waehlen = await routeGemessen(pfad, { method: "PUT", body: { wahl: "keines" } });
			console.info({ hintergrundbild: { suchen, nochmal, waehlen } });
			expect(suchen.aufrufe).toBe(2);
			expect(nochmal).toMatchObject({ aufrufe: 1, geschrieben: 0 });
			expect(waehlen.aufrufe).toBe(1);
			for (const r of [suchen, nochmal, waehlen]) expect(r.gelesen).toBeLessThan(15);
		} finally {
			await env.DB.batch([
				env.DB.prepare(
					"UPDATE game SET igdb_id = ?, hintergrund_bild = NULL, hintergrund_wahl = 'automatisch', hintergrund_gesucht_am = NULL WHERE id = ?",
				).bind(vorher, id),
				env.DB.prepare("DELETE FROM game_event WHERE kind = 'hintergrund_geaendert'"),
			]);
		}
	});
});

/**
 * Nachtrag f1u: "Gespielt ohne Besitz" - die Ansicht, die Zahl der
 * Werkzeugliste, der Vermerk im Spieldetail und die Schreibwege. Im Zustand
 * der Produktion vom 10.12.2026: 50 Faelle (dort 36 PS4, 14 PS5), drei mit
 * offenem Wunsch; 304 gespielte Titel, 244 davon zugeordnet. Hier traegt
 * jedes PS4/PS5-Release einen gespielten Titel, 60 weitere sind ohne
 * Release, und alle ausser 50 haben eine Berechtigung.
 */
describe("Gespielt ohne Besitz (Nachtrag f1u)", () => {
	it("misst Ansicht, Zahl, Spieldetail und Vermerken im Bestand der Produktion", async () => {
		const ps45 = (
			await env.DB.prepare("SELECT id, game_id FROM release WHERE platform IN ('PS4', 'PS5') ORDER BY id").all<{ id: number; game_id: number }>()
		).results;
		const faelle = ps45.filter((_, k) => k % 4 === 0).slice(0, 50);
		expect(faelle).toHaveLength(50);
		const istFall = new Set(faelle.map((r) => r.id));
		const gespielt = env.DB.prepare(
			"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, last_played_at, release_id, synced_at) VALUES (?, 'Erfunden', 'PS5', 3600, '2026-11-01T20:00:00.000000Z', ?, datetime('now'))",
		);
		const kauf = env.DB.prepare("INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES (?, 'kauf', 'psn')");
		const anweisungen: D1PreparedStatement[] = [];
		for (const r of ps45) {
			anweisungen.push(gespielt.bind(`PPSA${r.id}`, r.id));
			if (!istFall.has(r.id)) anweisungen.push(kauf.bind(r.id));
		}
		for (let k = 0; k < 60; k++) anweisungen.push(gespielt.bind(`CUSA-OHNE-${k}`, null));
		const eintrag = env.DB.prepare("INSERT INTO plan_entry (kind, release_id, status, origin) VALUES (?, ?, 'offen', 'manuell')");
		anweisungen.push(eintrag.bind("wunsch", faelle[0].id), eintrag.bind("wunsch", faelle[1].id), eintrag.bind("kauf", faelle[2].id), eintrag.bind("backlog", faelle[3].id));
		for (let i = 0; i < anweisungen.length; i += 200) await env.DB.batch(anweisungen.slice(i, i + 200));
		try {
			const ansicht = await routeGemessen("/api/ohne-besitz");
			const zahl = await routeGemessen("/api/ohne-besitz/anzahl");
			const fall = faelle[10];
			const detailOhne = await routeGemessen(`/api/games/${fall.game_id}`);
			const vermerken = await routeGemessen(`/api/releases/${fall.id}/ohne-besitz`, { method: "POST" });
			const detailMit = await routeGemessen(`/api/games/${fall.game_id}`);
			const entfernen = await routeGemessen(`/api/releases/${fall.id}/ohne-besitz`, { method: "DELETE" });
			const rueckgaengig = await routeGemessen(`/api/releases/${fall.id}/ohne-besitz`, { method: "POST", body: { vermerktAm: "2026-12-10 08:00:00" } });
			// Mit vier weiteren Vermerken - der Reiter "Vermerkt" hat Zeilen.
			for (const r of faelle.slice(20, 24)) await routeGemessen(`/api/releases/${r.id}/ohne-besitz`, { method: "POST" });
			const mitVermerkten = await routeGemessen("/api/ohne-besitz");
			const zahlMitVermerkten = await routeGemessen("/api/ohne-besitz/anzahl");
			const antwort = (await (await SELF.fetch(`${B}/api/ohne-besitz/anzahl`)).json()) as { anzahl: number };
			console.info({ ohneBesitz: { ansicht, zahl, detailOhne, vermerken, detailMit, entfernen, rueckgaengig, mitVermerkten, zahlMitVermerkten } });

			// 50 Faelle, drei mit offenem Wunsch oder Kauf, fuenf vermerkt.
			expect(antwort.anzahl).toBe(50 - 3 - 5);
			// Ein D1-Aufruf je Leseroute. Die CTE liest die zugeordneten Listen
			// und Titel ueber ihre Indizes, je Release dann Besitz, Spielzeit,
			// Listen und Vermerk ueber Index-Lookups.
			for (const r of [ansicht, zahl, mitVermerkten, zahlMitVermerkten]) expect(r.aufrufe).toBe(1);
			expect(ansicht.gelesen).toBeLessThan(3_000);
			expect(zahl.gelesen).toBeLessThan(2_500);
			// Spieldetail: ein Primaerschluessel-Lookup mehr je Release.
			expect(detailMit.gelesen - detailOhne.gelesen).toBeLessThanOrEqual(2);
			// Lesen per Primaerschluessel, dann EIN Batch mit Ereignis und Schreiber.
			for (const w of [vermerken, entfernen, rueckgaengig]) {
				expect(w.aufrufe).toBe(2);
				expect(w.anweisungen).toBe(3);
				expect(w.gelesen).toBeLessThan(30);
			}
		} finally {
			await env.DB.batch([
				env.DB.prepare("DELETE FROM ohne_besitz_vermerk"),
				env.DB.prepare("DELETE FROM plan_entry"),
				env.DB.prepare("DELETE FROM digital_entitlement"),
				env.DB.prepare("DELETE FROM psn_played_title"),
				env.DB.prepare("DELETE FROM game_event"),
			]);
		}
	});
});
