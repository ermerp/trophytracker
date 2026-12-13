import { quelleAusHerkunft } from "../domain/ereignis";
import type { EventRepository, NeuesEreignis } from "./events";
import { DIGITAL_ERFUELLT } from "./erfuellt";
import { NICHT_GESPIELT } from "./stats";

export const PLAN_ARTEN = ["wunsch", "todo", "backlog", "kauf"] as const;
export type PlanArt = (typeof PLAN_ARTEN)[number];

export const PLAN_STATUS = ["offen", "erledigt", "verworfen"] as const;
export type PlanStatus = (typeof PLAN_STATUS)[number];

export const PLAN_HERKUNFT = ["luecke", "wunsch", "manuell", "import", "triage"] as const;
export type PlanHerkunft = (typeof PLAN_HERKUNFT)[number];

/** Genau eine der drei Quellen; die Route prueft das, die Datenbank erzwingt es per CHECK. */
export type PlanZiel =
	| { releaseId: number; gameId?: undefined; titleRaw?: undefined }
	| { gameId: number; releaseId?: undefined; titleRaw?: undefined }
	| { titleRaw: string; releaseId?: undefined; gameId?: undefined };

export type PlanFelder = {
	isFavorite?: boolean;
	note?: string | null;
	status?: PlanStatus;
	kind?: PlanArt;
};

/** Eine Zeile aus v_kaufkandidaten (Stufe 15): Luecke oder offener Wunsch, noch nicht auf der Kaufliste. */
export type KaufKandidatZeile = {
	quelle: "luecke" | "wunsch";
	/** Der Wunsch, bei Luecken NULL. */
	plan_id: number | null;
	release_id: number | null;
	game_id: number | null;
	title: string;
	platform: string | null;
	cover_url: string | null;
	critic_score: number | null;
	/** Spielerwertung (Stufe 20k) - per Join auf game, nicht aus der View. */
	user_score: number | null;
	is_favorite: number;
	bester_gebrauchtpreis_cents: number | null;
	/** Wer das Angebot stellt - 'rebuy', 'medimops' oder 'eBay' (Stufe 20). */
	gebrauchtpreis_anbieter: string | null;
	/** Link auf das Angebot; kann bis zu einer Auffrischung alt sein (Stufe 20e). */
	gebrauchtpreis_url: string | null;
	/** eBays Angebotskennung - was der Verwerfen-Knopf verwirft (Stufe 20h); null heisst: nicht verwerfbar. */
	gebrauchtpreis_item_id: string | null;
	/** Wie viele Angebote fuer dieses Release verworfen sind (Stufe 20h). */
	gebrauchtpreis_verworfen: number;
};

/** Eine Zeile aus v_erscheint_bald (Stufe 15): vorgemerkt, noch nicht erschienen. */
export type ErscheintBaldZeile = {
	game_id: number;
	title: string;
	cover_url: string | null;
	release_date: string | null;
	release_id: number | null;
	platform: string | null;
	plan_id: number;
	kind: PlanArt;
	is_favorite: number;
};

/** Eine Zeile aus v_backlog_kandidaten (Stufe 12): im Besitz, nie angefasst. */
export type KandidatZeile = {
	game_id: number;
	title: string;
	cover_url: string | null;
	critic_score: number | null;
	/** Spielerwertung (Stufe 20k) - per Join auf game, nicht aus der View. */
	user_score: number | null;
	release_id: number;
	platform: string;
	/** 1: nur ueber PS Plus im Besitz (Nachtrag f1e-b) - per Unterabfrage, nicht aus der View. */
	nur_plus: number;
};

/** Eine Zeile der Liste: der Eintrag mit dem, was Spiel und Release dazu wissen. */
export type PlanZeile = {
	id: number;
	kind: PlanArt;
	release_id: number | null;
	game_id: number | null;
	title_raw: string | null;
	position: number | null;
	is_favorite: number;
	note: string | null;
	origin: PlanHerkunft | null;
	status: PlanStatus;
	created_at: string;
	resolved_at: string | null;
	/** COALESCE(g.title, title_raw) */
	titel: string;
	/** Spiel-Id, auch wenn der Eintrag ueber ein Release haengt. */
	spiel_id: number | null;
	platform: string | null;
	cover_url: string | null;
	critic_score: number | null;
	user_score: number | null;
	release_date: string | null;
	release_status: string | null;
	/** Eigene Bewertung am Release (4.2); null am Spiel, bei Freitext oder ohne Zeile. */
	play_status: string | null;
	/** Offener Kaufeintrag am selben Ziel (Stufe 15) - fuer den Knopf auf der Wunsch-Kachel. */
	kauf_id: number | null;
	/** Disc oder digitale Berechtigung am Release (1/0); am Spiel oder bei Freitext 0. */
	im_besitz: number;
	/** Vermerk "geschnitten" am Release (Nachtrag f2f): 1 gesetzt, 0 kein Vermerk, NULL ohne Release. */
	geschnitten: number | null;
	/** Gebrauchtpreis am Eintrag (Stufe 20e); null heisst unbekannt, nie 0. */
	preis_cents: number | null;
	preis_anbieter: string | null;
	preis_url: string | null;
	/** eBays Angebotskennung - was der Verwerfen-Knopf verwirft (Stufe 20h). */
	preis_item_id: string | null;
	/** Wie viele Angebote fuer dieses Release verworfen sind (Stufe 20h). */
	preis_verworfen: number;
	/**
	 * Store-Preis am Eintrag (Stufe 21). Eigene Spalten, nie mit dem
	 * Gebrauchtpreis verrechnet (Abschnitt 6) - "neu digital" und "gebraucht
	 * als Disc" sind zwei Aussagen. `null` heisst unbekannt, nie 0.
	 */
	store_price_cents: number | null;
	store_base_price_cents: number | null;
	store_is_sale: number | null;
	store_plus: number | null;
	store_produkt_name: string | null;
	psn_product_id: string | null;
	/** Die hoehere Fassung, deren Preis gilt (20j-d) - der Link fuehrt dorthin. */
	store_hoeher_id: string | null;
};

