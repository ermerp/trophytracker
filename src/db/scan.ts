import type { IgdbMetadaten } from "../domain/igdb";
import { titelSchluessel, type Plattform } from "../domain/titel";
import type { EventRepository } from "./events";
import type { IgdbRepository } from "./igdb";
import { exemplarErgebnis, type OwnershipRepository } from "./ownership";
import type { PlanKurz, PlanRepository } from "./plan";

/**
 * Alle Spiele einer Huelle (Nachtrag f1h): die Releases, deren Disc diesen
 * Code traegt, und das Release des Mappings - zwei Index-Lookups
 * (idx_physical_copy_ean aus Migration 0042, Primaerschluessel von
 * ean_mapping) als UNION, kein OR. Das Mapping-Release steht vorn.
 * Exportiert fuer `test/lesekosten.spec.ts`.
 */
export const HUELLE_SQL =
	"SELECT r.id AS release_id, r.game_id, g.title, r.platform, g.cover_url, " +
	"(SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare, " +
	"(r.id = (SELECT release_id FROM ean_mapping WHERE ean = ?1)) AS ist_mapping " +
	"FROM release r JOIN game g ON g.id = r.game_id " +
	"WHERE r.id IN (SELECT release_id FROM physical_copy WHERE ean = ?1 UNION SELECT release_id FROM ean_mapping WHERE ean = ?1) " +
	"ORDER BY ist_mapping DESC, g.sort_title, r.platform";

/**
 * Die Disc ohne Code an einem Release (Nachtrag f2a): ihre Id, wenn dort
 * Discs stehen und keine einen Code traegt, sonst NULL - ohne Disc auch
 * NULL (MIN ueber keine Zeile). Eine Unterabfrage ueber
 * idx_physical_copy_release; `release` ist der Ausdruck fuer die Release-Id.
 */
const discOhneCode = (release: string) =>
	`(SELECT CASE WHEN COUNT(p.ean) = 0 THEN MIN(p.id) END FROM physical_copy p WHERE p.release_id = ${release}) AS disc_ohne_code`;

/**
 * Lage der Ziele eines Zuordnens, bevor etwas geschrieben wird (Nachtrag
 * f1h): je Release Spiel, Titel, ob schon eine Disc steht und - seit
 * Nachtrag f2a - welche Disc dort keinen Code traegt. Ueber den
 * Primaerschluessel und idx_physical_copy_release. Exportiert fuer
 * `test/lesekosten.spec.ts`.
 */
export const zielReleasesSql = (n: number) =>
	"SELECT r.id AS release_id, r.game_id, g.title, r.platform, g.cover_url, " +
	"EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = r.id) AS disc, " +
	`${discOhneCode("r.id")} ` +
	`FROM release r JOIN game g ON g.id = r.game_id WHERE r.id IN (${Array.from({ length: n }, () => "?").join(",")})`;

/**
 * Dasselbe fuer ein Ziel "Spiel + Plattform": das Release, das
 * `releaseFuerPlattform` nehmen wuerde (ohne Edition und Region, das
 * kleinste), oder keines - dann entsteht es erst beim Zuordnen. Ueber den
 * Primaerschluessel von game und idx_release_game.
 */
export const ZIEL_SPIEL_SQL =
	"SELECT g.id AS game_id, g.title, g.cover_url, " +
	"(SELECT r.id FROM release r WHERE r.game_id = g.id AND r.platform = ?2 AND r.edition IS NULL AND r.region IS NULL ORDER BY r.id LIMIT 1) AS release_id, " +
	"EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = " +
	"(SELECT r.id FROM release r WHERE r.game_id = g.id AND r.platform = ?2 AND r.edition IS NULL AND r.region IS NULL ORDER BY r.id LIMIT 1)) AS disc, " +
	`${discOhneCode("(SELECT r.id FROM release r WHERE r.game_id = g.id AND r.platform = ?2 AND r.edition IS NULL AND r.region IS NULL ORDER BY r.id LIMIT 1)")} ` +
	"FROM game g WHERE g.id = ?1";

/**
 * Dasselbe fuer ein Ziel "IGDB-Eintrag + Plattform" (Nachtrag f1j): das
 * Spiel der Sammlung mit dieser IGDB-Id (das erste, wie `spielNachIgdbId`)
 * und sein Release auf der Plattform. Keine Zeile: Das Spiel entsteht erst
 * beim Zuordnen. Ueber idx_game_igdb und idx_release_game.
 */
