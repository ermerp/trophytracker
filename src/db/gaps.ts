/**
 * Luecken (Use Case 3, Abschnitte 5.3 und 11): Lesen aus v_luecken und der
 * verworfene Kaufeintrag je Release.
 *
 * Die View liefert seit Migration 0017 belegte ('ja') und unbekannte
 * Disc-Fassungen; die Ansicht trennt beides. `plan_id` ist der verworfene
 * Kaufeintrag fuer "Rueckgaengig" (DELETE /api/plans/:id) - ein
 * Index-Lookup je Zeile ueber idx_plan_release, kein Tabellenscan.
 * Wertungen und Erscheinungsdatum kommen seit Stufe 20e-b (Spielerwertung seit 20k) ueber einen
 * Join auf `game` je Zeile (Primaerschluessel) statt ueber die View - so
 * braucht das Sortieren keine Migration.
 */

import type { DiscHinweis, Sonderfall, Tendenz } from "../domain/disc-hinweis";

export type LueckeZeile = {
	game_id: number;
	title: string;
	cover_url: string | null;
	release_id: number;
	platform: string;
	disc_fassung: "ja" | "unbekannt";
	disc_quelle: string | null;
	progress_pct: number;
	hat_platin: number;
	eigener_status: string | null;
	verworfen: number;
	plan_id: number | null;
	/** Offener Kaufeintrag am Release (Nachtrag f2m); null, wenn keiner. */
	kauf_id: number | null;
	bester_gebrauchtpreis_cents: number | null;
	/** Wer das Angebot stellt - 'rebuy', 'medimops' oder 'eBay' (Stufe 20). */
	gebrauchtpreis_anbieter: string | null;
	/** Link auf das Angebot; kann bis zu einer Auffrischung alt sein (Stufe 20e). */
	gebrauchtpreis_url: string | null;
	/** eBays Angebotskennung - was der Verwerfen-Knopf verwirft (Stufe 20h); null heisst: nicht verwerfbar. */
	gebrauchtpreis_item_id: string | null;
	/** Wie viele Angebote fuer dieses Release verworfen sind (Stufe 20h). */
	gebrauchtpreis_verworfen: number;
	/** Wann eBay zuletzt gefragt wurde; null heisst: noch nie. */
	markt_geprueft_am: string | null;
	/**
	 * Wie viele Angebote eBay in der Plattform-Kategorie ueberhaupt kennt -
	 * VOR dem Titelabgleich. 0 ist der Hinweis auf eine reine
	 * Download-Fassung (gemessen 3 % Fehlrate, 7.3), null heisst ungeprueft.
	 */
	markt_rohangebote: number | null;
	/** Kritikerwertung und Erscheinungsdatum des Spiels - zum Sortieren der Liste (Stufe 20e-b). */
	critic_score: number | null;
	user_score: number | null;
	release_date: string | null;
	/**
	 * Der juengste Recherche-Hinweis (Nachtrag f1r) - nur bei
	 * `disc_fassung = 'unbekannt'`, sonst null; null auch, wenn keiner
	 * eingelesen ist.
	 */
	hinweis_tendenz: Tendenz | null;
	hinweis_grund: string | null;
	hinweis_quelle: string | null;
	hinweis_sonderfall: Sonderfall | null;
};

/** Was ein Einlesen geschrieben hat: je Hinweis, ob er steht (1) oder uebersprungen ist (0). */
export type EinleseErgebnis = { releaseId: number; eingelesen: boolean }[];

/**
 * Der juengste Recherche-Hinweis je Zeile (Nachtrag f1r): nur bei
 * unbekannter Disc-Fassung, und je Release EIN Lookup ueber den
 * Primaerschluessel (release_id, einlesung) - die Unterabfrage liest den
 * groessten Schluessel, der Join holt seine Zeile. Exportiert fuer die
 * Lesekosten-Messung und den Plan-Test, keine Abschrift.
 */
export const HINWEIS_JOIN = `LEFT JOIN disc_hinweis h ON l.disc_fassung = 'unbekannt' AND h.release_id = l.release_id
				   AND h.einlesung = (SELECT h2.einlesung FROM disc_hinweis h2 WHERE h2.release_id = l.release_id
				                        ORDER BY h2.einlesung DESC LIMIT 1)`;

/**
 * Der offene Kaufeintrag je Zeile (Nachtrag f2m) - die Ansicht zeigt damit,
 * was schon auf der Kaufliste steht. Ein Lookup ueber idx_plan_release. Das
 * unaere + an kind und status ist zwingend: Ohne es nimmt D1 in der
 * Produktion idx_plan_offen (EXPLAIN QUERY PLAN vom 17.12.2026) und liest je
 * Luecke alle offenen Kaeufe. Exportiert fuer den Plan-Test, keine Abschrift.
 */
export const OFFENER_KAUF =
	"(SELECT pe.id FROM plan_entry pe WHERE pe.release_id = l.release_id " +
	"AND +pe.kind = 'kauf' AND +pe.status = 'offen' ORDER BY pe.id LIMIT 1)";