/** Die Zeile, wie das Protokoll sie braucht (PlanRepository.kurz). */
export type PlanKurz = {
	id: number;
	kind: PlanArt;
	release_id: number | null;
	game_id: number | null;
	title_raw: string | null;
	status: PlanStatus;
	is_favorite: number;
	note: string | null;
};

const SPALTEN: Record<keyof PlanFelder, string> = {
	isFavorite: "is_favorite",
	note: "note",
	status: "status",
	kind: "kind",
};

function wert(feld: keyof PlanFelder, felder: PlanFelder): unknown {
	if (feld === "isFavorite") return felder.isFavorite ? 1 : 0;
	return felder[feld] ?? null;
}

/**
 * Kandidaten der Kaufliste und des Backlogs; exportiert, damit
 * test/lesekosten.spec.ts dieselbe Abfrage misst. Die Spielerwertung
 * (Stufe 20k) kommt per Join auf game ueber den Primaerschluessel statt ueber
 * die View - wie bei den Luecken seit 20e-b, ohne die Views neu anzulegen.
 */
export const KAUF_KANDIDATEN =
	"SELECT k.quelle, k.plan_id, k.release_id, k.game_id, k.title, k.platform, k.cover_url, k.critic_score, " +
	"g.user_score, k.is_favorite, k.bester_gebrauchtpreis_cents, k.gebrauchtpreis_anbieter, " +
	"k.gebrauchtpreis_url, k.gebrauchtpreis_item_id, k.gebrauchtpreis_verworfen " +
	"FROM v_kaufkandidaten k LEFT JOIN game g ON g.id = k.game_id ORDER BY k.quelle, k.title, k.platform";

/**
 * Backlog-Kandidaten mit `nur_plus` (Nachtrag f1e-b): 1, wenn das Release
 * weder eine Disc noch eine Berechtigung ausser PS Plus hat - dann bietet die
 * Zeile "auf die Wunschliste" an. Kandidat heisst schon "im Besitz", also
 * bleibt bei 1 nur PS Plus. Berechnet, nicht gespeichert; zwei NOT EXISTS
 * ueber idx_physical_copy_release und idx_digital_release statt eines OR.
 * Wer gespielt hat - Trophaeenliste auch bei 0 % oder Spielzeit laut Sony -,
 * ist kein Kandidat (Nachtrag f1n). Dieselbe Bedingung wie fuer die Sammlung
 * (NICHT_GESPIELT), deshalb hier statt in der View, die sie als SQL nur
 * abschreiben koennte. Die View allein ist damit nicht die ganze Regel; ihr
 * `progress_pct > 0` ist fuer diese Abfrage ueberholt und bleibt nur, weil
 * eine Migration dafuer nichts aendern wuerde (5.4).
 *
 * Ein VERWORFENER Wunsch am selben Release nimmt ihn heraus, solange er nur
 * ueber PS Plus besessen wird (Nachtrag f1q): "verworfen" heisst "will ich
 * nicht". Kommt eine Disc oder eine andere Berechtigung dazu, gilt der
 * verworfene Wunsch nicht mehr, der Release ist wieder Kandidat. Ein NOT
 * EXISTS ueber idx_plan_release, darin dieselben zwei NOT EXISTS wie bei
 * `nur_plus` - kein OR. Das unaere + an kind und status ist zwingend wie in
 * OHNE_DISC_UND_KAUF (src/db/stats.ts, Nachtrag 24d): Sonst nimmt D1 in der
 * Produktion idx_plan_offen. Gerechnet je Abfrage, nichts gespeichert.
 *
 * Ist ein ANDERES Release desselben Spiels gespielt, ist der Release kein
 * Kandidat (Nachtrag f2g, Entscheidung des Nutzers vom 13.12.2026) - wer
 * die PS5-Fassung durchgespielt hat, will die nachgekaufte PS4-Fassung nicht
 * im Backlog. "Gespielt" ist dieselbe Definition (NICHT_GESPIELT, verneint
 * wie GESPIELT in src/db/erfuellt.ts), keine Abschrift. Ein NOT EXISTS ueber
 * idx_release_game, darin die zwei Lookups von NICHT_GESPIELT - kein OR in
 * einer WHERE-Klausel, die einen Index waehlt. Wer beide Fassungen im
 * Backlog will, legt die zweite ueber "Auf eine Liste" im Spieldetail dazu.
 */
