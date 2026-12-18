import type { PlayStatus } from "../domain/play-status";
import { SUCHE_SQL, suchbar, titelSchluessel, type Plattform } from "../domain/titel";
import { OHNE_CODE, type DISC_FILTER } from "./games";
import { HINTERGRUND_SPALTEN, type HintergrundZeile } from "./hintergrund";
import { AUSSER_SAMMLUNG_GEJOINT } from "./stats";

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

export const BESITZ_FILTER = ["physisch", "digital", "beide", "keins"] as const;
export const JA_NEIN = ["ja", "nein"] as const;
export const PLATIN_FILTER = ["ja", "nein", "nichtverfuegbar"] as const;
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
 * Das Lesen der Sammlung: Zuordnungstabelle, gefilterte Liste und Spieldetail.
 * Schreibt nichts - Anlegen, Zuordnen, Aendern und Loeschen stehen in games.ts.
 */
export class SammlungRepository {
	constructor(private readonly db: D1Database) {}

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
		const bedingungen: string[] = [`NOT ${SammlungRepository.AUSSER_SAMMLUNG}`];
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
				 WHERE r.game_id IN (${ids.map(() => "?").join(",")}) AND NOT ${SammlungRepository.AUSSER_SAMMLUNG}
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
}
