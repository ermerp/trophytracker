import { quelleAusMatch, type EreignisQuelle } from "../domain/ereignis";
import type { IgdbKandidat, IgdbMetadaten } from "../domain/igdb";
import { anzeigeTitel, titelSchluessel, type Plattform } from "../domain/titel";
import { eins, einzeln, ersteZeile, zeilen, type Baustein } from "./baustein";
import type { EventRepository } from "./events";
import { hintergrundBeiZuordnung } from "./hintergrund";

/**
 * Faellig zum Auffrischen: nie gestempelt, oder vor der Grenze. ZWEI
 * Bedingungen statt eines `OR` (Stufe 18s) - jede ein Lookup im Teilindex
 * aus 0036, dessen Praedikat (`igdb_id IS NOT NULL`) hier stehen muss.
 * Auswahl und Rest teilen den Text.
 */
const NIE_AUFGEFRISCHT = "igdb_id IS NOT NULL AND igdb_synced_at IS NULL";
const aufgefrischtVor = (grenze: string) => `igdb_id IS NOT NULL AND igdb_synced_at < ${grenze}`;

/**
 * Die `?1` am laengsten nicht aufgefrischten Spiele vor einer Grenze - ein
 * SQL-Ausdruck aus dem Code, nie eine Eingabe. Jeder Zweig liest hoechstens
 * `?1` Indexeintraege; aussen sortiert SQLite NULL aufsteigend nach vorn,
 * und `id` ist der Rowid am Ende des Index - beides dieselbe Ordnung wie
 * innen. Deshalb kein `ORDER BY igdb_synced_at IS NOT NULL`: Das las den
 * ganzen Bestand, auch wenn nichts faellig war (479 Zeilen je Aufruf).
 */
const auffrischAuswahl = (grenze: string) =>
	"SELECT id, igdb_id FROM (" +
	`SELECT id, igdb_id, igdb_synced_at FROM (SELECT id, igdb_id, igdb_synced_at FROM game WHERE ${NIE_AUFGEFRISCHT} ORDER BY id LIMIT ?1) ` +
	"UNION ALL " +
	`SELECT id, igdb_id, igdb_synced_at FROM (SELECT id, igdb_id, igdb_synced_at FROM game WHERE ${aufgefrischtVor(grenze)} ORDER BY igdb_synced_at, id LIMIT ?1)` +
	") ORDER BY igdb_synced_at, id LIMIT ?1";

/** Dieselbe Auswahl ohne Grenze: der Teilindex in seiner eigenen Reihenfolge. */
const AUFFRISCH_AUSWAHL_OHNE_FRIST =
	"SELECT id, igdb_id FROM game WHERE igdb_id IS NOT NULL ORDER BY igdb_synced_at, id LIMIT ?1";

/** Exportiert, damit die Lesekosten-Messung die Abfrage aus dem Code nimmt (CLAUDE.md). */
export const AELTESTER_AUFFRISCH_STEMPEL =
	"SELECT MIN(igdb_synced_at) AS am FROM game WHERE igdb_id IS NOT NULL";

export type UngeprueftesSpiel = {
	id: number;
	title: string;
	sort_title: string;
	/** Kommagetrennt aus release.platform, oder null ohne Release. */
	plattformen: string | null;
};

export type OffenesSpiel = UngeprueftesSpiel & {
	igdb_checked_at: string;
	icon_url: string | null;
};

/** Was ein abgelegter IGDB-Kandidat traegt - am Spiel wie an der Importzeile (`wunschliste.ts`). */
export type KandidatSpalten = {
	igdb_id: number;
	name: string;
	slug: string | null;
	cover_url: string | null;
	release_date: string | null;
	platforms: string | null;
	game_type: string | null;
	critic_score: number | null;
	critic_score_count: number | null;
	user_score: number | null;
	user_score_count: number | null;
	position: number;
};

export type KandidatZeile = KandidatSpalten & { game_id: number };

/** Die Bindewerte eines Kandidaten von `igdb_id` bis `user_score_count`, in dieser Reihenfolge. */
export function kandidatWerte(k: IgdbKandidat) {
	return [
		k.igdbId,
		k.name,
		k.slug,
		k.coverUrl,
		k.releaseDate,
		k.plattformen.length > 0 ? k.plattformen.join(",") : null,
		k.typ,
		k.criticScore,
		k.criticScoreCount,
		k.userScore,
		k.userScoreCount,
	];
}

export type IgdbZaehlung = {
	gesamt: number;
	verknuepft: number;
	zurPruefung: number;
	ungeprueft: number;
	abgelehnt: number;
	letzteAktualisierung: string | null;
};

export type Verknuepfungsquelle = "automatisch" | "manuell";

export type OhneZuordnungZeile = {
	quelle: "spiel" | "plan_wunsch" | "plan_todo" | "plan_backlog" | "plan_kauf";
	ref_id: number;
	title: string;
	zustand: "nicht_gesucht" | "zur_pruefung" | "abgelehnt" | "freitext";
};