export const BACKLOG_KANDIDATEN =
	"SELECT k.game_id, k.title, k.cover_url, k.critic_score, g.user_score, k.release_id, k.platform, " +
	"(NOT EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = k.release_id) " +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = k.release_id AND d.source <> 'plus')) AS nur_plus " +
	`FROM v_backlog_kandidaten k JOIN game g ON g.id = k.game_id WHERE ${NICHT_GESPIELT("k.release_id")} ` +
	"AND NOT EXISTS (SELECT 1 FROM release rg WHERE rg.game_id = k.game_id AND rg.id <> k.release_id " +
	`AND NOT ${NICHT_GESPIELT("rg.id")}) ` +
	"AND NOT EXISTS (SELECT 1 FROM plan_entry wv WHERE wv.release_id = k.release_id " +
	"AND +wv.kind = 'wunsch' AND +wv.status = 'verworfen' " +
	"AND NOT EXISTS (SELECT 1 FROM physical_copy pv WHERE pv.release_id = k.release_id) " +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement dv WHERE dv.release_id = k.release_id AND dv.source <> 'plus')) " +
	"ORDER BY k.title, k.platform";

/** Die Auswahl einer Listenzeile; exportiert, damit test/lesekosten.spec.ts dieselbe Abfrage misst. */
export const PLAN_AUSWAHL =
	"SELECT pe.id, pe.kind, pe.release_id, pe.game_id, pe.title_raw, pe.position, " +
	"pe.is_favorite, pe.note, pe.origin, pe.status, pe.created_at, pe.resolved_at, " +
	"COALESCE(g.title, pe.title_raw) AS titel, g.id AS spiel_id, r.platform, " +
	"g.cover_url, g.critic_score, g.user_score, g.release_date, g.release_status, ps.status AS play_status, " +
	// Alles Index-Lookups je Zeile (idx_plan_release, idx_plan_game, idx_physical_copy_release,
	// idx_digital_release). Zwei getrennte Unterabfragen statt eines OR: Mit OR nimmt SQLite
	// idx_plan_offen und liest alle Kaufeintraege je Zeile (gemessen in test/lesekosten.spec.ts).
	"COALESCE((SELECT k.id FROM plan_entry k WHERE k.release_id = pe.release_id AND k.kind = 'kauf' " +
	"   AND k.status = 'offen' AND k.id <> pe.id ORDER BY k.id LIMIT 1), " +
	"  (SELECT k.id FROM plan_entry k WHERE k.game_id = pe.game_id AND k.kind = 'kauf' " +
	"   AND k.status = 'offen' AND k.id <> pe.id ORDER BY k.id LIMIT 1)) AS kauf_id, " +
	"(pe.release_id IS NOT NULL AND (EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = pe.release_id) " +
	"   OR EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = pe.release_id))) AS im_besitz, " +
	// Gebrauchtpreis am Eintrag (Stufe 20e): Haendler zuerst, Markt als
	// Rueckfall - dieselbe Regel wie in v_luecken, und dieselben zwei Joins
	// ueber idx_market_offer_kanal. Ein Eintrag ohne Release bleibt leer.
	"COALESCE(mh.price_cents, mm.price_cents) AS preis_cents, " +
	"COALESCE(mh.anbieter, mm.anbieter) AS preis_anbieter, " +
	"COALESCE(mh.url, mm.url) AS preis_url, " +
	"COALESCE(mh.ebay_item_id, mm.ebay_item_id) AS preis_item_id, " +
	// Ein korrelierter COUNT ueber den Primaerschluessel der Sperrliste
	// (Stufe 20h) - kein neuer Join. Er sagt, dass es etwas zurueckzunehmen
	// gibt; die Titel holt erst die aufgeklappte Tafel.
	"(SELECT COUNT(*) FROM market_offer_verworfen v WHERE v.release_id = pe.release_id) AS preis_verworfen, " +
	// Der Store-Preis kommt aus `release r`, das hier schon LEFT JOINed ist -
	// also keine zusaetzliche gelesene Zeile (gemessen in
	// test/lesekosten.spec.ts).
	"r.store_price_cents, r.store_base_price_cents, r.store_is_sale, r.store_plus, " +
	"r.store_produkt_name, r.psn_product_id, r.store_hoeher_id, " +
	// Vermerk "geschnitten" (Nachtrag f2f) - ebenfalls aus dem schon
	// gejointen `release r`.
	"r.geschnitten " +
	"FROM plan_entry pe " +
	"LEFT JOIN release r ON r.id = pe.release_id " +
	"LEFT JOIN game g ON g.id = COALESCE(pe.game_id, r.game_id) " +
	"LEFT JOIN play_status ps ON ps.release_id = pe.release_id " +
	"LEFT JOIN market_offer mh ON mh.release_id = pe.release_id AND mh.kanal = 'haendler' AND mh.in_stock = 1 " +
	"LEFT JOIN market_offer mm ON mm.release_id = pe.release_id AND mm.kanal = 'markt' AND mm.in_stock = 1 ";

/**
 * Naechste freie Position am Ende der offenen To-Do-Liste (Stufe 12). Nur
 * To-Do ist manuell geordnet; alle anderen Arten tragen NULL, und NULL
 * sortiert hinter jeder Position - so bleibt der Bestand aus der Triage
 * ohne Datenmigration bedienbar, die erste Umsortierung vergibt Positionen.
 */
