import { ERLAUBTE_PLATTFORMEN, type Plattform } from "../domain/titel";
import { PLAY_STATUS, type PlayStatus } from "../domain/play-status";
import { HUELLE_SCHLUESSEL } from "./ownership";

/**
 * Kennzahlen fuers Dashboard (Stufe 19a, Abschnitt 13).
 *
 * Rein lesend: Es entsteht keine Aenderung, deshalb auch kein `game_event`
 * (8.5). Alle Abfragen laufen in einem Batch und sind einzeln in
 * test/lesekosten.spec.ts gemessen - das Dashboard ist die erste Seite nach
 * jedem Start der App und darf nicht teuer sein (Zeilenlese-Grenze,
 * Abschnitt 2).
 *
 * Zwei Dinge, die hier bewusst NICHT passieren:
 *
 * - Die Plattform kommt aus `release.platform`, nie aus
 *   `trophy_progress.platform`. Sonys Rohwert ist mehrwertig: 33 der 431
 *   Listen tragen "PSVITA,PS4" oder "PS3,PSVITA,PS4", zwei sogar
 *   "PS5,PSPC". Eine Gruppierung darueber erfaende Plattformen, die es nicht
 *   gibt - und ein "PSPC" verstiesse gegen "nur PS3, PS4, PS5 und Vita" (7.6).
 * - Kein `UNION ALL` ueber die Zaehler. D1 erlaubt hoechstens fuenf Terme in
 *   einem zusammengesetzten SELECT (gemessen am 24.09.2026 gegen Produktion
 *   und lokale D1: sechs antworten mit "too many terms in compound SELECT").
 *   Gezaehlt wird deshalb per SUM(bedingung) und GROUP BY, wie in
 *   IgdbRepository.zaehlung() und ReviewRepository.zaehlungNachGrund().
 */

/**
 * "Gespielt" hat genau eine Definition (Nachtrag f1n, Entscheidung des
 * Nutzers vom 07.12.2026): eine Trophaeenliste - auch bei 0 % - ODER
 * Spielzeit ueber 0 laut Sony (`psn_played_title`, 7.7). Eine leere
 * Spielzeit (PS3, Vita, nie gemeldet) ist keine Spielzeit. Gebraucht wird
 * die Verneinung, als zwei NOT EXISTS statt eines OR (CLAUDE.md,
 * Zeilenlesegrenze), jedes ein Index-Lookup: idx_trophy_release und
 * idx_played_release. Steht EINMAL und gilt fuer die Sammlung
 * (AUSSER_SAMMLUNG) und die Backlog-Kandidaten (BACKLOG_KANDIDATEN,
 * `src/db/plan.ts`).
 */
export const NICHT_GESPIELT = (releaseId: string): string =>
	`(NOT EXISTS (SELECT 1 FROM trophy_progress tg WHERE tg.release_id = ${releaseId}) ` +
	`AND NOT EXISTS (SELECT 1 FROM psn_played_title pp0 WHERE pp0.release_id = ${releaseId} AND pp0.play_duration_s > 0))`;

