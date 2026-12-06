/**
 * Der Preisverlauf eines Release, wie ihn das Diagramm liest (Stufe 20f).
 *
 * Eigene Datei, weil `price_snapshot` zwei Schreiber hat - `markt.ts` fuer
 * `channel='gebraucht'` und `store.ts` fuer `channel='psn_store'` - und
 * keiner von beiden die Tabelle allein besitzt. Hier wird nur gelesen; es
 * gibt nichts zu protokollieren (8.5 kennt kein Ereignis je Preis, Preise
 * haben mit `price_snapshot` ihre eigene Historie).
 */

/**
 * Bis hierher wird tageweise verdichtet, davor wochenweise. Als Text im
 * Statement, nie als Bind (CLAUDE.md).
 *
 * Verdichtet wird nur beim LESEN (Entscheidung des Nutzers vom 09.10.2026):
 * Der Bestand bleibt vollstaendig, und ein Diagramm auf 360 px kann ohnehin
 * keine 365 Punkte zeigen. Die Wochenstufe greift erstmals im Januar 2027 -
 * der erste Punkt mit Kanal ist vom 04.10.2026 -, also genau dann, wenn die
 * Verdichtung beim Schreiben neu aufgerufen wird (16.2).
 */
const TAGESSTUFE = "-90 days";

/** Die drei Reihen des Diagramms. `store` ist `channel='psn_store'`, die beiden anderen sind `kanal`. */
export type PreisReihe = "haendler" | "markt" | "store";

/** Ein verdichteter Punkt: der LETZTE Stand seines Eimers, nicht dessen Tief. */
export type PreisPunkt = {
	reihe: PreisReihe;
	stand: string;
	preisCents: number;
	quelle: string;
	/**
	 * Name der hoeheren Store-Fassung, deren Preis der Punkt ist (20j-d) -
	 * sonst null. Nackte Spalte wie `price_cents`: aus derselben Zeile.
	 */
	fassung: string | null;
};

/**
 * Ein Eimer liefert den letzten Punkt, nicht sein Tief - das Diagramm ist
 * eine Treppe (Entscheidung des Nutzers vom 11.10.2026): Geschrieben wird nur
 * bei Aenderung, dazwischen gilt der alte Preis weiter.
 *
 * Das traegt `MAX(p.captured_at)` als EINZIGES min/max-Aggregat: Nur dann
 * garantiert SQLite, dass die nackten Spalten `price_cents` und `source` aus
 * eben dieser Zeile stammen. Ein zweites Aggregat - etwa ein Eimer-Tief -
 * wuerde die Garantie aufheben und die Treppe still verfaelschen.
 * `test/preise-repo.spec.ts` haelt das mit drei Punkten in einem Eimer fest.
 *
 * Zwei getrennte `NOT EXISTS` statt eines `OR`: Ein `OR` ueber zwei Spalten
 * in einer Unterabfrage laesst SQLite den Index fallen (CLAUDE.md). Ein
 * `NOT IN` waere schlicht falsch - `NULL NOT IN (...)` ist `NULL`, das
 * striche jeden Punkt ohne Kennung.
 */
const EIMER =
	`CASE WHEN p.captured_at >= datetime('now', '${TAGESSTUFE}') ` +
	"THEN substr(p.captured_at, 1, 10) " +
	"ELSE date(p.captured_at, 'weekday 0', '-6 days') END";

/**
 * Was als Wechsel der Store-Zuordnung zaehlt: das Ereignis
 * `release_geaendert` an `psn_product_id`, gleich ob vom Nutzer oder vom
 * Store-Lauf (Alias `e` fuer `game_event`).
 */
export const STORE_WECHSEL = "e.kind = 'release_geaendert' AND e.field = 'psn_product_id'";