export const ZIEL_IGDB_SQL =
	"SELECT g.id AS game_id, g.title, g.cover_url, " +
	"(SELECT r.id FROM release r WHERE r.game_id = g.id AND r.platform = ?2 AND r.edition IS NULL AND r.region IS NULL ORDER BY r.id LIMIT 1) AS release_id, " +
	"EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = " +
	"(SELECT r.id FROM release r WHERE r.game_id = g.id AND r.platform = ?2 AND r.edition IS NULL AND r.region IS NULL ORDER BY r.id LIMIT 1)) AS disc, " +
	`${discOhneCode("(SELECT r.id FROM release r WHERE r.game_id = g.id AND r.platform = ?2 AND r.edition IS NULL AND r.region IS NULL ORDER BY r.id LIMIT 1)")} ` +
	"FROM game g WHERE g.igdb_id = ?1 ORDER BY g.id LIMIT 1";

/**
 * Die naechsten Ids fuer Spiel und Release, die ein Zug selbst anlegt
 * (Nachtrag f1j) - dasselbe Muster wie das Uebernehmen eines Kaufs (Stufe
 * 18t-b): Mit vergebener Id stehen Spiel, Release und Disc in EINEM Batch.
 * Laeuft dazwischen ein anderer Schreiber, scheitert das INSERT am
 * Primaerschluessel, und der ganze Batch entsteht nicht. Zwei Lookups am
 * Ende des Primaerschluessels.
 */
export const NAECHSTE_IDS_SQL =
	"SELECT (SELECT COALESCE(MAX(id), 0) + 1 FROM game) AS spiel, (SELECT COALESCE(MAX(id), 0) + 1 FROM release) AS release";

/**
 * Mehr Anweisungen schickt ein Zuordnen nicht in einen Batch: D1 dokumentiert
 * 50 Abfragen je Aufruf auf dem Free Tier (CLAUDE.md). Ein neues Spiel aus
 * IGDB kostet mit seiner Disc elf, ein vorhandenes Release vier, ein Code
 * an einer Disc ohne Code zwei (Nachtrag f2a).
 */
export const HOECHSTENS_ANWEISUNGEN = 50;

/** Der Zug braeuchte mehr Anweisungen, als ein Batch tragen darf - es ist nichts geschrieben. */
export class ZuVieleAnweisungen extends Error {
	constructor(readonly anzahl: number) {
		super(`Zu viele Spiele auf einmal (${anzahl} Anweisungen, höchstens ${HOECHSTENS_ANWEISUNGEN}) – bitte in zwei Zügen erfassen.`);
	}
}

export type HuelleZeile = {
	release_id: number;
	game_id: number;
	title: string;
	platform: Plattform;
	cover_url: string | null;
	exemplare: number;
};

export type ZielZeile = {
	release_id: number | null;
	game_id: number;
	title: string;
	platform: Plattform;
	cover_url: string | null;
	disc: number;
	/** Die Disc des Release, die keinen Code traegt (Nachtrag f2a) - null: keine Disc oder eine mit Code. */
	disc_ohne_code: number | null;
};

/** Ein Ziel "IGDB-Eintrag", den die Sammlung noch nicht kennt - das Spiel entsteht beim Zuordnen (Nachtrag f1j). */
export type ZielNeu = { neu: "igdb"; igdb_id: number; platform: Plattform };

export type ZielEingabe =
	| { releaseId: number }
	| { spielId: number; plattform: Plattform }
	| { igdbId: number; plattform: Plattform };

/**
 * Eine Disc eines Zugs: entweder eine, die `huelleErfassen` anlegt, mit den
 * Absichten, die sie erledigt - oder (Nachtrag f2a) eine, die schon steht und
 * keinen Code traegt (`codeAn`: ihre Id); sie bekommt den Code, sonst nichts.
 */
export type HuellenDisc = { releaseId: number; erledigen: readonly PlanKurz[] } | { releaseId: number; codeAn: number };

/**
 * Was ein Zug ausser den Discs anlegt (Nachtrag f1j), mit vergebenen Ids
 * (`NAECHSTE_IDS_SQL`): Releases an vorhandenen Spielen und neue Spiele aus
 * IGDB samt ihrem Release.
 */
export type HuellenNeu = {
	releases: ReadonlyArray<{ id: number; gameId: number; plattform: Plattform }>;
	spiele: ReadonlyArray<{ id: number; releaseId: number; plattform: Plattform; titel: string; igdb: IgdbMetadaten }>;
};