/**
 * Was NICHT zur Sammlung zaehlt (Abschnitt 3) - ein Release ohne
 * Trophaeenliste und ohne Disc, das zudem eines von zwei ist:
 *
 * - **nur ein Wunsch** (Stufe 10): keine Berechtigung, aber ein offener Wunsch;
 * - **nur PS Plus und nicht gespielt** (Nachtrag f1n): keine Berechtigung
 *   ausser `plus` und nicht gespielt (NICHT_GESPIELT). Ohne Wunsch-Bedingung;
 * - **leer** (Nachtrag f1p, Entscheidung des Nutzers vom 07.12.2026): keine
 *   Berechtigung, nicht gespielt, keine eigene Bewertung (keine Zeile in
 *   `play_status` - dieselbe Bedingung wie die Waise in
 *   `GamesRepository.waiseAufraeumen`) und kein offener Listeneintrag. Ein
 *   offener To-Do-, Backlog- oder Kauf-Eintrag ohne Wunsch haelt den Release.
 *
 * Alle Faelle teilen "keine Berechtigung ausser plus"; was sie trennt, ist,
 * ob ueberhaupt eine Berechtigung da ist - dann eine aus dem Abo - und ohne
 * sie, ob ein Wunsch, ein anderer Eintrag oder nichts daran haengt. Deshalb
 * verschachtelte CASE statt eines OR: keine Unterabfrage liegt in einem
 * OR (CLAUDE.md, Zeilenlesegrenze), und SQLite wertet nur den gewaehlten
 * Zweig aus. Die Reihenfolge der Glieder ist die der Kosten: Die meisten
 * Releases haben eine Trophaeenliste, und das erste Glied beendet die
 * Pruefung. Der Plus-Zweig fragt die Liste in NICHT_GESPIELT noch einmal -
 * bewusst, damit "gespielt" nur an einer Stelle definiert ist; der zweite
 * Lookup trifft nur Releases ohne Liste, Disc und Kauf.
 *
 * Die Bedingung steht EINMAL und hat zwei Fassungen, die sich nur im ersten
 * Glied unterscheiden: `AUSSER_SAMMLUNG` fuer Abfragen ohne Join auf
 * trophy_progress (Dashboard), `AUSSER_SAMMLUNG_GEJOINT` fuer die
 * Sammlungsansicht, die trophy_progress schon als `t` joint. Sonst zaehlte das
 * Dashboard eine andere Sammlung als die Sammlungsansicht;
 * `test/stats-repo.spec.ts` haelt fest, dass beide dieselbe Menge ergeben.
 *
 * **Die Wunsch-Pruefung geht ueber den Release-Index (Nachtrag 24d).** Mit
 * `pe0.kind = 'wunsch' AND pe0.status = 'offen'` nimmt D1 in der Produktion den Index mit
 * zwei Gleichheitsspalten, `idx_plan_offen (kind, status, position)`, statt
 * `idx_plan_release (release_id)` mit einer - und liest je Release ohne Liste,
 * Disc und Berechtigung ALLE offenen Wuensche (05.12.2026 in der Produktion:
 * 295 je Release, PLATTFORM_SQL 43 946 gelesene Zeilen statt 4 394). Das
 * unaere `+` nimmt einer Spalte die Eignung als Indexterm; das ist der Weg,
 * den die SQLite-Dokumentation fuer genau diesen Fall nennt. Beide Spalten
 * tragen es, nicht nur `kind`: So bleibt `release_id` der einzige Indexterm,
 * auch wenn spaeter ein Index mit `status` vorn hinzukommt. `INDEXED BY`
 * waere strenger, liesse aber das Dashboard mit einem Fehler antworten,
 * sobald der Index umbenannt wird. Das `+` nimmt auch die Spaltenaffinitaet -
 * hier ohne Folge, Spalte und Literal sind beide TEXT.
 * Die lokale D1 waehlt den Release-Index auch ohne `+` - die Zeilenzahlen
 * des Tests sehen den Ausweg nicht. `test/lesekosten.spec.ts` prueft deshalb
 * den Plan mit erzwungenem idx_plan_offen (Nachtrag 24d).
 */
const OHNE_DISC_UND_KAUF =
	"NOT EXISTS (SELECT 1 FROM physical_copy p0 WHERE p0.release_id = r.id) " +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d0 WHERE d0.release_id = r.id AND d0.source <> 'plus') " +
	"AND CASE WHEN EXISTS (SELECT 1 FROM digital_entitlement d4 WHERE d4.release_id = r.id) " +
	`THEN ${NICHT_GESPIELT("r.id")} ` +
	"ELSE CASE WHEN EXISTS (SELECT 1 FROM plan_entry pe0 WHERE pe0.release_id = r.id " +
	"AND +pe0.kind = 'wunsch' AND +pe0.status = 'offen') THEN 1 " +
	"WHEN EXISTS (SELECT 1 FROM plan_entry pe1 WHERE pe1.release_id = r.id AND +pe1.status = 'offen') THEN 0 " +
	`ELSE ${NICHT_GESPIELT("r.id")} AND NOT EXISTS (SELECT 1 FROM play_status ps0 WHERE ps0.release_id = r.id) END END`;