/**
 * Liegt ein Store-Punkt VOR dem letzten Wechsel der Store-Zuordnung seines
 * Release? Dann gehoert sein Preis zu einer anderen Fassung als der heutigen,
 * und Preisverlauf wie Preisalarm-Lage blenden ihn aus, ohne ihn zu loeschen
 * (Entscheidung des Nutzers vom 06.12.2026; Anlass: eine Demo zu 0,25 EUR an
 * *Resident Evil 2*, PS4, die nach der Zuordnung von Hand im Verlauf stand).
 *
 * Verglichen wird STRIKT: Ein Punkt, der im selben Batch wie der Wechsel
 * entsteht, traegt dieselbe Sekunde und bleibt stehen. Ohne Ereignis ist
 * nichts ausgeblendet (`COALESCE(…, '')`: kein Zeitstempel ist kleiner als der
 * leere Text). Der Wechsel der GELTENDEN Fassung (20j-d) schreibt kein
 * Ereignis und blendet deshalb nichts aus.
 *
 * `wechsel` ist der Ausdruck mit dem Zeitpunkt des letzten Wechsels - im
 * Diagramm `letzterStoreWechsel("?")`, eine nicht korrelierte Unterabfrage,
 * die SQLite EINMAL rechnet; in der Alarm-Lage die Spalte einer abgeleiteten
 * Tabelle je Release (korreliert je Punkt waeren es bei 120 Punkten und zwoelf
 * Ereignissen je Release rund 14 000 Zeilen je Portion, gemessen).
 */
export const vorStoreWechsel = (punkt: string, wechsel: string): string =>
	`${punkt}.captured_at < COALESCE(${wechsel}, '')`;

/** Der Zeitpunkt des letzten Zuordnungswechsels eines Release - ueber idx_event_release. */
export const letzterStoreWechsel = (release: string): string =>
	`(SELECT MAX(e.occurred_at) FROM game_event e WHERE e.release_id = ${release} AND ${STORE_WECHSEL})`;

export const VERLAUF_SQL =
	"SELECT CASE WHEN p.channel = 'psn_store' THEN 'store' ELSE p.kanal END AS reihe, " +
	"MAX(p.captured_at) AS stand, p.price_cents AS preisCents, p.source AS quelle, p.product_name AS fassung " +
	"FROM price_snapshot p " +
	"WHERE p.release_id = ? " +
	// Die 239 Punkte vom 02.10.2026 tragen keinen Kanal: Sie stammen aus dem
	// ersten Durchlauf vor Stufe 20e. Das Diagramm laesst sie weg, statt eine
	// Herkunft zu erfinden (Abschnitt 6).
	"AND (p.kanal IS NOT NULL OR p.channel = 'psn_store') " +
	// Store-Punkte vor dem letzten Zuordnungswechsel (06.12.2026), siehe oben.
	`AND NOT (p.channel = 'psn_store' AND ${vorStoreWechsel("p", letzterStoreWechsel("?"))}) ` +
	"AND NOT EXISTS (SELECT 1 FROM market_offer_verworfen v " +
	"WHERE v.release_id = p.release_id AND v.ebay_item_id = p.ebay_item_id) " +
	// Rueckfall auf eine geschlossene Altlast: `price_snapshot.ebay_item_id`
	// kam mit Migration 0033 ohne Backfill, die 1 383 Punkte davor tragen
	// keine Kennung (4 von 4 danach tragen eine). Ohne diesen Zweig bliebe
	// genau der Fall stehen, der Stufe 20h ausgeloest hat: das Angebot zu
	// 7,02 EUR bei *11-11: Memories Retold*. Er trifft am 11.10.2026 genau
	// einen Punkt. Restrisiko: Ein Altpunkt mit zufaellig gleichem Preis aus
	// einem anderen Angebot verschwindet mit.
	"AND NOT EXISTS (SELECT 1 FROM market_offer_verworfen v " +
	"WHERE v.release_id = p.release_id AND p.ebay_item_id IS NULL " +
	"AND p.channel = 'gebraucht' AND v.preis_cents = p.price_cents) " +
	`GROUP BY reihe, ${EIMER} ORDER BY reihe, stand`;

export class PreiseRepository {
	constructor(private readonly db: D1Database) {}

	/**
	 * Die Punkte eines Release, verdichtet und ohne verworfene Angebote.
	 *
	 * Gemessen am 11.10.2026 gegen die Produktion: 38 gelesene Zeilen fuer das
	 * Release mit den meisten Punkten (12 Punkte in 3 Reihen). `EXPLAIN QUERY
	 * PLAN` nimmt `idx_price_release (release_id=?)` und fuer die Sperrliste
	 * den Primaerschluessel als COVERING INDEX.
	 */
	async verlauf(releaseId: number): Promise<PreisPunkt[]> {
		const { results } = await this.db.prepare(VERLAUF_SQL).bind(releaseId, releaseId).all<PreisPunkt>();
		return results ?? [];
	}
}
