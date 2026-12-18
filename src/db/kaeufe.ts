import type { IgdbMetadaten } from "../domain/igdb";
import { releaseDaAus, type ReleaseDa } from "../domain/kaeufe";
import { plattformenAus, titelSchluessel, type Plattform } from "../domain/titel";
import { geaendert, type Baustein } from "./baustein";
import { ERFUELLT_DURCH } from "./erfuellt";
import type { EventRepository } from "./events";
import type { GamesRepository } from "./games";
import type { IgdbRepository } from "./igdb";
import type { OwnershipRepository } from "./ownership";
import type { PlanArt, PlanKurz, PlanRepository, PlanZeile } from "./plan";

/**
 * Kaeufe ohne Spiel: ausblenden, zurueckholen, uebernehmen (Stufe 18t-b, 7.7).
 *
 * Die Liste selbst fuellt der Wochenlauf der Kaufliste (`BesitzRepository.
 * offeneKaeufeAnweisungen`, unveraendert seit 18t). Hier steht nur, was der
 * Nutzer damit tut - jeder Schreibweg mit seinem Ereignis im selben Batch
 * (8.5). Gefiltert wird beim LESEN: Ein ausgeblendeter Kauf bleibt in
 * psn_purchase_open stehen und der Wochenlauf schreibt ihn weiter fort, er
 * erscheint nur nicht mehr als offen. Ein uebernommener traegt sein Release
 * (Migration 0043).
 */

/** Hoechstens so viele Kaeufe je Ausblenden oder Einblenden - die ganze Liste vom 29.11.2026 (62) passt. */
export const KAEUFE_JE_AUFRUF = 100;
/** Schluessel je Anweisung: zwei Binds je Kauf, D1 erlaubt 100 je Statement. */
const SCHLUESSEL_JE_ANWEISUNG = 45;
/** Titelschluessel je Lookup: ein Bind je Schluessel. */
const SCHLUESSEL_JE_LOOKUP = 100;

export type KaufSchluessel = { entitlementId: string; platform: Plattform };

/**
 * Die offenen Kaeufe mit ihrem Sperrvermerk - exportiert, damit
 * `test/lesekosten.spec.ts` dieselbe Abfrage misst. Ein uebernommener Kauf
 * (`release_id` gesetzt) ist nicht mehr offen. Der Vermerk kommt ueber den
 * Primaerschluessel der Sperrliste.
 */
export const KAEUFE_OFFEN_SQL =
	"SELECT o.entitlement_id, o.platform, o.title_name, o.first_seen_at, o.concept_id IS NOT NULL AS hat_konzept, h.hidden_at " +
	"FROM psn_purchase_open o LEFT JOIN psn_purchase_hidden h ON h.entitlement_id = o.entitlement_id AND h.platform = o.platform " +
	"WHERE o.release_id IS NULL";

/**
 * Ausgeblendete Kaeufe, die Sony nicht mehr nennt - ihre Zeile in
 * psn_purchase_open ist fort, der Rohname steht in der Sperrliste. Ein
 * Lookup ueber den Primaerschluessel je Sperrzeile.
 */
export const KAEUFE_NUR_AUSGEBLENDET_SQL =
	"SELECT h.entitlement_id, h.platform, h.title_name, NULL AS first_seen_at, 0 AS hat_konzept, h.hidden_at " +
	"FROM psn_purchase_hidden h WHERE NOT EXISTS " +
	"(SELECT 1 FROM psn_purchase_open o WHERE o.entitlement_id = h.entitlement_id AND o.platform = h.platform)";

/**
 * Spiele zu Titelschluesseln, mit IGDB-Id und Plattformen - fuer "Spiel schon
 * da". Ueber idx_game_sort_title, die Plattformen ueber idx_release_game.
 * Exportiert fuer `test/lesekosten.spec.ts`.
 */
export const spieleZuSchluesselnSql = (n: number): string =>
	"SELECT g.id, g.title, g.sort_title, g.igdb_id, " +
	"(SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen " +
	`FROM game g WHERE g.sort_title IN (${Array.from({ length: n }, () => "?").join(",")}) ORDER BY g.id`;

/**
 * Wartende Trophaeenlisten (ohne Release) - ueber den Teilindex
 * idx_trophy_unmatched. Die Plattform ist bei Sony eine Liste ("PS4,PS5"),
 * verglichen wird deshalb erst in JS.
 */
