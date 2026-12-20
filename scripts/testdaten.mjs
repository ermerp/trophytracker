/**
 * Erfundene Zeilen fuer die lokale Entwicklungsdatenbank.
 *
 * Warum es das gibt: Die Oberflaeche wird vor jedem Deploy angesehen, nicht
 * nur gebaut (CLAUDE.md) - headless Chrome gegen `wrangler dev`. Dafuer
 * braucht die lokale D1 einen Bestand, und der muss **erfunden** sein. Die
 * Rohantworten in der Produktion waeren perfektes Material und enthalten die
 * vollstaendige Spielhistorie des Nutzers; dieses Repository ist oeffentlich.
 * Dieselbe Regel wie bei `test/trophy-fixtures.ts` und beim Datenbank-Dump.
 *
 * Bis Stufe 19a stand das Skript jedes Mal neu im Scratchpad und war nach der
 * Sitzung weg. Die Groessenordnung ist an der Produktion orientiert (rund 430
 * Trophaeenlisten, vier Plattformen, jede fuenfte mit Platin), die Titel sind
 * Phantasie.
 *
 * Aufruf:
 *
 *   node scripts/testdaten.mjs > /tmp/testdaten.sql
 *   npx wrangler d1 execute trophytracker --local --file=/tmp/testdaten.sql
 *
 * Niemals mit `--remote`. Das Skript beginnt mit DELETE ueber alle
 * Fachtabellen und wuerde die echten Daten loeschen; wer es dort ausfuehrt,
 * hat keine Sicherung im selben Atemzug.
 */

const ANZAHL = Number(process.argv[2] ?? 430);

/** Ein fester Generator - derselbe Aufruf gibt denselben Bestand. */
let saat = 19;
const zufall = () => {
	saat = (saat * 1103515245 + 12345) % 2147483648;
	return saat / 2147483648;
};

const TITEL = [
	"Sternenfall", "Nebelwacht", "Eisenhain", "Talgrund", "Wolkenpfad", "Rabenstein",
	"Silberbucht", "Dornfeld", "Morgenluft", "Schattental", "Feuerkreis", "Glasberg",
	"Windstill", "Aschenland", "Blauwald", "Steinhaus", "Nordlicht", "Zeitfalte",
	"Tiefseechronik", "Regenbogenfahrt",
];
const PLATTFORMEN = ["PS3", "PS4", "PS5", "PSVITA"];
const STATUS = [
	"komplettiert", "durchgespielt", "abgebrochen", "pausiert",
	"am_spielen", "nicht_gespielt", "unentschieden",
];