export const POSITION_ANS_ENDE =
	"(SELECT COALESCE(MAX(position), 0) + 1 FROM plan_entry WHERE kind = 'todo' AND status = 'offen')";

/**
 * Absichten (Abschnitt 5): Wunschliste, To-Do, Backlog und Kaufliste in einer
 * Tabelle. Stufe 10 bedient die Wunschliste; die Methoden sind fuer alle vier
 * Arten geschrieben, damit die spaeteren Stufen denselben Weg nehmen.
 *
 * Sortierung und Filter (Favorit, Kritikerwertung, Plattform) liegen in der
 * Route: Die Listen sind klein, und die Regeln aendern sich oefter als das
 * Schema. Seit Migration 0013 gibt es keine Prioritaet und keinen Rang mehr.
 */
/**
 * Titel und Plattform aller offenen Wuensche (Nachtrag f1b) - fuer den Hinweis
 * auf aehnliche Titel beim Hinzufuegen und in der Import-Durchsicht. Ueber
 * idx_plan_offen; Spiel und Release je Zeile per Primaerschluessel. Exportiert,
 * damit `test/lesekosten.spec.ts` genau diese Abfrage misst.
 */
export const OFFENE_WUNSCHTITEL =
	"SELECT pe.id, COALESCE(g.title, pe.title_raw) AS titel, r.platform AS plattform, g.igdb_id FROM plan_entry pe " +
	"LEFT JOIN release r ON r.id = pe.release_id " +
	"LEFT JOIN game g ON g.id = COALESCE(pe.game_id, r.game_id) " +
	"WHERE pe.kind = 'wunsch' AND pe.status = 'offen'";

export type OffenerWunschtitel = { id: number; titel: string | null; plattform: string | null; igdb_id: number | null };

