import type { Hintergrund, HintergrundWahl } from "../domain/hintergrund";
import type { EventRepository } from "./events";

export type HintergrundZeile = {
	hintergrund_bild: string | null;
	hintergrund_wahl: HintergrundWahl;
	hintergrund_gesucht_am: string | null;
};

export const HINTERGRUND_SPALTEN = "hintergrund_bild, hintergrund_wahl, hintergrund_gesucht_am";

export function hintergrundAus(z: HintergrundZeile): Hintergrund {
	return { bild: z.hintergrund_bild, wahl: z.hintergrund_wahl, gesuchtAm: z.hintergrund_gesucht_am };
}

/**
 * Das SET-Stueck jedes UPDATE, das `game.igdb_id` schreibt (Nachtrag f2l):
 * Das Bild gehoert zum IGDB-Eintrag. Wechselt er, faellt es samt
 * Suchzeitpunkt, und eine Wahl von Hand wird wieder automatisch; "kein Bild"
 * bleibt, weil es nichts ueber den Eintrag sagt. Bleibt der Eintrag derselbe,
 * bleibt alles stehen.
 *
 * `neueId` ist der SQL-Ausdruck der neuen Id - `?` (dann DREIMAL zu binden)
 * oder `NULL`. Im SET liest SQLite noch die alte `igdb_id`.
 */
export function hintergrundBeiZuordnung(neueId: "?" | "NULL"): string {
	const gleich = `igdb_id IS ${neueId}`;
	return (
		`hintergrund_bild = CASE WHEN ${gleich} THEN hintergrund_bild END, ` +
		`hintergrund_wahl = CASE WHEN ${gleich} OR hintergrund_wahl = 'keines' THEN hintergrund_wahl ELSE 'automatisch' END, ` +
		`hintergrund_gesucht_am = CASE WHEN ${gleich} THEN hintergrund_gesucht_am END`
	);
}

/** Hintergrundbild eines Spiels (Nachtrag f2l, Abschnitt 7.6). */
export class HintergrundRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
	) {}

	private lesen(gameId: number): D1PreparedStatement {
		return this.db.prepare(`SELECT igdb_id, ${HINTERGRUND_SPALTEN} FROM game WHERE id = ?`).bind(gameId);
	}

	/** Stand und IGDB-Verknuepfung; null, wenn es das Spiel nicht gibt. */
	async stand(gameId: number): Promise<{ igdbId: number | null; hintergrund: Hintergrund } | null> {
		const z = await this.lesen(gameId).first<HintergrundZeile & { igdb_id: number | null }>();
		return z ? { igdbId: z.igdb_id, hintergrund: hintergrundAus(z) } : null;
	}

	/**
	 * Ergebnis der automatischen Suche; `bild = null` heisst "nichts gefunden"
	 * und wird gestempelt, damit nicht jedes Oeffnen neu fragt.
	 *
	 * Zwischen Lesen und Schreiben liegt die Anfrage an IGDB. Hat der Nutzer in
	 * der Zeit gewaehlt oder das Spiel neu zugeordnet, gilt das, und hier wird
	 * nichts geschrieben. Kein Ereignis: ein Metadatum wie `cover_url`.
	 * Zurueck kommt der Stand danach; null, wenn das Spiel inzwischen fehlt.
	 */
	async sucheVermerken(gameId: number, igdbId: number, bild: string | null): Promise<Hintergrund | null> {
		const [, danach] = await this.db.batch<HintergrundZeile>([
			this.db
				.prepare(
					"UPDATE game SET hintergrund_bild = ?, hintergrund_gesucht_am = datetime('now') " +
						"WHERE id = ? AND igdb_id = ? AND hintergrund_wahl = 'automatisch'",
				)
				.bind(bild, gameId, igdbId),
			this.lesen(gameId),
		]);
		const z = danach.results[0];
		return z ? hintergrundAus(z) : null;
	}

	/**
	 * Die Wahl des Nutzers - und ihr Rueckgaengig, das den Stand von vorher
	 * ohne neue Suche herstellt.
	 *
	 * `gesuchtAm`: undefined heisst "nicht genannt", null "ausdruecklich leer".
	 * Bei `nutzer` und `keines` laesst undefined den Zeitpunkt stehen, null
	 * leert ihn. Bei `automatisch` leeren beide Bild und Zeitpunkt - die
	 * naechste Suche fuellt sie -, nur mit einem Zeitpunkt gilt `bild`.
	 *
	 * Reihenfolge im Batch: Stand vorher, Ereignis (es liest noch die alte Wahl),
	 * Aenderung, Stand danach. Scheitert eine Anweisung, ist nichts geaendert.
	 * Das Ereignis entsteht nur, wenn sich die Entscheidung aendert: eine andere
	 * Wahl oder ein anderes Bild von Hand. Ein erneutes `automatisch` loest zwar
	 * eine neue Suche aus, ist aber keine andere Entscheidung.
	 */
	async waehlen(
		gameId: number,
		wahl: HintergrundWahl,
		bild: string | null,
		gesuchtAm?: string | null,
	): Promise<{ hintergrund: Hintergrund; vorher: Hintergrund } | null> {
		const wiederhergestellt = wahl === "automatisch" && typeof gesuchtAm === "string";
		const neuesBild = wahl === "nutzer" || wiederhergestellt ? bild : null;
		const zeitpunktBleibt = wahl !== "automatisch" && gesuchtAm === undefined;
		const [vorher, , , danach] = await this.db.batch<HintergrundZeile>([
			this.lesen(gameId),
			this.events.insertSelect(
				"SELECT 'nutzer', id, NULL, title, 'hintergrund_geaendert', 'hintergrund_wahl', hintergrund_wahl, ?1, ?2 FROM game " +
					"WHERE id = ?3 AND (hintergrund_wahl <> ?1 OR (?1 = 'nutzer' AND hintergrund_bild IS NOT ?2))",
				wahl,
				neuesBild,
				gameId,
			),
			this.db
				.prepare(
					"UPDATE game SET hintergrund_bild = ?2, hintergrund_wahl = ?1, " +
						"hintergrund_gesucht_am = CASE WHEN ?4 = 1 THEN hintergrund_gesucht_am ELSE ?5 END WHERE id = ?3",
				)
				.bind(wahl, neuesBild, gameId, zeitpunktBleibt ? 1 : 0, gesuchtAm ?? null),
			this.lesen(gameId),
		]);
		const [v, d] = [vorher.results[0], danach.results[0]];
		return v && d ? { hintergrund: hintergrundAus(d), vorher: hintergrundAus(v) } : null;
	}
}
