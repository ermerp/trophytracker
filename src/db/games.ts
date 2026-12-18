import { quelleAusMatch, type EreignisQuelle } from "../domain/ereignis";
import type { TrophyEintrag } from "../domain/gruppen";
import type { PlayStatus } from "../domain/play-status";
import { SUCHE_SQL, suchbar, titelSchluessel, type Plattform } from "../domain/titel";
import { eins, einzeln, ersteZeile, geaendert, zeilen, type Baustein } from "./baustein";
import { DIGITAL_ERFUELLT } from "./erfuellt";
import type { PlanRepository } from "./plan";
import { AUSSER_SAMMLUNG_GEJOINT } from "./stats";
import type { EventRepository } from "./events";
import { HINTERGRUND_SPALTEN, type HintergrundZeile } from "./hintergrund";
import { nichtImStoreLoeschen } from "./store";

export type ZuOrdnenderRelease = {
	npCommunicationId: string;
	plattform: Plattform;
};

export type GruppeErgebnis = {
	gameId: number;
	releaseIds: number[];
	/** Listen, die schon zugeordnet waren und deshalb uebersprungen wurden. */
	uebersprungen: string[];
};

/**
 * Sieht der Titel nach einer von Sony gekuerzten Bezeichnung aus?
 *
 * Erste Fassung pruefte nur "zwei bis drei Grossbuchstaben am Anfang" und
 * markierte damit auch "THE FINALS" und "ACE COMBAT INFINITY" - komplett
 * grossgeschriebene Titel, also Schreibweise statt Abkuerzung.
 *
 * Zusaetzliche Bedingung: Der Titel muss Kleinbuchstaben enthalten. Dann
 * sticht das Kuerzel heraus ("AC Brotherhood"), statt Teil einer
 * durchgaengigen Grossschreibung zu sein.
 *
 * Preis: Vollstaendig grossgeschriebene Abkuerzungen wie "GTA IV" fallen
 * heraus. Das ist der bewusste Tausch - drei falsche Treffer gegen einen
 * verpassten, und Rauschen macht einen Filter nutzlos.
 */
function wirktAbgekuerzt(titel: string): boolean {
	return /^[A-Z]{2,3}\s/.test(titel) && /[a-z]/.test(titel);
}

export type UebersichtZeile = {
	game_id: number;
	title: string;
	sort_title: string;
	release_id: number;
	platform: string;
	np_communication_id: string | null;
	title_name: string | null;
	progress_pct: number | null;
	defined_bronze: number | null;
	defined_silver: number | null;
	defined_gold: number | null;
	defined_platinum: number | null;
	earned_platinum: number | null;
	releases_im_spiel: number;
	struktur?: string | null;
	strukturWeichtAb?: boolean;
	ohneListe?: boolean;
	titelWirktAbgekuerzt?: boolean;
	schluesselVeraltet?: boolean;
};

/** SQL zu `spieleNachSchluesseln` - exportiert fuer die Lesekosten-Messung. Hoechstens 100 Schluessel (D1-Bindegrenze). */
export const spieleNachSchluesselnSql = (n: number): string =>
	"SELECT g.id, g.title, g.sort_title, " +
	"(SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen " +
	`FROM game g WHERE g.sort_title IN (${Array.from({ length: n }, () => "?").join(",")}) ORDER BY g.id`;

export const BESITZ_FILTER = ["physisch", "digital", "beide", "keins"] as const;
export const JA_NEIN = ["ja", "nein"] as const;
export const PLATIN_FILTER = ["ja", "nein", "nichtverfuegbar"] as const;
export const DISC_FILTER = ["ja", "nein", "unbekannt"] as const;
export type DiscFassung = (typeof DISC_FILTER)[number];
export const SORTIERUNGEN = ["titel", "zuletzt", "spielzeit", "wertung", "kritik", "release"] as const;

/**
 * Die natuerliche Richtung je Kriterium (Stufe 20e). Beim Titel ist das A-Z,
 * bei "zuletzt gespielt", der Spielzeit, der Spielerwertung (`wertung`,
 * seit 20k), der Kritikerwertung (`kritik`; bis 20k hiess sie `wertung`, beide
 * beste zuerst) und dem Erscheinungsdatum (neuestes zuerst, seit 20e-b) das
 * Gegenteil - "aufsteigend" ist also nicht fuer jedes Kriterium das Erwartete.
 */
export const SORTIER_NATUERLICH: Record<(typeof SORTIERUNGEN)[number], "auf" | "ab"> = {
	titel: "auf",
	zuletzt: "ab",
	spielzeit: "ab",
	wertung: "ab",
	kritik: "ab",
	release: "ab",
};

/**
 * Filter auf GET /api/games (Abschnitt 12).
 *
 * Semantik: Ein Spiel erscheint, wenn mindestens ein Release alle
 * Release-Filter zugleich erfuellt. `platform=PS4&owned=physisch` heisst also
 * "hat eine PS4-Disc", nicht "hat irgendeine Disc und irgendein PS4-Release".
 */
export type SpieleFilter = {
	/**
	 * Mehrere Plattformen sind eine ODER-Auswahl (Stufe 19, Chip-Filter);
	 * die Liste hat hoechstens vier Werte und bleibt damit weit unter der
	 * 100-Bindungen-Grenze von D1.
	 */
	platform?: readonly Plattform[];
	owned?: (typeof BESITZ_FILTER)[number];
	played?: (typeof JA_NEIN)[number];
	platinum?: (typeof PLATIN_FILTER)[number];
	/** Fehlende Zeile zaehlt fuer den Filter als 'nicht_gespielt' (wie in v_backlog_kandidaten). */
	playStatus?: PlayStatus;
	physicalAvailable?: (typeof DISC_FILTER)[number];
	search?: string;
	sort: (typeof SORTIERUNGEN)[number];
	/** Die zweite Richtung (Stufe 20e); 'auf' bzw. 'ab' je Kriterium verschieden. */
	richtung: "auf" | "ab";
	limit: number;
	offset: number;
};

export type SpielZeile = {
	id: number;
	title: string;
	sort_title: string;
	cover_url: string | null;
	/** Trophaeensymbol als Rueckfall, wenn IGDB kein Cover liefert oder die Zuordnung fehlt. */
	icon_url: string | null;
	critic_score: number | null;
	user_score: number | null;
	zuletzt_gespielt: string | null;
	/** Fuer den Sortierwert der Sammlung (Nachtrag f2n) - Spalten derselben `game`-Zeile, kein weiterer Lesezugriff. */
	release_date: string | null;
	release_status: "erschienen" | "angekuendigt" | "unbekannt";
	/** Spielzeit ueber alle Releases in Sekunden; null heisst "unbekannt" (7.7). */
	spielzeit_s: number | null;
};

export type ReleaseZeile = {
	id: number;
	game_id: number;
	platform: string;
	physical_release_status: "ja" | "nein" | "unbekannt";
	progress_pct: number | null;
	defined_platinum: number | null;
	earned_platinum: number | null;
	last_played_at: string | null;
	/** null = keine Zeile. Wird so ausgegeben, nicht als 'nicht_gespielt' verkleidet. */
	play_status: PlayStatus | null;
	exemplare: number;
	/** Discs ohne Code (Nachtrag f2a) - der Scanner haengt einen gescannten Code daran. */
	ohne_code: number;
	/** Kommagetrennte Quellen, z. B. "kauf,plus" - oder null. */
	digital: string | null;
};

export type SpielDetail = {
	spiel: {
		id: number;
		title: string;
		sort_title: string;
		cover_url: string | null;
		igdb_id: number | null;
		igdb_slug: string | null;
		igdb_matched_at: string | null;
		igdb_matched_source: "automatisch" | "manuell" | null;
		igdb_checked_at: string | null;
		igdb_declined_at: string | null;
		igdb_synced_at: string | null;
		release_date: string | null;
		release_status: "erschienen" | "angekuendigt" | "unbekannt";
		store_concept_id: string | null;
		critic_score: number | null;
		critic_score_count: number | null;
		critic_source: string | null;
		critic_updated_at: string | null;
		user_score: number | null;
		user_score_count: number | null;
		created_at: string;
	} & HintergrundZeile;
	releases: Array<{
		id: number;
		platform: string;
		edition: string | null;
		region: string | null;
		physical_release_status: "ja" | "nein" | "unbekannt";
		physical_source: string | null;
		psn_product_id: string | null;
		/** Marktdaten aus eBay (Stufe 20): Preis des guenstigsten geprueften Angebots. */
		markt_geprueft_am: string | null;
		markt_rohangebote: number | null;
		/** Store-Preis (Stufe 21) - eigene Spalten, nie mit dem Gebrauchtpreis verrechnet (Abschnitt 6). */
		store_price_cents: number | null;
		store_base_price_cents: number | null;
		store_is_sale: number | null;
		store_plus: number | null;
		store_produkt_name: string | null;
		/** Hoehere Fassung, deren Preis gilt (20j-d); alle drei null, wenn die eigene gilt. */
		store_hoeher_id: string | null;
		store_hoeher_name: string | null;
		store_eigen_cents: number | null;
		store_eigen_grundspiel: number | null;
		store_befund: string | null;
		store_geprueft_am: string | null;
		/** Vermerk des Nutzers "nicht im Store" (20j-c-b); null: nicht vermerkt. */
		store_nicht_im_store_am: string | null;
		/** Vermerk "Gespielt ohne Besitz" (Nachtrag f1u); null: nicht vermerkt. Die Route blendet ihn hinter Besitz aus. */
		ohne_besitz_am: string | null;
		/** Vermerk "geschnitten" (Nachtrag f2f): 1 gesetzt, 0 kein Vermerk. */
		geschnitten: number;
		preis_cents: number | null;
		preis_anbieter: string | null;
		preis_zustand: string | null;
		preis_url: string | null;
		/** eBays Angebotskennung - was der Verwerfen-Knopf verwirft (Stufe 20h). */
		preis_item_id: string | null;
		/** Wie viele Angebote fuer dieses Release verworfen sind (Stufe 20h). */
		preis_verworfen: number;
		/** Preisalarm (Stufe 20g): die Grenze und was den Kanal zur Lesezeit bestimmt. */
		preis_grenze_cents: number | null;
		absicht_offen: number;
		kauf_verworfen: number;
		hat_gebraucht: number;
		/** Der tiefste aktuelle Gebrauchtpreis aus beiden Reihen - der, an dem die Grenze misst. */
		gebraucht_tiefst_cents: number | null;
		np_communication_id: string | null;
		title_name: string | null;
		/** Sonys Plattformen der Liste, kommagetrennt ("PS3,PSVITA,PS4") - fuer das Umstellen (f1z). */
		trophy_platform: string | null;
		icon_url: string | null;
		progress_pct: number | null;
		defined_bronze: number | null;
		defined_silver: number | null;
		defined_gold: number | null;
		defined_platinum: number | null;
		earned_bronze: number | null;
		earned_silver: number | null;
		earned_gold: number | null;
		earned_platinum: number | null;
		last_played_at: string | null;
	}>;
};

/**
 * Spiele und Releases.
 *
 * Der Kern ist gruppeAnlegen: Aus einer bestaetigten Gruppe entsteht ein
 * `game` mit je einem `release` pro Trophaeenliste - so beschreibt es
 * Abschnitt 3 am Beispiel GTA V.
 */
/** Die Felder, die `releaseAendern` setzt und zurueckgibt. */
export type ReleaseFelder = {
	physical_release_status: DiscFassung;
	physical_source: string | null;
	psn_product_id: string | null;
	preis_grenze_cents: number | null;
	/** Vermerk "geschnitten" (Nachtrag f2f): 1 vom Nutzer gesetzt, 0 kein Vermerk - nie "ungeschnitten". */
	geschnitten: number;
};

/** D1 erlaubt 100 gebundene Werte je Statement; ein Bundle hat hoechstens 50 Spiele (`BUNDLE_HOECHSTENS`). */
export const SPIELE_NACH_IGDB_HOECHSTENS = 90;