export const AUSSER_SAMMLUNG =
	`(NOT EXISTS (SELECT 1 FROM trophy_progress t0 WHERE t0.release_id = r.id) AND ${OHNE_DISC_UND_KAUF})`;

/** Dieselbe Bedingung fuer Abfragen mit `LEFT JOIN trophy_progress t` (SammlungRepository). */
export const AUSSER_SAMMLUNG_GEJOINT = `(t.release_id IS NULL AND ${OHNE_DISC_UND_KAUF})`;

/**
 * Je Plattform. Jede Unterabfrage ist ein Index-Lookup ueber einen
 * Fremdschluessel (Migration 0008), kein Tabellenscan - und keine benutzt ein
 * OR ueber zwei Spalten, das SQLite auf idx_plan_offen ausweichen liesse
 * (gemessen in Stufe 15). Die Wunsch-Pruefung in AUSSER_SAMMLUNG tat es trotzdem,
 * ohne OR (Nachtrag 24d, siehe dort).
 */
export const PLATTFORM_SQL =
	"SELECT r.platform AS platform, COUNT(*) AS releases, COUNT(DISTINCT r.game_id) AS spiele, " +
	"SUM(EXISTS (SELECT 1 FROM trophy_progress t1 WHERE t1.release_id = r.id)) AS mit_liste, " +
	"SUM(EXISTS (SELECT 1 FROM trophy_progress t2 WHERE t2.release_id = r.id " +
	"AND t2.defined_platinum > 0)) AS platin_moeglich, " +
	"SUM(EXISTS (SELECT 1 FROM trophy_progress t3 WHERE t3.release_id = r.id " +
	"AND t3.defined_platinum > 0 AND t3.earned_platinum > 0)) AS platin, " +
	"SUM(EXISTS (SELECT 1 FROM digital_entitlement d1 WHERE d1.release_id = r.id)) AS digital, " +
	// Digital NUR ueber PS Plus (Stufe 24): eine Berechtigung aus dem Abo und
	// keine andere. Zwei Unterabfragen statt eines OR (CLAUDE.md), beide ueber
	// den Fremdschluesselindex. Am 07.11.2026 waren das 159 der 215.
	"SUM(EXISTS (SELECT 1 FROM digital_entitlement d2 WHERE d2.release_id = r.id AND d2.source = 'plus') " +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d3 WHERE d3.release_id = r.id AND d3.source <> 'plus')) AS nur_plus " +
	`FROM release r WHERE NOT ${AUSSER_SAMMLUNG} GROUP BY r.platform`;

/**
 * Discs je Plattform, als HUELLEN gezaehlt (Nachtrag f1h): Eine
 * Collection-Disc traegt an jedem ihrer Spiele ein Exemplar mit demselben
 * Code und ist trotzdem eine Disc im Regal (`HUELLE_SCHLUESSEL`). Bis f1h
 * stand hier "Releases mit Disc" in PLATTFORM_SQL - bei je Release genau einer
 * Disc dieselbe Zahl. Ein Release mit Disc gehoert nie zu AUSSER_SAMMLUNG, die
 * Bedingung entfaellt deshalb. Ein Lauf ueber physical_copy, je Zeile ein
 * Primaerschluessel-Lookup auf release.
 */
export const HUELLEN_SQL =
	`SELECT r.platform AS platform, COUNT(DISTINCT ${HUELLE_SCHLUESSEL}) AS huellen ` +
	"FROM physical_copy p JOIN release r ON r.id = p.release_id GROUP BY r.platform";