export class PlanRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
	) {}

	/**
	 * Das Wenige, was ein Ereignis ueber einen Eintrag wissen muss - ein
	 * Primaerschluessel-Lookup, kein PLAN_AUSWAHL.
	 */
	private async kurz(id: number): Promise<PlanKurz | null> {
		return this.db
			.prepare("SELECT id, kind, release_id, game_id, title_raw, status, is_favorite, note FROM plan_entry WHERE id = ?")
			.bind(id)
			.first<PlanKurz>();
	}

	/** Ereignis an einem Eintrag: Release, Spiel oder - bei Freitext - der rohe Titel als Label (8.5). */
	private ereignis(z: PlanKurz, e: Omit<NeuesEreignis, "releaseId" | "gameId" | "label" | "field">): D1PreparedStatement {
		return this.events.statement({
			...e,
			releaseId: z.release_id,
			gameId: z.game_id,
			label: z.title_raw ?? undefined,
			field: z.kind,
		});
	}

	/**
	 * Alle Eintraege einer Art, ohne Blaetterung: Die Listen sind klein (die
	 * Wunschliste nach dem Import rund 350 Zeilen), und die Sortierung nach
	 * Rang passiert erst in der Route. Der Zugriff laeuft ueber idx_plan_offen.
	 */
	async liste(kind: PlanArt, status: PlanStatus | "alle"): Promise<PlanZeile[]> {
		const sql =
			PLAN_AUSWAHL +
			"WHERE pe.kind = ?" +
			(status === "alle" ? "" : " AND pe.status = ?") +
			" ORDER BY pe.position IS NULL, pe.position, pe.id";
		const abfrage = status === "alle" ? this.db.prepare(sql).bind(kind) : this.db.prepare(sql).bind(kind, status);
		const { results } = await abfrage.all<PlanZeile>();
		return results;
	}

	async eintrag(id: number): Promise<PlanZeile | null> {
		return this.db.prepare(PLAN_AUSWAHL + "WHERE pe.id = ?").bind(id).first<PlanZeile>();
	}

	/**
	 * Offene Eintraege zu einem Spiel - am Spiel selbst oder an einem seiner
	 * Releases. Zwei Index-Lookups (idx_plan_game, idx_plan_release).
	 */
	async offeneFuerSpiel(gameId: number): Promise<PlanZeile[]> {
		const { results } = await this.db
			.prepare(
				PLAN_AUSWAHL +
					"WHERE pe.status = 'offen' AND (pe.game_id = ? " +
					"OR pe.release_id IN (SELECT id FROM release WHERE game_id = ?)) ORDER BY pe.id",
			)
			.bind(gameId, gameId)
			.all<PlanZeile>();
		return results;
	}

	/**
	 * Duplikatpruefung nach der Regel aus Abschnitt 5: Ein offener Eintrag am
	 * Spiel und einer an einem seiner Releases sind zwei verschiedene
	 * Aussagen. Nur genau dasselbe Ziel derselben Art zaehlt als Duplikat.
	 * Freitext wird nicht geprueft - er hat kein Ziel, das sich vergleichen liesse.
	 */
	async offeneWunschtitel(): Promise<OffenerWunschtitel[]> {
		const { results } = await this.db.prepare(OFFENE_WUNSCHTITEL).all<OffenerWunschtitel>();
		return results;
	}

	async offenerEintrag(kind: PlanArt, ziel: PlanZiel): Promise<number | null> {
		if (ziel.titleRaw !== undefined) return null;
		const spalte = ziel.releaseId !== undefined ? "release_id" : "game_id";
		const r = await this.db
			.prepare(`SELECT id FROM plan_entry WHERE kind = ? AND status = 'offen' AND ${spalte} = ?`)
			.bind(kind, ziel.releaseId ?? ziel.gameId)
			.first<{ id: number }>();
		return r?.id ?? null;
	}

	/**
	 * Anlegen. To-Do haengt ans Ende der Liste (POSITION_ANS_ENDE). Ein Status
	 * beim Anlegen ist fuer "nicht vorgesehen" da: Ein abgelehnter
	 * Backlog-Kandidat ist ein verworfener Eintrag, der die View ausblendet
	 * (Migration 0014) - dieselbe Form wie eine verworfene Luecke (5.3).
	 */
	async anlegen(
		kind: PlanArt,
		ziel: PlanZiel,
		origin: PlanHerkunft,
		felder: Pick<PlanFelder, "isFavorite" | "note" | "status"> = {},
		/** Fuer das Protokoll (8.5): 'kopplung', wenn die Bewertung den Eintrag anlegt. */
		anlass: string = origin,
	): Promise<number> {
		const status = felder.status ?? "offen";
		// Ein Batch, eine Transaktion (8.5): erst das Ereignis, dann das INSERT.
		// Scheitert das INSERT (CHECK, Fremdschluessel), nimmt D1 das Ereignis
		// mit zurueck; scheitert das Ereignis, entsteht kein Eintrag. Das
		// Ereignis braucht die neue Id nicht - es haengt an Release, Spiel
		// oder dem rohen Titel.
		const [, eingefuegt] = await this.db.batch([
			this.events.statement({
				source: quelleAusHerkunft(origin),
				kind: "liste_eintrag_angelegt",
				releaseId: ziel.releaseId ?? null,
				gameId: ziel.gameId ?? null,
				label: ziel.titleRaw,
				field: kind,
				neu: status,
				detail: anlass,
			}),
			this.db
				.prepare(
					"INSERT INTO plan_entry (kind, release_id, game_id, title_raw, is_favorite, note, origin, status, resolved_at, position) " +
						"VALUES (?, ?, ?, ?, ?, ?, ?, ?, " +
						(status === "offen" ? "NULL" : "datetime('now')") +
						", " +
						(kind === "todo" && status === "offen" ? POSITION_ANS_ENDE : "NULL") +
						") RETURNING id",
				)
				.bind(
					kind,
					ziel.releaseId ?? null,
					ziel.gameId ?? null,
					ziel.titleRaw ?? null,
					felder.isFavorite ? 1 : 0,
					felder.note ?? null,
					origin,
					status,
				),
		]);
		const r = (eingefuegt.results as Array<{ id: number }> | undefined)?.[0];
		if (!r) throw new Error("Eintrag konnte nicht angelegt werden.");
		return r.id;
	}

	/**
	 * Nur die uebergebenen Felder aendern. Ein Statuswechsel setzt resolved_at:
	 * auf jetzt bei erledigt/verworfen, auf NULL zurueck bei offen - ein
	 * Sinneswandel ist ein Feld-Update, kein Neuanlegen (5.3).
	 *
	 * Position (Stufe 12): Wer auf To-Do kommt oder dort wieder geoeffnet
	 * wird, haengt ans Ende, sofern er keine Position hat; wer To-Do
	 * verlaesst, verliert sie.
	 *
	 * `position` (Nachtrag f1m) setzt die To-Do-Position ausdruecklich statt
	 * ans Ende - fuer "Rueckgaengig" nach einem Umhaengen, das den Eintrag an
	 * seine alte Stelle zuruecksetzt. Nur sinnvoll, wenn der Eintrag danach
	 * auf To-Do steht; das prueft die Route. Eine Position ist keine
	 * Bewertung und wird wie beim Umsortieren nicht protokolliert.
	 */
	async aendern(id: number, felder: PlanFelder, anlass: string | null = null, position?: number): Promise<boolean> {
		const keys = (Object.keys(felder) as Array<keyof PlanFelder>).filter((k) => felder[k] !== undefined);
		if (keys.length === 0 && position === undefined) return (await this.eintrag(id)) !== null;
		const vorher = await this.kurz(id);
		if (!vorher) return false;

		const setzungen = keys.map((k) => `${SPALTEN[k]} = ?`);
		if (felder.status !== undefined) {
			setzungen.push(felder.status === "offen" ? "resolved_at = NULL" : "resolved_at = datetime('now')");
		}
		const werte: unknown[] = keys.map((k) => wert(k, felder));
		if (felder.kind !== undefined && felder.kind !== "todo") {
			setzungen.push("position = NULL");
		} else if (position !== undefined) {
			setzungen.push("position = ?");
			werte.push(position);
		} else if (felder.kind === "todo") {
			setzungen.push(`position = COALESCE(position, ${POSITION_ANS_ENDE})`);
		} else if (felder.status === "offen") {
			// `kind` in der SET-Klausel ist der alte Wert der Zeile - hier bleibt er, weil kind nicht im Koerper ist.
			setzungen.push(`position = CASE WHEN kind = 'todo' THEN COALESCE(position, ${POSITION_ANS_ENDE}) ELSE position END`);
		}
		// Protokoll (8.5): je geaendertem Feld ein Ereignis, unveraenderte keines.
		const ereignisse = keys
			.map((k): [string, string | number | null, string | number | null] => [
				SPALTEN[k],
				k === "isFavorite" ? vorher.is_favorite : (vorher[SPALTEN[k] as "kind" | "status" | "note"] ?? null),
				wert(k, felder) as string | number | null,
			])
			.filter(([, alt, neu]) => String(alt ?? "") !== String(neu ?? ""))
			.map(([field, alt, neu]) =>
				this.events.statement({
					source: "nutzer",
					kind: "liste_eintrag_geaendert",
					releaseId: vorher.release_id,
					gameId: vorher.game_id,
					label: vorher.title_raw ?? undefined,
					field,
					alt: field === "is_favorite" ? alt === 1 : alt,
					neu: field === "is_favorite" ? neu === 1 : neu,
					detail: anlass,
				}),
			);
		const ergebnisse = await this.db.batch([
			...ereignisse,
			this.db.prepare(`UPDATE plan_entry SET ${setzungen.join(", ")} WHERE id = ?`).bind(...werte, id),
		]);
		return (ergebnisse[ergebnisse.length - 1].meta.changes ?? 0) > 0;
	}

	/**
	 * Manuelle Reihenfolge (PUT /api/plans/reorder, Stufe 12): Die genannten
	 * Ids bekommen die Positionen 1..n. Jede Id muss ein offener Eintrag der
	 * Art sein, sonst null - die Oberflaeche schickt immer die ganze Liste,
	 * eine fremde Id ist ein Fehler, kein Sonderfall. Nicht genannte
	 * Eintraege behalten ihre Position.
	 */
	async neuOrdnen(kind: PlanArt, ids: number[]): Promise<number | null> {
		if (ids.length === 0) return 0;
		const platzhalter = ids.map(() => "?").join(", ");
		const { results } = await this.db
			.prepare(`SELECT id FROM plan_entry WHERE kind = ? AND status = 'offen' AND id IN (${platzhalter})`)
			.bind(kind, ...ids)
			.all<{ id: number }>();
		if (results.length !== ids.length) return null;

		const update = this.db.prepare("UPDATE plan_entry SET position = ? WHERE id = ?");
		await this.db.batch(ids.map((id, i) => update.bind(i + 1, id)));
		return ids.length;
	}

	/** Abgelehnte Kandidaten: verworfene Backlog-Eintraege, ein Index-Lookup (idx_plan_offen). */
	async abgelehnteKandidaten(): Promise<number> {
		const r = await this.db
			.prepare("SELECT COUNT(*) AS n FROM plan_entry WHERE kind = 'backlog' AND status = 'verworfen'")
			.first<{ n: number }>();
		return r?.n ?? 0;
	}

	/**
	 * Offene Eintraege der genannten Arten am Ziel (Stufe 15): am Release
	 * und am Spiel - "das Spiel" als Wunsch ist erfuellt, sobald eine Fassung
	 * im Regal steht. `gameId` darf fehlen, dann zaehlt das Spiel des
	 * Releases. Zwei Index-Lookups (idx_plan_release, idx_plan_game).
	 */
	async offeneAmZiel(
		kinds: readonly PlanArt[],
		ziel: { releaseId: number | null; gameId?: number | null },
	): Promise<PlanZeile[]> {
		let gameId = ziel.gameId ?? null;
		if (kinds.length === 0 || (ziel.releaseId === null && gameId === null)) return [];
		if (gameId === null) {
			// Vorab aufloesen statt im OR: Mit einer Unterabfrage im OR-Zweig nimmt SQLite idx_plan_offen
			// und liest alle offenen Eintraege der Arten (gemessen in test/lesekosten.spec.ts).
			const r = await this.db.prepare("SELECT game_id FROM release WHERE id = ?").bind(ziel.releaseId).first<{ game_id: number }>();
			gameId = r?.game_id ?? null;
		}
		const { results } = await this.offeneAmZielAnweisung(kinds, ziel.releaseId, gameId).all<PlanZeile>();
		return results;
	}

	/**
	 * Dasselbe fuer mehrere Ziele in EINEM Batch (Nachtrag f1h: die Discs
	 * einer Huelle). Das Spiel muss bekannt sein - der Scanner kennt es aus
	 * seiner Lage-Abfrage, die Vorab-Aufloesung entfaellt. Ergebnis je Ziel
	 * in derselben Reihenfolge.
	 */
	async offeneAnZielen(
		kinds: readonly PlanArt[],
		ziele: ReadonlyArray<{ releaseId: number | null; gameId: number }>,
	): Promise<PlanZeile[][]> {
		if (kinds.length === 0 || ziele.length === 0) return ziele.map(() => []);
		const ergebnisse = await this.db.batch(ziele.map((z) => this.offeneAmZielAnweisung(kinds, z.releaseId, z.gameId)));
		return ergebnisse.map((e) => e.results as PlanZeile[]);
	}

	/**
	 * Dieselbe Auswahl als EINE Anweisung fuer einen fremden Lese-Batch, wenn
	 * nur das Release bekannt ist (Nachtrag 18t-c: Kauf am vorhandenen Release
	 * vermerken). Das Spiel kommt aus einer skalaren Unterabfrage ueber den
	 * Primaerschluessel - sie steht als Vergleichswert im UNION-Zweig, nicht
	 * im OR, und laesst idx_plan_game stehen (test/lesekosten.spec.ts).
	 */
	offeneAmReleaseAnweisung(kinds: readonly PlanArt[], releaseId: number): D1PreparedStatement {
		const platzhalter = kinds.map(() => "?").join(", ");
		return this.db
			.prepare(
				PLAN_AUSWAHL +
					`WHERE pe.id IN (SELECT id FROM plan_entry WHERE release_id = ? AND status = 'offen' AND kind IN (${platzhalter}) ` +
					`UNION SELECT id FROM plan_entry WHERE game_id = (SELECT game_id FROM release WHERE id = ?) AND status = 'offen' AND kind IN (${platzhalter})) ORDER BY pe.id`,
			)
			.bind(releaseId, ...kinds, releaseId, ...kinds);
	}

	private offeneAmZielAnweisung(kinds: readonly PlanArt[], releaseId: number | null, gameId: number | null): D1PreparedStatement {
		const platzhalter = kinds.map(() => "?").join(", ");
		// Art und Status stehen in den Unterabfragen: Als aeussere Bedingung liessen
		// sie SQLite auf idx_plan_offen ausweichen und alle offenen Eintraege der
		// Arten lesen; so bleiben es zwei Index-Lookups (test/lesekosten.spec.ts).
		const treffer = `SELECT id FROM plan_entry WHERE %s = ? AND status = 'offen' AND kind IN (${platzhalter})`;
		return this.db
			.prepare(
				PLAN_AUSWAHL +
					`WHERE pe.id IN (${treffer.replace("%s", "release_id")} UNION ${treffer.replace("%s", "game_id")}) ORDER BY pe.id`,
			)
			.bind(releaseId, ...kinds, gameId, ...kinds);
	}

	/**
	 * Die Anweisungen, die offene Eintraege erledigen - je Eintrag das
	 * Ereignis und davor nichts, danach das UPDATE (Nachtrag f1h). Fuer einen
	 * Schreiber, der sie in SEINEN Batch legt; `zeilen` sind eben gelesene
	 * offene Eintraege (`offeneAnZielen`). Das UPDATE bleibt an `status = 'offen'`
	 * gebunden, ein inzwischen erledigter Eintrag wird nicht noch einmal erledigt.
	 */
	erledigenAnweisungen(zeilen: readonly PlanKurz[], anlass: string | null): D1PreparedStatement[] {
		const update = this.db.prepare(
			"UPDATE plan_entry SET status = 'erledigt', resolved_at = datetime('now') WHERE id = ? AND status = 'offen'",
		);
		return zeilen
			.filter((z) => z.status === "offen")
			.flatMap((z) => [this.ereignis(z, { source: "nutzer", kind: "liste_eintrag_erledigt", detail: anlass }), update.bind(z.id)]);
	}

	/**
	 * Erfuellt der Besitz am Release, wie er JETZT ist, Kauf und Wunsch
	 * digital (`DIGITAL_ERFUELLT`, Nachtrag f1p)? Fuer die Berechtigung von
	 * Hand, die nach dem Anlegen fragt. Ein Primaerschluessel-Lookup mit den
	 * Index-Lookups der Regel.
	 */
	async digitalErfuellt(releaseId: number): Promise<boolean> {
		const r = await this.db
			.prepare(`SELECT ${DIGITAL_ERFUELLT("r")} AS erfuellt FROM release r WHERE r.id = ?`)
			.bind(releaseId)
			.first<{ erfuellt: number }>();
		return r?.erfuellt === 1;
	}

	/**
	 * Offene Kauf- und Wunscheintraege an diesen Releases set-basiert
	 * erledigen, wo `wo` gilt - eine SQL-Bedingung ueber den Release-Alias `r`
	 * aus `src/db/erfuellt.ts` (Nachtrag f1p, Abschnitt 5). Fuer Schreiber, die
	 * einen Release "erfuellt" machen, ohne die Eintraege vorher zu lesen: die
	 * Kaufliste von Sony (Quelle `sync`) und die Disc-Fassung auf `nein`
	 * (`nutzer`). Zwei Anweisungen fuer DEREN Batch, in dieser Reihenfolge:
	 * das Protokoll (`liste_eintrag_erledigt`) mit DERSELBEN Bedingung wie das
	 * UPDATE, davor (8.5), dann das UPDATE mit `RETURNING id, kind` - die
	 * Zahl und die Eintraege kommen nur von ihm, nie vom Protokoll.
	 *
	 * Nur Eintraege AM Release: Seit 19d haengt jeder Eintrag an einem
	 * Release (am 07.12.2026 in der Produktion keiner nur am Spiel). Die
	 * Releases gehen als EIN JSON-Wert hinein (`json_each`), gleich wie
	 * viele - D1 erlaubt 100 Binds je Statement. Art und Status tragen das
	 * unaere `+`: So bleibt idx_plan_release der Indexterm und nicht
	 * idx_plan_offen (Nachtrag 24d).
	 */
	erfuelltAnweisungen(
		releaseIds: readonly number[],
		wo: string,
		quelle: "nutzer" | "sync",
		anlass: string,
	): D1PreparedStatement[] {
		if (releaseIds.length === 0) return [];
		const json = JSON.stringify([...new Set(releaseIds)]);
		const auswahl = "release_id IN (SELECT value FROM json_each(?)) AND +status = 'offen' AND +kind IN ('kauf', 'wunsch')";
		return [
			this.events.insertSelect(
				"SELECT ?, r.game_id, r.id, g.title || ' (' || r.platform || ')', 'liste_eintrag_erledigt', pe.kind, NULL, NULL, ? " +
					"FROM plan_entry pe JOIN release r ON r.id = pe.release_id JOIN game g ON g.id = r.game_id " +
					`WHERE pe.${auswahl.replace("+status", "+pe.status").replace("+kind", "+pe.kind")} AND ${wo}`,
				quelle,
				anlass,
				json,
			),
			this.db
				.prepare(
					`UPDATE plan_entry SET status = 'erledigt', resolved_at = datetime('now') WHERE ${auswahl} ` +
						`AND EXISTS (SELECT 1 FROM release r WHERE r.id = plan_entry.release_id AND ${wo}) RETURNING id, kind`,
				)
				.bind(json),
		];
	}

	/**
	 * Mehrere Eintraege auf einmal erledigen; gibt die Anzahl der geaenderten
	 * Zeilen zurueck. `anlass` steht im Protokoll (8.5): 'besitz', wenn das
	 * Erfassen einer Disc den Eintrag schliesst, 'kauf', wenn ein erledigter
	 * Kauf den Wunsch mitnimmt.
	 */
	async erledigen(ids: number[], anlass: string | null = null): Promise<number> {
		if (ids.length === 0) return 0;
		const update = this.db.prepare(
			"UPDATE plan_entry SET status = 'erledigt', resolved_at = datetime('now') WHERE id = ? AND status = 'offen'",
		);
		const statements: D1PreparedStatement[] = [];
		const updates: number[] = [];
		for (const id of ids) {
			const z = await this.kurz(id);
			if (z?.status === "offen") {
				statements.push(this.ereignis(z, { source: "nutzer", kind: "liste_eintrag_erledigt", detail: anlass }));
			}
			updates.push(statements.push(update.bind(id)) - 1);
		}
		const ergebnisse = await this.db.batch(statements);
		// Nur die UPDATEs zaehlen, nicht die Protokollzeilen davor.
		return updates.reduce((n, i) => n + (ergebnisse[i].meta.changes ?? 0), 0);
	}

	/** Kandidaten fuer die Kaufliste aus v_kaufkandidaten (Migration 0018): Luecken zuerst, dann Wuensche. */
	async kaufKandidaten(): Promise<KaufKandidatZeile[]> {
		const { results } = await this.db
			.prepare(KAUF_KANDIDATEN)
			.all<KaufKandidatZeile>();
		return results;
	}

	/** Vorgemerkte Titel, die noch erscheinen, aus v_erscheint_bald (Use Case 11). */
	async erscheintBald(): Promise<ErscheintBaldZeile[]> {
		const { results } = await this.db
			.prepare(
				"SELECT game_id, title, cover_url, release_date, release_id, platform, plan_id, kind, is_favorite FROM v_erscheint_bald",
			)
			.all<ErscheintBaldZeile>();
		return results;
	}

	/** Kandidaten fuer den Backlog aus v_backlog_kandidaten (Migration 0014). */
	async backlogKandidaten(): Promise<KandidatZeile[]> {
		const { results } = await this.db
			.prepare(BACKLOG_KANDIDATEN)
			.all<KandidatZeile>();
		return results;
	}

	/**
	 * Ziel eines Eintrags umhaengen - vom Spiel an ein Release oder zurueck,
	 * wenn der Nutzer die Plattform nachpflegt (Nachbesserung Stufe 11).
	 */
	async zielSetzen(id: number, ziel: PlanZiel): Promise<boolean> {
		const vorher = await this.kurz(id);
		if (!vorher) return false;
		const [, ergebnis] = await this.db.batch([
			// Das Ereignis haengt am neuen Ziel - dort wird der Verlauf gesucht.
			this.events.statement({
				source: "nutzer",
				kind: "liste_eintrag_geaendert",
				releaseId: ziel.releaseId ?? null,
				gameId: ziel.gameId ?? null,
				label: ziel.titleRaw ?? vorher.title_raw ?? undefined,
				field: "ziel",
			}),
			this.db
				.prepare("UPDATE plan_entry SET release_id = ?, game_id = ?, title_raw = ? WHERE id = ?")
				.bind(ziel.releaseId ?? null, ziel.gameId ?? null, ziel.titleRaw ?? null, id),
		]);
		return (ergebnis.meta.changes ?? 0) > 0;
	}

	async loeschen(id: number): Promise<boolean> {
		const vorher = await this.kurz(id);
		if (!vorher) return false;
		const [, ergebnis] = await this.db.batch([
			this.ereignis(vorher, { source: "nutzer", kind: "liste_eintrag_geloescht" }),
			this.db.prepare("DELETE FROM plan_entry WHERE id = ?").bind(id),
		]);
		return (ergebnis.meta.changes ?? 0) > 0;
	}
}