/** Stufe 1 der Kette (9.2): der Code ist schon einem Release zugeordnet. */
export type MappingTreffer = {
	release_id: number;
	game_id: number;
	title: string;
	platform: Plattform;
	cover_url: string | null;
	/** Exemplare an diesem Release - "im Regal ×n" in der Oberflaeche. */
	exemplare: number;
};

/** Stufe 2 der Kette: ein Haendlerangebot kennt Titel und Plattform (ab Stufe 20 gefuellt). */
export type AngebotTreffer = {
	title_raw: string;
	platform_raw: string | null;
};

export type OffenerScan = {
	ean: string;
	scan_count: number;
	first_seen_at: string;
	last_seen_at: string;
	/** Titelvorschlag einer EAN-Quelle (Stufe 17b); null, solange keiner vorliegt. */
	title_raw: string | null;
	title_source: string | null;
	checked_at: string | null;
};

/**
 * Barcode-Erfassung (Abschnitt 9, Stufe 17): Zuordnungstabelle `ean_mapping`.
 * Offene Scans gibt es seit Stufe 17d nicht mehr; ihre Tabelle hat
 * Migration 0044 entfernt (Nachtrag f1k, 9.3).
 * Die Disc selbst legt OwnershipRepository.addPhysicalCopy an - mit dem
 * Protokolleintrag; hier entsteht kein game_event, weil das Mapping
 * dieselbe Nutzerentscheidung ist wie das Exemplar.
 *
 * Beide Auflösungen sind Index-Lookups (ean ist Primaerschluessel,
 * idx_market_offer_ean); die Titelsuche der Stufe 3 laeuft ueber die
 * gemessene Abfrage von GET /api/games.
 */
export class ScanRepository {
	constructor(
		private readonly db: D1Database,
		private readonly ownership: OwnershipRepository,
		private readonly plan: PlanRepository,
		private readonly events: EventRepository,
		private readonly igdb: IgdbRepository,
	) {}

	/**
	 * Stufe 1 und 2 der Kette und - seit Nachtrag f1h - alle Spiele der
	 * Huelle, in einem Batch. Die Huelle ist bei einem unbekannten Code leer
	 * und kostet dann zwei leere Index-Lookups.
	 */
	async aufloesen(ean: string): Promise<{ mapping: MappingTreffer | null; angebot: AngebotTreffer | null; huelle: HuelleZeile[] }> {
		const [m, a, h] = await this.db.batch([
			this.db
				.prepare(
					"SELECT r.id AS release_id, r.game_id, g.title, r.platform, g.cover_url, " +
						"(SELECT COUNT(*) FROM physical_copy p WHERE p.release_id = r.id) AS exemplare " +
						"FROM ean_mapping e JOIN release r ON r.id = e.release_id JOIN game g ON g.id = r.game_id " +
						"WHERE e.ean = ?",
				)
				.bind(ean),
			this.db
				.prepare("SELECT title_raw, platform_raw FROM market_offer WHERE ean = ? ORDER BY id LIMIT 1")
				.bind(ean),
			this.db.prepare(HUELLE_SQL).bind(ean),
		]);
		return {
			mapping: (m.results[0] as MappingTreffer | undefined) ?? null,
			angebot: (a.results[0] as AngebotTreffer | undefined) ?? null,
			huelle: h.results as HuelleZeile[],
		};
	}

