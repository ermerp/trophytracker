import type { SpielzeitPlattform } from "../domain/psn-besitz";
import { zeilen } from "./baustein";
import { ERFUELLT_DURCH } from "./erfuellt";
import type { EventRepository } from "./events";
import type { PlanRepository } from "./plan";

/** Berechtigungen je INSERT: zwei Binds je Zeile, D1 erlaubt 100 je Statement. */
const BERECHTIGUNGEN_JE_STUECK = 45;
/** Offene Kaeufe je Upsert: acht Binds je Zeile (Stufe 18t). */
const OFFENE_JE_UPSERT = 12;
/** Offene Kaeufe je DELETE: zwei Binds je Zeile (Schluessel und Plattform). */
const OFFENE_JE_DELETE = 45;

/** Ein Kauf von Sony, zu dem die Sammlung kein eindeutiges Release kennt (Stufe 18t). */
export type OffenerKauf = {
	entitlementId: string;
	platform: string;
	/** Sonys Rohname, nie normalisiert. */
	titel: string;
	productId: string | null;
	conceptId: string | null;
	titleId: string | null;
};

/**
 * Spielzeit und digitaler Besitz aus PSN (Abschnitt 7.7, Stufe 18c).
 *
 * `psn_played_title` ist gebaut wie `trophy_progress`: Sonys Rohwerte stehen
 * fuer sich, `release_id` ist die Zuordnung und bleibt korrigierbar. Ein
 * Titel ohne Treffer in der Sammlung bleibt liegen - importiert wird nichts
 * (Entscheidung des Nutzers vom 21.09.2026).
 *
 * Bei den Berechtigungen trennt `herkunft` das Erkannte vom Erfassten: Was
 * der Nutzer selbst eingetragen hat, fasst hier nichts an.
 */

export type GespielterTitel = {
	titleId: string;
	name: string;
	platform: SpielzeitPlattform;
	spielzeitSekunden: number | null;
	spielzahl: number | null;
	erstesSpielAm: string | null;
	letztesSpielAm: string | null;
	releaseId: number | null;
};

/** Am Ende eines vollstaendigen Laufs: was seit Laufbeginn nicht mehr kam (Stufe 18t). */
export const UNGESEHENE_KAEUFE_LOESCHEN_SQL = "DELETE FROM psn_purchase_open WHERE last_seen_at < ?";

/** Gespielte Titel ohne Release (Nachtrag 18o-b) - exportiert fuer test/lesekosten.spec.ts. */
export const GESPIELTE_OHNE_RELEASE_SQL = "SELECT title_id, name, platform FROM psn_played_title WHERE release_id IS NULL";

