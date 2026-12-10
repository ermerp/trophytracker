import type { EventRepository } from "./events";

/**
 * Vermerk "Gespielt ohne Besitz" (Nachtrag f1u, Abschnitt 3 und 13.1).
 *
 * Die Faelle: Releases auf PS4 oder PS5 mit Trophaeenliste ODER Spielzeit,
 * ohne Disc und ohne digitale Berechtigung. Der Vermerk ist eine Aussage des
 * Nutzers ueber den Besitz, ohne Grund; keine Automatik setzt oder loescht
 * ihn. Sobald Besitz da ist, wird er beim LESEN ausgeblendet - kein
 * Erfassungsweg muss von ihm wissen.
 *
 * Jeder Schreibweg haengt sein Ereignis in denselben Batch (8.5), davor und
 * mit derselben Bedingung wie die Aenderung.
 */

/**
 * Gespielte Releases: eine Trophaeenliste oder eine Spielzeit zeigt darauf.
 * Zwei Lookups ueber idx_trophy_release und idx_played_release, vereinigt in
 * einer CTE - kein `OR` ueber zwei Spalten in einer Unterabfrage (7.4).
 */
export const GESPIELT_CTE =
	"WITH gespielt(release_id) AS (" +
	"SELECT release_id FROM trophy_progress WHERE release_id IS NOT NULL " +
	"UNION SELECT release_id FROM psn_played_title WHERE release_id IS NOT NULL) ";

/** Kein Besitz am Release `r`: weder Disc noch Berechtigung (idx_physical_copy_release, idx_digital_release). */
export const OHNE_BESITZ =
	"NOT EXISTS (SELECT 1 FROM physical_copy c WHERE c.release_id = r.id) " +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id)";

/**
 * Die Auswahl der Ansicht, ohne Spalten: gespielt, PS4/PS5, ohne Besitz.
 * Exportiert, damit `test/lesekosten.spec.ts` und der Repository-Test
 * dieselbe Bedingung lesen.
 */
export const OHNE_BESITZ_AUSWAHL =
	"FROM gespielt x JOIN release r ON r.id = x.release_id " +
	`WHERE r.platform IN ('PS4', 'PS5') AND ${OHNE_BESITZ}`;

/**
 * "Nichts zu entscheiden": ein offener Wunsch oder Kauf am Release
 * (Entscheidung des Nutzers vom 10.12.2026). Backlog und To-Do zaehlen nicht.
 * Ueber idx_plan_release - das `+` haelt SQLite von idx_plan_offen fern, das
 * je Zeile alle offenen Wuensche laese (CLAUDE.md, 24d).
 */
export const ABSICHT_OFFEN =
	"EXISTS (SELECT 1 FROM plan_entry pe WHERE pe.release_id = r.id AND +pe.kind IN ('wunsch', 'kauf') AND +pe.status = 'offen')";

/**
 * Beide Reiter in einer Abfrage. Die Spielzeit summiert (ein Release kann
 * mehrere gespielte Titel tragen, gemessen 10.12.2026: 9 Releases), die
 * offenen Listen ueber idx_plan_release, der Vermerk ueber seinen
 * Primaerschluessel.
 */
export const OHNE_BESITZ_LISTE_SQL =
	GESPIELT_CTE +
	"SELECT r.id AS release_id, r.game_id, r.platform, r.physical_release_status, g.title, " +
	"COALESCE(g.cover_url, t.icon_url) AS bild, t.progress_pct, ps.status AS play_status, " +
	"(SELECT SUM(p.play_duration_s) FROM psn_played_title p WHERE p.release_id = r.id) AS spielzeit_s, " +
	"t.last_played_at AS liste_zuletzt, " +
	"(SELECT MAX(p.last_played_at) FROM psn_played_title p WHERE p.release_id = r.id) AS spielzeit_zuletzt, " +
	"(SELECT GROUP_CONCAT(pe.kind) FROM plan_entry pe WHERE pe.release_id = r.id AND +pe.status = 'offen') AS listen, " +
	"v.vermerkt_am " +
	"FROM gespielt x JOIN release r ON r.id = x.release_id JOIN game g ON g.id = r.game_id " +
	"LEFT JOIN trophy_progress t ON t.release_id = r.id " +
	"LEFT JOIN play_status ps ON ps.release_id = r.id " +
	"LEFT JOIN ohne_besitz_vermerk v ON v.release_id = r.id " +
	`WHERE r.platform IN ('PS4', 'PS5') AND ${OHNE_BESITZ}`;

/**
 * Die Zahl der Werkzeugliste: Faelle im Reiter "Offen", die etwas zu
 * entscheiden haben - nicht vermerkt, ohne offenen Wunsch oder Kauf.
 */
export const OHNE_BESITZ_ZAHL_SQL =
	GESPIELT_CTE +
	`SELECT COUNT(*) AS n ${OHNE_BESITZ_AUSWAHL} ` +
	"AND NOT EXISTS (SELECT 1 FROM ohne_besitz_vermerk v WHERE v.release_id = r.id) " +
	`AND NOT ${ABSICHT_OFFEN}`;

/** Was vor dem Vermerken feststehen muss - eine Abfrage ueber Primaerschluessel und Indizes. */
export const VERMERK_LAGE_SQL =
	"SELECT r.id, EXISTS (SELECT 1 FROM physical_copy c WHERE c.release_id = r.id) " +
	"+ EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id) AS besitz, v.vermerkt_am " +
	"FROM release r LEFT JOIN ohne_besitz_vermerk v ON v.release_id = r.id WHERE r.id = ?";