/**
 * Discs ohne Code an einem Release (Nachtrag f2a): Der Scanner bietet ein
 * Release, dessen Discs alle keinen Code tragen, zum Zuordnen an - die Disc
 * bekommt dann den gescannten Code. Eine Unterabfrage ueber
 * idx_physical_copy_release, neben `exemplare`.
 */
export const OHNE_CODE = "(SELECT COUNT(*) - COUNT(p.ean) FROM physical_copy p WHERE p.release_id = r.id) AS ohne_code";

/**
 * Spiele der Sammlung mit ihren Releases und der Zahl der Exemplare je
 * Release, nach IGDB-Id - fuer den Inhalt eines Bundles im Scanner
 * (Nachtrag f1i). Je Id ein Lookup ueber `idx_game_igdb`, je Spiel die
 * Releases ueber `idx_release_game`, je Release die Exemplare ueber
 * `idx_physical_copy_release`. LEFT JOIN: Ein Spiel ohne Release (aus einem
 * Wunsch, Abschnitt 3) steht mit `release_id` NULL da und bekommt seine
 * Disc an einem neuen Release. Exportiert fuer `test/lesekosten.spec.ts`.
 */
export const spieleNachIgdbSql = (n: number) =>
	"SELECT g.id AS game_id, g.title, g.cover_url, g.igdb_id, r.id AS release_id, r.platform, " +
	"(SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare, " +
	`${OHNE_CODE} ` +
	"FROM game g LEFT JOIN release r ON r.game_id = g.id " +
	`WHERE g.igdb_id IN (${Array.from({ length: n }, () => "?").join(",")}) ` +
	"ORDER BY g.sort_title, g.id, r.id";

/**
 * Dieselbe Form nach Titelschluessel (Nachtrag f1j): Spiele der Sammlung,
 * deren `sort_title` dem Schluessel eines Bundle-Eintrags gleicht, den sie
 * ueber die IGDB-Id nicht kennt - "gleichnamig in der Sammlung", damit
 * Ankreuzen kein zweites Spiel anlegt. Je Schluessel ein Lookup ueber
 * `idx_game_sort_title`. Exportiert fuer `test/lesekosten.spec.ts`.
 */
export const spieleNachTitelSql = (n: number) =>
	"SELECT g.id AS game_id, g.title, g.cover_url, g.igdb_id, g.sort_title, r.id AS release_id, r.platform, " +
	"(SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare, " +
	`${OHNE_CODE} ` +
	"FROM game g LEFT JOIN release r ON r.game_id = g.id " +
	`WHERE g.sort_title IN (${Array.from({ length: n }, () => "?").join(",")}) ` +
	"ORDER BY g.sort_title, g.id, r.id";

export type SpielNachIgdbZeile = {
	game_id: number;
	title: string;
	cover_url: string | null;
	igdb_id: number;
	release_id: number | null;
	platform: Plattform | null;
	exemplare: number;
	/** Discs ohne Code (Nachtrag f2a). */
	ohne_code: number;
};

/** Ein Release zu einem Titelschluessel; `hatKauf`/`kaufNicht` nur mit `mitKauf` (18k-b, f1o). */
export type KandidatRelease = { id: number; platform: string; hatKauf?: boolean; kaufNicht?: string | null };

/**
 * Waise (Stufe 12, seit f1p ohne IGDB- und eBay-Fassung als Haltegrund): ein
 * Release ohne Trophaeenliste, Exemplar, Berechtigung, Bewertung und
 * Listeneintrag, dessen Disc-Fassung nicht der Nutzer gepflegt hat. Geteilt
 * von `waiseAufraeumen` und dem Rueckgaengig des Plattform-Umzugs (f1z), damit
 * beide dasselbe "traegt nichts mehr" meinen. Bezieht sich auf `release.id`.
 */
const WAISE =
	"physical_source IS NOT 'manuell' " +
	// Der Vermerk "geschnitten" (Nachtrag f2f) ist ein Urteil des Nutzers ueber
	// die Fassung wie ein manueller Physisch-Status - ein Release, das ihn
	// traegt, geht nicht still mit einem geloeschten Wunsch verloren.
	"AND geschnitten = 0 " +
	"AND NOT EXISTS (SELECT 1 FROM trophy_progress WHERE release_id = release.id) " +
	"AND NOT EXISTS (SELECT 1 FROM physical_copy WHERE release_id = release.id) " +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement WHERE release_id = release.id) " +
	"AND NOT EXISTS (SELECT 1 FROM play_status WHERE release_id = release.id) " +
	"AND NOT EXISTS (SELECT 1 FROM plan_entry WHERE release_id = release.id)";

/**
 * Was beim Plattform-Umzug (Nachtrag f1z, 7.2) vom alten auf das Ziel-Release
 * gezogen ist - genau diese Zeilen nimmt das Rueckgaengig zurueck, und nur sie:
 * Ein vorhandenes Ziel-Release kann eigene Berechtigungen oder erledigte
 * Eintraege tragen, die nie am alten hingen.
 */
export type Umgezogen = {
	/** `trophy_progress.np_communication_id` */
	trophaeen: string[];
	/** Die Zeile in `play_status` (Primaerschluessel release_id). */
	bewertung: boolean;
	/** `plan_entry.id` der To-Do- und Backlog-Eintraege, offen wie erledigt. */
	eintraege: number[];
	/** Die Zeile in `review_queue` (Pruefliste). */
	durchsicht: boolean;
	/** Die Zeile in `ohne_besitz_vermerk`. */
	vermerk: boolean;
	/** `digital_entitlement.id` */
	berechtigungen: number[];
};

export type UmzugAblehnung =
	| { fehler: "nicht_gefunden" }
	| { fehler: "gleiche_plattform" }
	| { fehler: "ohne_liste" }
	| { fehler: "nicht_genannt"; genannt: string[] }
	| { fehler: "disc" }
	| { fehler: "ziel_belegt"; grund: "liste" | "bewertung" | "durchsicht" | "vermerk" | "eintrag" }
	| { fehler: "berechtigung_doppelt"; quelle: string };

export type UmzugErgebnis = {
	altId: number;
	zielId: number;
	zielAngelegt: boolean;
	von: Plattform;
	nach: Plattform;
	umgezogen: Umgezogen;
};

export type RueckgaengigAblehnung =
	| { fehler: "nicht_gefunden" }
	| { fehler: "nichts_zurueck" }
	| { fehler: "alt_belegt"; grund: "bewertung" | "durchsicht" | "vermerk" | "eintrag" | "berechtigung" };

/** Kommagetrennte Liste aus SQL (`GROUP_CONCAT`) als Feld; null wird leer. */
const liste = (wert: string | null): string[] => (wert === null || wert === "" ? [] : wert.split(","));

/**
 * Die Lage vor dem Umzug (Nachtrag f1z) - EINE Abfrage: das alte Release,
 * das Ziel-Release gleicher Edition und Region im selben Spiel (LEFT JOIN;
 * UNIQUE(game_id, platform, edition, region) greift bei NULL nicht, deshalb
 * `IS` und `ORDER BY`/`LIMIT` im Aufrufer nicht noetig: Es gibt hoechstens
 * eines, weil `releaseAnlegen` und `releaseFuerPlattform` die Belegung pruefen)
 * und was an beiden haengt. Jede Unterabfrage laeuft ueber einen Index auf
 * release_id (Migration 0008, review_queue/play_status/ohne_besitz_vermerk:
 * Primaerschluessel). Am Plan-Eintrag tragen `kind` und `status` das unaere
 * `+`, damit D1 idx_plan_release nimmt statt idx_plan_offen (f1m, 24d).
 * Exportiert fuer test/lesekosten.spec.ts.
 */
export const UMZUG_LAGE =
	"SELECT a.id, a.game_id, a.platform, " +
	"(SELECT GROUP_CONCAT(t.platform, ';') FROM trophy_progress t WHERE t.release_id = a.id) AS listen, " +
	"EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = a.id) AS disc, " +
	// Nur die umziehenden Berechtigungen (herkunft 'nutzer'); am Ziel zaehlen alle - UNIQUE(release_id, source).
	"(SELECT GROUP_CONCAT(d.source) FROM digital_entitlement d WHERE d.release_id = a.id AND d.herkunft = 'nutzer') AS quellen, " +
	"z.id AS ziel_id, " +
	"EXISTS (SELECT 1 FROM trophy_progress t WHERE t.release_id = z.id) AS ziel_liste, " +
	"EXISTS (SELECT 1 FROM play_status s WHERE s.release_id = z.id) AS ziel_bewertung, " +
	"EXISTS (SELECT 1 FROM review_queue q WHERE q.release_id = z.id) AS ziel_durchsicht, " +
	"EXISTS (SELECT 1 FROM ohne_besitz_vermerk o WHERE o.release_id = z.id) AS ziel_vermerk, " +
	"EXISTS (SELECT 1 FROM plan_entry pe WHERE pe.release_id = z.id AND +pe.kind IN ('todo','backlog') AND +pe.status = 'offen') AS ziel_eintrag, " +
	"(SELECT GROUP_CONCAT(d.source) FROM digital_entitlement d WHERE d.release_id = z.id) AS ziel_quellen " +
	"FROM release a LEFT JOIN release z ON z.game_id = a.game_id AND z.platform = ? " +
	"AND z.edition IS a.edition AND z.region IS a.region AND z.id <> a.id " +
	"WHERE a.id = ?";

type UmzugLage = {
	id: number;
	game_id: number;
	platform: Plattform;
	listen: string | null;
	disc: number;
	quellen: string | null;
	ziel_id: number | null;
	ziel_liste: number | null;
	ziel_bewertung: number | null;
	ziel_durchsicht: number | null;
	ziel_vermerk: number | null;
	ziel_eintrag: number | null;
	ziel_quellen: string | null;
};

/**
 * Die Lage vor dem Rueckgaengig (f1z): beide Releases und was am alten
 * inzwischen haengt - darf das Zurueckziehen nicht auf eine Zeile treffen,
 * die es verdraengen muesste. Exportiert fuer test/lesekosten.spec.ts.
 */
export const RUECKGAENGIG_LAGE =
	"SELECT a.platform AS alt_platform, z.platform AS ziel_platform, " +
	"EXISTS (SELECT 1 FROM play_status s WHERE s.release_id = a.id) AS alt_bewertung, " +
	"EXISTS (SELECT 1 FROM review_queue q WHERE q.release_id = a.id) AS alt_durchsicht, " +
	"EXISTS (SELECT 1 FROM ohne_besitz_vermerk o WHERE o.release_id = a.id) AS alt_vermerk, " +
	"EXISTS (SELECT 1 FROM plan_entry pe WHERE pe.release_id = a.id AND +pe.kind IN ('todo','backlog') AND +pe.status = 'offen') AS alt_eintrag, " +
	"(SELECT GROUP_CONCAT(d.source) FROM digital_entitlement d WHERE d.release_id = a.id) AS alt_quellen, " +
	"(SELECT json_group_array(json_object('id', d.id, 'quelle', d.source)) FROM digital_entitlement d WHERE d.release_id = z.id) AS ziel_berechtigungen " +
	"FROM release a JOIN release z ON z.id = ? AND z.game_id = a.game_id WHERE a.id = ?";

