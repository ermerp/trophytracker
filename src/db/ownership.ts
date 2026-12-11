import type { EventRepository } from "./events";

export const ZUSTAENDE = ["neu", "sehr gut", "gut", "akzeptabel"] as const;
export type Zustand = (typeof ZUSTAENDE)[number];

export const DIGITALE_QUELLEN = ["kauf", "plus", "trial", "sonstiges"] as const;
export type DigitaleQuelle = (typeof DIGITALE_QUELLEN)[number];

export type PhysicalCopyFelder = {
	ean?: string | null;
	condition?: Zustand | null;
	hasManual?: boolean;
	purchaseDate?: string | null;
	purchasePriceCents?: number | null;
	notes?: string | null;
};

export type PhysicalCopyZeile = {
	id: number;
	release_id: number;
	ean: string | null;
	condition: Zustand | null;
	has_manual: number;
	purchase_date: string | null;
	purchase_price_cents: number | null;
	notes: string | null;
	created_at: string;
};

export type DigitalEntitlementZeile = {
	id: number;
	release_id: number;
	source: DigitaleQuelle;
	acquired_at: string | null;
	herkunft: "nutzer" | "psn";
	/** Plattform, die derselbe Kauf zusaetzlich abdeckt (Nachtrag f1o, Migration 0049); null: keine erkannt. */
	auch_plattform: string | null;
	/** Plattform, fuer die der Nutzer den Vermerk abgelehnt hat (f1o); der Lauf setzt sie nicht wieder. */
	auch_plattform_nein: string | null;
};

/** Spaltenname je Feld - die einzige Stelle, an der Feldnamen zu SQL werden. */
const SPALTEN: Record<keyof PhysicalCopyFelder, string> = {
	ean: "ean",
	condition: "condition",
	hasManual: "has_manual",
	purchaseDate: "purchase_date",
	purchasePriceCents: "purchase_price_cents",
	notes: "notes",
};

function wert(feld: keyof PhysicalCopyFelder, felder: PhysicalCopyFelder): unknown {
	if (feld === "hasManual") return felder.hasManual ? 1 : 0;
	return felder[feld] ?? null;
}

/**
 * Besitz: physische Exemplare und digitale Berechtigungen.
 *
 * Besitz ist eine eigene Achse neben Fortschritt und Absicht (Abschnitt 1).
 * Nichts hier liest oder schreibt trophy_progress oder play_status.
 */
/**
 * Disc oder gekaufte Berechtigung an einem Release (Nachtrag f1a) - exportiert,
 * damit `test/lesekosten.spec.ts` genau diese Abfrage misst.
 */
export const IM_BESITZ_SQL =
	"SELECT EXISTS (SELECT 1 FROM physical_copy WHERE release_id = ?1) " +
	"+ EXISTS (SELECT 1 FROM digital_entitlement WHERE release_id = ?1 AND source = 'kauf') AS n";

/**
 * Was die Sammlung zu bis zu 90 IGDB-Eintraegen schon hat (Nachtrag f1d): je
 * Release Disc, Kauf, PS Plus und Trophaeenliste. Ueber idx_game_igdb und die
 * release_id-Indizes der vier Tabellen; ein Bind je Id - D1 erlaubt 100 je Statement.
 * Exportiert, damit `test/lesekosten.spec.ts` genau diese Abfrage misst.
 */
export const bestandNachIgdbSql = (n: number) =>
	"SELECT g.igdb_id, r.platform, " +
	"EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = r.id) AS disc, " +
	"EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = 'kauf') AS kauf, " +
	"EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = 'plus') AS plus, " +
	"EXISTS (SELECT 1 FROM trophy_progress t WHERE t.release_id = r.id) AS gespielt " +
	`FROM game g JOIN release r ON r.game_id = g.id WHERE g.igdb_id IN (${Array.from({ length: n }, () => "?").join(",")})`;

export type BestandZeile = { igdb_id: number; platform: string; disc: number; kauf: number; plus: number; gespielt: number };

/** Id und Disc-Fassung aus den Ergebnissen von `exemplarAnweisungen`, ab Index `ab`. */
export function exemplarErgebnis(ergebnisse: D1Result[], ab: number): { id: number; physischStatusGesetzt: boolean } {
	const id = (ergebnisse[ab + 2]?.results[0] as { id: number } | undefined)?.id;
	if (id === undefined) throw new Error("Exemplar konnte nicht angelegt werden.");
	return { id, physischStatusGesetzt: (ergebnisse[ab + 3]?.meta.changes ?? 0) > 0 };
}