/** Ein Release ohne Zeile in play_status zaehlt als 'nicht_gespielt' (Abschnitt 12). */
export const STATUS_SQL =
	"SELECT COALESCE(ps.status, 'nicht_gespielt') AS status, COUNT(*) AS n " +
	"FROM release r LEFT JOIN play_status ps ON ps.release_id = r.id " +
	`WHERE NOT ${AUSSER_SAMMLUNG} GROUP BY 1`;

/**
 * Trophaeen je Stufe - ueber ALLE Listen, ohne JOIN.
 *
 * Bewusst ohne Verknuepfung auf release: Eine noch nicht zugeordnete Liste
 * traegt trotzdem erspielte Trophaeen, und die Summe soll der Zahl bei PSN
 * entsprechen (Entscheidung des Nutzers vom 24.09.2026). `ohne_zuordnung`
 * sagt, wie viele das sind.
 *
 * Platin ist dreiwertig (Abschnitt 13): `platin_moeglich` zaehlt die Listen
 * MIT Platin-Trophaee, nicht alle - 93 der 431 haben gar keine.
 */
export const TROPHAEEN_SQL =
	"SELECT COUNT(*) AS listen, SUM(release_id IS NULL) AS ohne_zuordnung, " +
	"SUM(defined_bronze) AS definiert_bronze, SUM(earned_bronze) AS erspielt_bronze, " +
	"SUM(defined_silver) AS definiert_silber, SUM(earned_silver) AS erspielt_silber, " +
	"SUM(defined_gold) AS definiert_gold, SUM(earned_gold) AS erspielt_gold, " +
	"SUM(defined_platinum) AS definiert_platin, SUM(earned_platinum) AS erspielt_platin, " +
	"SUM(defined_platinum > 0) AS platin_moeglich, " +
	"SUM(defined_platinum > 0 AND earned_platinum > 0) AS platin_erspielt " +
	"FROM trophy_progress";

/** Offene Eintraege auf To-Do und Backlog, ueber idx_plan_offen. */
export const LISTEN_SQL =
	"SELECT kind, COUNT(*) AS n FROM plan_entry " +
	"WHERE kind IN ('backlog','todo') AND status = 'offen' GROUP BY kind";

/**
 * Spiele, die mindestens ein Release in der Sammlung haben.
 *
 * Ueber `release` statt ueber `game`: Die Bedingung braucht ohnehin eine
 * Release-Zeile, und so faellt der zweite Tabellenscan weg (gemessen 1 293
 * gelesene Zeilen weniger). Ein Spiel ohne jedes Release zaehlt damit nicht
 * mit - das ist richtig, es hat nichts in der Sammlung.
 */
export const SPIELE_SQL = `SELECT COUNT(DISTINCT r.game_id) AS n FROM release r WHERE NOT ${AUSSER_SAMMLUNG}`;

/**
 * Das zuletzt GESPIELTE Spiel mit Platin - nicht das zuletzt erspielte.
 *
 * Wann ein Platin erspielt wurde, weiss die Datenbank nicht: Von 164 Spielen
 * mit Platin hat keines ein `finished_at` (gemessen 27.09.2026), und der
 * Zeitpunkt je Trophaee kommt erst mit Stufe 19b (7.7). Die Ueberschrift in
 * der Oberflaeche sagt das auch so; mit 19b tauscht hier nur die Abfrage.
 *
 * 431 Zeilen ohne Index auf last_played_at sind ein Scan - bei dieser
 * Groessenordnung billiger als ein weiterer Index.
 */
/**
 * Das zuletzt erspielte Platin - seit Stufe 19b das ECHTE.
 *
 * Bis dahin stand hier "zuletzt gespielt, mit Platin": Wann ein Platin
 * erspielt wurde, wusste die Datenbank nicht, von 164 Platin-Spielen trug
 * keines ein Beendet-Datum, und die Ueberschrift sagte deshalb genau das, was
 * die Zahl hergab (Entscheidung des Nutzers vom 24.09.2026). Mit
 * `trophy.earned_at` gibt es den Zeitpunkt, und die Frage des Nutzers vom
 * 01.10.2026 - "koennte das jetzt nicht einfach 'letztes Platin' sein?" -
 * beantwortet sich mit ja.
 *
 * Ueber den Teilindex auf `earned_at`: Die Auswahl ist ein Rueckwaertslauf,
 * der beim ersten Platin stehenbleibt, kein Lauf ueber den Bestand.
 */