export class GamesRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
		private readonly plan: PlanRepository,
	) {}

	/** Alle noch nicht zugeordneten Trophaeenlisten, als Rohdaten fuer die Gruppierung. */
	async unzugeordnet(): Promise<TrophyEintrag[]> {
		return einzeln(this.db, this.unzugeordnetBaustein());
	}

	/** Dasselbe als Baustein - der Normalisierungsschritt liest es mit der Rohantwort (Stufe 18p). */
	unzugeordnetBaustein(): Baustein<TrophyEintrag[]> {
		return eins(
			this.db.prepare(
				"SELECT np_communication_id, title_name, platform, progress_pct, " +
					"defined_bronze, defined_silver, defined_gold, defined_platinum, " +
					"earned_platinum, icon_url " +
					"FROM trophy_progress WHERE release_id IS NULL",
			),
			(e) => zeilen<TrophyEintrag>(e),
		);
	}

	async anzahlUnzugeordnet(): Promise<number> {
		const z = await this.db
			.prepare("SELECT COUNT(*) AS n FROM trophy_progress WHERE release_id IS NULL")
			.first<{ n: number }>();
		return z?.n ?? 0;
	}

	/**
	 * Legt ein Spiel mit seinen Releases an und verknuepft die Trophaeenlisten.
	 *
	 * Alles in einem Batch: Eine halb angelegte Gruppe waere beim naechsten
	 * Aufruf nicht als solche erkennbar.
	 *
	 * Die Verknuepfung setzt release_id nur, wenn es NULL ist. Die Regel aus
	 * CLAUDE.md gilt auch hier: Eine einmal getroffene Zuordnung ueberschreibt
	 * kein Prozess - auch dieser nicht.
	 */
	async gruppeAnlegen(
		titel: string,
		releases: ZuOrdnenderRelease[],
	): Promise<GruppeErgebnis> {
		if (releases.length === 0) throw new Error("Eine Gruppe braucht mindestens ein Release.");

		const spiel = await this.db
			.prepare(
				"INSERT INTO game (title, sort_title) VALUES (?, ?) RETURNING id",
			)
			.bind(titel, titelSchluessel(titel))
			.first<{ id: number }>();
		if (!spiel) throw new Error("Spiel konnte nicht angelegt werden.");
		await this.events.schreiben({ source: "nutzer", kind: "spiel_angelegt", gameId: spiel.id, detail: "aus der Zuordnung" });

		const releaseIds: number[] = [];
		const uebersprungen: string[] = [];

		for (const r of releases) {
			const angelegt = await this.db
				.prepare("INSERT INTO release (game_id, platform) VALUES (?, ?) RETURNING id")
				.bind(spiel.id, r.plattform)
				.first<{ id: number }>();
			if (!angelegt) throw new Error("Release konnte nicht angelegt werden.");
			releaseIds.push(angelegt.id);

			const [, ergebnis] = await this.db.batch([
				...this.zuordnungsStatements(r.npCommunicationId, angelegt.id, "manuell"),
			]);

			if ((ergebnis.meta.changes ?? 0) === 0) uebersprungen.push(r.npCommunicationId);
		}

		return { gameId: spiel.id, releaseIds, uebersprungen };
	}

	/** Eine einzelne Liste einem bestehenden Release zuordnen. */
	async listeZuordnen(
		npCommunicationId: string,
		releaseId: number,
		quelle: "automatisch" | "manuell",
	): Promise<boolean> {
		const [, ergebnis] = await this.db.batch(this.zuordnungsStatements(npCommunicationId, releaseId, quelle));
		return (ergebnis.meta.changes ?? 0) > 0;
	}

	/**
	 * Zuordnung samt Protokoll (8.5): Das Ereignis entsteht nur, wenn die
	 * Liste noch frei ist - dieselbe Bedingung wie das UPDATE, davor im Batch.
	 * Eine automatische Zuordnung kommt vom Sync (7.2). Oeffentlich seit
	 * Stufe 18t-b: Das Uebernehmen eines Kaufs haengt eine wartende Liste in
	 * seinem Batch an.
	 */
	zuordnungsStatements(npCommunicationId: string, releaseId: number, quelle: "automatisch" | "manuell"): D1PreparedStatement[] {
		return [
			this.events.insertSelect(
				"SELECT ?, r.game_id, r.id, g.title || ' (' || r.platform || ')', 'zugeordnet', 'matched_source', NULL, ?, t.title_name " +
					"FROM trophy_progress t, release r JOIN game g ON g.id = r.game_id " +
					"WHERE t.np_communication_id = ? AND t.release_id IS NULL AND r.id = ?",
				quelleAusMatch(quelle, "sync"),
				quelle,
				npCommunicationId,
				releaseId,
			),
			this.db
				.prepare(
					"UPDATE trophy_progress SET release_id = ?, matched_at = datetime('now'), " +
						"matched_source = ? WHERE np_communication_id = ? AND release_id IS NULL",
				)
				.bind(releaseId, quelle, npCommunicationId),
		];
	}

	/**
	 * Die hoechste Release-Id (Stufe 18o): Ist sie groesser als beim letzten
	 * Spielzeit-Volllauf, kam etwas dazu. Eine Zeile ueber den Primaerschluessel.
	 */
	neuestesReleaseBaustein(): Baustein<number> {
		return eins(
			this.db.prepare("SELECT MAX(id) AS id FROM release"),
			(e) => ersteZeile<{ id: number | null }>(e)?.id ?? 0,
		);
	}

	/**
	 * Dasselbe fuer viele Schluessel auf einmal (Stufe 18k): `IN`-Listen in
	 * EINEM Batch statt einer Abfrage je Titel. Der Spielzeit-Schritt fragte
	 * bis dahin 200-mal je Seite einzeln, und jeder D1-Aufruf kostet CPU
	 * (10.1, rund 0,7 ms gegen ein Zwanzigstel je Anweisung im Batch).
	 *
	 * In Stuecken zu 100, weil D1 hoechstens 100 gebundene Werte je
	 * Statement erlaubt. Jeder Schluessel bleibt ein Lookup ueber
	 * `idx_game_sort_title`, die Releases kommen ueber `idx_release_game`.
	 * Schluessel ohne Treffer fehlen in der Antwort.
	 *
	 * `mitKauf` (Stufe 18k-b): ob am Release schon ein Kauf liegt - fuer die
	 * Kaufliste, in derselben Anweisung statt einer Abfrage je Eintrag. Ein
	 * Lookup ueber UNIQUE(release_id, source) je Release.
	 *
	 * Seit Nachtrag f1o liefert derselbe Lookup auch `kaufNicht`: die
	 * Plattform, fuer die der Nutzer einen Cross-Gen-Vermerk an diesem Kauf
	 * abgelehnt hat (`auch_plattform_nein`). Eine Unterabfrage statt EXISTS -
	 * NULL heisst "kein Kauf", '' "Kauf ohne Ablehnung" - ueber denselben
	 * Lookup wie bisher. Gemessen 07.12.2026 je Seite mit 50 Eintraegen:
	 * gelesen unveraendert; ein zweiter Lookup ueber einen Teilindex kostete
	 * +75 (test/lesekosten.spec.ts).
	 */
	async releasesNachSchluesseln(
		schluessel: readonly string[],
		optionen: { mitKauf?: boolean } = {},
	): Promise<Map<string, Array<KandidatRelease>>> {
		const einmal = [...new Set(schluessel)];
		const raus = new Map<string, Array<KandidatRelease>>();
		if (einmal.length === 0) return raus;
		const stuecke: string[][] = [];
		for (let i = 0; i < einmal.length; i += 100) stuecke.push(einmal.slice(i, i + 100));
		const kauf = optionen.mitKauf
			? ", (SELECT COALESCE(d.auch_plattform_nein, '') FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = 'kauf') AS kauf_nicht"
			: "";
		const ergebnisse = await this.db.batch<{ schluessel: string; id: number; platform: string; kauf_nicht?: string | null }>(
			stuecke.map((s) =>
				this.db
					.prepare(
						`SELECT g.sort_title AS schluessel, r.id, r.platform${kauf} FROM game g JOIN release r ON r.game_id = g.id ` +
							`WHERE g.sort_title IN (${s.map(() => "?").join(", ")})`,
					)
					.bind(...s),
			),
		);
		for (const e of ergebnisse) {
			for (const z of e.results ?? []) {
				const liste = raus.get(z.schluessel) ?? [];
				liste.push(
					optionen.mitKauf
						? {
								id: z.id,
								platform: z.platform,
								hatKauf: z.kauf_nicht !== null && z.kauf_nicht !== undefined,
								kaufNicht: z.kauf_nicht ? z.kauf_nicht : null,
							}
						: { id: z.id, platform: z.platform },
				);
				raus.set(z.schluessel, liste);
			}
		}
		return raus;
	}

	/**
	 * Rechnet sort_title fuer alle Spiele neu aus dem Titel aus.
	 *
	 * sort_title ist abgeleitete Information. Aendert sich die Regel in
	 * titelSchluessel - und das ist bereits zweimal passiert -, veralten die
	 * gespeicherten Werte still. Folge: Die automatische Zuordnung sucht ueber
	 * sort_title und findet dann zu viele oder zu wenige Kandidaten.
	 *
	 * Nach jeder Aenderung an der Normalisierung aufrufen.
	 */
	async sortierschluesselNeuBerechnen(): Promise<{ geprueft: number; geaendert: number }> {
		const { results } = await this.db
			.prepare("SELECT id, title, sort_title FROM game")
			.all<{ id: number; title: string; sort_title: string }>();

		const zuAendern = results
			.map((g) => ({ id: g.id, neu: titelSchluessel(g.title), alt: g.sort_title }))
			.filter((g) => g.neu !== g.alt);

		if (zuAendern.length > 0) {
			const anweisung = this.db.prepare("UPDATE game SET sort_title = ? WHERE id = ?");
			await this.db.batch(zuAendern.map((g) => anweisung.bind(g.neu, g.id)));
		}

		return { geprueft: results.length, geaendert: zuAendern.length };
	}

	/**
	 * Titel aendern. sort_title wird neu abgeleitet.
	 *
	 * Ein Spiel ohne IGDB-Verknuepfung, das der Nutzer nicht abgelehnt hat,
	 * verliert seinen Suchstempel: Der neue Titel ist meist genau die
	 * Korrektur, mit der IGDB den Eintrag findet (Abschnitt 7.6).
	 */
	async umbenennen(id: number, titel: string): Promise<boolean> {
		const vorher = await this.db.prepare("SELECT title FROM game WHERE id = ?").bind(id).first<{ title: string }>();
		if (!vorher) return false;
		const statements: D1PreparedStatement[] = [];
		if (vorher.title !== titel) {
			statements.push(this.events.statement({ source: "nutzer", kind: "spiel_umbenannt", gameId: id, alt: vorher.title, neu: titel }));
		}
		statements.push(
			this.db
				.prepare(
					"UPDATE game SET title = ?, sort_title = ?, " +
						"igdb_checked_at = CASE WHEN igdb_id IS NULL AND igdb_declined_at IS NULL THEN NULL ELSE igdb_checked_at END " +
						"WHERE id = ?",
				)
				.bind(titel, titelSchluessel(titel), id),
		);
		const ergebnisse = await this.db.batch(statements);
		return (ergebnisse[ergebnisse.length - 1].meta.changes ?? 0) > 0;
	}

	/**
	 * Loest ein Release aus seinem Spiel heraus in ein neues Spiel.
	 *
	 * Die einzige Stelle, die eine bestehende Zuordnung anfasst - und sie tut
	 * es auf ausdrueckliche Anweisung des Nutzers. Die Regel "kein
	 * automatischer Prozess ueberschreibt eine Zuordnung" bleibt unberuehrt.
	 *
	 * trophy_progress.release_id aendert sich NICHT: Die Troph
aeenliste haengt
	 * am Release, und das Release wandert mitsamt Liste.
	 */
	async releaseAbtrennen(
		releaseId: number,
		neuerTitel: string,
	): Promise<{ gameId: number; altesSpielGeloescht: boolean } | null> {
		const release = await this.db
			.prepare("SELECT id, game_id FROM release WHERE id = ?")
			.bind(releaseId)
			.first<{ id: number; game_id: number }>();
		if (!release) return null;

		const altesSpiel = release.game_id;

		const neu = await this.db
			.prepare("INSERT INTO game (title, sort_title) VALUES (?, ?) RETURNING id")
			.bind(neuerTitel, titelSchluessel(neuerTitel))
			.first<{ id: number }>();
		if (!neu) throw new Error("Neues Spiel konnte nicht angelegt werden.");

		await this.db.batch([
			// Vor dem Umhaengen: Das Ereignis am alten Spiel traegt noch dessen Label.
			this.events.statement({ source: "nutzer", kind: "release_abgetrennt", releaseId, detail: `nach „${neuerTitel}“` }),
			this.db.prepare("UPDATE release SET game_id = ? WHERE id = ?").bind(neu.id, releaseId),
			this.events.statement({ source: "nutzer", kind: "spiel_angelegt", gameId: neu.id, releaseId, detail: "durch Abtrennen" }),
		]);

		const leer = await this.leeresSpielLoeschen(altesSpiel);
		return { gameId: neu.id, altesSpielGeloescht: leer };
	}

	/**
	 * Ein Spiel ohne Releases hat keinen Zweck mehr - ausser es traegt eine
	 * Absicht (Stufe 10): Ein Wunsch aus der IGDB-Suche haengt am Spiel und
	 * hat nie ein Release gehabt. Wer probeweise eines anlegt und wieder
	 * entfernt, darf den Wunsch nicht per CASCADE verlieren. Seit Stufe 12
	 * zaehlt jeder Eintrag, nicht nur ein offener: Ein erledigter oder
	 * verworfener ist Historie und haelt das Spiel (Entscheidung des Nutzers
	 * vom 15.09.2026, Abschnitt 5). Gibt zurueck, ob geloescht wurde.
	 */
	private async leeresSpielLoeschen(gameId: number): Promise<boolean> {
		const [, ergebnis] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'nutzer', g.id, NULL, g.title, 'spiel_geloescht', NULL, NULL, NULL, 'ohne Releases' FROM game g WHERE g.id = ? " +
					"AND NOT EXISTS (SELECT 1 FROM release WHERE game_id = g.id) " +
					"AND NOT EXISTS (SELECT 1 FROM plan_entry WHERE game_id = g.id)",
				gameId,
			),
			this.db
				.prepare(
					"DELETE FROM game WHERE id = ? " +
						"AND NOT EXISTS (SELECT 1 FROM release WHERE game_id = game.id) " +
						"AND NOT EXISTS (SELECT 1 FROM plan_entry WHERE game_id = game.id)",
				)
				.bind(gameId),
		]);
		return (ergebnis.meta.changes ?? 0) > 0;
	}

	/**
	 * Waisen nach dem Loeschen eines Eintrags (Stufe 12, Abschnitt 5): Ein
	 * Release, das nur fuer einen Wunsch entstanden ist - ohne Trophaeenliste,
	 * Exemplar, Berechtigung, Bewertung und anderen Eintrag - geht mit, danach
	 * das leere Spiel. Ein Index-Lookup je Bedingung, alles auf
	 * Fremdschluesseln (Migration 0008). Ein Release aus PSN, mit Besitz oder
	 * mit einem vom Nutzer gepflegten Physisch-Status (Stufe 14,
	 * `physical_source = 'manuell'`) bleibt immer stehen; ein von Hand
	 * angelegtes ohne all das ist nur ein Titel und geht mit - seit f1p auch,
	 * wenn IGDB oder eBay die Disc-Fassung auf `ja` gesetzt hat (Entscheidung
	 * des Nutzers vom 07.12.2026).
	 */
	async waiseAufraeumen(
		gameId: number | null,
		releaseId: number | null,
	): Promise<{ releaseGeloescht: boolean; spielGeloescht: boolean }> {
		let releaseGeloescht = false;
		if (releaseId !== null) {
			// Nur ein vom NUTZER gepflegter Physisch-Status haelt (Nachtrag f1p):
			// `manuell` - von Hand gesetzt oder durch ein erfasstes Exemplar (3).
			// Ein `ja` aus IGDB oder eBay ist eine Auskunft, kein Grund zu bleiben.
			const waise = WAISE;
			const [, ergebnis] = await this.db.batch([
				this.events.insertSelect(
					"SELECT 'nutzer', release.game_id, release.id, g.title || ' (' || release.platform || ')', 'release_geloescht', NULL, NULL, NULL, 'Waise' " +
						`FROM release JOIN game g ON g.id = release.game_id WHERE release.id = ? AND ${waise}`,
					releaseId,
				),
				this.db.prepare(`DELETE FROM release WHERE id = ? AND ${waise}`).bind(releaseId),
			]);
			releaseGeloescht = (ergebnis.meta.changes ?? 0) > 0;
		}
		const spielGeloescht = gameId !== null && (await this.leeresSpielLoeschen(gameId));
		return { releaseGeloescht, spielGeloescht };
	}

	/**
	 * Alle Zuordnungen als Tabelle, eine Zeile je Release.
	 *
	 * Serverseitig gefiltert und geblaettert - 431 Zeilen auf einmal wuerden
	 * das 10-ms-Budget belasten, und die Auffaelligkeits-Erkennung braucht
	 * ohnehin einen Blick ueber alle Releases eines Spiels.
	 */
	async uebersicht(optionen: {
		filter: "alle" | "mehrfach" | "auffaellig";
		suche: string;
		limit: number;
		offset: number;
	}): Promise<{ zeilen: UebersichtZeile[]; gesamt: number }> {
		const { results } = await this.db
			.prepare(
				`SELECT g.id AS game_id, g.title, g.sort_title, r.id AS release_id, r.platform,
				        t.np_communication_id, t.title_name, t.progress_pct,
				        t.defined_bronze, t.defined_silver, t.defined_gold, t.defined_platinum,
				        t.earned_platinum,
				        (SELECT COUNT(*) FROM release r2 WHERE r2.game_id = g.id) AS releases_im_spiel
				 FROM game g
				 JOIN release r ON r.game_id = g.id
				 LEFT JOIN trophy_progress t ON t.release_id = r.id
				 ORDER BY g.sort_title, r.platform`,
			)
			.all<UebersichtZeile & { releases_im_spiel: number }>();

		// Struktur je Spiel sammeln, um Abweichungen zu erkennen.
		const strukturenJeSpiel = new Map<number, Set<string>>();
		for (const z of results) {
			const s = `${z.defined_bronze}/${z.defined_silver}/${z.defined_gold}/${z.defined_platinum}`;
			const vorhanden = strukturenJeSpiel.get(z.game_id);
			if (vorhanden) vorhanden.add(s);
			else strukturenJeSpiel.set(z.game_id, new Set([s]));
		}

		const angereichert = results.map((z) => ({
			...z,
			struktur:
				z.np_communication_id === null
					? null
					: `${z.defined_bronze}/${z.defined_silver}/${z.defined_gold}/${z.defined_platinum}`,
			strukturWeichtAb: (strukturenJeSpiel.get(z.game_id)?.size ?? 1) > 1,
			ohneListe: z.np_communication_id === null,
			titelWirktAbgekuerzt: wirktAbgekuerzt(z.title),
			schluesselVeraltet: titelSchluessel(z.title) !== z.sort_title,
		}));

		const suche = suchbar(optionen.suche.trim());
		const gefiltert = angereichert.filter((z) => {
			if (suche && !suchbar(z.title).includes(suche)) return false;
			if (optionen.filter === "mehrfach") return z.releases_im_spiel > 1;
			if (optionen.filter === "auffaellig") {
				return (
					z.strukturWeichtAb || z.ohneListe || z.titelWirktAbgekuerzt || z.schluesselVeraltet
				);
			}
			return true;
		});

		return {
			zeilen: gefiltert.slice(optionen.offset, optionen.offset + optionen.limit),
			gesamt: gefiltert.length,
		};
	}

	/**
	 * Was nicht zur Sammlung gehoert (Abschnitt 3): ein Release ohne
	 * Trophaeenliste und Disc, das nur einen Wunsch traegt (Stufe 10) oder nur
	 * ueber PS Plus da ist und keine Spielzeit hat (Nachtrag f1n). Es erscheint,
	 * sobald Besitz, Fortschritt oder Spielzeit dazukommt. Index-Lookups je
	 * Release - auch der auf plan_entry, ueber den Release-Index (Nachtrag 24d).
	 * Die Bedingung steht in stats.ts, damit Dashboard und Sammlung dieselbe zaehlen.
	 */
	private static readonly AUSSER_SAMMLUNG = AUSSER_SAMMLUNG_GEJOINT;

	/**
	 * Gefilterte Spieleliste fuer die Sammlungsansicht.
	 *
	 * Die Bedingungen kommen aus festen Textbausteinen, Nutzerwerte gehen
	 * ausschliesslich als Bindings hinein. Zwei Abfragen: erst die Seite der
	 * Spiele, dann die Releases dieser Spiele. Kein Rechnen im Worker.
	 * Releases ausserhalb der Sammlung (AUSSER_SAMMLUNG) bleiben in beiden aussen vor.
	 */
	async spieleListe(filter: SpieleFilter): Promise<{
		zeilen: SpielZeile[];
		releases: ReleaseZeile[];
		gesamt: number;
	}> {
		const bedingungen: string[] = [`NOT ${GamesRepository.AUSSER_SAMMLUNG}`];
		const werte: unknown[] = [];

		if (filter.platform && filter.platform.length > 0) {
			bedingungen.push(`r.platform IN (${filter.platform.map(() => "?").join(",")})`);
			werte.push(...filter.platform);
		}
		const physisch = "EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = r.id)";
		const digital = "EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id)";
		switch (filter.owned) {
			case "physisch": bedingungen.push(physisch); break;
			case "digital": bedingungen.push(digital); break;
			case "beide": bedingungen.push(physisch, digital); break;
			case "keins": bedingungen.push(`NOT ${physisch}`, `NOT ${digital}`); break;
		}
		if (filter.played === "ja") bedingungen.push("COALESCE(t.progress_pct, 0) > 0");
		if (filter.played === "nein") bedingungen.push("COALESCE(t.progress_pct, 0) = 0");
		switch (filter.platinum) {
			case "ja": bedingungen.push("t.defined_platinum > 0 AND t.earned_platinum > 0"); break;
			case "nein": bedingungen.push("t.defined_platinum > 0 AND t.earned_platinum = 0"); break;
			case "nichtverfuegbar": bedingungen.push("COALESCE(t.defined_platinum, 0) = 0"); break;
		}
		if (filter.physicalAvailable) {
			bedingungen.push("r.physical_release_status = ?");
			werte.push(filter.physicalAvailable);
		}
		if (filter.playStatus) {
			bedingungen.push("COALESCE(ps.status, 'nicht_gespielt') = ?");
			werte.push(filter.playStatus);
		}

		const releaseBedingung =
			bedingungen.length === 0 ? "" : " AND " + bedingungen.map((b) => `(${b})`).join(" AND ");
		const woher =
			"FROM game g WHERE EXISTS (SELECT 1 FROM release r " +
			"LEFT JOIN trophy_progress t ON t.release_id = r.id " +
			"LEFT JOIN play_status ps ON ps.release_id = r.id " +
			`WHERE r.game_id = g.id${releaseBedingung})`;

		const suche = suchbar((filter.search ?? "").trim());
		const sucheBedingung = suche ? " AND instr(" + SUCHE_SQL("g.title") + ", ?) > 0" : "";
		if (suche) werte.push(suche);

		const zuletzt =
			"(SELECT MAX(t2.last_played_at) FROM trophy_progress t2 JOIN release r2 " +
			"ON r2.id = t2.release_id WHERE r2.game_id = g.id)";
		// Spielzeit ueber alle Releases eines Spiels (7.7, Stufe 18c). Der
		// Unterselect laeuft ueber idx_played_release, ist also ein
		// Index-Lookup je Ergebniszeile und kein Tabellenscan.
		const spielzeit =
			"(SELECT SUM(p2.play_duration_s) FROM psn_played_title p2 JOIN release r4 " +
			"ON r4.id = p2.release_id WHERE r4.game_id = g.id)";
		// Die natuerliche Richtung ist je Kriterium verschieden: Beim Titel ist
		// das A-Z, bei "zuletzt gespielt" und der Spielzeit das Gegenteil. Die
		// Umkehrung dreht deshalb nur DESC/ASC - **das `IS NULL` bleibt vorn**,
		// damit "ohne Wert" in BEIDEN Richtungen hinten steht. "Unbekannt" ist
		// kein hoher Wert, sondern gar keiner (Abschnitt 5.2; PS3 und Vita
		// liefern grundsaetzlich keine Spielzeit).
		// Spieler- und Kritikerwertung und Erscheinungsdatum (seit 20e-b und 20k)
		// stehen direkt in `game`, brauchen also keinen Unterselect wie die beiden davor.
		const umgekehrt = filter.richtung === "auf";
		const nachWert: Partial<Record<SpieleFilter["sort"], string>> = {
			zuletzt,
			spielzeit,
			wertung: "g.user_score",
			kritik: "g.critic_score",
			release: "g.release_date",
		};
		const wert = nachWert[filter.sort];
		// `g.id` zuletzt (Stufe 22): `sort_title` ist nicht eindeutig, und das
		// Endlos-Scrollen haengt Block an Block - bei gleichen Werten an einer
		// Blockgrenze darf SQLite sonst zwischen zwei Abfragen anders ordnen.
		const sortierung = wert
			? `${wert} IS NULL, ${wert} ${umgekehrt ? "ASC" : "DESC"}, g.sort_title, g.id`
			: `g.sort_title${filter.richtung === "ab" ? " DESC" : ""}, g.id`;

		const [zaehlung, seite] = await this.db.batch([
			this.db.prepare(`SELECT COUNT(*) AS n ${woher}${sucheBedingung}`).bind(...werte),
			this.db
				.prepare(
					`SELECT g.id, g.title, g.sort_title, g.cover_url, g.critic_score, g.user_score,
					        g.release_date, g.release_status,
					        (SELECT t3.icon_url FROM trophy_progress t3 JOIN release r3 ON r3.id = t3.release_id
					          WHERE r3.game_id = g.id AND t3.icon_url IS NOT NULL ORDER BY r3.platform DESC LIMIT 1) AS icon_url,
					        ${zuletzt} AS zuletzt_gespielt,
					        ${spielzeit} AS spielzeit_s
					 ${woher}${sucheBedingung}
					 ORDER BY ${sortierung} LIMIT ? OFFSET ?`,
				)
				.bind(...werte, filter.limit, filter.offset),
		]);

		const zeilen = seite.results as SpielZeile[];
		const gesamt = (zaehlung.results[0] as { n: number } | undefined)?.n ?? 0;
		if (zeilen.length === 0) return { zeilen, releases: [], gesamt };

		const ids = zeilen.map((z) => z.id);
		const { results: releases } = await this.db
			.prepare(
				`SELECT r.id, r.game_id, r.platform, r.physical_release_status,
				        t.progress_pct, t.defined_platinum, t.earned_platinum, t.last_played_at,
				        ps.status AS play_status,
				        (SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare,
				        ${OHNE_CODE},
				        (SELECT GROUP_CONCAT(d.source || ':' || d.herkunft) FROM digital_entitlement d WHERE d.release_id = r.id) AS digital
				 FROM release r LEFT JOIN trophy_progress t ON t.release_id = r.id
				 LEFT JOIN play_status ps ON ps.release_id = r.id
				 WHERE r.game_id IN (${ids.map(() => "?").join(",")}) AND NOT ${GamesRepository.AUSSER_SAMMLUNG}
				 ORDER BY r.game_id, r.platform`,
			)
			.bind(...ids)
			.all<ReleaseZeile>();

		return { zeilen, releases, gesamt };
	}

	async spielDetail(id: number): Promise<SpielDetail | null> {
		const spiel = await this.db
			.prepare(
				"SELECT id, title, sort_title, cover_url, igdb_id, igdb_slug, igdb_matched_at, igdb_matched_source, " +
					"igdb_checked_at, igdb_declined_at, igdb_synced_at, release_date, release_status, " +
					"critic_score, critic_score_count, critic_source, critic_updated_at, user_score, user_score_count, created_at, " +
					// Die Concept-Id haengt am SPIEL, nicht am Release (21f): Sie
					// deckt alle Fassungen ab, und die Release-Abfrage joint `game`
					// gar nicht.
					`store_concept_id, ${HINTERGRUND_SPALTEN} FROM game WHERE id = ?`,
			)
			.bind(id)
			.first<SpielDetail["spiel"]>();
		if (!spiel) return null;

		const { results: releases } = await this.db
			.prepare(
				"SELECT r.id, r.platform, r.edition, r.region, r.physical_release_status, r.physical_source, " +
					"r.psn_product_id, r.markt_geprueft_am, r.markt_rohangebote, " +
					"r.store_price_cents, r.store_base_price_cents, r.store_is_sale, r.store_plus, " +
					"r.store_produkt_name, r.store_befund, r.store_geprueft_am, r.store_nicht_im_store_am, " +
					"r.store_hoeher_id, r.store_hoeher_name, r.store_eigen_cents, r.store_eigen_grundspiel, r.geschnitten, " +
					"t.np_communication_id, t.title_name, t.platform AS trophy_platform, t.icon_url, t.progress_pct, " +
					"t.defined_bronze, t.defined_silver, t.defined_gold, t.defined_platinum, " +
					"t.earned_bronze, t.earned_silver, t.earned_gold, t.earned_platinum, t.last_played_at, " +
					// Haendler zuerst, breiter Markt als Rueckfall - dieselbe Regel wie
					// in v_luecken, und zwei Lookups auf idx_market_offer_kanal.
					"COALESCE(mh.price_cents, mm.price_cents) AS preis_cents, " +
					"COALESCE(mh.anbieter, mm.anbieter) AS preis_anbieter, " +
					"COALESCE(mh.condition, mm.condition) AS preis_zustand, " +
					"COALESCE(mh.url, mm.url) AS preis_url, " +
					"COALESCE(mh.ebay_item_id, mm.ebay_item_id) AS preis_item_id, " +
					// Korrelierter COUNT ueber den Primaerschluessel der
					// Sperrliste (Stufe 20h) - kein neuer Join.
					"(SELECT COUNT(*) FROM market_offer_verworfen v WHERE v.release_id = r.id) AS preis_verworfen, " +
					// Vermerk "Gespielt ohne Besitz" (Nachtrag f1u): ein Lookup ueber
					// den Primaerschluessel. Ob Besitz ihn verdeckt, entscheidet die
					// Route aus Exemplaren und Berechtigungen, die sie ohnehin liest.
					"(SELECT o.vermerkt_am FROM ohne_besitz_vermerk o WHERE o.release_id = r.id) AS ohne_besitz_am, " +
					// Preisalarm (Stufe 20g): je ein Lookup ueber idx_plan_release
					// und idx_price_release, kein Join.
					"r.preis_grenze_cents, " +
					"EXISTS (SELECT 1 FROM plan_entry pe WHERE pe.release_id = r.id AND pe.kind IN ('wunsch','kauf') AND pe.status = 'offen') AS absicht_offen, " +
					"EXISTS (SELECT 1 FROM plan_entry k WHERE k.release_id = r.id AND k.kind = 'kauf' AND k.status = 'verworfen') AS kauf_verworfen, " +
					"EXISTS (SELECT 1 FROM price_snapshot s WHERE s.release_id = r.id AND s.channel = 'gebraucht' AND s.kanal IS NOT NULL) AS hat_gebraucht, " +
					"CASE WHEN mh.price_cents IS NULL THEN mm.price_cents WHEN mm.price_cents IS NULL THEN mh.price_cents " +
					"ELSE MIN(mh.price_cents, mm.price_cents) END AS gebraucht_tiefst_cents " +
					"FROM release r LEFT JOIN trophy_progress t ON t.release_id = r.id " +
					"LEFT JOIN market_offer mh ON mh.release_id = r.id AND mh.kanal = 'haendler' AND mh.in_stock = 1 " +
					"LEFT JOIN market_offer mm ON mm.release_id = r.id AND mm.kanal = 'markt' AND mm.in_stock = 1 " +
					"WHERE r.game_id = ? ORDER BY r.platform",
			)
			.bind(id)
			.all<SpielDetail["releases"][number]>();

		return { spiel, releases };
	}

	/**
	 * Spiel von Hand anlegen - ohne Trophaeenliste.
	 *
	 * Der Fall, den die Zuordnung nicht abdeckt: eine Disc im Regal, die nie
	 * gestartet wurde. Dublettenpruefung macht die Route ueber
	 * releasesNachSchluesseln, damit sie dem Nutzer Kandidaten zeigen kann.
	 */
	async spielAnlegen(titel: string, plattform: Plattform): Promise<{ gameId: number; releaseId: number }> {
		const spiel = await this.db
			.prepare("INSERT INTO game (title, sort_title) VALUES (?, ?) RETURNING id")
			.bind(titel, titelSchluessel(titel))
			.first<{ id: number }>();
		if (!spiel) throw new Error("Spiel konnte nicht angelegt werden.");

		const release = await this.db
			.prepare("INSERT INTO release (game_id, platform) VALUES (?, ?) RETURNING id")
			.bind(spiel.id, plattform)
			.first<{ id: number }>();
		if (!release) throw new Error("Release konnte nicht angelegt werden.");
		await this.events.schreiben({ source: "nutzer", kind: "spiel_angelegt", releaseId: release.id, detail: "von Hand" });

		return { gameId: spiel.id, releaseId: release.id };
	}

	/**
	 * Spiel aus einem IGDB-Treffer anlegen - ohne Release (Stufe 10).
	 *
	 * Ein Wunsch braucht weder Release noch Plattform (8.4); eine geratene
	 * Plattform waere eine Behauptung, die der Nutzer nie aufgestellt hat.
	 * Das Spiel erscheint deshalb nicht in der Sammlung (spieleListe verlangt
	 * ein Release), wohl aber im Spieldetail. Die IGDB-Metadaten schreibt der
	 * Aufrufer ueber IgdbRepository.verknuepfen.
	 */
	async spielOhneRelease(titel: string, quelle: EreignisQuelle = "nutzer"): Promise<number> {
		const spiel = await this.db
			.prepare("INSERT INTO game (title, sort_title) VALUES (?, ?) RETURNING id")
			.bind(titel, titelSchluessel(titel))
			.first<{ id: number }>();
		if (!spiel) throw new Error("Spiel konnte nicht angelegt werden.");
		await this.events.schreiben({ source: quelle, kind: "spiel_angelegt", gameId: spiel.id, detail: "aus IGDB" });
		return spiel.id;
	}

	/** Spiel mit dieser IGDB-Id, damit ein Wunsch ein vorhandenes Spiel wiederverwendet. */
	/**
	 * Alle Spieltitel - Grundlage des Abgleichs mit Haendlertiteln (9.3).
	 *
	 * Nur id und Titel: Die Plattformen holt der Aufrufer fuer die wenigen
	 * Treffer nach, statt hier 430 Unterabfragen mitzuschleppen.
	 */
	async alleTitel(): Promise<Array<{ spielId: number; titel: string }>> {
		return einzeln(this.db, this.alleTitelBaustein());
	}

	/** Dieselbe Abfrage als Baustein - fuer die Lage der Markt-Action (Stufe 20i). */
	alleTitelBaustein(): Baustein<Array<{ spielId: number; titel: string }>> {
		return eins(this.db.prepare("SELECT id AS spielId, title AS titel FROM game"), (e) =>
			zeilen<{ spielId: number; titel: string }>(e),
		);
	}

	async spielNachIgdbId(igdbId: number): Promise<number | null> {
		const r = await this.db.prepare("SELECT id FROM game WHERE igdb_id = ?").bind(igdbId).first<{ id: number }>();
		return r?.id ?? null;
	}

	/** Releases eines Spiels, fuer die Release-Wahl beim Wunschlisten-Import (8.2). */
	async releasesVon(gameId: number): Promise<Array<{ id: number; platform: string }>> {
		const { results } = await this.db
			.prepare("SELECT id, platform FROM release WHERE game_id = ? ORDER BY id")
			.bind(gameId)
			.all<{ id: number; platform: string }>();
		return results;
	}

	/**
	 * Die Spiele der Sammlung zu den Einzelspielen eines IGDB-Bundles
	 * (Nachtrag f1i) - eine Abfrage, siehe `spieleNachIgdbSql`.
	 */
	async spieleNachIgdb(igdbIds: readonly number[]): Promise<SpielNachIgdbZeile[]> {
		const ids = [...new Set(igdbIds.filter((n) => Number.isInteger(n) && n > 0))].slice(0, SPIELE_NACH_IGDB_HOECHSTENS);
		if (ids.length === 0) return [];
		const { results } = await this.db.prepare(spieleNachIgdbSql(ids.length)).bind(...ids).all<SpielNachIgdbZeile>();
		return results;
	}

	/**
	 * Der Bestand zu einem Bundle (Nachtrag f1j): die Spiele nach IGDB-Id
	 * (`spieleNachIgdbSql`) und nach Titelschluessel (`spieleNachTitelSql`)
	 * in EINEM Batch - die zweite Liste fuer die Eintraege, die die erste
	 * nicht trifft.
	 */
	async bundleBestand(
		igdbIds: readonly number[],
		schluessel: readonly string[],
	): Promise<{ nachIgdb: SpielNachIgdbZeile[]; nachTitel: Array<SpielNachIgdbZeile & { sort_title: string }> }> {
		const ids = [...new Set(igdbIds.filter((n) => Number.isInteger(n) && n > 0))].slice(0, SPIELE_NACH_IGDB_HOECHSTENS);
		const titel = [...new Set(schluessel.filter((t) => t !== ""))].slice(0, SPIELE_NACH_IGDB_HOECHSTENS);
		const anweisungen: D1PreparedStatement[] = [];
		if (ids.length > 0) anweisungen.push(this.db.prepare(spieleNachIgdbSql(ids.length)).bind(...ids));
		if (titel.length > 0) anweisungen.push(this.db.prepare(spieleNachTitelSql(titel.length)).bind(...titel));
		if (anweisungen.length === 0) return { nachIgdb: [], nachTitel: [] };
		const e = await this.db.batch(anweisungen);
		return {
			nachIgdb: ids.length > 0 ? (e[0].results as SpielNachIgdbZeile[]) : [],
			nachTitel: titel.length > 0 ? (e[e.length - 1].results as Array<SpielNachIgdbZeile & { sort_title: string }>) : [],
		};
	}

	/**
	 * Releases eines Spiels mit Cover und Zahl der Exemplare - fuer den
	 * Titelvorschlag beim Scannen (9.2). Die Karte soll aussehen wie die
	 * eines bekannten Codes: Wer scannt, muss auf einen Blick sehen, dass das
	 * Spiel schon in der Sammlung steht und ob eine Disc davon im Regal ist
	 * (Rueckmeldung des Nutzers vom 21.09.2026). Beide Unterabfragen laufen
	 * ueber Indizes, und es geht nur um die wenigen Kandidaten eines Codes.
	 */
	async releasesFuerScan(
		gameId: number,
	): Promise<Array<{ id: number; platform: string; cover_url: string | null; exemplare: number; ohne_code: number }>> {
		const { results } = await this.db
			.prepare(
				"SELECT r.id, r.platform, g.cover_url, " +
					"(SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare, " +
					`${OHNE_CODE} ` +
					"FROM release r JOIN game g ON g.id = r.game_id WHERE r.game_id = ? ORDER BY r.id",
			)
			.bind(gameId)
			.all<{ id: number; platform: string; cover_url: string | null; exemplare: number; ohne_code: number }>();
		return results;
	}

	/**
	 * Angekuendigte Spiele, deren Datum verstrichen ist, gelten als erschienen
	 * (8.4). Ein Scan ueber game (rund 470 Zeilen), nur bei Handausloesung
	 * ("Metadaten auffrischen"); der taegliche Lauf kommt mit dem Cron in
	 * Stufe 18. Die Views v_kaufkandidaten und v_erscheint_bald vergleichen
	 * das Datum ohnehin selbst.
	 */
	async erschieneneFreigeben(): Promise<number> {
		return einzeln(this.db, this.erschieneneFreigebenBaustein());
	}

	/**
	 * Dasselbe als Baustein - fuer den Lage-Batch der Wartung (Stufe 18j).
	 * Zwei Anweisungen, das Protokoll vor dem UPDATE mit derselben Bedingung
	 * (8.5); gezaehlt wird nur das UPDATE, nie die Summe ueber beide.
	 */
	erschieneneFreigebenBaustein(): Baustein<number> {
		return {
			anweisungen: [
				this.events.insertSelect(
					"SELECT 'igdb', id, NULL, title, 'erschienen', 'release_status', 'angekuendigt', 'erschienen', release_date " +
						"FROM game WHERE release_status = 'angekuendigt' AND release_date <= date('now')",
				),
				this.db.prepare(
					"UPDATE game SET release_status = 'erschienen' WHERE release_status = 'angekuendigt' AND release_date <= date('now')",
				),
			],
			lesen: ([, update]) => geaendert(update),
		};
	}

	async spielExistiert(id: number): Promise<boolean> {
		const r = await this.db.prepare("SELECT 1 AS x FROM game WHERE id = ?").bind(id).first();
		return r !== null;
	}

	/**
	 * Dasselbe fuer mehrere Schluessel in einer Abfrage (Nachtrag f1f): Der
	 * Wunschlisten-Abgleich fragte je Zeile einzeln - acht D1-Aufrufe je Schritt,
	 * wo einer genuegt. Ueber `idx_game_sort_title`; das Ergebnis je Schluessel
	 * in derselben Reihenfolge wie `spieleNachSchluessel`.
	 */
	async spieleNachSchluesseln(
		schluessel: readonly string[],
	): Promise<Map<string, Array<{ id: number; title: string; plattformen: string }>>> {
		const nach = new Map<string, Array<{ id: number; title: string; plattformen: string }>>();
		const eindeutig = [...new Set(schluessel)];
		if (eindeutig.length === 0) return nach;
		const { results } = await this.db
			.prepare(spieleNachSchluesselnSql(eindeutig.length))
			.bind(...eindeutig)
			.all<{ id: number; title: string; plattformen: string; sort_title: string }>();
		for (const { sort_title, ...spiel } of results) {
			const liste = nach.get(sort_title);
			if (liste) liste.push(spiel);
			else nach.set(sort_title, [spiel]);
		}
		return nach;
	}

	/** Spiele mit gleichem Titelschluessel, fuer die Dublettenwarnung beim Anlegen. */
	async spieleNachSchluessel(
		schluessel: string,
	): Promise<Array<{ id: number; title: string; plattformen: string }>> {
		const { results } = await this.db
			.prepare(
				"SELECT g.id, g.title, " +
					"(SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen " +
					"FROM game g WHERE g.sort_title = ? ORDER BY g.id",
			)
			.bind(schluessel)
			.all<{ id: number; title: string; plattformen: string }>();
		return results;
	}

	/**
	 * Release zu einem bestehenden Spiel hinzufuegen.
	 *
	 * Die Belegung wird von Hand geprueft: UNIQUE (game_id, platform, edition,
	 * region) greift bei NULL in edition und region nicht, weil SQLite NULLs
	 * in UNIQUE-Constraints als verschieden behandelt.
	 */
	async releaseAnlegen(
		gameId: number,
		plattform: Plattform,
	): Promise<{ releaseId: number } | "spiel_fehlt" | "belegt"> {
		const spiel = await this.db.prepare("SELECT 1 AS x FROM game WHERE id = ?").bind(gameId).first();
		if (!spiel) return "spiel_fehlt";

		const belegt = await this.db
			.prepare(
				"SELECT 1 AS x FROM release WHERE game_id = ? AND platform = ? " +
					"AND edition IS NULL AND region IS NULL",
			)
			.bind(gameId, plattform)
			.first();
		if (belegt) return "belegt";

		const r = await this.db
			.prepare("INSERT INTO release (game_id, platform) VALUES (?, ?) RETURNING id")
			.bind(gameId, plattform)
			.first<{ id: number }>();
		if (!r) throw new Error("Release konnte nicht angelegt werden.");
		await this.events.schreiben({ source: "nutzer", kind: "release_angelegt", releaseId: r.id, neu: plattform });
		return { releaseId: r.id };
	}

	/**
	 * Release fuer eine Plattform - vorhanden oder neu (Stufe 10). Ein Wunsch
	 * mit gewaehlter Plattform haengt an einem Release; fehlt es, entsteht es
	 * hier, ohne Besitz und ohne Trophaeenliste (siehe AUSSER_SAMMLUNG). Seit
	 * Stufe 17 auch der Weg des Scanners, wenn die Disc eine Plattform hat,
	 * die das Spiel noch nicht kennt.
	 */
	async releaseFuerPlattform(
		gameId: number,
		plattform: Plattform,
		quelle: EreignisQuelle = "nutzer",
		/** Anlass im Protokoll (8.5): Listeneintrag, seit Stufe 17 auch der Scanner. */
		detail = "für einen Listeneintrag",
	): Promise<number> {
		return (await this.releaseFuerPlattformMitAngabe(gameId, plattform, quelle, detail)).releaseId;
	}

	/**
	 * Wie releaseFuerPlattform, sagt aber, ob das Release eben erst entstanden
	 * ist (Nachtrag f1g). Ein Rueckgaengig im Scanner muss ein so angelegtes
	 * Release wieder entfernen - ein schon vorhandenes darf es nicht anfassen.
	 */
	async releaseFuerPlattformMitAngabe(
		gameId: number,
		plattform: Plattform,
		quelle: EreignisQuelle = "nutzer",
		detail = "für einen Listeneintrag",
	): Promise<{ releaseId: number; neu: boolean }> {
		const vorhanden = await this.db
			.prepare(
				"SELECT id FROM release WHERE game_id = ? AND platform = ? " +
					"AND edition IS NULL AND region IS NULL ORDER BY id LIMIT 1",
			)
			.bind(gameId, plattform)
			.first<{ id: number }>();
		if (vorhanden) return { releaseId: vorhanden.id, neu: false };
		const r = await this.db
			.prepare("INSERT INTO release (game_id, platform) VALUES (?, ?) RETURNING id")
			.bind(gameId, plattform)
			.first<{ id: number }>();
		if (!r) throw new Error("Release konnte nicht angelegt werden.");
		await this.events.schreiben({ source: quelle, kind: "release_angelegt", releaseId: r.id, neu: plattform, detail });
		return { releaseId: r.id, neu: true };
	}

	/**
	 * Release von Hand aendern (Stufe 14): Disc-Fassung und PSN-Produkt-Id,
	 * seit Stufe 20g die Grenze des Preisalarms, seit f2f der Vermerk
	 * "geschnitten".
	 *
	 * `ja` und `nein` sind das Urteil des Nutzers und tragen Quelle
	 * 'manuell' - kein automatischer Prozess (IGDB, spaeter Feed) ueberschreibt
	 * sie. `unbekannt` nimmt das Urteil zurueck: Quelle wird NULL, der
	 * Pruefstempel bleibt, und der IGDB-Schritt kommt nach seiner Frist von
	 * selbst wieder vorbei. Rueckgabe null: Release nicht gefunden.
	 */
	async releaseAendern(
		id: number,
		felder: { discFassung?: DiscFassung; psnProductId?: string | null; preisGrenzeCents?: number | null; geschnitten?: boolean },
	): Promise<(ReleaseFelder & { erledigt: Array<{ id: number; kind: string }> }) | null> {
		const lesen = () =>
			this.db
				.prepare(
					"SELECT physical_release_status, physical_source, psn_product_id, preis_grenze_cents, geschnitten FROM release WHERE id = ?",
				)
				.bind(id)
				.first<ReleaseFelder>();
		const vorher = await lesen();
		if (!vorher) return null;

		const setzungen: string[] = [];
		const werte: unknown[] = [];
		const ereignisse: D1PreparedStatement[] = [];
		if (felder.discFassung !== undefined) {
			setzungen.push(
				"physical_release_status = ?",
				"physical_source = ?",
				"physical_checked_at = datetime('now')",
			);
			werte.push(felder.discFassung, felder.discFassung === "unbekannt" ? null : "manuell");
			if (felder.discFassung !== vorher.physical_release_status) {
				ereignisse.push(
					this.events.statement({
						source: "nutzer",
						kind: "release_geaendert",
						releaseId: id,
						field: "physical_release_status",
						alt: vorher.physical_release_status,
						neu: felder.discFassung,
					}),
				);
			}
		}
		if (felder.psnProductId !== undefined) {
			setzungen.push("psn_product_id = ?");
			werte.push(felder.psnProductId);
			if ((felder.psnProductId ?? null) !== vorher.psn_product_id) {
				ereignisse.push(
					this.events.statement({
						source: "nutzer",
						kind: "release_geaendert",
						releaseId: id,
						field: "psn_product_id",
						alt: vorher.psn_product_id,
						neu: felder.psnProductId,
					}),
				);
			}
		}
		// Preisalarm (Stufe 20g): Nur eine GEAENDERTE Grenze setzt den
		// Zeitpunkt neu - an ihm haengt, ob sie wieder scharf ist. Dieselbe
		// Grenze noch einmal zu speichern laesst alles, wie es ist.
		if (felder.preisGrenzeCents !== undefined && felder.preisGrenzeCents !== vorher.preis_grenze_cents) {
			setzungen.push("preis_grenze_cents = ?", "preis_grenze_am = CASE WHEN ? IS NULL THEN NULL ELSE datetime('now') END");
			werte.push(felder.preisGrenzeCents, felder.preisGrenzeCents);
			ereignisse.push(
				this.events.statement({
					source: "nutzer",
					kind: "release_geaendert",
					releaseId: id,
					field: "preis_grenze_cents",
					alt: vorher.preis_grenze_cents === null ? null : String(vorher.preis_grenze_cents),
					neu: felder.preisGrenzeCents === null ? null : String(felder.preisGrenzeCents),
				}),
			);
		}
		// Vermerk "geschnitten" (Nachtrag f2f): nur vom Nutzer, zweiwertig.
		// Derselbe Wert noch einmal laesst Zeile und Protokoll, wie sie sind.
		if (felder.geschnitten !== undefined) {
			const neu = felder.geschnitten ? 1 : 0;
			if (neu !== vorher.geschnitten) {
				setzungen.push("geschnitten = ?");
				werte.push(neu);
				ereignisse.push(
					this.events.statement({
						source: "nutzer",
						kind: "release_geaendert",
						releaseId: id,
						field: "geschnitten",
						alt: String(vorher.geschnitten),
						neu: String(neu),
					}),
				);
			}
		}
		// Eine eingetragene Store-Fassung loescht den Vermerk "nicht im Store"
		// (Nachtrag 20j-c-b) - hier am Schritt, damit Adressfeld, Fassungswahl
		// und PATCH ihn gleich erben. Ereignis und UPDATE tragen dieselbe
		// Bedingung; ohne Vermerk laufen beide ins Leere. Zuruecksetzen (null)
		// laesst den Vermerk stehen: Das ist keine Aussage, dass es den Titel gibt.
		const vermerkWeg =
			felder.psnProductId !== undefined && felder.psnProductId !== null ? nichtImStoreLoeschen(this.db, this.events, id) : [];
		// Nachtrag f1p (Abschnitt 5): Wird die Disc-Fassung `nein`, erfuellt ein
		// Kauf - oder PS Plus an einem gespielten Release - Kauf und Wunsch.
		// Hier am Schritt, HINTER dem UPDATE: Die Regel (`DIGITAL_ERFUELLT`)
		// fragt den neuen Stand. Nur beim Wechsel auf `nein`; ein erneutes
		// `nein` oeffnet nichts und erledigt nichts.
		const erfuellt =
			felder.discFassung === "nein" && vorher.physical_release_status !== "nein"
				? this.plan.erfuelltAnweisungen([id], DIGITAL_ERFUELLT("r"), "nutzer", "nur_digital")
				: [];
		let erledigt: Array<{ id: number; kind: string }> = [];
		if (setzungen.length > 0) {
			const ergebnisse = await this.db.batch([
				...ereignisse,
				this.db.prepare(`UPDATE release SET ${setzungen.join(", ")} WHERE id = ?`).bind(...werte, id),
				...vermerkWeg,
				...erfuellt,
			]);
			if (erfuellt.length > 0) erledigt = zeilen<{ id: number; kind: string }>(ergebnisse[ergebnisse.length - 1]);
		}
		const nachher = await lesen();
		return nachher && { ...nachher, erledigt };
	}

	/**
	 * Release loeschen.
	 *
	 * Die Trophaeenliste bleibt erhalten und faellt per ON DELETE SET NULL in
	 * die Zuordnung zurueck. Herkunft der alten Zuordnung wird geloescht, sonst
	 * truege eine offene Liste eine matched_source. Exemplare kaskadieren.
	 * Ein Spiel ohne Releases wird mit entfernt, wie bei releaseAbtrennen -
	 * es sei denn, eine Absicht haengt daran (leeresSpielLoeschen).
	 */
	async releaseLoeschen(
		releaseId: number,
	): Promise<{ spielGeloescht: boolean; listeFreigegeben: boolean } | null> {
		const release = await this.db
			.prepare("SELECT game_id FROM release WHERE id = ?")
			.bind(releaseId)
			.first<{ game_id: number }>();
		if (!release) return null;

		const [, , freigabe] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'zuordnung_geloest', NULL, NULL, NULL, t.title_name " +
					"FROM trophy_progress t JOIN release r ON r.id = t.release_id JOIN game g ON g.id = r.game_id WHERE t.release_id = ?",
				releaseId,
			),
			this.events.statement({ source: "nutzer", kind: "release_geloescht", releaseId }),
			this.db
				.prepare(
					"UPDATE trophy_progress SET release_id = NULL, matched_at = NULL, matched_source = NULL " +
						"WHERE release_id = ?",
				)
				.bind(releaseId),
			this.db.prepare("DELETE FROM release WHERE id = ?").bind(releaseId),
		]);

		const leer = await this.leeresSpielLoeschen(release.game_id);
		return { spielGeloescht: leer, listeFreigegeben: (freigabe.meta.changes ?? 0) > 0 };
	}

	/** Spiel samt Releases loeschen; Trophaeenlisten fallen in die Zuordnung zurueck. */
	async spielLoeschen(id: number): Promise<{ listenFreigegeben: number } | null> {
		const spiel = await this.db.prepare("SELECT 1 AS x FROM game WHERE id = ?").bind(id).first();
		if (!spiel) return null;

		const [, , freigabe] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'zuordnung_geloest', NULL, NULL, NULL, t.title_name " +
					"FROM release r JOIN game g ON g.id = r.game_id JOIN trophy_progress t ON t.release_id = r.id WHERE r.game_id = ?",
				id,
			),
			this.events.statement({ source: "nutzer", kind: "spiel_geloescht", gameId: id }),
			this.db
				.prepare(
					"UPDATE trophy_progress SET release_id = NULL, matched_at = NULL, matched_source = NULL " +
						"WHERE release_id IN (SELECT id FROM release WHERE game_id = ?)",
				)
				.bind(id),
			this.db.prepare("DELETE FROM game WHERE id = ?").bind(id),
		]);
		return { listenFreigegeben: freigabe.meta.changes ?? 0 };
	}

	/**
	 * Plattform umstellen per Umzug (Nachtrag f1z, Abschnitt 7.2, Entscheidung
	 * des Nutzers vom 10.12.2026 - Weg B).
	 *
	 * Eine geteilte Trophaeenliste (`PS3,PSVITA,PS4`) haengt an EINEM Release,
	 * vorbelegt die neueste Plattform. Wer auf einer anderen gespielt hat,
	 * stellt hier um - aber `release.platform` aendert sich NIE: Die Zeile des
	 * alten Release traegt Preise, Store-Daten, Disc-Fassung, EAN und Sonys
	 * plattformgebundene Spielzeit, die alle fuer ihre Plattform gelten.
	 * Stattdessen zieht, was zur BEWERTUNG gehoert, auf das Release der
	 * Zielplattform desselben Spiels (gleiche Edition und Region): alle
	 * Trophaeenlisten, `play_status`, To-Do- und Backlog-Eintraege (offen wie
	 * erledigt, Position unveraendert), die Pruefliste, der Vermerk "gespielt
	 * ohne Besitz" und die von Hand erfassten digitalen Berechtigungen
	 * (`herkunft = 'nutzer'`). Am alten bleiben die von PSN erkannten, Wunsch
	 * und Kauf (`plan_entry` 'wunsch'/'kauf' - sie gelten fuer dessen
	 * Plattform), `market_offer`, `market_offer_verworfen`, `price_snapshot`,
	 * `preis_alarm`, `ean_mapping`, `disc_hinweis`, `psn_played_title`,
	 * `psn_purchase_open`, `wishlist_import_line` und der Verlauf. Das alte
	 * Release wird nicht geloescht, auch nicht als Waise (`waiseAufraeumen`
	 * laeuft hier nicht) - das tut der Nutzer mit dem Loeschknopf.
	 *
	 * **Kopplung (5.5):** Status und To-Do/Backlog ziehen gemeinsam, das Paar
	 * bleibt also, wie es war - nur an einem anderen Release. Deshalb laeuft
	 * hier nichts ueber `src/db/kopplung.ts`: Es aendert sich weder ein Status
	 * noch eine Liste, und ein Kopplungsschritt am Ziel wuerde einen zweiten
	 * Eintrag anlegen oder einen Status setzen, den der Nutzer nicht gewaehlt
	 * hat. Damit danach je Release hoechstens ein offener To-Do- oder
	 * Backlog-Eintrag haengt und kein Status neben einem fremden Eintrag
	 * steht, lehnt der Umzug ein Ziel ab, das schon Liste, Status, Pruefliste,
	 * Vermerk oder einen offenen To-Do-/Backlog-Eintrag traegt.
	 *
	 * **D1-Aufrufe:** zwei - die Lage (`UMZUG_LAGE`, eine Abfrage) und ein
	 * Schreib-Batch. **Reihenfolge im Batch:** (1) fehlt das Ziel, das INSERT
	 * des Release und sein `release_angelegt` (hinter dem INSERT, damit das
	 * Label den Titel traegt); (2) `plattform_umgestellt` am alten und am Ziel;
	 * (3) die sechs UPDATEs, jedes mit `RETURNING`, damit die Antwort genau die
	 * umgezogenen Zeilen nennt. Ein neues Ziel wird in den UPDATEs ueber seinen
	 * Schluessel (Spiel, Plattform, Edition, Region) gefunden, nicht ueber eine
	 * Id aus einem Aufruf davor - so entsteht es im selben Batch wie der Umzug.
	 * **Scheitert eine Anweisung** (etwa UNIQUE(release_id, source), weil
	 * zwischen Lage und Batch eine Berechtigung entstand), rollt D1 den ganzen
	 * Batch zurueck: kein Ziel-Release, kein Ereignis, nichts umgezogen. Es
	 * steht nichts still - der Umzug ist ein Knopf, kein Cron-Schritt.
	 */
	async plattformUmstellen(releaseId: number, ziel: Plattform): Promise<UmzugErgebnis | UmzugAblehnung> {
		const lage = await this.db.prepare(UMZUG_LAGE).bind(ziel, releaseId).first<UmzugLage>();
		if (!lage) return { fehler: "nicht_gefunden" };
		if (lage.platform === ziel) return { fehler: "gleiche_plattform" };
		const listen = lage.listen === null ? [] : lage.listen.split(";").map((l) => l.split(","));
		if (listen.length === 0) return { fehler: "ohne_liste" };
		// Jede Liste am Release muss die Zielplattform nennen - eine reine
		// PS4-Liste zoege sonst auf PS3.
		if (!listen.every((l) => l.includes(ziel))) {
			return { fehler: "nicht_genannt", genannt: [...new Set(listen.flat())] };
		}
		if (lage.disc === 1) return { fehler: "disc" };
		if (lage.ziel_id !== null) {
			if (lage.ziel_liste === 1) return { fehler: "ziel_belegt", grund: "liste" };
			if (lage.ziel_bewertung === 1) return { fehler: "ziel_belegt", grund: "bewertung" };
			if (lage.ziel_durchsicht === 1) return { fehler: "ziel_belegt", grund: "durchsicht" };
			if (lage.ziel_vermerk === 1) return { fehler: "ziel_belegt", grund: "vermerk" };
			if (lage.ziel_eintrag === 1) return { fehler: "ziel_belegt", grund: "eintrag" };
			const amZiel = new Set(liste(lage.ziel_quellen));
			const doppelt = liste(lage.quellen).find((q) => amZiel.has(q));
			if (doppelt !== undefined) return { fehler: "berechtigung_doppelt", quelle: doppelt };
		}

		const neu = lage.ziel_id === null;
		// Das Ziel als SQL-Ausdruck: die bekannte Id oder - neu angelegt im
		// selben Batch - der Schluessel. Edition und Region: die des alten.
		const zielSql = neu
			? "(SELECT z.id FROM release z JOIN release a ON a.id = ? WHERE z.game_id = a.game_id AND z.platform = ? " +
				"AND z.edition IS a.edition AND z.region IS a.region AND z.id <> a.id)"
			: "?";
		const zielWerte: unknown[] = neu ? [releaseId, ziel] : [lage.ziel_id];
		const umhaengen = (tabelle: string, rueckgabe: string, zusatz = "") =>
			this.db
				.prepare(`UPDATE ${tabelle} SET release_id = ${zielSql} WHERE release_id = ?${zusatz} RETURNING ${rueckgabe}`)
				.bind(...zielWerte, releaseId);

		const anlegen = neu
			? [
					this.db
						.prepare(
							"INSERT INTO release (game_id, platform, edition, region) " +
								"SELECT game_id, ?, edition, region FROM release WHERE id = ? RETURNING id",
						)
						.bind(ziel, releaseId),
					this.events.insertSelect(
						"SELECT 'nutzer', z.game_id, z.id, g.title || ' (' || z.platform || ')', 'release_angelegt', NULL, NULL, z.platform, 'durch Umstellen' " +
							`FROM release z JOIN game g ON g.id = z.game_id WHERE z.id = ${zielSql}`,
						...zielWerte,
					),
				]
			: [];
		const ergebnisse = await this.db.batch([
			...anlegen,
			this.events.statement({ source: "nutzer", kind: "plattform_umgestellt", releaseId, alt: lage.platform, neu: ziel }),
			this.events.insertSelect(
				"SELECT 'nutzer', z.game_id, z.id, g.title || ' (' || z.platform || ')', 'plattform_umgestellt', NULL, ?, ?, NULL " +
					`FROM release z JOIN game g ON g.id = z.game_id WHERE z.id = ${zielSql}`,
				lage.platform,
				ziel,
				...zielWerte,
			),
			umhaengen("trophy_progress", "np_communication_id"),
			umhaengen("play_status", "release_id"),
			// Nur To-Do und Backlog - Wunsch und Kauf gelten fuer die Plattform
			// des alten Release und bleiben (Entscheidung vom 10.12.2026).
			umhaengen("plan_entry", "id", " AND +kind IN ('todo','backlog')"),
			umhaengen("review_queue", "release_id"),
			umhaengen("ohne_besitz_vermerk", "release_id"),
			// Nur von Hand erfasste Berechtigungen (Entscheidung vom 10.12.2026,
			// nach dem Befund zum Wochenlauf): Was PSN erkannt hat, meldet Sony
			// fuer die Plattform des alten Release, und `besitzSchritt` /
			// `plusAufraeumen` ordnen nach Titel und Plattform zu - eine
			// umgezogene PSN-Zeile legte der Lauf am alten neu an bzw. raeumte
			// sie am Ziel weg. `herkunft` ist kein Indexterm; gesucht wird
			// ueber idx_digital_release.
			umhaengen("digital_entitlement", "id", " AND herkunft = 'nutzer'"),
		]);
		const b = anlegen.length + 2;
		const zielId = neu ? (ersteZeile<{ id: number }>(ergebnisse[0])?.id ?? null) : lage.ziel_id;
		if (zielId === null) throw new Error("Ziel-Release konnte nicht angelegt werden.");
		return {
			altId: releaseId,
			zielId,
			zielAngelegt: neu,
			von: lage.platform,
			nach: ziel,
			umgezogen: {
				trophaeen: zeilen<{ np_communication_id: string }>(ergebnisse[b]).map((z) => z.np_communication_id),
				bewertung: zeilen(ergebnisse[b + 1]).length > 0,
				eintraege: zeilen<{ id: number }>(ergebnisse[b + 2]).map((z) => z.id),
				durchsicht: zeilen(ergebnisse[b + 3]).length > 0,
				vermerk: zeilen(ergebnisse[b + 4]).length > 0,
				berechtigungen: zeilen<{ id: number }>(ergebnisse[b + 5]).map((z) => z.id),
			},
		};
	}

	/**
	 * Den Plattform-Umzug zuruecknehmen (f1z; CLAUDE.md: ein Rueckgaengig
	 * stellt den Stand vorher vollstaendig her, auch die Stelle in der Liste).
	 *
	 * Zieht genau die Zeilen zurueck, die der Umzug genannt hat, und nur, wenn
	 * sie noch am Ziel haengen. Die Position eines To-Do-Eintrags hat der Umzug
	 * nie angefasst; sie stimmt also wieder. Ein Ziel-Release, das der Umzug
	 * ANGELEGT hat - belegt durch sein Ereignis `release_angelegt` mit Anlass
	 * "durch Umstellen", nicht durch eine Angabe des Aufrufers -, geht mit,
	 * wenn es danach nichts mehr traegt (`WAISE`); ein vorhandenes bleibt immer.
	 *
	 * **D1-Aufrufe:** zwei - die Lage (`RUECKGAENGIG_LAGE`) und ein Batch.
	 * **Reihenfolge:** (1) `plattform_umgestellt` an Ziel und altem Release,
	 * Detail "Rückgängig"; (2) die UPDATEs zurueck; (3) das Ereignis
	 * `release_geloescht` und das DELETE mit derselben Bedingung - das
	 * Ereignis VOR dem DELETE, damit das Label noch aufloest (8.5), beide
	 * HINTER den UPDATEs, damit "traegt nichts mehr" den Stand danach fragt.
	 * **Scheitert eine Anweisung**, rollt der ganze Batch zurueck: Der Umzug
	 * steht dann noch, kein Ereignis ist geschrieben, und ein zweiter Versuch
	 * findet dieselbe Lage.
	 */
	async plattformZuruecknehmen(
		altId: number,
		zielId: number,
		u: Umgezogen,
	): Promise<{ zielGeloescht: boolean; zurueck: number } | RueckgaengigAblehnung> {
		const lage = await this.db
			.prepare(RUECKGAENGIG_LAGE)
			.bind(zielId, altId)
			.first<{
				alt_platform: Plattform;
				ziel_platform: Plattform;
				alt_bewertung: number;
				alt_durchsicht: number;
				alt_vermerk: number;
				alt_eintrag: number;
				alt_quellen: string | null;
				ziel_berechtigungen: string;
			}>();
		if (!lage) return { fehler: "nicht_gefunden" };
		if (
			u.trophaeen.length === 0 && !u.bewertung && u.eintraege.length === 0 &&
			!u.durchsicht && !u.vermerk && u.berechtigungen.length === 0
		) {
			return { fehler: "nichts_zurueck" };
		}
		if (u.bewertung && lage.alt_bewertung === 1) return { fehler: "alt_belegt", grund: "bewertung" };
		if (u.durchsicht && lage.alt_durchsicht === 1) return { fehler: "alt_belegt", grund: "durchsicht" };
		if (u.vermerk && lage.alt_vermerk === 1) return { fehler: "alt_belegt", grund: "vermerk" };
		if (u.eintraege.length > 0 && lage.alt_eintrag === 1) return { fehler: "alt_belegt", grund: "eintrag" };
		const amAlten = new Set(liste(lage.alt_quellen));
		const zurueckQuellen = (JSON.parse(lage.ziel_berechtigungen) as Array<{ id: number; quelle: string }>)
			.filter((d) => u.berechtigungen.includes(d.id))
			.map((d) => d.quelle);
		if (zurueckQuellen.some((q) => amAlten.has(q))) return { fehler: "alt_belegt", grund: "berechtigung" };

		// Hoechstens 100 gebundene Werte je Statement (D1); eine Trophaeenliste,
		// ein Status und eine Handvoll Eintraege bleiben weit darunter.
		const zurueck = (tabelle: string, spalte: string | null, ids: readonly (string | number)[]) =>
			this.db
				.prepare(
					`UPDATE ${tabelle} SET release_id = ? WHERE release_id = ?` +
						(spalte === null ? "" : ` AND ${spalte} IN (${ids.map(() => "?").join(", ")})`),
				)
				.bind(altId, zielId, ...ids);
		const anweisungen: D1PreparedStatement[] = [
			this.events.statement({ source: "nutzer", kind: "plattform_umgestellt", releaseId: zielId, alt: lage.ziel_platform, neu: lage.alt_platform, detail: "Rückgängig" }),
			this.events.statement({ source: "nutzer", kind: "plattform_umgestellt", releaseId: altId, alt: lage.ziel_platform, neu: lage.alt_platform, detail: "Rückgängig" }),
		];
		const updates: number[] = [];
		const mit = (s: D1PreparedStatement) => {
			updates.push(anweisungen.length);
			anweisungen.push(s);
		};
		if (u.trophaeen.length > 0) mit(zurueck("trophy_progress", "np_communication_id", u.trophaeen));
		if (u.bewertung) mit(zurueck("play_status", null, []));
		if (u.eintraege.length > 0) mit(zurueck("plan_entry", "id", u.eintraege));
		if (u.durchsicht) mit(zurueck("review_queue", null, []));
		if (u.vermerk) mit(zurueck("ohne_besitz_vermerk", null, []));
		if (u.berechtigungen.length > 0) mit(zurueck("digital_entitlement", "id", u.berechtigungen));
		// Nur ein Release, das dieser Weg angelegt hat (sein Ereignis sagt es,
		// idx_event_release), und nur, wenn es nichts mehr traegt.
		const angelegtUndLeer =
			"EXISTS (SELECT 1 FROM game_event e WHERE e.release_id = release.id AND e.kind = 'release_angelegt' AND e.detail = 'durch Umstellen') " +
			`AND ${WAISE}`;
		anweisungen.push(
			this.events.insertSelect(
				"SELECT 'nutzer', release.game_id, release.id, g.title || ' (' || release.platform || ')', 'release_geloescht', NULL, NULL, NULL, 'Umstellen zurückgenommen' " +
					`FROM release JOIN game g ON g.id = release.game_id WHERE release.id = ? AND ${angelegtUndLeer}`,
				zielId,
			),
		);
		const loeschen = anweisungen.length;
		anweisungen.push(this.db.prepare(`DELETE FROM release WHERE id = ? AND ${angelegtUndLeer}`).bind(zielId));
		const ergebnisse = await this.db.batch(anweisungen);
		// Nur die UPDATEs zaehlen, nie die Protokollzeilen (8.5).
		return {
			zielGeloescht: geaendert(ergebnisse[loeschen]) > 0,
			zurueck: updates.reduce((n, i) => n + geaendert(ergebnisse[i]), 0),
		};
	}
}