export class BesitzRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
		private readonly plan: PlanRepository,
	) {}

	/**
	 * Eine Seite gespielter Titel schreiben.
	 *
	 * Die Zuordnung wird nur gesetzt, wenn sie neu ist - ein von Hand
	 * korrigiertes `release_id` bleibt stehen (dieselbe Regel wie bei
	 * `trophy_progress.release_id`, Abschnitt 4.1). Kein Ereignis: Spielzeit
	 * ist Fremddatum, das sich staendig aendert, und jede Aenderung zu
	 * protokollieren hiesse das Protokoll zu fluten (8.5).
	 */
	async spielzeitSchreiben(
		titel: readonly GespielterTitel[],
		zusatz: readonly D1PreparedStatement[] = [],
	): Promise<number> {
		if (titel.length === 0 && zusatz.length === 0) return 0;
		// Die ganze Seite in EINEM Batch (Stufe 18k; bis dahin ein Batch je
		// zwoelf Titel, 17 D1-Aufrufe je Seite). Je Anweisung zwoelf Zeilen
		// als `VALUES (…), (…)`: D1 erlaubt 100 gebundene Werte je Statement,
		// und hier sind es acht je Titel.
		//
		// `zusatz` (Stufe 18o) steht HINTER der Seite: Stand und Fehlerstatus
		// des Aufrufs. So rueckt der Stand nur vor, wenn die Seite steht, und
		// sie kosten keinen eigenen D1-Aufruf.
		//
		// Scheitert eine Anweisung, scheitert der Batch ganz - weder die Seite
		// noch der Stand sind dann geschrieben, der Schritt meldet "fehler",
		// und `spielzeitLauf` versucht dieselbe Seite im naechsten Aufruf
		// erneut. Halb geschrieben bleibt nichts; still steht nur die
		// Spielzeit, und nach drei Versuchen fuer diese Nacht.
		const stuecke: GespielterTitel[][] = [];
		for (let i = 0; i < titel.length; i += 12) stuecke.push(titel.slice(i, i + 12));
		const seite = stuecke.map((s) =>
			this.db
				.prepare(
					"INSERT INTO psn_played_title " +
						"(title_id, name, platform, play_duration_s, play_count, first_played_at, last_played_at, release_id, synced_at) " +
						`VALUES ${s.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))").join(", ")} ` +
						"ON CONFLICT(title_id) DO UPDATE SET " +
						"name = excluded.name, platform = excluded.platform, play_duration_s = excluded.play_duration_s, " +
						"play_count = excluded.play_count, first_played_at = excluded.first_played_at, " +
						"last_played_at = excluded.last_played_at, synced_at = excluded.synced_at, " +
						"release_id = COALESCE(psn_played_title.release_id, excluded.release_id)",
				)
				.bind(
					...s.flatMap((t) => [
						t.titleId,
						t.name,
						t.platform,
						t.spielzeitSekunden,
						t.spielzahl,
						t.erstesSpielAm,
						t.letztesSpielAm,
						t.releaseId,
					]),
				),
		);
		const ergebnisse = await this.db.batch([...seite, ...zusatz]);
		// Nur die Anweisungen der Seite zaehlen, nicht der Zusatz (8.5).
		return ergebnisse.slice(0, seite.length).reduce((summe, r) => summe + (r.meta.changes ?? 0), 0);
	}

	/**
	 * Die gespielten Titel ohne Release (Nachtrag 18o-b, 7.7) - ueber
	 * idx_played_release, so viele Zeilen wie Titel ohne Zuordnung. Name und
	 * Plattform sind Sonys Werte aus dem letzten Abruf.
	 */
	async gespielteOhneRelease(): Promise<Array<{ title_id: string; name: string; platform: string }>> {
		const { results } = await this.db
			.prepare(GESPIELTE_OHNE_RELEASE_SQL)
			.all<{ title_id: string; name: string; platform: string }>();
		return results;
	}

	/**
	 * Gespielte Titel lokal zuordnen, ohne Sony (Nachtrag 18o-b): Ein neues
	 * Release kann einem Titel ohne Zuordnung ein Ziel geben, und Name und
	 * Plattform stehen schon in der Tabelle.
	 *
	 * Anders als `spielzeitSchreiben` mit Ereignis `zugeordnet` (Quelle
	 * 'sync', `detail='spielzeit'`, Entscheidung des Nutzers vom 04.12.2026):
	 * Hier aendert sich keine Spielzeit, sondern nachtraeglich die Zuordnung -
	 * genau das, was das Protokoll fuer Trophaeenlisten festhaelt (8.5).
	 *
	 * Die Treffer gehen als EIN JSON-Wert hinein (`json_each`), nicht als
	 * Binds je Titel: So bleibt es bei einer Anweisung je Art, gleich wie
	 * viele Titel - D1 erlaubt 100 gebundene Werte je Statement und 50
	 * Anweisungen je Aufruf. Das `+` vor `release_id IS NULL` ist Absicht:
	 * Ohne es nimmt SQLite idx_played_release und liest je Treffer ALLE
	 * Titel ohne Release (gemessen am 04.12.2026 fuer den ganzen Aufruf bei
	 * 64 Titeln und 16 Treffern: 1 463 statt 406 Zeilen,
	 * test/lesekosten.spec.ts) - mit ihm je Treffer ein Lookup ueber den
	 * Primaerschluessel.
	 * Im Batch, in dieser Reihenfolge:
	 *
	 * 1. Das Protokoll, set-basiert mit DERSELBEN Bedingung wie das UPDATE
	 *    (Titel unter den Treffern, `release_id IS NULL`), davor - es sieht
	 *    nur, was das UPDATE gleich aendert. Ein Titel, den die Spitze in
	 *    der Zwischenzeit zugeordnet hat, bekommt kein Ereignis.
	 * 2. Das UPDATE. Ein gesetztes `release_id` ueberschreibt es nie
	 *    (`release_id IS NULL`, wie `COALESCE` in `spielzeitSchreiben`).
	 * 3. `zusatz` dahinter: der Stand des Schritts. Er rueckt nur vor, wenn
	 *    die Zuordnung steht.
	 *
	 * Scheitert eine Anweisung, scheitert der Batch ganz: keine Zuordnung,
	 * kein Ereignis, kein Stand. Der Aufrufer schreibt dann `{fehlerAm}` in
	 * einem eigenen Aufruf, und still steht nur die Zuordnung neuer Releases,
	 * bis zum naechsten Tag. Rueckgabe: die zugeordneten Titel, aus dem
	 * UPDATE allein (`meta.changes`), nie aus dem Protokoll.
	 */
	async spielzeitZuordnen(
		treffer: ReadonlyArray<{ titleId: string; releaseId: number }>,
		zusatz: readonly D1PreparedStatement[] = [],
	): Promise<number> {
		if (treffer.length === 0) {
			if (zusatz.length > 0) await this.db.batch([...zusatz]);
			return 0;
		}
		const json = JSON.stringify(treffer.map((t) => ({ t: t.titleId, r: t.releaseId })));
		const [, zuordnung] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'sync', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'zugeordnet', NULL, NULL, " +
					"p.name || ' (' || p.platform || ')', 'spielzeit' " +
					"FROM json_each(?) j JOIN psn_played_title p ON p.title_id = json_extract(j.value, '$.t') " +
					"JOIN release r ON r.id = json_extract(j.value, '$.r') JOIN game g ON g.id = r.game_id " +
					"WHERE +p.release_id IS NULL",
				json,
			),
			this.db
				.prepare(
					"UPDATE psn_played_title SET release_id = json_extract(j.value, '$.r') FROM json_each(?) j " +
						"WHERE psn_played_title.title_id = json_extract(j.value, '$.t') AND +psn_played_title.release_id IS NULL",
				)
				.bind(json),
			...zusatz,
		]);
		return zuordnung.meta.changes ?? 0;
	}

	/** Spielzeiten eines Spiels, fuer das Spieldetail. */
	async spielzeitenVonSpiel(gameId: number): Promise<Array<{ release_id: number; play_duration_s: number | null; play_count: number | null; first_played_at: string | null; last_played_at: string | null }>> {
		const { results } = await this.db
			.prepare(
				"SELECT p.release_id, p.play_duration_s, p.play_count, p.first_played_at, p.last_played_at " +
					"FROM psn_played_title p JOIN release r ON r.id = p.release_id WHERE r.game_id = ? AND p.release_id IS NOT NULL",
			)
			.bind(gameId)
			.all<{ release_id: number; play_duration_s: number | null; play_count: number | null; first_played_at: string | null; last_played_at: string | null }>();
		return results;
	}

	/**
	 * Die von PSN erkannten Berechtigungen einer Seite anlegen - in EINEM
	 * Batch (Stufe 18k-b). Bis dahin ein Batch je Eintrag; zusammen mit den
	 * Lookups waren das bis zu 150 Abfragen je Aufruf gegen die
	 * dokumentierten 50 (10.1).
	 *
	 * `ON CONFLICT DO NOTHING` ueber UNIQUE(release_id, source): Eine Zeile,
	 * die der Nutzer selbst angelegt hat, bleibt unveraendert - auch ihre
	 * Herkunft. Rueckgabe: die Releases, an denen eine Zeile ENTSTANDEN ist,
	 * aus `RETURNING` des INSERT allein - nie aus dem Protokoll.
	 *
	 * Je Quelle und Stueck vier Anweisungen, in dieser Reihenfolge: das
	 * Protokoll mit derselben Bedingung wie der INSERT (NOT EXISTS), davor,
	 * damit es nur Neues sieht (8.5); seit f1p Protokoll und UPDATE der
	 * Kauf- und Wunscheintraege, die die NEUE Berechtigung erfuellt
	 * (`ERFUELLT_DURCH` und dasselbe NOT EXISTS, `erledigt` in der Rueckgabe)
	 * - dann der INSERT. Bei 50 Kaeufen je Seite sind das hoechstens acht
	 * Anweisungen je Quelle. Scheitert eine Anweisung, scheitert der Batch
	 * ganz: Keine Berechtigung, kein erledigter Eintrag und kein Ereignis der
	 * Seite stehen da, der Schritt meldet "fehler", und der naechste Lauf
	 * holt dieselbe Seite neu (`besitzLauf` rueckt den Start dann nicht vor).
	 * Stillstehen kann dabei nur die Kaufliste.
	 */
	async berechtigungenErkennen(
		neu: {
			kauf: readonly number[];
			plus: readonly number[];
		},
		// Seit Stufe 18t: die offenen Kaeufe der Seite (`offeneKaeufeAnweisungen`),
		// HINTER den Berechtigungen - kein eigener D1-Aufruf. Sie gehen mit der
		// Seite unter, wenn eine Anweisung scheitert, und werden mit ihr neu
		// geholt.
		zusatz: readonly D1PreparedStatement[] = [],
	): Promise<{ kauf: number[]; plus: number[]; erledigt: number }> {
		const anweisungen: D1PreparedStatement[] = [];
		const inserts: Array<{ quelle: "kauf" | "plus"; index: number }> = [];
		const erledigt: number[] = [];
		for (const quelle of ["kauf", "plus"] as const) {
			const ids = [...new Set(neu[quelle])];
			// Zwei Binds je Zeile im INSERT, also hoechstens 45 Zeilen - D1
			// erlaubt 100 gebundene Werte je Statement. Eine Seite hat 50.
			for (let i = 0; i < ids.length; i += BERECHTIGUNGEN_JE_STUECK) {
				const stueck = ids.slice(i, i + BERECHTIGUNGEN_JE_STUECK);
				const platzhalter = stueck.map(() => "?").join(", ");
				anweisungen.push(
					// Protokoll mit Quelle 'sync' und Anlass 'psn'.
					this.events.insertSelect(
						"SELECT 'sync', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'berechtigung_angelegt', 'source', NULL, ?, 'psn' " +
							`FROM release r JOIN game g ON g.id = r.game_id WHERE r.id IN (${platzhalter}) ` +
							"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = ?)",
						quelle,
						...stueck,
						quelle,
					),
				);
				// Nachtrag f1p: Kauf und Wunsch an Releases, die diese neue
				// Berechtigung erfuellt (`ERFUELLT_DURCH`, Abschnitt 5) - VOR dem
				// INSERT, damit "neu" dieselbe Bedingung ist wie im Protokoll
				// davor (NOT EXISTS). Quelle 'sync', Anlass 'psn'.
				const erledigen = this.plan.erfuelltAnweisungen(
					stueck,
					`${ERFUELLT_DURCH(quelle, "r")} AND NOT EXISTS (SELECT 1 FROM digital_entitlement dn WHERE dn.release_id = r.id AND dn.source = '${quelle}')`,
					"sync",
					"psn",
				);
				anweisungen.push(...erledigen);
				erledigt.push(anweisungen.length - 1);
				inserts.push({ quelle, index: anweisungen.length });
				anweisungen.push(
					this.db
						.prepare(
							"INSERT INTO digital_entitlement (release_id, source, herkunft) VALUES " +
								stueck.map(() => "(?, ?, 'psn')").join(", ") +
								" ON CONFLICT(release_id, source) DO NOTHING RETURNING release_id",
						)
						.bind(...stueck.flatMap((id) => [id, quelle])),
				);
			}
		}
		const raus = { kauf: [] as number[], plus: [] as number[], erledigt: 0 };
		if (anweisungen.length === 0 && zusatz.length === 0) return raus;
		// Die Indizes in `inserts` zaehlen von vorn - der Zusatz verschiebt sie nicht.
		const ergebnisse = await this.db.batch([...anweisungen, ...zusatz]);
		for (const { quelle, index } of inserts) {
			for (const z of zeilen<{ release_id: number }>(ergebnisse[index])) raus[quelle].push(z.release_id);
		}
		// Nur die UPDATEs der erledigten Eintraege, nie ihr Protokoll (8.5).
		for (const i of erledigt) raus.erledigt += ergebnisse[i].meta.changes ?? 0;
		return raus;
	}

	/**
	 * Cross-Gen-Kauf (Nachtrag f1o, 7.7): am Kauf dieser Releases vermerken,
	 * welche Plattform er zusaetzlich abdeckt - als Anweisungen fuer den
	 * Schreib-Batch der Kaufliste-Seite, kein eigener D1-Aufruf.
	 *
	 * Die Vermerke gehen als EIN JSON-Wert hinein (`json_each`, wie
	 * `spielzeitZuordnen`): zwei Anweisungen, gleich wie viele Vermerke und
	 * Plattformen - D1 erlaubt 100 Binds je Statement. In dieser Reihenfolge:
	 * das Protokoll (`berechtigung_geaendert`, Quelle 'sync', Anlass 'psn') mit
	 * DERSELBEN Bedingung wie das UPDATE, davor (8.5), dann das UPDATE.
	 *
	 * Die Bedingung: `kauf`-Zeile, `auch_plattform IS NULL` (ein gesetzter
	 * Vermerk schreibt kein zweites Ereignis, ein anderer Wert wird nie
	 * ueberschrieben) und `auch_plattform_nein` nicht diese Plattform - die
	 * Ablehnung des Nutzers haelt, auch wenn sie zwischen Lese- und
	 * Schreib-Batch kam. Gesetzt wird an jeder `kauf`-Zeile, gleich welcher
	 * Herkunft; Quelle, Herkunft und Datum der Zeile bleiben unberuehrt.
	 *
	 * Der Aufrufer haengt sie HINTER die Berechtigungen: Ein Kauf, den
	 * dieselbe Seite erst anlegt, steht dann schon da. Je Release zaehlt der
	 * erste Vermerk.
	 */
	auchPlattformAnweisungen(vermerke: ReadonlyArray<{ releaseId: number; plattform: string }>): D1PreparedStatement[] {
		if (vermerke.length === 0) return [];
		const je = new Map<number, string>();
		for (const v of vermerke) if (!je.has(v.releaseId)) je.set(v.releaseId, v.plattform);
		const json = JSON.stringify([...je].map(([r, p]) => ({ r, p })));
		const bedingung =
			"d.release_id = json_extract(j.value, '$.r') AND d.source = 'kauf' AND d.auch_plattform IS NULL " +
			"AND d.auch_plattform_nein IS NOT json_extract(j.value, '$.p')";
		return [
			this.events.insertSelect(
				"SELECT 'sync', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'berechtigung_geaendert', 'auch_plattform', NULL, " +
					"json_extract(j.value, '$.p'), 'psn' " +
					`FROM json_each(?) j JOIN digital_entitlement d ON ${bedingung} ` +
					"JOIN release r ON r.id = d.release_id JOIN game g ON g.id = r.game_id",
				json,
			),
			this.db
				.prepare(
					"UPDATE digital_entitlement AS d SET auch_plattform = json_extract(j.value, '$.p') FROM json_each(?) j " +
						`WHERE ${bedingung}`,
				)
				.bind(json),
		];
	}

	/**
	 * Den Cross-Gen-Vermerk eines Kaufs von Hand setzen (Nachtrag f1o):
	 * "gilt nicht fuer X" und sein Rueckgaengig. Beide Spalten auf einmal,
	 * damit das Rueckgaengig den Stand VOR der Aktion vollstaendig herstellt -
	 * auch eine Ablehnung, die die Aktion ueberschrieben hat.
	 *
	 * Ein Batch, in dieser Reihenfolge: je Spalte das Protokoll
	 * (`berechtigung_geaendert`, Quelle 'nutzer') per `INSERT … SELECT` mit
	 * dem alten Wert aus der Zeile und der Bedingung "aendert sich", davor -
	 * bei Gleichheit kein Ereignis (8.5); `auch_plattform_nein` nur, wenn
	 * `auch_plattform` gleich bleibt, sonst stuenden fuer einen Handgriff zwei
	 * Saetze da. Dann das UPDATE. Scheitert eine Anweisung, steht nichts.
	 * Nur an einer `kauf`-Zeile; Rueckgabe `null`, wenn es die nicht gibt.
	 */
	async auchPlattformSetzen(
		berechtigungId: number,
		neu: { auchPlattform: string | null; auchPlattformNein: string | null },
	): Promise<{ vorher: { auchPlattform: string | null; auchPlattformNein: string | null } } | null> {
		const zeile = "FROM digital_entitlement d JOIN release r ON r.id = d.release_id JOIN game g ON g.id = r.game_id WHERE d.id = ? AND d.source = 'kauf'";
		const [vorher, , , geaendert] = await this.db.batch([
			this.db
				.prepare("SELECT auch_plattform, auch_plattform_nein FROM digital_entitlement WHERE id = ? AND source = 'kauf'")
				.bind(berechtigungId),
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'berechtigung_geaendert', 'auch_plattform', " +
					`d.auch_plattform, ?, NULL ${zeile} AND d.auch_plattform IS NOT ?`,
				neu.auchPlattform,
				berechtigungId,
				neu.auchPlattform,
			),
			this.events.insertSelect(
				"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'berechtigung_geaendert', 'auch_plattform_nein', " +
					`d.auch_plattform_nein, ?, NULL ${zeile} AND d.auch_plattform IS ? AND d.auch_plattform_nein IS NOT ?`,
				neu.auchPlattformNein,
				berechtigungId,
				neu.auchPlattform,
				neu.auchPlattformNein,
			),
			this.db
				.prepare("UPDATE digital_entitlement SET auch_plattform = ?, auch_plattform_nein = ? WHERE id = ? AND source = 'kauf'")
				.bind(neu.auchPlattform, neu.auchPlattformNein, berechtigungId),
		]);
		const alt = zeilen<{ auch_plattform: string | null; auch_plattform_nein: string | null }>(vorher)[0];
		if (!alt || (geaendert.meta.changes ?? 0) === 0) return null;
		return { vorher: { auchPlattform: alt.auch_plattform, auchPlattformNein: alt.auch_plattform_nein } };
	}

	/**
	 * Die offenen Kaeufe einer Kaufliste-Seite als Anweisungen fuer deren
	 * Schreib-Batch (Stufe 18t, 7.7). Kein Ereignis im Protokoll: Hier aendert
	 * sich keine Bewertung, keine Liste und kein Besitz, nur was Sony gerade
	 * nennt (8.5).
	 *
	 * In dieser Reihenfolge:
	 *
	 * 1. `treffer` loeschen - Kaeufe, die jetzt an genau einem Release haengen.
	 *    Ihre Berechtigung legt derselbe Batch davor an oder fand sie schon.
	 * 2. `merken` per Upsert: `first_seen_at` bleibt beim erneuten Sehen
	 *    stehen, alles andere kommt neu von Sony.
	 * 3. Nur am Ende eines vollstaendigen Laufs (`ungesehenVor`): loeschen, was
	 *    seit dem Laufbeginn nicht mehr kam - etwa ein erstatteter Kauf. Hinter
	 *    dem Upsert, sonst fiele die letzte Seite selbst darunter.
	 *
	 * 1 und 2 treffen verschiedene Schluessel, ihre Folge ist gleichgueltig.
	 * Scheitert eine Anweisung, scheitert der ganze Batch samt Berechtigungen
	 * (`berechtigungenErkennen`): Die Seite meldet "fehler", `besitzLauf`
	 * schreibt `{fehlerAm}`, und der naechste Aufruf beginnt den Lauf von
	 * vorn. Still steht dann nur die Kaufliste; die Tabelle behaelt den Stand
	 * des letzten geglueckten Batches.
	 */
	offeneKaeufeAnweisungen(o: {
		merken: readonly OffenerKauf[];
		treffer: ReadonlyArray<{ entitlementId: string; platform: string }>;
		/** Zeitpunkt der Seite im Format von `datetime('now')`. */
		jetzt: string;
		/** Laufbeginn - nur auf der letzten Seite eines vollstaendigen Laufs. */
		ungesehenVor?: string;
	}): D1PreparedStatement[] {
		const raus: D1PreparedStatement[] = [];
		// Doppelte Schluessel auf einer Seite wuerden den Upsert sprengen
		// ("cannot affect row a second time") - der letzte gewinnt.
		const merken = [...new Map(o.merken.map((k) => [`${k.entitlementId}\u0000${k.platform}`, k])).values()];
		for (let i = 0; i < o.treffer.length; i += OFFENE_JE_DELETE) {
			const stueck = o.treffer.slice(i, i + OFFENE_JE_DELETE);
			raus.push(
				this.db
					.prepare(
						"DELETE FROM psn_purchase_open WHERE (entitlement_id, platform) IN " +
							`(VALUES ${stueck.map(() => "(?, ?)").join(", ")})`,
					)
					.bind(...stueck.flatMap((t) => [t.entitlementId, t.platform])),
			);
		}
		for (let i = 0; i < merken.length; i += OFFENE_JE_UPSERT) {
			const stueck = merken.slice(i, i + OFFENE_JE_UPSERT);
			raus.push(
				this.db
					.prepare(
						"INSERT INTO psn_purchase_open " +
							"(entitlement_id, platform, title_name, product_id, concept_id, title_id, first_seen_at, last_seen_at) " +
							`VALUES ${stueck.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(", ")} ` +
							"ON CONFLICT(entitlement_id, platform) DO UPDATE SET " +
							"title_name = excluded.title_name, product_id = excluded.product_id, " +
							"concept_id = excluded.concept_id, title_id = excluded.title_id, last_seen_at = excluded.last_seen_at",
					)
					.bind(
						...stueck.flatMap((k) => [
							k.entitlementId,
							k.platform,
							k.titel,
							k.productId,
							k.conceptId,
							k.titleId,
							o.jetzt,
							o.jetzt,
						]),
					),
			);
		}
		if (o.ungesehenVor !== undefined) {
			raus.push(this.db.prepare(UNGESEHENE_KAEUFE_LOESCHEN_SQL).bind(o.ungesehenVor));
		}
		return raus;
	}

	/**
	 * Die PS+-Momentaufnahme abgleichen: Was PSN nicht mehr nennt, faellt
	 * weg (7.7).
	 *
	 * Nur eigene Zeilen (`herkunft = 'psn'`) und nur `plus` - ein Kauf
	 * verfaellt nicht, und Handeingetragenes bleibt unberuehrt. Der Aufrufer
	 * ruft das ausschliesslich nach einem VOLLSTAENDIGEN Durchlauf; ein
	 * Teil-Ergebnis darf nie zu einem Loeschen fuehren.
	 */
	async plusAufraeumen(gesehen: readonly number[]): Promise<number> {
		// Die Liste der gesehenen Releases kann lang sein; D1 erlaubt 100
		// gebundene Werte. Deshalb als Text, nicht als Bind - es sind eigene
		// ganze Zahlen aus der Datenbank, kein Fremdtext.
		const ids = gesehen.filter((n) => Number.isInteger(n)).join(",");
		const bedingung = ids === "" ? "" : ` AND release_id NOT IN (${ids})`;
		const [, geloescht] = await this.db.batch([
			this.events.insertSelect(
				"SELECT 'sync', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'berechtigung_geloescht', 'source', 'plus', NULL, 'psn' " +
					"FROM digital_entitlement d JOIN release r ON r.id = d.release_id JOIN game g ON g.id = r.game_id " +
					`WHERE d.source = 'plus' AND d.herkunft = 'psn'${bedingung.replace("release_id", "d.release_id")}`,
			),
			this.db.prepare(`DELETE FROM digital_entitlement WHERE source = 'plus' AND herkunft = 'psn'${bedingung}`),
		]);
		return geloescht.meta.changes ?? 0;
	}
}