/**
 * Andere Spiele, deren Disc denselben Code traegt wie eine Disc dieses
 * Spiels - "gleiche Huelle wie" im Spieldetail (Nachtrag f1h). Gleicher Code
 * heisst eine Huelle (Entscheidung des Nutzers vom 28.11.2026). Ueber
 * idx_release_game, idx_physical_copy_release und idx_physical_copy_ean
 * (Migration 0042). Exportiert fuer `test/lesekosten.spec.ts`.
 */
export const GLEICHE_HUELLE_SQL =
	"SELECT p.ean, g.id AS game_id, g.title, r.platform FROM physical_copy p " +
	"JOIN release r ON r.id = p.release_id JOIN game g ON g.id = r.game_id " +
	"WHERE p.ean IN (SELECT p0.ean FROM physical_copy p0 WHERE p0.ean IS NOT NULL " +
	"AND p0.release_id IN (SELECT id FROM release WHERE game_id = ?1)) " +
	"AND r.game_id <> ?1 ORDER BY g.sort_title, r.platform";

export type GleicheHuelleZeile = { ean: string; game_id: number; title: string; platform: string };

/**
 * Discs als HUELLEN gezaehlt (Nachtrag f1h): Discs mit demselben Code sind
 * eine Huelle, eine Disc ohne Code ist ihre eigene. Exportiert, damit die
 * Kennzahlen und `test/lesekosten.spec.ts` dieselbe Regel benutzen.
 */
export const HUELLE_SCHLUESSEL = "COALESCE(p.ean, 'id:' || p.id)";