/** Die Bedingung des Vermerkens - im Protokoll und im INSERT dieselbe (8.5). */
const FREI = `r.id = ? AND NOT EXISTS (SELECT 1 FROM ohne_besitz_vermerk v WHERE v.release_id = r.id) AND ${OHNE_BESITZ}`;

export type OhneBesitzZeile = {
	release_id: number;
	game_id: number;
	platform: "PS4" | "PS5";
	physical_release_status: "ja" | "nein" | "unbekannt";
	title: string;
	bild: string | null;
	progress_pct: number | null;
	play_status: string | null;
	spielzeit_s: number | null;
	liste_zuletzt: string | null;
	spielzeit_zuletzt: string | null;
	/** Offene Listeneintraege am Release, durch Komma getrennt; null: keine. */
	listen: string | null;
	vermerkt_am: string | null;
};

export type VermerkenAusgang =
	| { art: "unbekannt" }
	| { art: "besitz" }
	| { art: "ok"; geaendert: boolean; vermerktAm: string };

export type EntfernenAusgang = { art: "unbekannt" } | { art: "ok"; geaendert: boolean; vermerktAm: string | null };

export class OhneBesitzRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
	) {}

	/** Beide Reiter - ein D1-Aufruf. Die Ordnung macht die Oberflaeche (`ohnebesitzansicht.ts`). */
	async liste(): Promise<OhneBesitzZeile[]> {
		const { results } = await this.db.prepare(OHNE_BESITZ_LISTE_SQL).all<OhneBesitzZeile>();
		return results;
	}

	/** Die Marke in den Werkzeugen - ein D1-Aufruf. */
	async zaehler(): Promise<number> {
		const z = await this.db.prepare(OHNE_BESITZ_ZAHL_SQL).first<{ n: number }>();
		return z?.n ?? 0;
	}

	/**
	 * Vermerken - an JEDEM Release ohne Besitz (Spieldetail), nicht nur an den
	 * Faellen der Ansicht. Erst die Lage per Primaerschluessel: unbekannt,
	 * Besitz (409), schon vermerkt (nichts schreiben, kein Ereignis). Sonst
	 * EIN Batch in dieser Reihenfolge: das Ereignis mit derselben Bedingung
	 * wie der INSERT, davor - dann der INSERT. Scheitert eine Anweisung, bleibt
	 * beides aus und der Release unvermerkt. Kam zwischen Lage und Batch
	 * Besitz dazu, laufen beide ins Leere.
	 */
	async vermerken(releaseId: number, vermerktAm: string): Promise<VermerkenAusgang> {
		const lage = await this.db
			.prepare(VERMERK_LAGE_SQL)
			.bind(releaseId)
			.first<{ id: number; besitz: number; vermerkt_am: string | null }>();
		if (!lage) return { art: "unbekannt" };
		if (lage.besitz > 0) return { art: "besitz" };
		if (lage.vermerkt_am !== null) return { art: "ok", geaendert: false, vermerktAm: lage.vermerkt_am };
		const [, insert] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'ohne_besitz_vermerkt', NULL, NULL, ?, NULL " +
					`FROM release r JOIN game g ON g.id = r.game_id WHERE ${FREI}`,
				vermerktAm,
				releaseId,
			),
			this.db.prepare(`INSERT INTO ohne_besitz_vermerk (release_id, vermerkt_am) SELECT r.id, ? FROM release r WHERE ${FREI}`).bind(vermerktAm, releaseId),
		]);
		return { art: "ok", geaendert: (insert?.meta.changes ?? 0) > 0, vermerktAm };
	}

	/**
	 * Entfernen. Der alte Zeitpunkt wird per Primaerschluessel gelesen und
	 * zurueckgegeben - "Rueckgaengig" schickt ihn an `vermerken`. Ohne
	 * Vermerk: nichts schreiben, kein Ereignis. Sonst EIN Batch: das Ereignis
	 * VOR dem DELETE (es liest den Zeitpunkt aus der Zeile, die danach fort
	 * ist), mit derselben Bedingung. Scheitert eine Anweisung, bleibt der
	 * Vermerk stehen. Entfernt wird auch hinter Besitz - dort ist er nur
	 * ausgeblendet.
	 */
	async entfernen(releaseId: number): Promise<EntfernenAusgang> {
		const lage = await this.db
			.prepare("SELECT r.id, v.vermerkt_am FROM release r LEFT JOIN ohne_besitz_vermerk v ON v.release_id = r.id WHERE r.id = ?")
			.bind(releaseId)
			.first<{ id: number; vermerkt_am: string | null }>();
		if (!lage) return { art: "unbekannt" };
		if (lage.vermerkt_am === null) return { art: "ok", geaendert: false, vermerktAm: null };
		const [, loeschen] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'ohne_besitz_entfernt', NULL, v.vermerkt_am, NULL, NULL " +
					"FROM ohne_besitz_vermerk v JOIN release r ON r.id = v.release_id JOIN game g ON g.id = r.game_id WHERE v.release_id = ?",
				releaseId,
			),
			this.db.prepare("DELETE FROM ohne_besitz_vermerk WHERE release_id = ?").bind(releaseId),
		]);
		return { art: "ok", geaendert: (loeschen?.meta.changes ?? 0) > 0, vermerktAm: lage.vermerkt_am };
	}
}