	/**
	 * Die Lage aller Ziele eines Zuordnens in EINEM Batch (Nachtrag f1h) -
	 * vor jedem Schreiben, damit ein `409` den ganzen Zug abbricht, bevor
	 * etwas entsteht. Ergebnis je Ziel in der Reihenfolge der Eingabe; `null`,
	 * wenn Release oder Spiel fehlen. Ein Ziel "IGDB-Eintrag" (Nachtrag f1j)
	 * ist das Spiel der Sammlung mit dieser IGDB-Id oder - kennt sie keines -
	 * ein `ZielNeu`. Sobald ein Ziel etwas anlegen koennte, liest derselbe
	 * Batch die naechsten Ids (`NAECHSTE_IDS_SQL`).
	 */
	async zielLage(
		ziele: readonly ZielEingabe[],
	): Promise<{ lage: Array<ZielZeile | ZielNeu | null>; naechste: { spiel: number; release: number } | null }> {
		const releaseIds = ziele.flatMap((z) => ("releaseId" in z ? [z.releaseId] : []));
		const anweisungen: D1PreparedStatement[] = [];
		if (releaseIds.length > 0) anweisungen.push(this.db.prepare(zielReleasesSql(releaseIds.length)).bind(...releaseIds));
		for (const z of ziele) {
			if ("spielId" in z) anweisungen.push(this.db.prepare(ZIEL_SPIEL_SQL).bind(z.spielId, z.plattform));
			else if ("igdbId" in z) anweisungen.push(this.db.prepare(ZIEL_IGDB_SQL).bind(z.igdbId, z.plattform));
		}
		const mitIds = ziele.some((z) => !("releaseId" in z));
		if (mitIds) anweisungen.push(this.db.prepare(NAECHSTE_IDS_SQL));
		const ergebnisse = anweisungen.length > 0 ? await this.db.batch(anweisungen) : [];
		const nachRelease = new Map(
			releaseIds.length > 0 ? (ergebnisse[0].results as ZielZeile[]).map((r) => [r.release_id, r] as const) : [],
		);
		let k = releaseIds.length > 0 ? 1 : 0;
		const lage = ziele.map((z): ZielZeile | ZielNeu | null => {
			if ("releaseId" in z) return nachRelease.get(z.releaseId) ?? null;
			const zeile = ergebnisse[k++].results[0] as Omit<ZielZeile, "platform"> | undefined;
			if (zeile) return { ...zeile, platform: z.plattform };
			return "igdbId" in z ? { neu: "igdb", igdb_id: z.igdbId, platform: z.plattform } : null;
		});
		const naechste = mitIds ? (ergebnisse[ergebnisse.length - 1].results[0] as { spiel: number; release: number }) : null;
		return { lage, naechste };
	}

