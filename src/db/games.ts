import { quelleAusMatch, type EreignisQuelle } from "../domain/ereignis";
import type { TrophyEintrag } from "../domain/gruppen";
import type { PlayStatus } from "../domain/play-status";
import { titelSchluessel, type Plattform } from "../domain/titel";
import { eins, einzeln, ersteZeile, geaendert, zeilen, type Baustein } from "./baustein";
import { DIGITAL_ERFUELLT } from "./erfuellt";
import type { PlanRepository } from "./plan";
import type { EventRepository } from "./events";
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

/** SQL zu `spieleNachSchluesseln` - exportiert fuer die Lesekosten-Messung. Hoechstens 100 Schluessel (D1-Bindegrenze). */
export const spieleNachSchluesselnSql = (n: number): string =>
	"SELECT g.id, g.title, g.sort_title, " +
	"(SELECT GROUP_CONCAT(r.platform) FROM release r WHERE r.game_id = g.id) AS plattformen " +
	`FROM game g WHERE g.sort_title IN (${Array.from({ length: n }, () => "?").join(",")}) ORDER BY g.id`;

export const DISC_FILTER = ["ja", "nein", "unbekannt"] as const;
export type DiscFassung = (typeof DISC_FILTER)[number];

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
export const WAISE =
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

	/** Eine einzelne Liste automatisch einem bestehenden Release zuordnen (7.2). */
	async listeZuordnen(npCommunicationId: string, releaseId: number): Promise<boolean> {
		const [, ergebnis] = await this.db.batch(this.zuordnungsStatements(npCommunicationId, releaseId, "automatisch"));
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
}