/**
 * Buchfuehrung des IGDB-Abgleichs auf `game` und die Kandidaten in
 * `igdb_candidate` (Abschnitt 7.6).
 *
 * Die Zustaende eines Spiels sind aus den Zeitstempeln abgeleitet, es gibt
 * keine Statusspalte (Migration 0010). Kritikerwertungen werden nur
 * ueberschrieben, wenn sie von IGDB stammen oder noch fehlen -
 * critic_source ist genau dafuer da (Abschnitt 7.5). Die Spielerwertung
 * (user_score, Stufe 20k) kommt nur von IGDB und wird immer uebernommen.
 */
export class IgdbRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
	) {}

	private static readonly UNGEPRUEFT =
		"igdb_id IS NULL AND igdb_checked_at IS NULL AND igdb_declined_at IS NULL";
	private static readonly ZUR_PRUEFUNG =
		"igdb_id IS NULL AND igdb_checked_at IS NOT NULL AND igdb_declined_at IS NULL";

	/** Die naechsten Spiele, bei denen noch nie gesucht wurde. */
	async naechsteUngeprueft(n: number): Promise<UngeprueftesSpiel[]> {
		const { results } = await this.db
			.prepare(
				"SELECT g.id, g.title, g.sort_title, " +
					"(SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen " +
					`FROM game g WHERE ${IgdbRepository.UNGEPRUEFT} ORDER BY g.id LIMIT ?`,
			)
			.bind(n)
			.all<UngeprueftesSpiel>();
		return results;
	}

	/** Spiel und Plattformen fuer die manuelle Verknuepfung im Spieldetail. */
	async spiel(id: number): Promise<UngeprueftesSpiel | null> {
		return this.db
			.prepare(
				"SELECT g.id, g.title, g.sort_title, " +
					"(SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen " +
					"FROM game g WHERE g.id = ?",
			)
			.bind(id)
			.first<UngeprueftesSpiel>();
	}

	/**
	 * Verknuepft ein Spiel mit einem IGDB-Eintrag und uebernimmt die
	 * Metadaten. Loescht die Kandidaten und hebt eine Ablehnung auf - die
	 * Verknuepfung ist die neuere Entscheidung.
	 *
	 * Titel (Entscheidung des Nutzers vom 16.09.2026): Ein Spiel ohne
	 * Trophaeenliste - von Hand angelegt oder aus einem Wunsch - bekommt
	 * den IGDB-Namen (anzeigeTitel) und den Schluessel dazu; ein Spiel mit
	 * Trophaeenliste behaelt den aus Sony normalisierten Titel (7.6). Nur
	 * hier, nicht beim Auffrischen: Was der Nutzer danach umbenennt, bleibt.
	 */
	async verknuepfen(
		gameId: number,
		m: IgdbMetadaten,
		quelle: Verknuepfungsquelle,
		/** Fuer das Protokoll (8.5): 'import', wenn der Wunschlisten-Import verknuepft. */
		anlass: EreignisQuelle = quelleAusMatch(quelle, "igdb"),
	): Promise<boolean> {
		const [, , update] = await this.db.batch(this.verknuepfenAnweisungen(gameId, m, quelle, anlass));
		return (update.meta.changes ?? 0) > 0;
	}

	/**
	 * Die vier Anweisungen einer Verknuepfung, das UPDATE an Index 2 - fuer
	 * `verknuepfen` und fuer das Uebernehmen eines Kaufs ohne Spiel (Stufe
	 * 18t-b), das sie in SEINEN Batch legt: hinter das Spiel, das dort
	 * entsteht, und hinter die angehaengte Trophaeenliste, damit die Titelregel
	 * (OHNE_LISTE) den Stand nach dem Anhaengen sieht.
	 */
	verknuepfenAnweisungen(
		gameId: number,
		m: IgdbMetadaten,
		quelle: Verknuepfungsquelle,
		anlass: EreignisQuelle = quelleAusMatch(quelle, "igdb"),
	): D1PreparedStatement[] {
		const titel = anzeigeTitel(m.name);
		return [
			this.events.statement({
				source: anlass,
				kind: "igdb_verknuepft",
				gameId,
				field: "igdb_matched_source",
				neu: quelle,
				detail: m.igdbSlug ?? String(m.igdbId),
			}),
			// Titel aus IGDB uebernommen - nur bei Spielen ohne Liste und nur, wenn er sich aendert.
			this.events.insertSelect(
				"SELECT ?, game.id, NULL, game.title, 'spiel_umbenannt', 'title', game.title, ?, 'aus IGDB' FROM game " +
					`WHERE game.id = ? AND game.title <> ? AND ${IgdbRepository.OHNE_LISTE}`,
				anlass,
				titel,
				gameId,
				titel,
			),
			this.db
				.prepare(
					"UPDATE game SET igdb_id = ?, igdb_slug = ?, cover_url = ?, release_date = ?, release_status = ?, " +
						IgdbRepository.kritikSetzen("?", "?") +
						"user_score = ?, user_score_count = ?, " +
						"igdb_matched_at = datetime('now'), igdb_matched_source = ?, " +
						"igdb_checked_at = datetime('now'), igdb_synced_at = datetime('now'), igdb_declined_at = NULL, " +
						`title = CASE WHEN ${IgdbRepository.OHNE_LISTE} THEN ? ELSE title END, ` +
						`sort_title = CASE WHEN ${IgdbRepository.OHNE_LISTE} THEN ? ELSE sort_title END, ` +
						`${hintergrundBeiZuordnung("?")} ` +
						"WHERE id = ?",
				)
				.bind(
					m.igdbId,
					m.igdbSlug,
					m.coverUrl,
					m.releaseDate,
					m.releaseStatus,
					m.criticScore,
					m.criticScoreCount,
					m.userScore,
					m.userScoreCount,
					quelle,
					titel,
					titelSchluessel(titel),
					// Dreimal fuer hintergrundBeiZuordnung.
					m.igdbId,
					m.igdbId,
					m.igdbId,
					gameId,
				),
			this.db.prepare("DELETE FROM igdb_candidate WHERE game_id = ?").bind(gameId),
		];
	}

	/** Kein Release des Spiels traegt eine Trophaeenliste (Index-Lookups ueber release.game_id und trophy_progress.release_id). */
	private static readonly OHNE_LISTE =
		"NOT EXISTS (SELECT 1 FROM trophy_progress t JOIN release r ON r.id = t.release_id WHERE r.game_id = game.id)";

	/**
	 * Kritikerwertung nur schreiben, wenn sie fehlt oder von IGDB stammt.
	 * Wert und Anzahl als SQL-Ausdruck: `?` beim Verknuepfen, die Spalte der
	 * Portion beim Auffrischen - dieselbe Regel an beiden Stellen.
	 */
	private static kritikSetzen(wert: string, anzahl: string): string {
		return (
			`critic_score = CASE WHEN critic_source IS NULL OR critic_source = 'igdb' THEN ${wert} ELSE critic_score END, ` +
			`critic_score_count = CASE WHEN critic_source IS NULL OR critic_source = 'igdb' THEN ${anzahl} ELSE critic_score_count END, ` +
			"critic_source = CASE WHEN critic_source IS NULL OR critic_source = 'igdb' THEN 'igdb' ELSE critic_source END, " +
			"critic_updated_at = CASE WHEN critic_source IS NULL OR critic_source = 'igdb' THEN datetime('now') ELSE critic_updated_at END, "
		);
	}

	/**
	 * Eine Portion des Auffrischens als Tabelle aus EINEM gebundenen Wert
	 * (Nachtrag 18n-c): D1 erlaubt 100 gebundene Werte je Statement, eine
	 * Portion von 50 Spielen braeuchte 500. `json_each` packt sie in SQL aus,
	 * der Abgleich mit `game` laeuft ueber den Primaerschluessel. Die neuen
	 * Werte heissen `neu_*`: Gleichnamige Spalten waeren im UPDATE neben
	 * `game` mehrdeutig (etwa `critic_score` im ELSE von `kritikSetzen`).
	 */
	private static readonly PORTION =
		"(SELECT value ->> 'gameId' AS game_id, value ->> 'igdbId' AS igdb_id, value ->> 'igdbSlug' AS neu_slug, " +
		"value ->> 'coverUrl' AS neu_cover, value ->> 'releaseDate' AS neu_datum, value ->> 'releaseStatus' AS neu_status, " +
		"value ->> 'criticScore' AS neu_kritik, value ->> 'criticScoreCount' AS neu_kritik_anzahl, " +
		"value ->> 'userScore' AS neu_spieler, value ->> 'userScoreCount' AS neu_spieler_anzahl FROM json_each(?)) AS m";

	/**
	 * Metadaten verknuepfter Spiele erneut uebernehmen - eine ganze Portion
	 * in einem Batch (Nachtrag 18n-c). Bis dahin ein Batch je Spiel: 50
	 * D1-Aufrufe nacheinander, und die kosten die CPU, nicht das Rechnen (10.1).
	 *
	 * `ohneAntwort` sind Spiele, die IGDB auf Anfrage nicht zurueckgab. Sie
	 * werden nur gestempelt: Ohne Stempel waehlt der naechste Aufruf dieselben
	 * Spiele erneut, und der naechtliche Schritt dreht sich im Kreis (Verdacht
	 * vom 21.09.2026). Eine leere Antwort ist ein Ergebnis, kein Grund zur
	 * Wiederholung - kein Ereignis, nichts geaendert.
	 *
	 * Reihenfolge im Batch: Ereignis, Metadaten, Stempel. Das Ereignis steht
	 * VOR dem UPDATE, sonst laese es schon den neuen Status (8.5). Scheitert
	 * eine Anweisung, scheitert der Batch als Ganzes: Kein Spiel der Portion
	 * ist aufgefrischt oder gestempelt, der naechste Aufruf waehlt dieselben
	 * wieder. Ein dauerhaft scheiternder Datensatz haelt damit die ganze
	 * Portion an, nicht nur sich - sichtbar an `status: fehler` in der
	 * Logzeile und nach elf Tagen an `auffrischen_stau` (18n).
	 *
	 * Zurueck: Zahl der aufgefrischten Spiele, aus dem UPDATE allein - nie als
	 * Summe ueber den Batch, sonst zaehlten Protokoll und Stempel mit.
	 */
	async auffrischenAlle(
		eintraege: ReadonlyArray<{ gameId: number; m: IgdbMetadaten }>,
		ohneAntwort: readonly number[],
	): Promise<number> {
		const portion = JSON.stringify(
			eintraege.map(({ gameId, m }) => ({
				gameId,
				igdbId: m.igdbId,
				igdbSlug: m.igdbSlug,
				coverUrl: m.coverUrl,
				releaseDate: m.releaseDate,
				releaseStatus: m.releaseStatus,
				criticScore: m.criticScore,
				criticScoreCount: m.criticScoreCount,
				userScore: m.userScore,
				userScoreCount: m.userScoreCount,
			})),
		);
		const [, ergebnis] = await this.db.batch([
			// Protokoll (8.5) nur fuer den Statuswechsel angekuendigt → erschienen;
			// Cover, Wertung und Datum wechseln bei jedem Auffrischen und sind kein Ereignis.
			// Dieselbe Bedingung wie das UPDATE darunter (id UND igdb_id).
			this.events.insertSelect(
				"SELECT 'igdb', game.id, NULL, game.title, 'erschienen', 'release_status', game.release_status, " +
					`m.neu_status, m.neu_datum FROM game JOIN ${IgdbRepository.PORTION} ` +
					"ON game.id = m.game_id AND game.igdb_id = m.igdb_id " +
					"WHERE game.release_status = 'angekuendigt' AND m.neu_status = 'erschienen'",
				portion,
			),
			this.db
				.prepare(
					"UPDATE game SET igdb_slug = m.neu_slug, cover_url = m.neu_cover, release_date = m.neu_datum, " +
						"release_status = m.neu_status, " +
						IgdbRepository.kritikSetzen("m.neu_kritik", "m.neu_kritik_anzahl") +
						"user_score = m.neu_spieler, user_score_count = m.neu_spieler_anzahl, " +
						`igdb_synced_at = datetime('now') FROM ${IgdbRepository.PORTION} ` +
						"WHERE game.id = m.game_id AND game.igdb_id = m.igdb_id",
				)
				.bind(portion),
			this.db
				.prepare("UPDATE game SET igdb_synced_at = datetime('now') WHERE id IN (SELECT value FROM json_each(?))")
				.bind(JSON.stringify(ohneAntwort)),
		]);
		return ergebnis.meta.changes ?? 0;
	}

	/**
	 * Verknuepfte Spiele, die am laengsten nicht aufgefrischt wurden.
	 *
	 * Mit `mindestAlterTage > 0` nur solche, deren Stand aelter ist (oder
	 * fehlt) - der Cron (Stufe 18) frischt so jedes Spiel etwa woechentlich
	 * auf und laesst den Rest der Nacht in Ruhe; die Handschaltflaeche nimmt
	 * ohne Frist die 50 aeltesten. Beide laufen seit Stufe 18s ueber den
	 * Teilindex aus 0036.
	 */
	async zumAuffrischen(n: number, mindestAlterTage = 0): Promise<Array<{ id: number; igdb_id: number }>> {
		return einzeln(this.db, this.zumAuffrischenBaustein(n, mindestAlterTage));
	}

	/** Dieselbe Auswahl als Baustein - fuer den Lage-Batch des Cron (Stufe 18j). */
	zumAuffrischenBaustein(n: number, mindestAlterTage = 0): Baustein<Array<{ id: number; igdb_id: number }>> {
		// Der Modifier steht als Text im Statement, nicht als Bind - Zahl aus
		// einer Konstanten, nie aus einer Eingabe (CLAUDE.md). Stufe 18b hatte
		// das angekuendigt, aber nur in der Zaehlabfrage der Statusanzeige
		// umgesetzt; die auswaehlende Abfrage band weiter (Befund vom
		// 23.09.2026). Sie tat es nachweislich richtig - die Regel gilt
		// trotzdem, und Code und Regel sollen uebereinstimmen.
		const sql =
			mindestAlterTage > 0
				? auffrischAuswahl(`datetime('now', '-${Math.trunc(mindestAlterTage)} days')`)
				: AUFFRISCH_AUSWAHL_OHNE_FRIST;
		const statement = this.db.prepare(sql).bind(n);
		return eins(statement, (e) => zeilen<{ id: number; igdb_id: number }>(e));
	}

	/**
	 * Einen Auffrisch-Aufruf der Nacht zaehlen (Stufe 18n) - VOR der Arbeit:
	 * Ein Abbruch durch die Laufzeit erreicht kein `catch` (10.1), und ein
	 * Zaehler danach liesse genau die teuren Aufrufe ungezaehlt, die die
	 * Grenze begrenzen soll. Ein gescheiterter Aufruf zaehlt also mit.
	 *
	 * Der erste Aufruf eines UTC-Tags legt den Stand an und zaehlt dabei die
	 * verknuepften Spiele (ueber den Teilindex aus 0036); jeder weitere zaehlt
	 * nur hoch, die Zahl der Spiele gilt fuer die ganze Nacht. Die Grenze
	 * rechnet `auffrischGrenze` daraus (src/sync/cron.ts), nicht SQL - die
	 * Formel steht an einer Stelle. Kein Protokoll: ein Arbeitsstand wie der
	 * der Spielzeit, keine Nutzerdaten (8.5).
	 */
	async auffrischAufrufZaehlen(schluessel: string, heute: string): Promise<void> {
		await this.db
			.prepare(
				"INSERT INTO app_setting (key, value) " +
					"SELECT ?1, json_object('datum', ?2, 'aufrufe', 1, 'spiele', COUNT(*)) FROM game WHERE igdb_id IS NOT NULL " +
					"ON CONFLICT(key) DO UPDATE SET value = CASE WHEN json_extract(app_setting.value, '$.datum') = ?2 " +
					"THEN json_set(app_setting.value, '$.aufrufe', json_extract(app_setting.value, '$.aufrufe') + 1) " +
					"ELSE excluded.value END",
			)
			.bind(schluessel, heute)
			.run();
	}

	/**
	 * Die Uhr der Datenbank (Nachtrag 18n-b): Ein Durchgang "Auffrischen" von
	 * Hand beginnt hier, und die Stempel schreibt dieselbe Uhr
	 * (`datetime('now')`). Die Uhr des Workers koennte eine Sekunde abweichen -
	 * dann gaelten frisch gestempelte Spiele als offen, und der Durchgang
	 * kaeme nie an sein Ende.
	 */
	async datenbankZeit(): Promise<string> {
		const z = await this.db.prepare("SELECT datetime('now') AS jetzt").first<{ jetzt: string }>();
		return z!.jetzt;
	}

	/**
	 * Die naechsten `n` eines Durchgangs von Hand (Nachtrag 18n-b): nur
	 * Spiele, die seit `seit` nicht aufgefrischt wurden, die aeltesten zuerst.
	 * Ohne die Bedingung naehme die letzte Runde Spiele dieses Durchgangs ein
	 * zweites Mal, und die Zahlen am Ende zaehlten sie doppelt.
	 */
	async zumAuffrischenVor(seit: string, n: number): Promise<Array<{ id: number; igdb_id: number }>> {
		const z = await this.db
			.prepare(auffrischAuswahl("?2"))
			.bind(n, seit)
			.all<{ id: number; igdb_id: number }>();
		return z.results ?? [];
	}

	/** Der Rest dieses Durchgangs - dieselbe Bedingung (Nachtrag 18n-b). */
	async auffrischOffen(seit: string): Promise<number> {
		const z = await this.db
			.prepare(
				`SELECT (SELECT COUNT(*) FROM game WHERE ${NIE_AUFGEFRISCHT}) + ` +
					`(SELECT COUNT(*) FROM game WHERE ${aufgefrischtVor("?1")}) AS n`,
			)
			.bind(seit)
			.first<{ n: number }>();
		return z?.n ?? 0;
	}

	/**
	 * Der aelteste Auffrischstempel der verknuepften Spiele - fuer die Warnung
	 * `auffrischen_stau` (Stufe 18n). Ausdruecklich NICHT aus der Auswahl
	 * (`zumAuffrischenBaustein`): Ist die kaputt und findet nichts, soll die
	 * Warnung trotzdem anschlagen (CLAUDE.md, wie `AELTESTER_STEMPEL` beim
	 * Store). Spiele ohne Stempel zaehlt MIN nicht; das Verknuepfen stempelt.
	 */
	aeltesterAuffrischStempelBaustein(): Baustein<string | null> {
		return eins(this.db.prepare(AELTESTER_AUFFRISCH_STEMPEL), (e) => ersteZeile<{ am: string | null }>(e)?.am ?? null);
	}

	/**
	 * Disc-Fassung aus IGDB (7.6, Stufe 14): verknuepfte Spiele mit einem
	 * Release, dessen physical_release_status noch `unbekannt` ist und das
	 * nie oder vor mehr als 30 Tagen geprueft wurde. Die Frist macht den
	 * Schritt wiederholbar - IGDB traegt Haendlereintraege nach -, ohne
	 * dass jeder Aufruf dieselben Spiele wieder anfragt.
	 *
	 * Seit Stufe 18s von den faelligen Releases aus, nicht von `game`: zwei
	 * Lookups im Teilindex aus 0039 statt eines Scans ueber alle Spiele mit
	 * einem Lookup je Spiel (1 445 Zeilen je Leerlauf). `UNION ALL`, nicht
	 * `UNION`: Fuer das Entdoppeln mischt SQLite zwei nach `game_id` sortierte
	 * Laeufe und nimmt dafuer `idx_release_game` - ein Scan ueber alle 490
	 * Releases. Ein Spiel mit zwei faelligen zaehlt `IN` auch so nur einmal.
	 */
	private static readonly DISC_OFFEN =
		"g.igdb_id IS NOT NULL AND g.id IN (" +
		"SELECT game_id FROM release WHERE physical_release_status = 'unbekannt' AND physical_checked_at IS NULL " +
		"UNION ALL SELECT game_id FROM release WHERE physical_release_status = 'unbekannt' " +
		"AND physical_checked_at < datetime('now', '-30 days'))";

	async zurDiscPruefung(n: number): Promise<Array<{ id: number; igdb_id: number }>> {
		return einzeln(this.db, this.zurDiscPruefungBaustein(n));
	}

	/** Dieselbe Auswahl als Baustein - fuer den Lage-Batch des Cron (Stufe 18j). */
	zurDiscPruefungBaustein(n: number): Baustein<Array<{ id: number; igdb_id: number }>> {
		return eins(
			this.db
				.prepare(`SELECT g.id, g.igdb_id FROM game g WHERE ${IgdbRepository.DISC_OFFEN} ORDER BY g.id LIMIT ?`)
				.bind(n),
			(e) => zeilen<{ id: number; igdb_id: number }>(e),
		);
	}

	/**
	 * Disc-Fassung aus IGDB fuer eine ganze Portion in EINEM Batch (Nachtrag
	 * 18p-b). Bis dahin ein Batch je Spiel und danach die Zaehlung als eigene
	 * Abfrage: rund 51 D1-Aufrufe und 100-150 Anweisungen je Cron-Aufruf, in
	 * der Nacht zum 16.11.2026 33-38 ms CPU bei 50 Spielen (10.1).
	 *
	 * `spielIds` sind alle Spiele der Portion, `paare` die (Spiel, Plattform),
	 * die IGDB als physisch nennt. `ja` mit Quelle 'igdb' entsteht nur von
	 * `unbekannt` aus: Ein `nein` des Nutzers und ein bereits gesetztes `ja`
	 * (manuell, Exemplar, Feed) bleiben unangetastet (Abschnitt 3). Alle
	 * uebrigen `unbekannt`-Releases der Portion bekommen den Pruefstempel,
	 * sonst fragte der naechste Aufruf dieselben Spiele erneut an - auch die,
	 * die IGDB gar nicht zurueckgab.
	 *
	 * Reihenfolge im Batch, je eine Anweisung mit einem gebundenen JSON-Wert
	 * (json_each statt IN (?,...) - hoechstens 100 Binds je Statement):
	 *   1. Ereignis `disc_fassung_belegt` per insertSelect, dieselbe Bedingung
	 *      wie 2. (DISC_SETZEN) - davor, sonst laese es schon `ja` (8.5);
	 *   2. UPDATE `unbekannt` -> `ja`, Quelle 'igdb', mit Stempel;
	 *   3. Pruefstempel fuer die uebrigen `unbekannt`-Releases der Portion;
	 *   4. die Zaehlung aus discZaehlung (DISC_ZAEHLUNG), damit `nochOffen`
	 *      und `weiter` ohne eigenen Aufruf entstehen - nach 2. und 3., sie
	 *      sieht also den neuen Stand.
	 * Der Batch ist eine Transaktion: Scheitert eine Anweisung, ist kein
	 * Release der Portion gesetzt oder gestempelt und kein Ereignis
	 * geschrieben. Der Schritt meldet `fehler` mit der Meldung in der
	 * Logzeile, der naechste Aufruf waehlt dieselben Spiele wieder. Scheitert
	 * es dauerhaft, steht die Disc-Pruefung still und fragt IGDB in jedem
	 * Aufruf erneut an - wie heute bei einem IGDB-Fehler.
	 *
	 * `gesetzt` kommt allein aus 2. - nie als Summe ueber den Batch, sonst
	 * zaehlten Protokoll und Stempel mit.
	 */
	async discFassungenAlle(
		spielIds: readonly number[],
		paare: ReadonlyArray<{ gameId: number; plattform: Plattform }>,
	): Promise<{ gesetzt: number; discBelegt: number; discOffen: number }> {
		const paareJson = JSON.stringify(paare.map(({ gameId, plattform }) => ({ g: gameId, p: plattform })));
		const [, gesetzt, , zaehlung] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'igdb', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'disc_fassung_belegt', " +
					"'physical_release_status', 'unbekannt', 'ja', NULL " +
					`FROM release r JOIN game g ON g.id = r.game_id WHERE r.id IN (${IgdbRepository.DISC_SETZEN})`,
				paareJson,
			),
			this.db
				.prepare(
					"UPDATE release SET physical_release_status = 'ja', physical_source = 'igdb', " +
						`physical_checked_at = datetime('now') WHERE id IN (${IgdbRepository.DISC_SETZEN})`,
				)
				.bind(paareJson),
			this.db
				.prepare(
					"UPDATE release SET physical_checked_at = datetime('now') " +
						"WHERE physical_release_status = 'unbekannt' AND game_id IN (SELECT value FROM json_each(?))",
				)
				.bind(JSON.stringify(spielIds)),
			this.db.prepare(IgdbRepository.DISC_ZAEHLUNG),
		]);
		const z = ersteZeile<{ discBelegt: number; discOffen: number }>(zaehlung!);
		return { gesetzt: gesetzt?.meta.changes ?? 0, discBelegt: z?.discBelegt ?? 0, discOffen: z?.discOffen ?? 0 };
	}

	/**
	 * Die Releases, die discFassungenAlle auf `ja` setzt: je Paar aus dem
	 * gebundenen JSON ein Lookup ueber (game_id, platform), nur von
	 * `unbekannt` aus. Ereignis und UPDATE teilen diesen Text (8.5).
	 */
	private static readonly DISC_SETZEN =
		"SELECT t.id FROM json_each(?) AS p JOIN release t " +
		"ON t.game_id = p.value ->> 'g' AND t.platform = p.value ->> 'p' " +
		"WHERE t.physical_release_status = 'unbekannt'";

	/** Aus IGDB belegte Releases und Spiele, die der Schritt noch anfragt - Einstellungen und Schritt teilen den Text. */
	private static readonly DISC_ZAEHLUNG =
		"SELECT (SELECT COUNT(*) FROM release WHERE physical_source = 'igdb') AS discBelegt, " +
		`(SELECT COUNT(*) FROM game g WHERE ${IgdbRepository.DISC_OFFEN}) AS discOffen`;

	/** Zaehler fuer die Einstellungen: aus IGDB belegte Releases und Spiele, die der Schritt noch anfragt. */
	async discZaehlung(): Promise<{ discBelegt: number; discOffen: number }> {
		const z = await this.db.prepare(IgdbRepository.DISC_ZAEHLUNG).first<{ discBelegt: number; discOffen: number }>();
		return { discBelegt: z?.discBelegt ?? 0, discOffen: z?.discOffen ?? 0 };
	}

	/**
	 * Kandidaten einer Suche ohne eindeutigen Treffer ablegen und die Suche
	 * als erledigt stempeln. Auch eine leere Liste ist ein Ergebnis: Das
	 * Spiel wandert dann ohne Vorschlaege in die Pruefansicht.
	 */
	async kandidatenSetzen(gameId: number, kandidaten: readonly IgdbKandidat[]): Promise<void> {
		const einfuegen = this.db.prepare(
			"INSERT OR IGNORE INTO igdb_candidate (game_id, igdb_id, name, slug, cover_url, release_date, " +
				"platforms, game_type, critic_score, critic_score_count, user_score, user_score_count, position, fetched_at) " +
				"VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))",
		);
		await this.db.batch([
			this.db.prepare("DELETE FROM igdb_candidate WHERE game_id = ?").bind(gameId),
			...kandidaten.map((k, i) => einfuegen.bind(gameId, ...kandidatWerte(k), i)),
			this.db
				.prepare("UPDATE game SET igdb_checked_at = datetime('now') WHERE id = ?")
				.bind(gameId),
		]);
	}

	/** Entscheidung des Nutzers: Diesen Titel gibt es bei IGDB nicht. */
	async ablehnen(gameId: number): Promise<boolean> {
		const [, update] = await this.db.batch(this.ablehnenAnweisungen(gameId));
		return (update.meta.changes ?? 0) > 0;
	}

	/**
	 * Die drei Anweisungen von "gibt es bei IGDB nicht", das UPDATE an Index 1
	 * - fuer `ablehnen` und fuer das Uebernehmen eines Kaufs mit
	 * `igdbId: null` (Stufe 18t-b), das sie in SEINEN Batch legt, hinter das
	 * Spiel, das dort entsteht.
	 */
	ablehnenAnweisungen(gameId: number): D1PreparedStatement[] {
		return [
			this.events.insertSelect(
				"SELECT 'nutzer', id, NULL, title, 'igdb_abgelehnt', NULL, NULL, NULL, NULL FROM game " +
					"WHERE id = ? AND igdb_id IS NULL AND igdb_declined_at IS NULL",
				gameId,
			),
			this.db
				.prepare(
					"UPDATE game SET igdb_declined_at = datetime('now'), " +
						"igdb_checked_at = COALESCE(igdb_checked_at, datetime('now')) " +
						"WHERE id = ? AND igdb_id IS NULL",
				)
				.bind(gameId),
			this.db.prepare("DELETE FROM igdb_candidate WHERE game_id = ?").bind(gameId),
		];
	}

	/**
	 * Suche freigeben: Ablehnung und Suchstempel zuruecknehmen, damit der
	 * naechste Abgleich das Spiel wieder aufnimmt. Nur ohne Verknuepfung.
	 */
	async erneutSuchen(gameId: number): Promise<boolean> {
		const ergebnis = await this.db
			.prepare(
				"UPDATE game SET igdb_declined_at = NULL, igdb_checked_at = NULL " +
					"WHERE id = ? AND igdb_id IS NULL",
			)
			.bind(gameId)
			.run();
		return (ergebnis.meta.changes ?? 0) > 0;
	}

	/** Alle Spiele zur Pruefung zurueck in die Suche (nach einer neuen Suchregel). */
	async offeneZuruecksetzen(): Promise<number> {
		const [update] = await this.db.batch([
			this.db.prepare(
				`UPDATE game SET igdb_checked_at = NULL WHERE ${IgdbRepository.ZUR_PRUEFUNG}`,
			),
			this.db.prepare(
				"DELETE FROM igdb_candidate WHERE game_id IN (SELECT id FROM game WHERE igdb_id IS NULL AND igdb_checked_at IS NULL)",
			),
		]);
		return update.meta.changes ?? 0;
	}

	/**
	 * Verknuepfung loesen. Nimmt alles zurueck, was von IGDB kam - Cover,
	 * Datum, Wertung (nur bei Quelle 'igdb') - und gibt das Spiel wieder in
	 * die Suche. Korrigierbarkeit nach CLAUDE.md.
	 */
	async verknuepfungLoesen(gameId: number): Promise<boolean> {
		const [, ergebnis] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'nutzer', id, NULL, title, 'igdb_geloest', NULL, igdb_slug, NULL, NULL FROM game WHERE id = ? AND igdb_id IS NOT NULL",
				gameId,
			),
			this.db
			.prepare(
				"UPDATE game SET igdb_id = NULL, igdb_slug = NULL, igdb_matched_at = NULL, igdb_matched_source = NULL, " +
					"igdb_synced_at = NULL, igdb_checked_at = NULL, igdb_declined_at = NULL, " +
					"cover_url = NULL, release_date = NULL, release_status = 'unbekannt', " +
					"critic_score = CASE WHEN critic_source = 'igdb' THEN NULL ELSE critic_score END, " +
					"critic_score_count = CASE WHEN critic_source = 'igdb' THEN NULL ELSE critic_score_count END, " +
					"critic_updated_at = CASE WHEN critic_source = 'igdb' THEN NULL ELSE critic_updated_at END, " +
					"critic_source = CASE WHEN critic_source = 'igdb' THEN NULL ELSE critic_source END, " +
					"user_score = NULL, user_score_count = NULL, " +
					`${hintergrundBeiZuordnung("NULL")} ` +
					"WHERE id = ? AND igdb_id IS NOT NULL",
			)
			.bind(gameId),
		]);
		return (ergebnis.meta.changes ?? 0) > 0;
	}

	/** Spiele zur Pruefung mit ihren Kandidaten, seitenweise. */
	async offen(
		limit: number,
		offset: number,
	): Promise<{ spiele: OffenesSpiel[]; kandidaten: KandidatZeile[]; gesamt: number }> {
		const [zaehlung, seite] = await this.db.batch([
			this.db.prepare(`SELECT COUNT(*) AS n FROM game WHERE ${IgdbRepository.ZUR_PRUEFUNG}`),
			this.db
				.prepare(
					"SELECT g.id, g.title, g.sort_title, g.igdb_checked_at, " +
						"(SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen, " +
						"(SELECT t.icon_url FROM trophy_progress t JOIN release r2 ON r2.id = t.release_id " +
						"  WHERE r2.game_id = g.id AND t.icon_url IS NOT NULL ORDER BY r2.platform DESC LIMIT 1) AS icon_url " +
						`FROM game g WHERE ${IgdbRepository.ZUR_PRUEFUNG} ORDER BY g.sort_title LIMIT ? OFFSET ?`,
				)
				.bind(limit, offset),
		]);
		const spiele = seite.results as OffenesSpiel[];
		const gesamt = (zaehlung.results[0] as { n: number } | undefined)?.n ?? 0;
		if (spiele.length === 0) return { spiele, kandidaten: [], gesamt };

		const ids = spiele.map((s) => s.id);
		const { results: kandidaten } = await this.db
			.prepare(
				"SELECT game_id, igdb_id, name, slug, cover_url, release_date, platforms, game_type, " +
					"critic_score, critic_score_count, user_score, user_score_count, position FROM igdb_candidate " +
					`WHERE game_id IN (${ids.map(() => "?").join(",")}) ORDER BY game_id, position`,
			)
			.bind(...ids)
			.all<KandidatZeile>();
		return { spiele, kandidaten, gesamt };
	}

	/**
	 * Alles ohne IGDB-Zuordnung, listenuebergreifend (v_ohne_igdb, 8.3).
	 * Abgelehnte Spiele nur auf Wunsch - die Ablehnung ist eine gespeicherte
	 * Entscheidung und steht standardmaessig nicht im Weg.
	 */
	async ohneZuordnung(mitAbgelehnten: boolean): Promise<OhneZuordnungZeile[]> {
		const { results } = await this.db
			.prepare(
				"SELECT quelle, ref_id, title, zustand FROM v_ohne_igdb " +
					(mitAbgelehnten ? "" : "WHERE zustand <> 'abgelehnt' ") +
					"ORDER BY quelle, title",
			)
			.all<OhneZuordnungZeile>();
		return results;
	}

	async zaehlung(): Promise<IgdbZaehlung> {
		const z = await this.db
			.prepare(
				"SELECT COUNT(*) AS gesamt, " +
					"SUM(igdb_id IS NOT NULL) AS verknuepft, " +
					`SUM(${IgdbRepository.ZUR_PRUEFUNG}) AS zurPruefung, ` +
					`SUM(${IgdbRepository.UNGEPRUEFT}) AS ungeprueft, ` +
					"SUM(igdb_id IS NULL AND igdb_declined_at IS NOT NULL) AS abgelehnt, " +
					"MAX(igdb_synced_at) AS letzteAktualisierung FROM game",
			)
			.first<IgdbZaehlung>();
		return {
			gesamt: z?.gesamt ?? 0,
			verknuepft: z?.verknuepft ?? 0,
			zurPruefung: z?.zurPruefung ?? 0,
			ungeprueft: z?.ungeprueft ?? 0,
			abgelehnt: z?.abgelehnt ?? 0,
			letzteAktualisierung: z?.letzteAktualisierung ?? null,
		};
	}
}