	/**
	 * Die Discs EINER Huelle in EINEM Batch (Nachtrag f1h, seit f1j mit allem,
	 * was der Zug anlegt). Reihenfolge:
	 *
	 * 1. je neues Spiel aus IGDB: das Spiel, sein Release, `spiel_angelegt`
	 *    (hinter dem INSERT, damit das Label den Titel findet), dann die
	 *    Verknuepfung (`verknuepfenAnweisungen`, dieselbe wie beim Anlegen
	 *    ueber `POST /api/games` und beim Uebernehmen eines Kaufs);
	 * 2. je neues Release an einem vorhandenen Spiel das Release und
	 *    `release_angelegt` (wie `releaseFuerPlattform`, Detail `scan`);
	 * 3. je Release die Disc mit Code und Protokoll (`exemplarAnweisungen`,
	 *    mit Disc-Fassung `unbekannt -> ja`) - oder, steht dort schon eine
	 *    Disc ohne Code (Nachtrag f2a), deren Ereignis und der Code an ihr
	 *    (`codeAnhaengenAnweisungen`, nur solange sie keinen traegt);
	 * 4. je neue Disc das Erledigen ihrer Kauf- und Wunscheintraege mit
	 *    Ereignis - eine Disc, die schon stand, erledigt nichts: Ihr Besitz
	 *    war schon erfasst;
	 * 5. das Mapping auf `mappingRelease` - mit `mappingBehalten` nur, wenn der
	 *    Code noch keines hat (`ON CONFLICT DO NOTHING`, "+ weiteres Spiel
	 *    dieser Huelle", Nachtrag f1j).
	 *
	 * Ein Batch ist eine Transaktion: Scheitert eine Anweisung, entsteht
	 * nichts davon - kein Spiel ohne Disc, keine Disc ohne ihre erledigten
	 * Absichten, kein Mapping ohne Disc, kein nachgetragener Code ohne die
	 * uebrigen Discs des Zugs. Hat eine Disc zwischen Lage und Batch einen
	 * Code bekommen, schreibt nur ihr Schritt nichts (`codeNachgetragen: false`). Bis f1i legte die Route ein fehlendes
	 * Release vorher an; es blieb nach einem Fehlschlag ohne Disc stehen.
	 * Braeuchte der Zug mehr als `HOECHSTENS_ANWEISUNGEN`, wird nichts
	 * geschickt (`ZuVieleAnweisungen`).
	 */
	async huelleErfassen(
		ean: string,
		discs: readonly HuellenDisc[],
		mappingRelease: number,
		neu: HuellenNeu = { releases: [], spiele: [] },
		mappingBehalten = false,
	): Promise<Array<{ releaseId: number; id: number; physischStatusGesetzt: boolean; erledigt: number; codeNachgetragen: boolean }>> {
		const anweisungen: D1PreparedStatement[] = [];
		for (const s of neu.spiele) {
			anweisungen.push(
				this.db.prepare("INSERT INTO game (id, title, sort_title) VALUES (?, ?, ?)").bind(s.id, s.titel, titelSchluessel(s.titel)),
				this.db.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)").bind(s.releaseId, s.id, s.plattform),
				this.events.statement({ source: "nutzer", kind: "spiel_angelegt", releaseId: s.releaseId, detail: "aus einer Collection" }),
				...this.igdb.verknuepfenAnweisungen(s.id, s.igdb, "manuell"),
			);
		}
		for (const r of neu.releases) {
			anweisungen.push(
				this.db.prepare("INSERT INTO release (id, game_id, platform) VALUES (?, ?, ?)").bind(r.id, r.gameId, r.plattform),
				this.events.statement({ source: "nutzer", kind: "release_angelegt", releaseId: r.id, neu: r.plattform, detail: "scan" }),
			);
		}
		const ab: number[] = [];
		for (const d of discs) {
			ab.push(anweisungen.length);
			anweisungen.push(
				...("codeAn" in d ? this.ownership.codeAnhaengenAnweisungen(d.codeAn, ean) : this.ownership.exemplarAnweisungen(d.releaseId, { ean }, "scan")),
			);
		}
		const erledigtAb: Array<{ ab: number; n: number }> = [];
		for (const d of discs) {
			const a = "codeAn" in d ? [] : this.plan.erledigenAnweisungen(d.erledigen, "besitz");
			erledigtAb.push({ ab: anweisungen.length, n: a.length / 2 });
			anweisungen.push(...a);
		}
		anweisungen.push(...this.mappingAnweisungen(ean, mappingRelease, "manuell", mappingBehalten));
		if (anweisungen.length > HOECHSTENS_ANWEISUNGEN) throw new ZuVieleAnweisungen(anweisungen.length);
		const ergebnisse = await this.db.batch(anweisungen);
		return discs.map((d, i) => {
			const e = erledigtAb[i];
			// Nur die UPDATEs zaehlen (jede zweite Anweisung), nicht die Protokollzeilen.
			let erledigt = 0;
			for (let j = 0; j < e.n; j++) erledigt += ergebnisse[e.ab + 2 * j + 1].meta.changes ?? 0;
			// Code an einer Disc, die schon stand: nur das UPDATE zaehlt (Index 1), nicht das Ereignis davor.
			if ("codeAn" in d) {
				return { releaseId: d.releaseId, id: d.codeAn, physischStatusGesetzt: false, erledigt, codeNachgetragen: (ergebnisse[ab[i] + 1].meta.changes ?? 0) > 0 };
			}
			return { releaseId: d.releaseId, ...exemplarErgebnis(ergebnisse, ab[i]), erledigt, codeNachgetragen: false };
		});
	}

	/**
	 * Code einem Release zuordnen. Ein vorhandenes Mapping wird ueberschrieben:
	 * Das ist die Korrektur einer Nutzerentscheidung durch den Nutzer, kein
	 * automatischer Prozess.
	 */
	async zuordnen(ean: string, releaseId: number, quelle: "manuell" | "feed" = "manuell"): Promise<void> {
		await this.db.batch(this.mappingAnweisungen(ean, releaseId, quelle));
	}

	/** `behalten`: ein vorhandenes Mapping bleibt, wie es ist (Nachtrag f1j). */
	private mappingAnweisungen(ean: string, releaseId: number, quelle: "manuell" | "feed", behalten = false): D1PreparedStatement[] {
		return [
			this.db
				.prepare(
					"INSERT INTO ean_mapping (ean, release_id, source) VALUES (?, ?, ?) " +
						(behalten ? "ON CONFLICT(ean) DO NOTHING" : "ON CONFLICT(ean) DO UPDATE SET release_id = excluded.release_id, source = excluded.source"),
				)
				.bind(ean, releaseId, quelle),
		];
	}

	/** Titel und Plattform eines Releases fuer die Antwort nach dem Zuordnen; null, wenn es fehlt. */
	async releaseKopf(releaseId: number): Promise<{ game_id: number; title: string; platform: Plattform } | null> {
		return this.db
			.prepare("SELECT r.game_id, g.title, r.platform FROM release r JOIN game g ON g.id = r.game_id WHERE r.id = ?")
			.bind(releaseId)
			.first<{ game_id: number; title: string; platform: Plattform }>();
	}


	async mappingLoeschen(ean: string): Promise<boolean> {
		const r = await this.db.prepare("DELETE FROM ean_mapping WHERE ean = ?").bind(ean).run();
		return (r.meta.changes ?? 0) > 0;
	}




}