export const LETZTES_PLATIN_SQL =
	"SELECT g.id AS game_id, g.title, g.cover_url, r.platform, " +
	"tp.progress_pct, tr.earned_at AS erspielt_am, tr.name AS platin_name, " +
	"tp.earned_bronze, tp.earned_silver, tp.earned_gold, tp.earned_platinum " +
	"FROM trophy tr " +
	"JOIN trophy_progress tp ON tp.np_communication_id = tr.np_communication_id " +
	"JOIN release r ON r.id = tp.release_id JOIN game g ON g.id = r.game_id " +
	"WHERE tr.earned = 1 AND tr.grade = 'platin' AND tr.earned_at IS NOT NULL " +
	"ORDER BY tr.earned_at DESC LIMIT 1";

/**
 * Die zuletzt erspielte Trophaee, gleich welcher Stufe (Stufe 24).
 *
 * Derselbe Rueckwaertslauf ueber den Teilindex auf `earned_at` wie beim
 * Platin, der bei der ersten Zeile stehenbleibt (9 gelesene Zeilen gegen die
 * Produktion, 07.11.2026). Anders als dort mit LEFT JOIN: Auch eine noch
 * nicht zugeordnete Liste traegt erspielte Trophaeen, dann steht der Rohtitel
 * von Sony da und kein Link.
 */
export const LETZTE_TROPHAEE_SQL =
	"SELECT tr.name, tr.grade, tr.earned_at AS erspielt_am, tr.earned_rate, tr.icon_url, " +
	"COALESCE(g.title, tp.title_name) AS title, g.id AS game_id, r.platform " +
	"FROM trophy tr " +
	"JOIN trophy_progress tp ON tp.np_communication_id = tr.np_communication_id " +
	"LEFT JOIN release r ON r.id = tp.release_id LEFT JOIN game g ON g.id = r.game_id " +
	"WHERE tr.earned = 1 AND tr.earned_at IS NOT NULL " +
	"ORDER BY tr.earned_at DESC LIMIT 1";

export type PlattformZeile = {
	platform: string;
	releases: number;
	spiele: number;
	mit_liste: number;
	platin_moeglich: number;
	platin: number;
	/** Discs als Huellen (Nachtrag f1h, `HUELLEN_SQL`). */
	disc: number;
	digital: number;
	/** Digital nur ueber PS Plus (Stufe 24). */
	nur_plus: number;
};

export type TrophaeenZeile = {
	listen: number;
	ohne_zuordnung: number;
	definiert_bronze: number | null;
	erspielt_bronze: number | null;
	definiert_silber: number | null;
	erspielt_silber: number | null;
	definiert_gold: number | null;
	erspielt_gold: number | null;
	definiert_platin: number | null;
	erspielt_platin: number | null;
	platin_moeglich: number | null;
	platin_erspielt: number | null;
};

export type LetztesPlatinZeile = {
	game_id: number;
	title: string;
	cover_url: string | null;
	platform: string;
	progress_pct: number;
	/** Wann das Platin erspielt wurde (Stufe 19b). */
	erspielt_am: string;
	/** Wie die Platin-Trophäe heißt. */
	platin_name: string;
	earned_bronze: number;
	earned_silver: number;
	earned_gold: number;
	earned_platinum: number;
};

export type LetzteTrophaeeZeile = {
	name: string;
	grade: string;
	erspielt_am: string;
	/** Anteil der Spieler in Prozent; null heisst unbekannt. */
	earned_rate: number | null;
	/** Das Trophaeensymbol von Sony (Stufe 24b), wie in der Trophaeenliste. */
	icon_url: string | null;
	title: string;
	/** null, solange die Liste keinem Spiel zugeordnet ist. */
	game_id: number | null;
	platform: string | null;
};