const zeilen = [];
const s = (text) => zeilen.push(text);
const escape = (text) => text.replace(/'/g, "''");

s("-- Erfundene Zeilen, erzeugt von scripts/testdaten.mjs. Nur fuer --local.");
s("PRAGMA foreign_keys = OFF;");

//
// Jede Angebotszeile traegt eine zwoelfstellige Kennung, wie eBay sie vergibt
// (Stufe 20h): An ihr haengt die Sperrliste, und ohne sie waere im Bild kein
// Verwerfen-Knopf zu sehen.
const kennung = (i, art) => `${{ m: 11, h: 12, x: 13, y: 14 }[art]}${String(1_000_000_000 + i).slice(0, 10)}`;
for (const tabelle of [
	"game_event", "ohne_besitz_vermerk", "plan_entry", "play_status", "physical_copy", "digital_entitlement",
	"review_queue", "trophy_progress", "psn_played_title", "ean_mapping", "preis_alarm", "price_snapshot",
	"market_offer_verworfen", "market_offer", "release", "game", "psn_raw_response", "psn_sync_run", "app_setting",
]) {
	s(`DELETE FROM ${tabelle};`);
}

for (let i = 1; i <= ANZAHL; i++) {
	const plattform = PLATTFORMEN[i % 4];
	const titel = escape(`${TITEL[i % TITEL.length]} ${i}`);
	s(`INSERT INTO game (id, title, sort_title) VALUES (${i}, '${titel}', '${titel.toLowerCase()}');`);
	s(`INSERT INTO release (id, game_id, platform) VALUES (${i}, ${i}, '${plattform}');`);

	// Jede elfte ohne Trophaeenliste - es gibt Spiele, die von Hand entstanden.
	if (i % 11 !== 0) {
		const definiertBronze = 20 + (i % 15);
		const definiertSilber = 6 + (i % 5);
		const definiertGold = 2 + (i % 3);
		// 93 von 431 Titeln haben in der Produktion gar kein Platin - hier jeder siebte.
		const definiertPlatin = i % 7 === 0 ? 0 : 1;
		const prozent = (i * 7) % 101;
		const anteil = (n) => Math.floor((n * prozent) / 100);
		const erspieltPlatin = definiertPlatin && prozent >= 95 ? 1 : 0;
		const zuletzt = `2026-0${1 + (i % 9)}-${String(1 + (i % 28)).padStart(2, "0")}T12:00:00Z`;
		s(
			"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, " +
				"defined_bronze, earned_bronze, defined_silver, earned_silver, defined_gold, earned_gold, " +
				"defined_platinum, earned_platinum, progress_pct, last_played_at, synced_at, release_id) VALUES (" +
				`'NPWR${String(i).padStart(5, "0")}', 'trophy', '${titel}', '${plattform}', ` +
				`${definiertBronze}, ${anteil(definiertBronze)}, ${definiertSilber}, ${anteil(definiertSilber)}, ` +
				`${definiertGold}, ${anteil(definiertGold)}, ${definiertPlatin}, ${erspieltPlatin}, ` +
				`${prozent}, '${zuletzt}', datetime('now'), ${i});`,
		);
	}
	if (i % 13 !== 0) {
		s(`INSERT INTO play_status (release_id, status) VALUES (${i}, '${STATUS[i % STATUS.length]}');`);
	}
	if (i % 3 === 0) s(`INSERT INTO physical_copy (release_id, condition) VALUES (${i}, 'gut');`);
	if (i % 9 === 0) s(`INSERT INTO digital_entitlement (release_id, source) VALUES (${i}, 'kauf');`);
	// Spielzeit gibt es nur fuer PS4 und PS5 (7.7) - PS3 und Vita bleiben leer.
	if ((plattform === "PS4" || plattform === "PS5") && i % 2 === 0) {
		s(
			"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, play_count, " +
				`release_id, synced_at) VALUES ('CUSA${String(i).padStart(5, "0")}', '${titel}', ` +
				`'${plattform}', ${Math.floor(zufall() * 200000)}, ${1 + (i % 30)}, ${i}, datetime('now'));`,
		);
	}
}

// Releases, die nur einen Wunsch tragen: Sie gehoeren nicht zur Sammlung
// (Abschnitt 3) und duerfen in keiner Kennzahl auftauchen.
for (let i = 9001; i <= 9008; i++) {
	s(`INSERT INTO game (id, title, sort_title) VALUES (${i}, 'Wunschtitel ${i}', 'wunschtitel ${i}');`);
	s(`INSERT INTO release (id, game_id, platform) VALUES (${i}, ${i}, 'PS5');`);
	s(`INSERT INTO plan_entry (kind, release_id, status, origin) VALUES ('wunsch', ${i}, 'offen', 'manuell');`);
	// Gebrauchtangebot am Wunsch (Stufe 20e) - sonst zeigt die Wunschliste
	// nie einen Preis, und das Punktmenue aus 20h waere dort im Bild nie zu
	// sehen. Jeder zweite Wunsch traegt dazu ein verworfenes Angebot.
	const wunschCents = 1900 + ((i * 97) % 3000);
	s(
		"INSERT INTO market_offer (source, source_product_id, anbieter, kanal, title_raw, platform_raw, " +
			`condition, price_cents, currency, in_stock, url, ebay_item_id, imported_at, release_id) VALUES ('ebay', 'markt:${i}', ` +
			`'eBay', 'markt', 'Wunschtitel ${i}', 'PS5', 'Gut', ${wunschCents}, 'EUR', 1, ` +
			`'https://example.invalid/${i}', '${kennung(i, "m")}', datetime('now'), ${i});`,
	);
	s(`UPDATE release SET markt_geprueft_am = datetime('now'), markt_rohangebote = 4 WHERE id = ${i};`);
	if (i % 2 === 0) {
		s(
			"INSERT INTO market_offer_verworfen (release_id, ebay_item_id, titel, preis_cents, verworfen_am) " +
				`VALUES (${i}, '${kennung(i, "x")}', 'Wunschtitel ${i} – Leerhuelle, ohne Disc', ${wunschCents - 800}, datetime('now', '-2 days'));`,
		);
	}
}

for (let i = 1; i <= 25; i++) {
	s(`INSERT INTO plan_entry (kind, release_id, status, origin) VALUES ('backlog', ${i * 3}, 'offen', 'manuell');`);
}
for (let i = 1; i <= 3; i++) {
	s(
		"INSERT INTO plan_entry (kind, release_id, status, origin, position) VALUES " +
			`('todo', ${i * 5}, 'offen', 'manuell', ${i});`,
	);
}
s("INSERT INTO review_queue (release_id, reason) VALUES (2, 'erstimport'), (4, 'neue_trophaeen');");

// Ein paar Protokollzeilen, damit der Feed des Dashboards etwas zeigt.
const EREIGNISSE = [
	["nutzer", "exemplar_angelegt", null, null, "scan"],
	["nutzer", "release_geaendert", "physical_release_status", "ja", null],
	["sync", "pruefliste_eingereiht", "neue_trophaeen", null, null],
	["nutzer", "status_geaendert", "status", "komplettiert", null],
	["igdb", "igdb_verknuepft", null, null, null],
	["sync", "liste_neu", null, null, null],
	["nutzer", "liste_eintrag_angelegt", "backlog", null, null],
	["nutzer", "bewertung_geaendert", "rating", "8", null],
];
EREIGNISSE.forEach(([quelle, art, feld, neu, detail], k) => {
	const wert = (v) => (v === null ? "NULL" : `'${v}'`);
	s(
		"INSERT INTO game_event (occurred_at, source, game_id, release_id, label, kind, field, " +
			`old_value, new_value, detail) VALUES (datetime('now', '-${k + 1} days'), '${quelle}', ` +
			`${k + 1}, ${k + 1}, '${escape(TITEL[k % TITEL.length])} ${k + 1}', '${art}', ${wert(feld)}, ` +
			`'unbekannt', ${wert(neu)}, ${wert(detail)});`,
	);
});

/*
 * Ein voller Fall fuer das Spieldetail (Stufe 19c).
 *
 * Die Schleife oben erzeugt Spiele mit genau einem Release und hoechstens
 * einem Exemplar - das ist der Normalfall (421 der 431 Spiele), aber die
 * Detailansicht zeigt daran nur die Haelfte ihrer Faelle. Dieses eine Spiel
 * traegt alles auf einmal: zwei Releases, eine erfasste Disc mit EAN,
 * PS Plus neben gekauftem Download, Spielzeit nur auf der PS5, einen von der
 * Sammlung abweichenden Rohtitel und einen Verlauf.
 *
 * Die Zeitstempel von PSN stehen als ISO mit `T` und `Z` - genau so schreibt
 * sie der Sync (`text(e.lastUpdatedDateTime)`). Mit D1-Zeitstempeln im Format
 * `2026-09-19 22:41:00` zeigte die Ansicht beim Pruefen am 27.09.2026
 * "Invalid Date", und das sah nach einem Fehler in `datum()` aus - es war der
 * Fehler der Testdaten.
 */
const R = 900;
s(
	"INSERT INTO game (id, title, sort_title, cover_url, igdb_id, igdb_slug, release_date, " +
		"release_status, critic_score, critic_score_count, critic_source, igdb_matched_at, " +
		"igdb_matched_source, igdb_checked_at) VALUES " +
		`(${R}, 'Nebelwacht: Zweiter Kreis', 'nebelwacht zweiter kreis', NULL, 112233, ` +
		"'nebelwacht-zweiter-kreis', '2023-11-14', 'erschienen', 86, 42, 'igdb', " +
		"datetime('now', '-15 days'), 'automatisch', datetime('now', '-7 days'));",
);
s(
	"INSERT INTO release (id, game_id, platform, physical_release_status, physical_source, " +
		`psn_product_id) VALUES (${R}, ${R}, 'PS4', 'ja', 'igdb', 'CUSA18822_00'), ` +
		`(${R + 1}, ${R}, 'PS5', 'unbekannt', NULL, NULL);`,
);
s(
	"INSERT INTO trophy_progress (np_communication_id, np_service_name, title_name, platform, " +
		"defined_bronze, defined_silver, defined_gold, defined_platinum, earned_bronze, " +
		"earned_silver, earned_gold, earned_platinum, progress_pct, last_played_at, synced_at, " +
		"release_id, matched_at, matched_source) VALUES " +
		"('NPWR18822_00', 'trophy2', 'Nebelwacht - Zweiter Kreis', 'PS4', 38, 9, 3, 1, 31, 6, 1, 0, " +
		`68, '2026-09-19T22:41:00Z', datetime('now'), ${R}, datetime('now', '-15 days'), 'automatisch'), ` +
		"('NPWR18823_00', 'trophy2', 'Nebelwacht - Zweiter Kreis (Deluxe)', 'PS5', 38, 9, 3, 1, " +
		`38, 9, 3, 1, 100, '2026-08-02T01:12:00Z', datetime('now'), ${R + 1}, ` +
		"datetime('now', '-13 days'), 'manuell');",
);
s(`INSERT INTO play_status (release_id, status) VALUES (${R}, 'am_spielen'), (${R + 1}, 'komplettiert');`);
// Genau eine Disc je Release (Entscheidung des Nutzers vom 27.09.2026), mit
// EAN, wie sie der Scanner setzt.
s(`INSERT INTO physical_copy (release_id, ean) VALUES (${R}, '4012345678901');`);
s(`INSERT INTO ean_mapping (ean, release_id, source) VALUES ('4012345678901', ${R}, 'scan');`);
// Kauf schlaegt PS Plus (7.7) - hier steht beides an verschiedenen Releases.
s(
	"INSERT INTO digital_entitlement (release_id, source, acquired_at, herkunft) VALUES " +
		`(${R}, 'plus', NULL, 'psn'), (${R + 1}, 'kauf', '2026-07-10', 'psn');`,
);
// Spielzeit gibt es nur auf der PS5 - PS3 und Vita liefern grundsaetzlich keine.
s(
	"INSERT INTO psn_played_title (title_id, name, platform, play_duration_s, play_count, " +
		"first_played_at, last_played_at, release_id, synced_at) VALUES " +
		"('PPSA08822_00', 'Nebelwacht: Zweiter Kreis', 'PS5', 176400, 23, '2026-07-11T19:02:00Z', " +
		`'2026-08-02T01:12:00Z', ${R + 1}, datetime('now'));`,
);
s(
	"INSERT INTO plan_entry (kind, release_id, status, origin, is_favorite, position) VALUES " +
		`('todo', ${R}, 'offen', 'manuell', 1, 3), ('wunsch', ${R + 1}, 'offen', 'import', 0, NULL);`,
);
s(
	"INSERT INTO game_event (occurred_at, source, game_id, release_id, label, kind, field, " +
		"old_value, new_value, detail) VALUES " +
		`(datetime('now', '-8 days'), 'nutzer', ${R}, ${R}, 'Nebelwacht: Zweiter Kreis', ` +
		"'bewertung_geaendert', 'status', 'pausiert', 'am_spielen', NULL), " +
		`(datetime('now', '-7 days'), 'igdb', ${R}, ${R}, 'Nebelwacht: Zweiter Kreis', ` +
		"'release_geaendert', 'physical_release_status', 'unbekannt', 'ja', NULL), " +
		`(datetime('now', '-15 days'), 'igdb', ${R}, NULL, 'Nebelwacht: Zweiter Kreis', ` +
		"'igdb_verknuepft', NULL, NULL, '112233', NULL);",
);

// Disc-Fassungen wie nach einem IGDB-Lauf: knapp die Haelfte belegt, der Rest
// unbekannt (in der Produktion am 02.10.2026 235 von 490). Vorher trug nur ein
// einziges Release 'ja', und damit war der erste Block der Lueckenansicht
// lokal gar nicht darstellbar.
s(
	"UPDATE release SET physical_release_status = 'ja', physical_source = 'igdb', " +
		"physical_checked_at = datetime('now', '-3 days') WHERE id % 2 = 0 AND id < 9000;",
);

// Gebrauchtpreise und die drei Befunde der eBay-Suche (Stufe 20). Sie erzeugen
// in der Lueckenansicht alle Zustaende, die Block B zeigen kann: Preis vom
// Haendler, Preis aus dem breiten Markt, "eBay kennt nichts", "Angebote ohne
// klare Zuordnung" und ungeprueft.
// Der Zustand kommt aus `zufall()`, nicht aus `i % 5`: Die Titelliste hat 20
// Eintraege, und 20 ist durch 5 teilbar - ein Modulo haette den Befund an den
// TITEL gekoppelt, und die alphabetisch sortierte Liste zeigte dann
// seitenweise denselben Zustand. Im Bild sah das aus wie ein Fehler.
for (let i = 1; i <= ANZAHL; i++) {
	const rest = Math.floor(zufall() * 5);
	if (rest === 4) continue; // ungeprueft: kein Stempel, kein Angebot
	const roh = rest === 3 ? 0 : rest === 2 ? 3 + (i % 4) : 5 + (i % 9);
	s(
		"UPDATE release SET markt_geprueft_am = datetime('now', " +
			`'-${i % 13} days'), markt_rohangebote = ${roh} WHERE id = ${i};`,
	);
	// rest 2 = Angebote vorhanden, aber keines eindeutig; rest 3 = gar keines.
	if (rest === 2 || rest === 3) continue;
	const marktCents = 400 + ((i * 137) % 4200);
	s(
		"INSERT INTO market_offer (source, source_product_id, anbieter, kanal, title_raw, platform_raw, " +
			`condition, price_cents, currency, in_stock, url, ebay_item_id, imported_at, release_id) VALUES ('ebay', 'markt:${i}', ` +
			`'eBay', 'markt', 'Spiel ${i}', (SELECT platform FROM release WHERE id = ${i}), 'Gut', ${marktCents}, ` +
			`'EUR', 1, 'https://example.invalid/${i}', '${kennung(i, "m")}', datetime('now'), ${i});`,
	);
	// Jedes vierte Release hat zusaetzlich ein Haendlerangebot - teurer als
	// der Markt, damit im Bild zu sehen ist, dass der Haendler Vorrang hat.
	if (rest === 0) {
		s(
			"INSERT INTO market_offer (source, source_product_id, anbieter, kanal, title_raw, platform_raw, " +
				`condition, price_cents, currency, in_stock, url, ebay_item_id, imported_at, release_id) VALUES ('ebay', 'haendler:${i}', ` +
				`'${i % 8 === 0 ? "medimops" : "rebuy"}', 'haendler', 'Spiel ${i}', ` +
				`(SELECT platform FROM release WHERE id = ${i}), 'Sehr gut', ${marktCents + 300 + (i % 700)}, ` +
				`'EUR', 1, 'https://example.invalid/h${i}', '${kennung(i, "h")}', datetime('now'), ${i});`,
		);
	}
	// Der Preisverlauf, den das Diagramm aus 20f liest. Zwei Dinge muessen
	// hier stimmen, sonst bleibt das Diagramm im Bild leer:
	//   * `kanal` ist gesetzt - Punkte ohne Kanal laesst das Diagramm weg,
	//   * und die Punkte liegen auf verschiedenen TAGEN, sonst fallen sie in
	//     einen Eimer zusammen.
	// Ein Punkt vor 40 Tagen bleibt stehen: Er faellt ueber die Tagesstufe
	// hinaus und zeigt, dass die Treppe auch ueber eine Luecke laeuft.
	const reihe = [];
	for (const [tage, versatz] of [[12, 250], [9, 180], [7, 120], [5, 140], [3, 60], [1, 0]]) {
		reihe.push(
			`(${i}, 'gebraucht', 'markt', 'ebay', 'Gut', ${marktCents + versatz + (i % 5) * 20}, 'EUR', ` +
				`'${kennung(i, "m")}', datetime('now', '-${tage} days'))`,
		);
		// Die Haendlerreihe rueckt nur um Cents - genau das unterscheidet sie
		// im Bild von der springenden Marktreihe (7.3).
		if (rest === 0) {
			reihe.push(
				`(${i}, 'gebraucht', 'haendler', '${i % 8 === 0 ? "medimops" : "rebuy"}', 'Sehr gut', ` +
					`${marktCents + 300 + (i % 700) + tage * 3}, 'EUR', '${kennung(i, "h")}', datetime('now', '-${tage} days'))`,
			);
		}
	}
	s(
		"INSERT INTO price_snapshot (release_id, channel, kanal, source, condition, price_cents, currency, ebay_item_id, captured_at) " +
			`VALUES ${reihe.join(", ")};`,
	);

	// Verworfene Angebote (Stufe 20h). Drei Faelle, damit im Bild alle drei
	// Zustaende vorkommen:
	//   * jedes siebte Release hat EINES verworfen und trotzdem einen Preis,
	//   * jedes einundzwanzigste hat ZWEI verworfen (die Tafel wird laenger),
	//   * und jedes neunzehnte hat sein einziges Angebot verworfen - dort
	//     steht "unbekannt", WEIL entschieden wurde (in_stock = 0).
	if (i % 7 === 0) {
		const zeilen = [`(${i}, '${kennung(i, "x")}', 'Spiel ${i} – nur Disc, ohne Huelle', ${marktCents - 300}, datetime('now', '-6 days'))`];
		if (i % 21 === 0) {
			zeilen.push(`(${i}, '${kennung(i, "y")}', 'Spiel ${i} Leerhuelle', ${marktCents - 250}, datetime('now', '-3 days'))`);
		}
		s(`INSERT INTO market_offer_verworfen (release_id, ebay_item_id, titel, preis_cents, verworfen_am) VALUES ${zeilen.join(", ")};`);
	}
	if (i % 19 === 0) {
		s(
			`INSERT INTO market_offer_verworfen (release_id, ebay_item_id, titel, preis_cents, verworfen_am) ` +
				`VALUES (${i}, '${kennung(i, "m")}', 'Spiel ${i} – Konto, keine Disc', ${marktCents}, datetime('now', '-1 days'));`,
		);
		s(`UPDATE market_offer SET in_stock = 0 WHERE release_id = ${i};`);
	}
}

// --- Store-Preise (Stufe 21) -------------------------------------------------
//
// Der Zuschnitt sind offene Absichten und Titel ohne Disc-Fassung. Erfunden
// werden alle fuenf Faelle, die die Oberflaeche unterscheiden muss: Preis,
// Preis im Angebot, Preis mit PS-Plus-Katalog, ein abweichender Produktname
// und jeder der Befunde ohne Preis.
const STORE_BEFUNDE = ["ohne_id", "delistet", "ohne_kauf", "fremd"];

/**
 * Welche Releases ueberhaupt gefragt wuerden: die mit einer offenen Absicht,
 * To-Do und Backlog nur ohne Disc (Nachtrag 20j-f, `ZIELE_CTE` in
 * src/db/store.ts - hier nur angenaehert, ohne die 'nein'-Releases).
 * Set-basiert und am Ende des Skripts, weil die Wunsch-Releases (9001+) erst
 * weiter oben entstehen - erst danach steht fest, was im Zuschnitt liegt.
 */
s(
	// Fuenf Befunde, damit die Oberflaeche jeden davon einmal zeigt: Preis,
	// delistet, 'ohne_id' (die Nachpflegeliste und die Zeile an der Glocke)
	// und 'plattform' fuer PS3/Vita, die gar nicht erst gefragt werden.
	"UPDATE release SET store_befund = CASE WHEN platform IN ('PS3','PSVITA') THEN 'plattform' " +
		"WHEN id % 7 = 5 THEN 'delistet' WHEN id % 11 = 3 THEN 'ohne_id' ELSE 'preis' END, " +
		"psn_product_id = CASE WHEN platform IN ('PS3','PSVITA') OR id % 7 = 5 OR id % 11 = 3 THEN NULL " +
		"ELSE 'EP9000-CUSA' || substr('0000' || id, -5) || '_00-SPIEL0000000000' END, " +
		"store_produkt_name = CASE WHEN platform IN ('PS3','PSVITA') OR id % 7 = 5 OR id % 11 = 3 THEN NULL " +
		"WHEN id % 7 = 2 THEN 'Spiel ' || id || ' – Game of the Year Edition' ELSE 'Spiel ' || id END, " +
		"store_base_price_cents = CASE WHEN platform IN ('PS3','PSVITA') OR id % 7 = 5 OR id % 11 = 3 THEN NULL ELSE 1999 + (id * 311) % 5000 END, " +
		"store_price_cents = CASE WHEN platform IN ('PS3','PSVITA') OR id % 7 = 5 OR id % 11 = 3 THEN NULL " +
		"WHEN id % 7 IN (1, 3) THEN CAST((1999 + (id * 311) % 5000) * 0.35 AS INTEGER) ELSE 1999 + (id * 311) % 5000 END, " +
		"store_is_sale = CASE WHEN id % 7 IN (1, 3) THEN 1 ELSE 0 END, " +
		"store_plus = CASE WHEN id % 7 = 4 THEN 1 ELSE 0 END, " +
		"store_geprueft_am = datetime('now', '-' || (id % 3) || ' days') " +
		"WHERE EXISTS (SELECT 1 FROM plan_entry pe WHERE pe.release_id = release.id AND pe.kind IN ('wunsch','kauf') AND pe.status = 'offen') " +
		"OR (EXISTS (SELECT 1 FROM plan_entry pe WHERE pe.release_id = release.id AND pe.kind IN ('todo','backlog') AND pe.status = 'offen') " +
		"AND NOT EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = release.id));",
);

// Der Store-Verlauf (`kanal` bleibt leer, `channel` trennt ihn). Drei Punkte
// je Release mit Preis, der mittlere ist eine Rabattaktion - der Store
// bewegt sich selten und dann tief (gemessen: Median 80 %, 7.3).
s(
	"INSERT INTO price_snapshot (release_id, channel, source, price_cents, is_sale, currency, captured_at) " +
		"SELECT id, 'psn_store', 'psn', store_base_price_cents, 0, 'EUR', datetime('now', '-12 days') " +
		"FROM release WHERE store_price_cents IS NOT NULL;",
);
s(
	"INSERT INTO price_snapshot (release_id, channel, source, price_cents, is_sale, currency, captured_at) " +
		"SELECT id, 'psn_store', 'psn', CAST(store_base_price_cents * 0.35 AS INTEGER), 1, 'EUR', datetime('now', '-6 days') " +
		"FROM release WHERE store_price_cents IS NOT NULL;",
);
s(
	"INSERT INTO price_snapshot (release_id, channel, source, price_cents, is_sale, currency, captured_at) " +
		"SELECT id, 'psn_store', 'psn', store_price_cents, store_is_sale, 'EUR', datetime('now', '-2 days') " +
		"FROM release WHERE store_price_cents IS NOT NULL;",
);

for (let i = 1; i <= ANZAHL; i += 3) {
	const rest = i % 7;
	const produktId = `EP9000-CUSA${String(10000 + i).slice(0, 5)}_00-SPIEL${String(i).padStart(11, "0")}`;
	// PS3 und Vita bleiben beim Befund aus dem set-basierten Block: Fuer sie
	// fragt der Schritt gar nicht erst (21d).
	if (i % 4 === 0 || i % 4 === 3) continue;
	if (rest === 5) {
		// Ohne Preis - jeder Befund kommt vor, damit sein Satz im Bild steht.
		s(
			`UPDATE release SET store_befund = '${STORE_BEFUNDE[i % 4]}', ` +
				`store_geprueft_am = datetime('now', '-${i % 5} days') WHERE id = ${i};`,
		);
		continue;
	}
	const grund = 1999 + ((i * 311) % 5000);
	const imAngebot = rest === 1 || rest === 3;
	const preis = imAngebot ? Math.round(grund * 0.35) : grund;
	const name = rest === 2 ? `Spiel ${i} – Game of the Year Edition` : `Spiel ${i}`;
	s(
		`UPDATE release SET psn_product_id = '${produktId}', store_produkt_name = '${name}', ` +
			`store_price_cents = ${preis}, store_base_price_cents = ${grund}, ` +
			`store_is_sale = ${imAngebot ? 1 : 0}, store_plus = ${rest === 4 ? 1 : 0}, ` +
			`store_befund = 'preis', store_geprueft_am = datetime('now', '-${i % 3} days') WHERE id = ${i};`,
	);
	s(
		"INSERT INTO price_snapshot (release_id, channel, source, price_cents, is_sale, currency, captured_at) " +
			`VALUES (${i}, 'psn_store', 'psn', ${grund}, 0, 'EUR', datetime('now', '-30 days')), ` +
			`(${i}, 'psn_store', 'psn', ${preis}, ${imAngebot ? 1 : 0}, 'EUR', datetime('now', '-1 days'));`,
	);
	s(`UPDATE game SET store_concept_id = '${200000 + i}', store_concept_am = datetime('now') WHERE id = ${i};`);
}

// Preisalarm (Stufe 20g): drei offene Meldungen - Allzeittief aus dem Markt,
// Unterschreiten einer Grenze beim Haendler, Allzeittief im Store - und eine
// quittierte, damit die Glocke alle Arten zeigt. Dazu Grenzen an zwei
// Releases mit offenem Wunsch, eine davon ueber dem aktuellen Preis.
s(
	"INSERT INTO preis_alarm (release_id, kanal, art, reihe, preis_cents, vorher_cents, ebay_item_id, erstellt_am, aktualisiert_am, quittiert_am) " +
		"SELECT release_id, CASE n WHEN 3 THEN 'store' ELSE 'gebraucht' END, CASE n WHEN 2 THEN 'grenze' ELSE 'tief' END, " +
		"CASE n WHEN 2 THEN 'haendler' WHEN 3 THEN 'store' ELSE 'markt' END, " +
		"CASE n WHEN 1 THEN 795 WHEN 2 THEN 916 WHEN 3 THEN 1499 ELSE 600 END, " +
		"CASE n WHEN 1 THEN 900 WHEN 2 THEN 1000 WHEN 3 THEN 2999 ELSE 800 END, NULL, " +
		"datetime('now', '-' || n || ' days'), datetime('now', '-' || n || ' days'), CASE n WHEN 4 THEN datetime('now') END " +
		"FROM (SELECT release_id, ROW_NUMBER() OVER (ORDER BY release_id) AS n FROM plan_entry " +
		"WHERE kind = 'wunsch' AND status = 'offen' AND release_id IS NOT NULL) WHERE n <= 4;",
);
// Dazu eine Meldung unter dem ueblichen Preis (Nachtrag 20g-b) an 9005, mit
// der Reihe, aus der sie stammt: Das Tief von 21,99 liegt vor dem Sprung, der
// uebliche Preis ist 34,99. Der Preis der Meldung ist der des Angebots oben.
// 9006 und 9007 stehen noch ueber ihrer Schwelle: Dort nennt das Feld
// "Preisalarm unter" den ueblichen Preis - an 9006 neben dem Tief des
// Haendlers, der laengste Text, den das Feld kennt.
for (const [id, reihe, punkte] of [
	[9005, "markt", [[75, 2199], [60, 3499], [1, 2385]]],
	[9006, "markt", [[75, 1599], [60, 2999], [1, 2482]]],
	[9006, "haendler", [[75, 2699], [60, 2799], [4, 2789]]],
	[9007, "markt", [[75, 1399], [60, 2799], [1, 2579]]],
	// 9008 hat vor 20 Tagen schon gemeldet (unten): Ein neuer Preis muss tiefer
	// liegen, und das Feld sagt es - hoeher als das Tief von 18,99 hergibt.
	[9008, "markt", [[75, 1899], [60, 3499], [20, 1999], [18, 3499], [1, 2676]]],
]) {
	s(
		"INSERT INTO price_snapshot (release_id, channel, kanal, source, condition, price_cents, currency, captured_at) VALUES " +
			punkte.map(([tage, cents]) => `(${id}, 'gebraucht', '${reihe}', '${reihe === "markt" ? "ebay" : "rebuy"}', 'Gut', ${cents}, 'EUR', datetime('now', '-${tage} days'))`).join(", ") +
			";",
	);
}
s(
	"INSERT INTO preis_alarm (release_id, kanal, art, reihe, preis_cents, vorher_cents, erstellt_am, aktualisiert_am) VALUES " +
		"(9005, 'gebraucht', 'median', 'markt', 2385, 3499, datetime('now', '-1 days'), datetime('now', '-1 days'));",
);
s(
	"INSERT INTO preis_alarm (release_id, kanal, art, reihe, preis_cents, vorher_cents, erstellt_am, aktualisiert_am, quittiert_am) VALUES " +
		"(9008, 'gebraucht', 'median', 'markt', 1999, 3499, datetime('now', '-20 days'), datetime('now', '-20 days'), datetime('now', '-19 days'));",
);
for (const [grenze, versatz] of [[1000, 0], [99999, 1]]) {
	s(
		`UPDATE release SET preis_grenze_cents = ${grenze}, preis_grenze_am = datetime('now', '-3 days') WHERE id = ` +
			"(SELECT release_id FROM plan_entry WHERE kind = 'wunsch' AND status = 'offen' AND release_id IS NOT NULL " +
			`ORDER BY release_id LIMIT 1 OFFSET ${versatz});`,
	);
}

s(
	"INSERT INTO psn_sync_run (started_at, finished_at, status, titles_seen, started_by) VALUES " +
		`(datetime('now', '-6 hours'), datetime('now', '-5 hours'), 'erfolg', ${ANZAHL}, 'cron');`,
);
// Spieler- und Kritikerwertung (Stufe 20k), getrennt erfunden, damit die
// beiden Sortierungen sichtbar verschieden ordnen. Jedes zehnte Spiel ohne
// Spielerwertung, jedes siebte ohne Kritik - "unbekannt" muss im Bild
// vorkommen. Das Spiel mit allem behaelt seine Kritik (86) und bekommt 79.
s(
	"UPDATE game SET user_score = CASE WHEN id % 10 = 0 THEN NULL ELSE 55 + (id * 13) % 40 END, " +
		"user_score_count = CASE WHEN id % 10 = 0 THEN NULL ELSE 5 + (id * 37) % 900 END, " +
		"critic_score = CASE WHEN id % 7 = 0 THEN NULL ELSE 60 + (id * 7) % 35 END, " +
		"critic_score_count = CASE WHEN id % 7 = 0 THEN NULL ELSE 3 + id % 60 END, " +
		`critic_source = CASE WHEN id % 7 = 0 THEN NULL ELSE 'igdb' END WHERE id <> ${R};`,
);
s(`UPDATE game SET user_score = 79, user_score_count = 312 WHERE id = ${R};`);
s("PRAGMA foreign_keys = ON;");

process.stdout.write(`${zeilen.join("\n")}\n`);