/** Der verworfene Kaufeintrag je Zeile, fuer "Rueckgaengig" - das + wie bei `OFFENER_KAUF`. */
export const VERWORFENER_KAUF =
	"(SELECT pe.id FROM plan_entry pe WHERE pe.release_id = l.release_id " +
	"AND +pe.kind = 'kauf' AND +pe.status = 'verworfen' ORDER BY pe.id LIMIT 1)";

/** Die Lueckenliste; exportiert, damit der Plan-Test sie selbst nimmt. */
export const LUECKEN_AUSWAHL = `SELECT l.game_id, l.title, l.cover_url, l.release_id, l.platform,
	        l.disc_fassung, l.disc_quelle, l.progress_pct, l.hat_platin,
	        l.eigener_status, l.verworfen, l.bester_gebrauchtpreis_cents,
	        l.gebrauchtpreis_anbieter, l.gebrauchtpreis_url, l.gebrauchtpreis_item_id,
	        l.gebrauchtpreis_verworfen, l.markt_geprueft_am, l.markt_rohangebote,
	        g.critic_score, g.user_score, g.release_date,
	        h.tendenz AS hinweis_tendenz, h.grund AS hinweis_grund,
	        h.quelle AS hinweis_quelle, h.sonderfall AS hinweis_sonderfall,
	        ${VERWORFENER_KAUF} AS plan_id,
	        ${OFFENER_KAUF} AS kauf_id
	 FROM v_luecken l
	 JOIN game g ON g.id = l.game_id
	 ${HINWEIS_JOIN}
	 ORDER BY l.title, l.platform`;

/**
 * Ein Hinweis wird nur geschrieben, wenn es das Release gibt und seine
 * Disc-Fassung `unbekannt` ist - Bedingung und Schreiben in EINER Anweisung,
 * damit `meta.changes` je Hinweis sagt, ob er steht.
 */
const HINWEIS_EINFUEGEN = `INSERT OR REPLACE INTO disc_hinweis (release_id, einlesung, tendenz, grund, quelle, sonderfall)
	SELECT r.id, ?, ?, ?, ?, ? FROM release r WHERE r.id = ? AND r.physical_release_status = 'unbekannt'`;

export class GapsRepository {
	constructor(private readonly db: D1Database) {}

	async liste(): Promise<LueckeZeile[]> {
		const { results } = await this.db.prepare(LUECKEN_AUSWAHL).all<LueckeZeile>();
		return results;
	}

	/**
	 * Recherche-Hinweise einer Portion einlesen (Nachtrag f1r): je Hinweis
	 * eine Anweisung, alle in EINEM Batch (hoechstens `HINWEISE_JE_PORTION`,
	 * unter den 50 Abfragen je Aufruf). Uebersprungen - `changes = 0` - wird
	 * ein Release, das es nicht gibt oder dessen Disc-Fassung schon
	 * entschieden ist. Gleiche (release_id, einlesung) ersetzt.
	 *
	 * Kein Ereignis (8.5): Ein Hinweis ist keine Bewertung, kein Besitz, keine
	 * Zuordnung und kein Release-Wert. Scheitert eine Anweisung (CHECK), rollt
	 * der Batch die ganze Portion zurueck - die Pruefung in
	 * `src/domain/disc-hinweis.ts` laesst das nicht zu; nichts sonst haengt
	 * daran.
	 */
	async hinweiseEinlesen(einlesung: string, hinweise: readonly DiscHinweis[]): Promise<EinleseErgebnis> {
		if (hinweise.length === 0) return [];
		const anweisung = this.db.prepare(HINWEIS_EINFUEGEN);
		const ergebnisse = await this.db.batch(
			hinweise.map((h) => anweisung.bind(einlesung, h.tendenz, h.grund, h.quelle, h.sonderfall, h.releaseId)),
		);
		return hinweise.map((h, i) => ({ releaseId: h.releaseId, eingelesen: (ergebnisse[i]?.meta.changes ?? 0) > 0 }));
	}

	/** "Rueckgaengig" eines Einlesens: genau die Zeilen dieser Einlesung. Liefert ihre Zahl. */
	async hinweiseZuruecknehmen(einlesung: string): Promise<number> {
		const r = await this.db.prepare("DELETE FROM disc_hinweis WHERE einlesung = ?").bind(einlesung).run();
		return r.meta.changes ?? 0;
	}

	/** Der Kaufeintrag am Release, gleich welchen Status - fuer die Duplikatpruefung beim Verwerfen. */
	async kaufEintrag(releaseId: number): Promise<{ id: number; status: string } | null> {
		return this.db
			.prepare("SELECT id, status FROM plan_entry WHERE release_id = ? AND kind = 'kauf' ORDER BY id LIMIT 1")
			.bind(releaseId)
			.first<{ id: number; status: string }>();
	}
}