export class OwnershipRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
	) {}

	async releaseExistiert(releaseId: number): Promise<boolean> {
		const r = await this.db
			.prepare("SELECT 1 AS x FROM release WHERE id = ?")
			.bind(releaseId)
			.first();
		return r !== null;
	}

	/**
	 * Steht zu diesem Release schon eine Disc im Regal?
	 *
	 * **Je Release genau eine** (Entscheidung des Nutzers vom 27.09.2026):
	 * Mehrere Exemplare desselben Release will er nicht führen, und in der
	 * Produktion gibt es auch keines (0 von 53 erfassten Discs). Beide
	 * Schreibwege – die Route und der Scanner – fragen hier und antworten mit
	 * `409`, wie beim zweiten Kaufeintrag am selben Release (5.3).
	 *
	 * Das Schema erzwingt es **nicht**: Ein `UNIQUE` auf `release_id` wäre
	 * eine Migration mit Tabellenneubau, und die Regel ist eine Entscheidung
	 * des Nutzers, die er zurücknehmen können soll.
	 */
	async hatExemplar(releaseId: number): Promise<boolean> {
		const r = await this.db
			.prepare("SELECT 1 AS x FROM physical_copy WHERE release_id = ? LIMIT 1")
			.bind(releaseId)
			.first();
		return r !== null;
	}

	/**
	 * Besitz im Sinn des Wunschlisten-Imports (Nachtrag f1a, Entscheidung des
	 * Nutzers vom 27.11.2026): eine Disc oder eine **gekaufte** Berechtigung an
	 * genau diesem Release. PS Plus ist eine Momentaufnahme, kein Besitz (7.7),
	 * und eine andere Plattform zählt nicht - ein Wunsch hängt am Release.
	 * Zwei Index-Lookups (`physical_copy.release_id`, `UNIQUE (release_id, source)`),
	 * kein OR in einer Unterabfrage.
	 */
	async imBesitz(releaseId: number): Promise<boolean> {
		const r = await this.db
			.prepare(IM_BESITZ_SQL)
			.bind(releaseId)
			.first<{ n: number }>();
		return (r?.n ?? 0) > 0;
	}

	async bestandNachIgdb(igdbIds: readonly number[]): Promise<BestandZeile[]> {
		const ids = [...new Set(igdbIds)].slice(0, 90);
		if (ids.length === 0) return [];
		const { results } = await this.db.prepare(bestandNachIgdbSql(ids.length)).bind(...ids).all<BestandZeile>();
		return results;
	}

	/** Exemplare und Berechtigungen aller Releases eines Spiels. */
	async copiesForGame(gameId: number): Promise<{
		exemplare: PhysicalCopyZeile[];
		digital: DigitalEntitlementZeile[];
		/** Andere Spiele derselben Huelle (Nachtrag f1h). */
		gleicheHuelle: GleicheHuelleZeile[];
	}> {
		const [p, d, h] = await this.db.batch([
			this.db
				.prepare(
					"SELECT id, release_id, ean, condition, has_manual, purchase_date, " +
						"purchase_price_cents, notes, created_at FROM physical_copy " +
						"WHERE release_id IN (SELECT id FROM release WHERE game_id = ?) ORDER BY id",
				)
				.bind(gameId),
			this.db
				.prepare(
					"SELECT id, release_id, source, acquired_at, herkunft, auch_plattform, auch_plattform_nein FROM digital_entitlement " +
						"WHERE release_id IN (SELECT id FROM release WHERE game_id = ?) ORDER BY id",
				)
				.bind(gameId),
			this.db.prepare(GLEICHE_HUELLE_SQL).bind(gameId),
		]);
		return {
			exemplare: p.results as PhysicalCopyZeile[],
			digital: d.results as DigitalEntitlementZeile[],
			gleicheHuelle: h.results as GleicheHuelleZeile[],
		};
	}

	/**
	 * Legt ein physisches Exemplar an.
	 *
	 * Ein Exemplar haengt an einem konkreten Release - die Disc existiert also
	 * nachweislich. Deshalb wandert physical_release_status im selben Batch
	 * von 'unbekannt' auf 'ja'. Nur von 'unbekannt': ein 'nein' des Nutzers
	 * oder ein bereits gesetztes 'ja' (etwa aus dem Feed) bleibt unangetastet.
	 *
	 * physical_release_region bleibt NULL. Der Besitz belegt die Existenz der
	 * Disc, nicht ihre Region; ein geratenes 'PAL' wuerde den Feed-Abgleich in
	 * Stufe 20 irrefuehren.
	 */
	async addPhysicalCopy(
		releaseId: number,
		felder: PhysicalCopyFelder = {},
		/** Fuer das Protokoll (8.5): 'scan' ab Stufe 17, sonst von Hand. */
		anlass: string | null = null,
	): Promise<{ id: number; physischStatusGesetzt: boolean }> {
		const ergebnisse = await this.db.batch(this.exemplarAnweisungen(releaseId, felder, anlass));
		return exemplarErgebnis(ergebnisse, 0);
	}

	/**
	 * Die vier Anweisungen eines neuen Exemplars - fuer `addPhysicalCopy` und
	 * fuer den Scanner, der mehrere Discs einer Huelle in EINEM Batch anlegt
	 * (Nachtrag f1h). Reihenfolge: Ereignis, Ereignis der Disc-Fassung (mit
	 * derselben Bedingung wie das UPDATE, davor), INSERT, UPDATE. Das Ergebnis
	 * liest `exemplarErgebnis` ab dem Index der ersten Anweisung.
	 */
	exemplarAnweisungen(releaseId: number, felder: PhysicalCopyFelder = {}, anlass: string | null = null): D1PreparedStatement[] {
		return [
			this.events.statement({ source: "nutzer", kind: "exemplar_angelegt", releaseId, neu: felder.condition ?? null, detail: anlass }),
			// Die Disc-Fassung geht mit auf 'ja' - als eigenes Ereignis, damit
			// die Aenderung am Release im Verlauf steht (dieselbe Bedingung wie das UPDATE).
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'release_geaendert', " +
					"'physical_release_status', r.physical_release_status, 'ja', 'durch Erfassen' " +
					"FROM release r JOIN game g ON g.id = r.game_id WHERE r.id = ? AND r.physical_release_status = 'unbekannt'",
				releaseId,
			),
			this.db
				.prepare(
					"INSERT INTO physical_copy (release_id, ean, condition, has_manual, " +
						"purchase_date, purchase_price_cents, notes) VALUES (?, ?, ?, ?, ?, ?, ?) " +
						"RETURNING id",
				)
				.bind(
					releaseId,
					felder.ean ?? null,
					felder.condition ?? null,
					felder.hasManual ? 1 : 0,
					felder.purchaseDate ?? null,
					felder.purchasePriceCents ?? null,
					felder.notes ?? null,
				),
			this.db
				.prepare(
					"UPDATE release SET physical_release_status = 'ja', physical_source = 'manuell', " +
						"physical_checked_at = datetime('now') " +
						"WHERE id = ? AND physical_release_status = 'unbekannt'",
				)
				.bind(releaseId),
		];
	}

	/**
	 * Die zwei Anweisungen "Code an eine Disc ohne Code haengen" (Nachtrag
	 * f2a) - fuer den Scanner, der sie mit den uebrigen Discs einer Huelle in
	 * EINEN Batch legt. Reihenfolge: das Ereignis `exemplar_geaendert` (Feld
	 * `ean`, leer -> Code, Anlass `scan`) per `insertSelect` mit derselben
	 * Bedingung wie das UPDATE und davor, dann das UPDATE. Traegt die Disc
	 * inzwischen einen Code, schreiben beide nichts; `meta.changes` des
	 * UPDATE (Index 1) sagt, ob der Code ankam. Kein Ereignis zur
	 * Disc-Fassung: Die Disc stand schon, die Fassung fasst der Schritt nicht an.
	 */
	codeAnhaengenAnweisungen(discId: number, ean: string): D1PreparedStatement[] {
		return [
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'exemplar_geaendert', 'ean', NULL, ?2, 'scan' " +
					"FROM physical_copy p JOIN release r ON r.id = p.release_id JOIN game g ON g.id = r.game_id " +
					"WHERE p.id = ?1 AND p.ean IS NULL",
				discId,
				ean,
			),
			this.db.prepare("UPDATE physical_copy SET ean = ?2 WHERE id = ?1 AND ean IS NULL").bind(discId, ean),
		];
	}

	/** Nur die uebergebenen Felder aendern. Spaltennamen kommen aus SPALTEN, nie aus der Eingabe. */
	async updatePhysicalCopy(id: number, felder: PhysicalCopyFelder): Promise<boolean> {
		const keys = (Object.keys(felder) as Array<keyof PhysicalCopyFelder>).filter(
			(k) => felder[k] !== undefined,
		);
		const vorher = await this.physicalCopy(id);
		if (!vorher) return false;
		if (keys.length === 0) return true;

		// Protokoll (8.5): je geaendertem Feld ein Ereignis.
		const ereignisse = keys
			.map((k) => ({ field: SPALTEN[k], alt: vorher[SPALTEN[k] as keyof PhysicalCopyZeile], neu: wert(k, felder) as string | number | null }))
			.filter(({ alt, neu }) => String(alt ?? "") !== String(neu ?? ""))
			.map(({ field, alt, neu }) =>
				this.events.statement({
					source: "nutzer",
					kind: "exemplar_geaendert",
					releaseId: vorher.release_id,
					field,
					alt: field === "has_manual" ? alt === 1 : alt,
					neu: field === "has_manual" ? neu === 1 : neu,
				}),
			);
		const setzungen = keys.map((k) => `${SPALTEN[k]} = ?`).join(", ");
		const ergebnisse = await this.db.batch([
			...ereignisse,
			this.db.prepare(`UPDATE physical_copy SET ${setzungen} WHERE id = ?`).bind(...keys.map((k) => wert(k, felder)), id),
		]);
		return (ergebnisse[ergebnisse.length - 1].meta.changes ?? 0) > 0;
	}

	private async physicalCopy(id: number): Promise<PhysicalCopyZeile | null> {
		return this.db
			.prepare(
				"SELECT id, release_id, ean, condition, has_manual, purchase_date, purchase_price_cents, notes, created_at " +
					"FROM physical_copy WHERE id = ?",
			)
			.bind(id)
			.first<PhysicalCopyZeile>();
	}

	/**
	 * Loescht ein Exemplar. physical_release_status bleibt, wie er ist: Dass
	 * ein Exemplar weg ist, sagt nichts darueber, ob es die Disc gibt.
	 */
	async deletePhysicalCopy(id: number): Promise<boolean> {
		const vorher = await this.physicalCopy(id);
		if (!vorher) return false;
		const [, ergebnis] = await this.db.batch([
			this.events.statement({ source: "nutzer", kind: "exemplar_geloescht", releaseId: vorher.release_id, alt: vorher.condition }),
			this.db.prepare("DELETE FROM physical_copy WHERE id = ?").bind(id),
		]);
		return (ergebnis.meta.changes ?? 0) > 0;
	}

	async listPhysicalCopies(
		limit: number,
		offset: number,
	): Promise<{ zeilen: Array<PhysicalCopyZeile & { title: string; platform: string }>; gesamt: number; huellen: number }> {
		// `gesamt` zaehlt Zeilen - die Blaetterung braucht sie. Die Huellen
		// (Nachtrag f1h) stehen daneben: Eine Collection-Disc sind mehrere Zeilen.
		const gesamt = await this.db
			.prepare(`SELECT COUNT(*) AS n, COUNT(DISTINCT ${HUELLE_SCHLUESSEL}) AS huellen FROM physical_copy p`)
			.first<{ n: number; huellen: number }>();
		const { results } = await this.db
			.prepare(
				"SELECT p.id, p.release_id, p.ean, p.condition, p.has_manual, p.purchase_date, " +
					"p.purchase_price_cents, p.notes, p.created_at, g.title, r.platform " +
					"FROM physical_copy p JOIN release r ON r.id = p.release_id " +
					"JOIN game g ON g.id = r.game_id ORDER BY g.sort_title, r.platform, p.id " +
					"LIMIT ? OFFSET ?",
			)
			.bind(limit, offset)
			.all<PhysicalCopyZeile & { title: string; platform: string }>();
		return { zeilen: results, gesamt: gesamt?.n ?? 0, huellen: gesamt?.huellen ?? 0 };
	}

	/** Gibt null zurueck, wenn dieselbe Quelle am Release schon eingetragen ist. */
	async addDigitalEntitlement(
		releaseId: number,
		source: DigitaleQuelle,
		acquiredAt: string | null = null,
	): Promise<{ id: number } | null> {
		const [, eingefuegt] = await this.db.batch(this.berechtigungAnweisungen(releaseId, source, acquiredAt));
		const r = eingefuegt.results[0] as { id: number } | undefined;
		return r ?? null;
	}

	/**
	 * Die zwei Anweisungen einer neuen Berechtigung - fuer `addDigitalEntitlement`
	 * und fuer das Uebernehmen eines Kaufs ohne Spiel (Stufe 18t-b), das sie in
	 * SEINEN Batch legt, hinter das Release, das im selben Batch entsteht.
	 * Reihenfolge: das Protokoll mit derselben Bedingung wie das OR IGNORE
	 * (UNIQUE release_id, source), dann der INSERT mit `RETURNING id`.
	 *
	 * `herkunft = 'psn'` nur, wenn Sony den Kauf genannt hat: Eine solche Zeile
	 * ist nicht von Hand loeschbar (`deleteDigitalEntitlement`), weil der
	 * naechste Lauf der Kaufliste sie ohnehin wieder anlegte (7.7).
	 */
	berechtigungAnweisungen(
		releaseId: number,
		source: DigitaleQuelle,
		acquiredAt: string | null = null,
		herkunft: "nutzer" | "psn" = "nutzer",
		anlass: string | null = null,
	): D1PreparedStatement[] {
		return [
			// Protokoll (8.5) nur, wenn die Zeile auch entsteht - dieselbe
			// Bedingung wie das OR IGNORE (UNIQUE release_id, source).
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'berechtigung_angelegt', 'source', NULL, ?, ? " +
					"FROM release r JOIN game g ON g.id = r.game_id WHERE r.id = ? " +
					"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = ?)",
				source,
				anlass,
				releaseId,
				source,
			),
			this.db
				.prepare(
					"INSERT OR IGNORE INTO digital_entitlement (release_id, source, acquired_at, herkunft) " +
						"VALUES (?, ?, ?, ?) RETURNING id",
				)
				.bind(releaseId, source, acquiredAt, herkunft),
		];
	}

	/**
	 * Eine digitale Berechtigung loeschen - aber nur eine eigene.
	 *
	 * Von PSN erkannte Zeilen bleiben: Der naechste Lauf legte sie ohnehin
	 * wieder an, und das Loeschen saehe aus, als haette es nicht funktioniert
	 * (7.7, Stufe 18c). Die Oberflaeche bietet es deshalb gar nicht erst an;
	 * hier steht dieselbe Regel noch einmal, damit sie nicht nur im Frontend
	 * haengt. Rueckgabe: `false` auch dann - die Zeile bleibt, wie sie ist.
	 */
	async deleteDigitalEntitlement(id: number): Promise<boolean> {
		const vorher = await this.db
			.prepare("SELECT release_id, source FROM digital_entitlement WHERE id = ? AND herkunft = 'nutzer'")
			.bind(id)
			.first<{ release_id: number; source: string }>();
		if (!vorher) return false;
		const [, ergebnis] = await this.db.batch([
			this.events.statement({ source: "nutzer", kind: "berechtigung_geloescht", releaseId: vorher.release_id, field: "source", alt: vorher.source }),
			this.db.prepare("DELETE FROM digital_entitlement WHERE id = ?").bind(id),
		]);
		return (ergebnis.meta.changes ?? 0) > 0;
	}
}