export type Kennzahlen = {
	spiele: number;
	releases: number;
	plattformen: Record<Plattform, PlattformZeile>;
	status: Record<PlayStatus, number>;
	trophaeen: TrophaeenZeile;
	listen: { backlog: number; todo: number };
	letztesPlatin: LetztesPlatinZeile | null;
	letzteTrophaee: LetzteTrophaeeZeile | null;
};

/** Eine leere Zeile, damit eine Plattform ohne Release als 0 erscheint statt zu fehlen. */
function leerePlattform(platform: string): PlattformZeile {
	return {
		platform,
		releases: 0,
		spiele: 0,
		mit_liste: 0,
		platin_moeglich: 0,
		platin: 0,
		disc: 0,
		digital: 0,
		nur_plus: 0,
	};
}

export class StatsRepository {
	constructor(private readonly db: D1Database) {}

	/**
	 * Alle Kennzahlen in einem Batch.
	 *
	 * Die Ergebnisse kippen in vorbelegte Records - fehlende Plattformen und
	 * Status erscheinen dann als 0 statt zu fehlen (dasselbe Muster wie
	 * ReviewRepository.zaehlungNachGrund).
	 */
	async kennzahlen(): Promise<Kennzahlen> {
		const [plattformen, status, trophaeen, listen, spiele, letztes, letzteTrophaee, huellen] = await this.db.batch([
			this.db.prepare(PLATTFORM_SQL),
			this.db.prepare(STATUS_SQL),
			this.db.prepare(TROPHAEEN_SQL),
			this.db.prepare(LISTEN_SQL),
			this.db.prepare(SPIELE_SQL),
			this.db.prepare(LETZTES_PLATIN_SQL),
			this.db.prepare(LETZTE_TROPHAEE_SQL),
			this.db.prepare(HUELLEN_SQL),
		]);

		const jePlattform = Object.fromEntries(
			ERLAUBTE_PLATTFORMEN.map((p) => [p, leerePlattform(p)]),
		) as Record<Plattform, PlattformZeile>;
		for (const zeile of plattformen.results as PlattformZeile[]) {
			// Eine unbekannte Plattform kann es wegen des CHECK auf release
			// nicht geben; faellt sie doch an, bleibt sie draussen statt eine
			// fuenfte Spalte aufzumachen (7.6).
			if (zeile.platform in jePlattform) jePlattform[zeile.platform as Plattform] = { ...zeile, disc: 0 };
		}
		for (const zeile of huellen.results as { platform: string; huellen: number }[]) {
			if (zeile.platform in jePlattform) jePlattform[zeile.platform as Plattform].disc = zeile.huellen;
		}

		const jeStatus = Object.fromEntries(PLAY_STATUS.map((s) => [s, 0])) as Record<PlayStatus, number>;
		for (const zeile of status.results as { status: string; n: number }[]) {
			if (zeile.status in jeStatus) jeStatus[zeile.status as PlayStatus] = zeile.n;
		}

		const jeListe = { backlog: 0, todo: 0 };
		for (const zeile of listen.results as { kind: string; n: number }[]) {
			if (zeile.kind === "backlog" || zeile.kind === "todo") jeListe[zeile.kind] = zeile.n;
		}

		return {
			spiele: (spiele.results[0] as { n: number } | undefined)?.n ?? 0,
			releases: Object.values(jePlattform).reduce((summe, z) => summe + z.releases, 0),
			plattformen: jePlattform,
			status: jeStatus,
			trophaeen: trophaeen.results[0] as TrophaeenZeile,
			listen: jeListe,
			letztesPlatin: (letztes.results[0] as LetztesPlatinZeile | undefined) ?? null,
			letzteTrophaee: (letzteTrophaee.results[0] as LetzteTrophaeeZeile | undefined) ?? null,
		};
	}
}
