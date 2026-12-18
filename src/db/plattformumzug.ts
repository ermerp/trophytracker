import type { Plattform } from "../domain/titel";
import { ersteZeile, geaendert, zeilen } from "./baustein";
import type { EventRepository } from "./events";
import { WAISE } from "./games";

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

/** Plattform umstellen per Umzug und sein Rueckgaengig (Nachtrag f1z, Abschnitt 7.2). */
export class PlattformumzugRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
	) {}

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