export const WARTENDE_LISTEN_SQL = "SELECT np_communication_id, title_name, platform FROM trophy_progress WHERE release_id IS NULL";

/** Hoechstens so viele IGDB-Ids je Kandidaten-Lookup: ein Bind fuer die Plattform, D1 erlaubt 100. */
export const KANDIDATEN_IM_BESTAND_HOECHSTENS = 90;

/**
 * Die Spiele der Sammlung zu IGDB-Kandidaten, je Spiel die Releases auf der
 * Plattform des Kaufs mit "traegt schon `kauf`" (Nachtrag 18t-c, "Release
 * schon da"). Ersetzt fuer die Kandidaten-Route `spieleNachIgdbSql` - kein
 * zusaetzlicher D1-Aufruf. Je Id ein Lookup ueber idx_game_igdb, die
 * Releases ueber idx_release_game, die Berechtigung ueber den UNIQUE-Index
 * (release_id, source). LEFT JOIN: Ein Spiel ohne Release der Plattform
 * steht mit `release_id` NULL da. Exportiert fuer `test/lesekosten.spec.ts`.
 */
export const kandidatenImBestandSql = (n: number): string =>
	"SELECT g.id AS game_id, g.igdb_id, r.id AS release_id, (r.edition IS NULL AND r.region IS NULL) AS grund, " +
	"EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = 'kauf') AS hat_kauf " +
	"FROM game g LEFT JOIN release r ON r.game_id = g.id AND r.platform = ? " +
	`WHERE g.igdb_id IN (${Array.from({ length: n }, () => "?").join(",")}) ORDER BY g.id, r.id`;

/** Das Release, an dem ein Kauf vermerkt wird, mit seiner `kauf`-Berechtigung. Ueber Primaerschluessel und UNIQUE-Index. */
export const VERMERK_RELEASE_SQL =
	"SELECT r.id, r.game_id, r.platform, g.title, " +
	"(SELECT d.id FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = 'kauf') AS kauf_id, " +
	// Nachtrag f1p: Erfuellt ein Kauf hier Kauf und Wunsch (Disc-Fassung `nein`, Abschnitt 5)?
	`${ERFUELLT_DURCH("kauf", "r")} AS erfuellt_mit_kauf ` +
	"FROM release r JOIN game g ON g.id = r.game_id WHERE r.id = ?";

export type KandidatImBestand = { spielId: number; releaseDa: ReleaseDa | null };

/** Was vor dem Vermerken feststehen muss - in EINEM Lese-Batch. */
export type VermerkLage = {
	kauf: KaufZeile | null;
	release: { id: number; game_id: number; platform: string; title: string; kauf_id: number | null; erfuellt_mit_kauf: number } | null;
	/** Offene Eintraege am Release und am Spiel, Arten wie angefragt. */
	absichten: PlanZeile[];
};

/** Was das Zuruecknehmen eines Vermerks vorher liest. */
export type ZuruecknahmeLage = {
	kauf: KaufZeile | null;
	berechtigung: { id: number; release_id: number; source: string; herkunft: string } | null;
};

export type KaufListenZeile = {
	entitlement_id: string;
	platform: Plattform;
	title_name: string;
	first_seen_at: string | null;
	hat_konzept: number;
	hidden_at: string | null;
};

export type SpielZuKauf = { id: number; title: string; igdb_id: number | null; plattformen: Plattform[] };

/** Ein Kauf, wie das Uebernehmen und die Kandidatensuche ihn lesen. */
export type KaufZeile = {
	entitlement_id: string;
	platform: Plattform;
	title_name: string;
	product_id: string | null;
	release_id: number | null;
	ausgeblendet: number;
};

/** Was vor dem Uebernehmen feststehen muss - in EINEM Lese-Batch. */
export type UebernahmeLage = {
	kauf: KaufZeile | null;
	/** Wartende Listen mit dem Schluessel des Kaufs, die die Plattform des Kaufs nennen. */
	listen: Array<{ np_communication_id: string; title_name: string }>;
	/** Die Ids, die ein neues Spiel und ein neues Release bekommen. */
	naechsteSpielId: number;
	naechsteReleaseId: number;
	/** Das Ziel-Spiel (nach Id oder IGDB-Id), mit "Plattform schon belegt". */
	ziel: { id: number; title: string; belegt: number } | null;
};

/** Was das Uebernehmen schreibt; die Route hat alles davor entschieden. */
export type UebernahmePlan = {
	kauf: { entitlementId: string; platform: Plattform; productId: string | null };
	spiel: { neu: true; id: number; titel: string } | { neu: false; id: number };
	releaseId: number;
	liste: string | null;
	igdb: IgdbMetadaten | null;
	erledigen: readonly PlanKurz[];
};

export class KaeufeRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
		private readonly games: GamesRepository,
		private readonly igdb: IgdbRepository,
		private readonly ownership: OwnershipRepository,
		private readonly plan: PlanRepository,
	) {}

	/**
	 * Offene und ausgeblendete Kaeufe, dazu je Titelschluessel die Spiele der
	 * Sammlung (fuer "Spiel schon da"). Zwei D1-Aufrufe: der Lese-Batch der
	 * beiden Tabellen, dann der Lookup ueber die frisch berechneten Schluessel
	 * - nie ueber gespeicherte (CLAUDE.md, `sort_title` veraltet still).
	 */
	async liste(): Promise<{ zeilen: KaufListenZeile[]; spiele: Map<string, SpielZuKauf[]> }> {
		const [offen, nurAusgeblendet] = await this.db.batch<KaufListenZeile>([
			this.db.prepare(KAEUFE_OFFEN_SQL),
			this.db.prepare(KAEUFE_NUR_AUSGEBLENDET_SQL),
		]);
		const zeilen = [...(offen.results ?? []), ...(nurAusgeblendet.results ?? [])];
		const spiele = await this.spieleZuSchluesseln(zeilen.map((z) => titelSchluessel(z.title_name)));
		return { zeilen, spiele };
	}

	/** Spiele zu Titelschluesseln, in Stuecken zu 100 in einem Batch. */
	async spieleZuSchluesseln(schluessel: readonly string[]): Promise<Map<string, SpielZuKauf[]>> {
		const einmal = [...new Set(schluessel.filter((s) => s !== ""))];
		const raus = new Map<string, SpielZuKauf[]>();
		if (einmal.length === 0) return raus;
		const stuecke: string[][] = [];
		for (let i = 0; i < einmal.length; i += SCHLUESSEL_JE_LOOKUP) stuecke.push(einmal.slice(i, i + SCHLUESSEL_JE_LOOKUP));
		const ergebnisse = await this.db.batch<{ id: number; title: string; sort_title: string; igdb_id: number | null; plattformen: string | null }>(
			stuecke.map((s) => this.db.prepare(spieleZuSchluesselnSql(s.length)).bind(...s)),
		);
		for (const e of ergebnisse) {
			for (const z of e.results ?? []) {
				const liste = raus.get(z.sort_title) ?? [];
				liste.push({ id: z.id, title: z.title, igdb_id: z.igdb_id, plattformen: plattformenAus(z.plattformen ?? "") as Plattform[] });
				raus.set(z.sort_title, liste);
			}
		}
		return raus;
	}

	/**
	 * Kaeufe ausblenden (Mehrfachauswahl, Entscheidung des Nutzers vom
	 * 29.11.2026). Nur, was offen ist: Die Zeile muss in psn_purchase_open
	 * stehen (daher kommt der Rohname), darf nicht uebernommen und nicht
	 * schon ausgeblendet sein.
	 *
	 * Je Stueck zwei Anweisungen, in dieser Reihenfolge: das Protokoll mit
	 * DERSELBEN Bedingung wie der INSERT, davor (8.5) - dann der INSERT.
	 * Scheitert eine Anweisung, scheitert der ganze Batch: kein Kauf
	 * ausgeblendet, kein Ereignis; die Liste bleibt, wie sie war. Rueckgabe:
	 * die Zahl der neu ausgeblendeten Kaeufe, nur aus den INSERTs.
	 */
	async ausblenden(kaeufe: readonly KaufSchluessel[]): Promise<number> {
		const anweisungen: D1PreparedStatement[] = [];
		const inserts: number[] = [];
		for (const stueck of stuecke(kaeufe)) {
			const werte = stueck.flatMap((k) => [k.entitlementId, k.platform]);
			const bedingung =
				`WHERE (o.entitlement_id, o.platform) IN (VALUES ${stueck.map(() => "(?, ?)").join(", ")}) AND o.release_id IS NULL ` +
				"AND NOT EXISTS (SELECT 1 FROM psn_purchase_hidden h WHERE h.entitlement_id = o.entitlement_id AND h.platform = o.platform)";
			anweisungen.push(
				this.events.insertSelect(
					"SELECT 'nutzer', NULL, NULL, o.title_name || ' (' || o.platform || ')', 'kauf_ausgeblendet', NULL, NULL, 'ausgeblendet', NULL " +
						`FROM psn_purchase_open o ${bedingung}`,
					...werte,
				),
			);
			inserts.push(anweisungen.length);
			anweisungen.push(
				this.db
					.prepare(
						"INSERT INTO psn_purchase_hidden (entitlement_id, platform, title_name, hidden_at) " +
							`SELECT o.entitlement_id, o.platform, o.title_name, datetime('now') FROM psn_purchase_open o ${bedingung}`,
					)
					.bind(...werte),
			);
		}
		if (anweisungen.length === 0) return 0;
		const ergebnisse = await this.db.batch(anweisungen);
		return inserts.reduce((n, i) => n + (ergebnisse[i].meta.changes ?? 0), 0);
	}

	/**
	 * Ausgeblendete Kaeufe zurueckholen - auch das Rueckgaengig des
	 * Ausblendens. Das Ereignis VOR dem DELETE (es liest den Rohnamen aus der
	 * Zeile, die danach fort ist), mit derselben Bedingung. Scheitert eine
	 * Anweisung, bleibt alles ausgeblendet. Rueckgabe: nur die geloeschten
	 * Sperrzeilen.
	 */
	async einblenden(kaeufe: readonly KaufSchluessel[]): Promise<number> {
		const anweisungen: D1PreparedStatement[] = [];
		const deletes: number[] = [];
		for (const stueck of stuecke(kaeufe)) {
			const werte = stueck.flatMap((k) => [k.entitlementId, k.platform]);
			const treffer = `(entitlement_id, platform) IN (VALUES ${stueck.map(() => "(?, ?)").join(", ")})`;
			anweisungen.push(
				this.events.insertSelect(
					"SELECT 'nutzer', NULL, NULL, title_name || ' (' || platform || ')', 'kauf_ausgeblendet', NULL, 'ausgeblendet', NULL, NULL " +
						`FROM psn_purchase_hidden WHERE ${treffer}`,
					...werte,
				),
			);
			deletes.push(anweisungen.length);
			anweisungen.push(this.db.prepare(`DELETE FROM psn_purchase_hidden WHERE ${treffer}`).bind(...werte));
		}
		if (anweisungen.length === 0) return 0;
		const ergebnisse = await this.db.batch(anweisungen);
		return deletes.reduce((n, i) => n + (ergebnisse[i].meta.changes ?? 0), 0);
	}

	/**
	 * Ein Kauf fuer die Kandidatensuche: aus psn_purchase_open, sonst aus der
	 * Sperrliste (ein ausgeblendeter, den Sony nicht mehr nennt). Zwei
	 * Primaerschluessel-Lookups in einem Batch.
	 */
	async kauf(k: KaufSchluessel): Promise<KaufZeile | null> {
		const [offen, gesperrt] = await this.db.batch<KaufZeile>([
			this.db.prepare(KAUF_SQL).bind(k.entitlementId, k.platform),
			this.db
				.prepare(
					"SELECT entitlement_id, platform, title_name, NULL AS product_id, NULL AS release_id, 1 AS ausgeblendet " +
						"FROM psn_purchase_hidden WHERE entitlement_id = ? AND platform = ?",
				)
				.bind(k.entitlementId, k.platform),
		]);
		return offen.results?.[0] ?? gesperrt.results?.[0] ?? null;
	}

	/**
	 * Die Lage eines Uebernehmens in EINEM Batch: der Kauf, die wartenden
	 * Listen, die naechsten Ids und das Ziel-Spiel. Alles, woran ein `409`
	 * haengt, steht damit fest, bevor geschrieben wird.
	 *
	 * Die Ids: Spiel und Release bekommen `MAX(id) + 1` und werden im
	 * Schreib-Batch mit dieser Id angelegt. So koennen Ereignisse, Liste,
	 * Berechtigung und Verknuepfung im SELBEN Batch auf sie zeigen - ein
	 * Batch ist eine Transaktion, und ein halb uebernommener Kauf (Spiel ohne
	 * Release, Release ohne Berechtigung) entsteht nicht. Schreibt dazwischen
	 * ein anderer Aufruf dieselbe Id, scheitert der INSERT am Primaerschluessel
	 * und mit ihm der ganze Batch; die Route meldet `409`.
	 */
	async uebernahmeLage(
		k: KaufSchluessel,
		ziel: { gameId: number } | { igdbId: number } | null,
	): Promise<UebernahmeLage> {
		const anweisungen = [
			this.db.prepare(KAUF_SQL).bind(k.entitlementId, k.platform),
			this.db.prepare(WARTENDE_LISTEN_SQL),
			this.db.prepare("SELECT (SELECT COALESCE(MAX(id), 0) + 1 FROM game) AS spiel, (SELECT COALESCE(MAX(id), 0) + 1 FROM release) AS release"),
		];
		if (ziel !== null) {
			// Dieselbe Belegung wie `releaseAnlegen`: ohne Edition und Region.
			const spalte = "gameId" in ziel ? "g.id" : "g.igdb_id";
			anweisungen.push(
				this.db
					.prepare(
						"SELECT g.id, g.title, EXISTS (SELECT 1 FROM release r WHERE r.game_id = g.id AND r.platform = ? " +
							`AND r.edition IS NULL AND r.region IS NULL) AS belegt FROM game g WHERE ${spalte} = ? ORDER BY g.id LIMIT 1`,
					)
					.bind(k.platform, "gameId" in ziel ? ziel.gameId : ziel.igdbId),
			);
		}
		const [kauf, listen, ids, spiel] = await this.db.batch(anweisungen);
		const zeile = (kauf.results?.[0] as KaufZeile | undefined) ?? null;
		const schluessel = zeile ? titelSchluessel(zeile.title_name) : null;
		const naechste = ids.results?.[0] as { spiel: number; release: number };
		return {
			kauf: zeile,
			listen: ((listen.results ?? []) as Array<{ np_communication_id: string; title_name: string; platform: string }>)
				.filter((l) => schluessel !== null && titelSchluessel(l.title_name) === schluessel && plattformenAus(l.platform).includes(k.platform))
				.map(({ np_communication_id, title_name }) => ({ np_communication_id, title_name })),
			naechsteSpielId: naechste.spiel,
			naechsteReleaseId: naechste.release,
			ziel: (spiel?.results?.[0] as UebernahmeLage["ziel"] | undefined) ?? null,
		};
	}

	/**
	 * Einen Kauf uebernehmen - in EINEM Schreib-Batch, in dieser Reihenfolge:
	 *
	 * 1. bei `spiel.neu` das Spiel, dann das Release mit Sonys `productId` als
	 *    `psn_product_id`, dann das Ereignis (`spiel_angelegt` bzw.
	 *    `release_angelegt` - hinter dem INSERT, damit das Label den Titel
	 *    findet);
	 * 2. die wartende Trophaeenliste (`zuordnungsStatements`, nur wenn sie noch
	 *    frei ist - ein gesetztes `release_id` ueberschreibt kein Prozess);
	 * 3. die IGDB-Verknuepfung (`verknuepfenAnweisungen`) - HINTER der Liste:
	 *    Ein Spiel mit Liste behaelt seinen Titel (7.6), und die Regel fragt den
	 *    Stand zum Zeitpunkt der Anweisung. Ein neues Spiel ohne IGDB bekommt
	 *    stattdessen "gibt es bei IGDB nicht" (`ablehnenAnweisungen`);
	 * 4. die Berechtigung `kauf` (`berechtigungAnweisungen`, Herkunft `psn` -
	 *    Sony hat den Kauf genannt);
	 * 5. die erledigten Kauf- und Wunscheintraege (Abschnitt 5, `besitz`);
	 * 6. die Marke am Kauf (`release_id`), nur wenn er noch offen ist.
	 *
	 * Scheitert eine Anweisung, entsteht nichts davon: kein Spiel ohne
	 * Release, keine Berechtigung ohne Marke, kein erledigter Wunsch ohne
	 * Besitz. Der Kauf bleibt offen, und ein neuer Versuch liest eine neue
	 * Lage. Rueckgabe: die Id der Berechtigung, ob die Liste angehaengt und
	 * die Marke gesetzt wurde, und die Zahl erledigter Eintraege - jeweils aus
	 * der eigentlichen Anweisung, nie aus dem Protokoll.
	 */
	async uebernehmen(p: UebernahmePlan): Promise<{ berechtigungId: number | null; listeAngehaengt: boolean; markiert: boolean; erledigt: number }> {
		const a: D1PreparedStatement[] = [];
		if (p.spiel.neu) {
			a.push(this.db.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)").bind(p.spiel.id, p.spiel.titel, titelSchluessel(p.spiel.titel)));
		}
		a.push(
			this.db
				.prepare("INSERT INTO release (id, game_id, platform, psn_product_id) VALUES (?, ?, ?, ?)")
				.bind(p.releaseId, p.spiel.id, p.kauf.platform, p.kauf.productId),
		);
		a.push(
			p.spiel.neu
				? this.events.statement({ source: "nutzer", kind: "spiel_angelegt", releaseId: p.releaseId, detail: "aus einem PSN-Kauf" })
				: this.events.statement({ source: "nutzer", kind: "release_angelegt", releaseId: p.releaseId, neu: p.kauf.platform, detail: "aus einem PSN-Kauf" }),
		);
		let liste = -1;
		if (p.liste !== null) {
			a.push(...this.games.zuordnungsStatements(p.liste, p.releaseId, "manuell"));
			liste = a.length - 1;
		}
		if (p.igdb !== null) a.push(...this.igdb.verknuepfenAnweisungen(p.spiel.id, p.igdb, "manuell"));
		// Ein neues Spiel ausdruecklich ohne IGDB (`igdbId: null`, Entscheidung
		// des Nutzers vom 29.11.2026) ist "gibt es bei IGDB nicht" - sonst
		// suchte der naechste Abgleich es doch. Derselbe Baustein wie der Knopf.
		else if (p.spiel.neu) a.push(...this.igdb.ablehnenAnweisungen(p.spiel.id));
		a.push(...this.ownership.berechtigungAnweisungen(p.releaseId, "kauf", null, "psn", "psn_kauf"));
		const berechtigung = a.length - 1;
		const abschluss = this.abschlussBaustein(p);
		const e = await this.db.batch([...a, ...abschluss.anweisungen]);
		return {
			berechtigungId: (e[berechtigung].results?.[0] as { id: number } | undefined)?.id ?? null,
			listeAngehaengt: liste >= 0 && (e[liste].meta.changes ?? 0) > 0,
			...abschluss.lesen(e.slice(a.length)),
		};
	}

	/**
	 * Der Abschluss von Uebernehmen und Vermerken, hinter der Berechtigung: die
	 * erledigten Eintraege, zuletzt die Marke am Kauf (nur wenn er noch offen ist).
	 */
	private abschlussBaustein(p: {
		kauf: KaufSchluessel;
		releaseId: number;
		erledigen: readonly PlanKurz[];
	}): Baustein<{ markiert: boolean; erledigt: number }> {
		const marke = this.db
			.prepare("UPDATE psn_purchase_open SET release_id = ? WHERE entitlement_id = ? AND platform = ? AND release_id IS NULL")
			.bind(p.releaseId, p.kauf.entitlementId, p.kauf.platform);
		return {
			anweisungen: [...this.plan.erledigenAnweisungen(p.erledigen, "besitz"), marke],
			lesen: (e) => {
				let erledigt = 0;
				// Nur die UPDATEs (jede zweite Anweisung), nicht die Protokollzeilen davor.
				for (let i = 1; i < e.length - 1; i += 2) erledigt += geaendert(e[i]);
				return { markiert: geaendert(e[e.length - 1]) > 0, erledigt };
			},
		};
	}

	/**
	 * IGDB-Kandidaten im Bestand: je IGDB-Id das (erste) Spiel und, ob es auf
	 * der Plattform schon ein Release hat (`releaseDaAus`). Ein D1-Aufruf.
	 */
	async kandidatenImBestand(igdbIds: readonly number[], plattform: Plattform): Promise<Map<number, KandidatImBestand>> {
		const ids = [...new Set(igdbIds.filter((n) => Number.isInteger(n) && n > 0))].slice(0, KANDIDATEN_IM_BESTAND_HOECHSTENS);
		const raus = new Map<number, KandidatImBestand>();
		if (ids.length === 0) return raus;
		const { results } = await this.db
			.prepare(kandidatenImBestandSql(ids.length))
			.bind(plattform, ...ids)
			.all<{ game_id: number; igdb_id: number; release_id: number | null; grund: number; hat_kauf: number }>();
		const da = releaseDaAus(results);
		for (const z of results) {
			if (!raus.has(z.igdb_id)) raus.set(z.igdb_id, { spielId: z.game_id, releaseDa: da.get(z.game_id) ?? null });
		}
		return raus;
	}

	/** Die Lage des Vermerkens in EINEM Batch: Kauf, Release mit `kauf`-Berechtigung, offene Absichten. */
	async vermerkLage(k: KaufSchluessel, releaseId: number, absichtArten: readonly PlanArt[]): Promise<VermerkLage> {
		const [kauf, release, absichten] = await this.db.batch([
			this.db.prepare(KAUF_SQL).bind(k.entitlementId, k.platform),
			this.db.prepare(VERMERK_RELEASE_SQL).bind(releaseId),
			this.plan.offeneAmReleaseAnweisung(absichtArten, releaseId),
		]);
		return {
			kauf: (kauf.results?.[0] as KaufZeile | undefined) ?? null,
			release: (release.results?.[0] as VermerkLage["release"] | undefined) ?? null,
			absichten: (absichten.results ?? []) as PlanZeile[],
		};
	}

	/**
	 * Einen Kauf am VORHANDENEN Release vermerken (Nachtrag 18t-c) - in EINEM
	 * Schreib-Batch, in dieser Reihenfolge:
	 *
	 * 1. die Berechtigung `kauf` (`berechtigungAnweisungen`, Herkunft `psn`,
	 *    Anlass `psn_kauf`) - nur, wenn das Release noch keine traegt
	 *    (`neueBerechtigung`); sonst nichts, auch kein Ereignis;
	 * 2. die erledigten Kauf- und Wunscheintraege (Abschnitt 5, `besitz`);
	 * 3. die Marke am Kauf (`release_id`), nur wenn er noch offen ist.
	 *
	 * Kein Release, keine Liste, keine IGDB-Verknuepfung: Das Release hat
	 * seine Zuordnung schon. Scheitert eine Anweisung, entsteht nichts davon -
	 * der Kauf bleibt offen, keine Berechtigung, kein erledigter Wunsch.
	 * Trifft die Marke nichts (ein zweiter Tab war schneller), bleiben
	 * Berechtigung und Erledigtes trotzdem stehen; das ist der Stand, den
	 * auch der schnellere Tab hergestellt hat. Rueckgabe aus den eigentlichen
	 * Anweisungen, nie aus dem Protokoll.
	 */
	async vermerken(p: {
		kauf: KaufSchluessel;
		releaseId: number;
		neueBerechtigung: boolean;
		erledigen: readonly PlanKurz[];
	}): Promise<{ berechtigungId: number | null; markiert: boolean; erledigt: number }> {
		const a: D1PreparedStatement[] = [];
		let berechtigung = -1;
		if (p.neueBerechtigung) {
			a.push(...this.ownership.berechtigungAnweisungen(p.releaseId, "kauf", null, "psn", "psn_kauf"));
			berechtigung = a.length - 1;
		}
		const abschluss = this.abschlussBaustein(p);
		const e = await this.db.batch([...a, ...abschluss.anweisungen]);
		return {
			berechtigungId: berechtigung >= 0 ? ((e[berechtigung].results?.[0] as { id: number } | undefined)?.id ?? null) : null,
			...abschluss.lesen(e.slice(a.length)),
		};
	}

	/** Die Lage des Zuruecknehmens: der Kauf mit Marke und die genannte Berechtigung. Ein Batch. */
	async zuruecknahmeLage(k: KaufSchluessel, berechtigungId: number | null): Promise<ZuruecknahmeLage> {
		const anweisungen = [this.db.prepare(KAUF_SQL).bind(k.entitlementId, k.platform)];
		if (berechtigungId !== null) {
			anweisungen.push(this.db.prepare("SELECT id, release_id, source, herkunft FROM digital_entitlement WHERE id = ?").bind(berechtigungId));
		}
		const [kauf, berechtigung] = await this.db.batch(anweisungen);
		return {
			kauf: (kauf.results?.[0] as KaufZeile | undefined) ?? null,
			berechtigung: (berechtigung?.results?.[0] as ZuruecknahmeLage["berechtigung"] | undefined) ?? null,
		};
	}

	/**
	 * Das Rueckgaengig des Vermerkens (Nachtrag 18t-c): Das Release bleibt -
	 * es stand schon vorher da. Entfernt wird nur, was das Vermerken NEU
	 * angelegt hat: die eine Berechtigung, deren Id seine Antwort trug, und
	 * die Marke am Kauf.
	 *
	 * **Die gezielte Ausnahme von "PSN-Berechtigungen sind nicht von Hand
	 * loeschbar"** (`deleteDigitalEntitlement`, 7.7): Die Regel gilt, weil der
	 * naechste Lauf der Kaufliste eine solche Zeile ohnehin wieder anlegte.
	 * Hier legt er sie NICHT wieder an - der Kauf steht gerade deshalb in der
	 * Liste, weil der Lauf ihn keinem Release zuordnet. Die Zeile entstand aus
	 * dem Tipp des Nutzers, und ihr Rueckgaengig muss den Stand davor
	 * herstellen. Die Bedingung haelt die Ausnahme eng: genau diese Id, am
	 * markierten Release, Quelle `kauf`, Herkunft `psn`.
	 *
	 * Reihenfolge in EINEM Batch: das Ereignis `berechtigung_geloescht` mit
	 * DERSELBEN Bedingung wie das DELETE, davor (es liest das Label aus der
	 * Zeile, 8.5); das DELETE; die Marke zurueck (`release_id = NULL`, nur
	 * wenn sie noch auf dieses Release zeigt). Scheitert eine Anweisung,
	 * bleibt alles vermerkt, und ein neuer Versuch liest eine neue Lage.
	 */
	async zuruecknehmen(p: {
		kauf: KaufSchluessel;
		releaseId: number;
		berechtigungId: number | null;
	}): Promise<{ entfernt: boolean; geoeffnet: boolean }> {
		const a: D1PreparedStatement[] = [];
		let loeschen = -1;
		if (p.berechtigungId !== null) {
			const bedingung = "WHERE d.id = ? AND d.release_id = ? AND d.source = 'kauf' AND d.herkunft = 'psn'";
			a.push(
				this.events.insertSelect(
					"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'berechtigung_geloescht', 'source', d.source, NULL, 'psn_kauf_zurueck' " +
						`FROM digital_entitlement d JOIN release r ON r.id = d.release_id JOIN game g ON g.id = r.game_id ${bedingung}`,
					p.berechtigungId,
					p.releaseId,
				),
			);
			loeschen = a.length;
			a.push(
				this.db
					.prepare("DELETE FROM digital_entitlement WHERE id = ? AND release_id = ? AND source = 'kauf' AND herkunft = 'psn'")
					.bind(p.berechtigungId, p.releaseId),
			);
		}
		a.push(
			this.db
				.prepare("UPDATE psn_purchase_open SET release_id = NULL WHERE entitlement_id = ? AND platform = ? AND release_id = ?")
				.bind(p.kauf.entitlementId, p.kauf.platform, p.releaseId),
		);
		const e = await this.db.batch(a);
		return {
			entfernt: loeschen >= 0 && (e[loeschen].meta.changes ?? 0) > 0,
			geoeffnet: (e[e.length - 1].meta.changes ?? 0) > 0,
		};
	}
}

/** Der Kauf mit Sperrvermerk, ueber beide Primaerschluessel. */
const KAUF_SQL =
	"SELECT o.entitlement_id, o.platform, o.title_name, o.product_id, o.release_id, " +
	"EXISTS (SELECT 1 FROM psn_purchase_hidden h WHERE h.entitlement_id = o.entitlement_id AND h.platform = o.platform) AS ausgeblendet " +
	"FROM psn_purchase_open o WHERE o.entitlement_id = ? AND o.platform = ?";

/** Doppelte Schluessel einmal, dann in Stuecken zu SCHLUESSEL_JE_ANWEISUNG. */
function stuecke(kaeufe: readonly KaufSchluessel[]): KaufSchluessel[][] {
	const einmal = [...new Map(kaeufe.map((k) => [`${k.entitlementId}\u0000${k.platform}`, k])).values()];
	const raus: KaufSchluessel[][] = [];
	for (let i = 0; i < einmal.length; i += SCHLUESSEL_JE_ANWEISUNG) raus.push(einmal.slice(i, i + SCHLUESSEL_JE_ANWEISUNG));
	return raus;
}
