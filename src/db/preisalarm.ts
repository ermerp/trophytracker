import type { AlarmArt, AlarmAusgang, AlarmKanal, AlarmLage, AlarmReihe, Punkt } from "../domain/preisalarm";
import { GESEHEN_TAGE, istEntfallen } from "../domain/preisalarm";
import { letzterStoreWechsel, MELDUNG_VERWORFEN } from "./preise";

/**
 * Preisalarm (Stufe 20g): die Lage vor dem Schreiben, die Meldungen hinter
 * der Glocke und das Quittieren.
 *
 * Ob ein Preis meldet, entscheidet `src/domain/preisalarm.ts`. Hier steht nur,
 * was er dafuer liest und wie das Ergebnis in den Batch des Preisschritts
 * kommt: Markt und Store holen sich die Anweisungen von hier und haengen sie
 * in IHREN Schreib-Batch - die Nebenwirkung gehoert an den Schritt (CLAUDE.md).
 *
 * **Kein Ereignis:** Eine Meldung entsteht aus einem Preis, und je Preis gibt
 * es kein Ereignis (8.5). Das Quittieren aendert weder Bewertung noch Listen,
 * Besitz, Zuordnung oder Release. Die Grenze dagegen ist ein Feld des
 * Releases und wird in `GamesRepository.releaseAendern` protokolliert.
 */

/** Offene Absicht auf einem Release - die Bedingung, unter der ueberhaupt gemeldet wird. */
const OFFENE_ABSICHT =
	"EXISTS (SELECT 1 FROM plan_entry pe WHERE pe.release_id = r.id AND pe.kind IN ('wunsch','kauf') AND pe.status = 'offen')";

/**
 * Ist der Kauf am Release `r` verworfen? Das unaere + an kind und status ist
 * zwingend: Ohne es nimmt D1 in der Produktion idx_plan_offen und liest je
 * Release alle verworfenen Kaeufe (26.12.2026: 740 statt 30 Zeilen fuer zehn
 * Releases). Exportiert fuer das Spieldetail und den Plan-Test.
 */
export const KAUF_VERWORFEN =
	"EXISTS (SELECT 1 FROM plan_entry k WHERE k.release_id = r.id AND +k.kind = 'kauf' AND +k.status = 'verworfen')";

/** Eine Meldung, wie die Glocke sie zeigt. */
export type OffenerAlarm = {
	id: number;
	releaseId: number;
	gameId: number;
	titel: string;
	plattform: string;
	kanal: AlarmKanal;
	art: AlarmArt;
	reihe: AlarmReihe;
	preisCents: number;
	vorherCents: number;
	/** Name der hoeheren Fassung, deren Preis gemeldet ist (20j-d) - sonst null. */
	fassungName: string | null;
	aktualisiertAm: string;
};

const platzhalter = (n: number) => Array.from({ length: n }, () => "?").join(", ");

export class PreisalarmRepository {
	constructor(private readonly db: D1Database) {}

	/**
	 * Die Lage fuer die Releases einer Portion: drei Anweisungen, die der
	 * Aufrufer in SEINEN Lese-Batch legt, und wie ihr Ergebnis gelesen wird.
	 *
	 * Nur Releases mit offener Absicht kommen zurueck - ohne sie meldet
	 * nichts, und die Punkte der uebrigen werden gar nicht erst gelesen.
	 * Verworfene Angebote (20h) fallen aus den Punkten heraus, wie im
	 * Diagramm: Ihr Preis war nie einer.
	 *
	 * Gelesen werden nur die Punkte des Kanals, den der Schritt liefert - der
	 * Store-Schritt braucht die Gebrauchtreihen nicht, und umgekehrt
	 * (gemessen am 30.10.2026: 3 900 statt rund 1 300 Zeilen je Store-Portion
	 * im Bestand von einem Jahr). Ob ein Release ueberhaupt zu diesem Kanal
	 * gehoert, sagt die erste Abfrage (`hat_gebraucht`).
	 *
	 * Hoechstens so viele Ids wie eine Portion (10), weit unter 100 Binds.
	 */
	lageAnweisungen(
		ids: readonly number[],
		kanal: AlarmKanal,
	): {
		anweisungen: D1PreparedStatement[];
		lesen: (ergebnisse: D1Result[]) => Map<number, AlarmLage>;
	} {
		if (ids.length === 0) return { anweisungen: [], lesen: () => new Map() };
		const p = platzhalter(ids.length);
		const anweisungen = [
			this.db
				.prepare(
					"SELECT r.id AS release_id, r.physical_release_status AS disc, r.preis_grenze_cents, r.preis_grenze_am, " +
						`${KAUF_VERWORFEN} AS kauf_verworfen, ` +
						"EXISTS (SELECT 1 FROM price_snapshot s WHERE s.release_id = r.id AND s.channel = 'gebraucht' AND s.kanal IS NOT NULL) AS hat_gebraucht, " +
						"(SELECT MAX(a.erstellt_am) FROM preis_alarm a WHERE a.release_id = r.id AND a.art = 'grenze') AS letzte_grenze, " +
						// Der letzte Wechsel der Store-Zuordnung (06.12.2026): Store-Punkte
						// davor fallen beim Lesen heraus. Je RELEASE einmal ueber
						// idx_event_release - als Bedingung je Punkt waeren es bei 120
						// Punkten und zwoelf Ereignissen rund 14 000 Zeilen je Portion
						// (gemessen in test/lesekosten.spec.ts).
						`${kanal === "store" ? letzterStoreWechsel("r.id") : "NULL"} AS store_wechsel ` +
						`FROM release r WHERE r.id IN (${p}) AND ${OFFENE_ABSICHT}`,
				)
				.bind(...ids),
			this.db
				.prepare(
					"SELECT a.id, a.release_id, a.kanal, a.art, a.preis_cents, a.vorher_cents, a.ebay_item_id, a.aktualisiert_am, " +
						"a.quittiert_am IS NOT NULL AS quittiert, a.entfallen_am IS NOT NULL AS entfallen, " +
						`${MELDUNG_VERWORFEN} AS verworfen ` +
						`FROM preis_alarm a WHERE a.release_id IN (${p}) ORDER BY a.id`,
				)
				.bind(...ids),
			this.db
				.prepare(
					"SELECT p.release_id, CASE WHEN p.channel = 'psn_store' THEN 'store' ELSE p.kanal END AS reihe, " +
						"p.price_cents, p.captured_at, p.product_id IS NOT NULL AS mit_produkt FROM price_snapshot p JOIN release r ON r.id = p.release_id " +
						`WHERE p.release_id IN (${p}) AND ${kanal === "gebraucht" ? "p.channel = 'gebraucht' AND p.kanal IS NOT NULL" : "p.channel = 'psn_store'"} ` +
						`AND ${OFFENE_ABSICHT} ` +
						"AND NOT EXISTS (SELECT 1 FROM market_offer_verworfen v WHERE v.release_id = p.release_id AND v.ebay_item_id = p.ebay_item_id)",
				)
				.bind(...ids),
		];
		return {
			anweisungen,
			lesen: ([releases, offen, punkte]) => {
				const lage = new Map<number, AlarmLage>();
				const wechsel = new Map<number, string>();
				for (const z of (releases?.results ?? []) as Array<{
					release_id: number;
					disc: string;
					preis_grenze_cents: number | null;
					preis_grenze_am: string | null;
					kauf_verworfen: number;
					hat_gebraucht: number;
					letzte_grenze: string | null;
					store_wechsel: string | null;
				}>) {
					lage.set(z.release_id, {
						releaseId: z.release_id,
						disc: z.disc,
						kaufVerworfen: z.kauf_verworfen === 1,
						hatGebrauchtreihe: z.hat_gebraucht === 1,
						grenzeCents: z.preis_grenze_cents,
						grenzeAm: z.preis_grenze_am,
						punkte: {},
						offen: {},
						gemeldet: {},
						letzteGrenzeAm: z.letzte_grenze,
						storeMitProdukt: false,
					});
					if (z.store_wechsel !== null) wechsel.set(z.release_id, z.store_wechsel);
				}
				for (const z of (offen?.results ?? []) as Array<{
					id: number;
					release_id: number;
					kanal: AlarmKanal;
					art: AlarmArt;
					preis_cents: number;
					vorher_cents: number;
					ebay_item_id: string | null;
					aktualisiert_am: string;
					quittiert: number;
					entfallen: number;
					verworfen: number;
				}>) {
					const l = lage.get(z.release_id);
					if (!l) continue;
					// Nach Id geordnet: Die juengste Meldung des Kanals gewinnt. Ist
					// sie quittiert oder verworfen, kommt der alte Preis nicht wieder.
					const meldung = { id: z.id, art: z.art, preisCents: z.preis_cents, vorherCents: z.vorher_cents };
					if (z.verworfen === 0) (l.gemeldet[z.kanal] ??= []).push({ preisCents: z.preis_cents, am: z.aktualisiert_am });
					const zurueck = z.entfallen === 1 && z.quittiert === 0 && z.verworfen === 0;
					(l.entfallen ??= {})[z.kanal] = zurueck ? meldung : undefined;
					if (z.entfallen === 0 && z.quittiert === 0) l.offen[z.kanal] = { ...meldung, ebayItemId: z.ebay_item_id };
				}
				for (const z of (punkte?.results ?? []) as Array<{
					release_id: number;
					reihe: AlarmReihe;
					price_cents: number;
					captured_at: string;
					mit_produkt: number;
				}>) {
					const l = lage.get(z.release_id);
					if (!l) continue;
					// Strikt kleiner, wie `vorStoreWechsel` im Diagramm: Ein Punkt aus
					// dem Batch des Wechsels traegt dieselbe Sekunde und bleibt.
					const seit = wechsel.get(z.release_id);
					if (z.reihe === "store" && seit !== undefined && z.captured_at < seit) continue;
					if (z.reihe === "store" && z.mit_produkt === 1) l.storeMitProdukt = true;
					const liste: Punkt[] = (l.punkte[z.reihe] ??= []);
					liste.push({ preisCents: z.price_cents, am: z.captured_at });
				}
				return lage;
			},
		};
	}

	/**
	 * Die Anweisung zu einer Meldung, fuer den Schreib-Batch des Preisschritts.
	 *
	 * Eine tiefere Meldung aendert die offene (`ersetzt`); die Bedingung auf
	 * "noch offen" laesst sie ins Leere laufen, wenn der Nutzer zwischen Lesen
	 * und Schreiben quittiert hat. Eine neue Meldung kommt als `INSERT OR
	 * IGNORE`: Besteht schon eine offene zu Release und Kanal, haelt der
	 * eindeutige Teilindex sie fest, ohne den ganzen Batch - und damit die
	 * Preise der Portion - scheitern zu lassen. Eine entfallende Meldung (der
	 * Preis ist weg) laeuft mit derselben Bedingung ins Leere.
	 */
	schreibAnweisung(a: AlarmAusgang): D1PreparedStatement {
		if (istEntfallen(a)) {
			return this.db
				.prepare("UPDATE preis_alarm SET entfallen_am = datetime('now') WHERE id = ? AND quittiert_am IS NULL AND entfallen_am IS NULL")
				.bind(a.entfaellt);
		}
		if (a.ersetzt !== null) {
			return this.db
				.prepare(
					"UPDATE preis_alarm SET art = ?, reihe = ?, preis_cents = ?, vorher_cents = ?, ebay_item_id = ?, fassung_name = ?, " +
						"aktualisiert_am = datetime('now') WHERE id = ? AND quittiert_am IS NULL AND entfallen_am IS NULL",
				)
				.bind(a.art, a.reihe, a.preisCents, a.vorherCents, a.ebayItemId, a.fassungName, a.ersetzt);
		}
		return this.db
			.prepare(
				"INSERT OR IGNORE INTO preis_alarm (release_id, kanal, art, reihe, preis_cents, vorher_cents, ebay_item_id, " +
					"fassung_name, erstellt_am, aktualisiert_am) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))",
			)
			.bind(a.releaseId, a.kanal, a.art, a.reihe, a.preisCents, a.vorherCents, a.ebayItemId, a.fassungName);
	}

	/**
	 * Ein Angebot wird verworfen (20h): Stammt die offene Meldung aus ihm,
	 * entfaellt sie. Der danach tiefste Punkt loest keine neue aus - er stand
	 * schon da, als der Nutzer verwarf. Fuer den Batch von `MarktRepository.verwerfen`.
	 */
	entfallenAnweisung(releaseId: number, itemId: string): D1PreparedStatement {
		return this.db
			.prepare(
				"UPDATE preis_alarm SET entfallen_am = datetime('now') " +
					"WHERE release_id = ? AND ebay_item_id = ? AND quittiert_am IS NULL AND entfallen_am IS NULL",
			)
			.bind(releaseId, itemId);
	}

	/**
	 * Die Ruecknahme des Verwerfens stellt die Meldung wieder her - "Rueckgaengig"
	 * stellt den Stand vor der Aktion vollstaendig her, auch das, was der
	 * Schreibpfad nebenbei entfernt hat (CLAUDE.md). Nur die juengste
	 * entfallene, und nur, wenn zu Release und Kanal inzwischen keine andere
	 * offen ist: Der eindeutige Teilindex liesse den Batch sonst scheitern.
	 */
	wiederherstellenAnweisung(releaseId: number, itemId: string): D1PreparedStatement {
		return this.db
			.prepare(
				"UPDATE preis_alarm SET entfallen_am = NULL WHERE id = (" +
					"SELECT a.id FROM preis_alarm a WHERE a.release_id = ? AND a.ebay_item_id = ? " +
					"AND a.entfallen_am IS NOT NULL AND a.quittiert_am IS NULL " +
					"AND NOT EXISTS (SELECT 1 FROM preis_alarm b WHERE b.release_id = a.release_id AND b.kanal = a.kanal " +
					"AND b.quittiert_am IS NULL AND b.entfallen_am IS NULL) " +
					"ORDER BY a.entfallen_am DESC, a.id DESC LIMIT 1)",
			)
			.bind(releaseId, itemId);
	}

	/**
	 * Die offenen Meldungen fuer die Glocke, neueste zuerst. Eine Meldung zu
	 * einem Release ohne offene Absicht faellt heraus: Wer gekauft hat,
	 * braucht keinen Preis mehr - gelesen, nicht gespeichert.
	 */
	async offene(): Promise<OffenerAlarm[]> {
		const { results } = await this.db
			.prepare(
				"SELECT a.id, a.release_id AS releaseId, r.game_id AS gameId, g.title AS titel, r.platform AS plattform, " +
					"a.kanal, a.art, a.reihe, a.preis_cents AS preisCents, a.vorher_cents AS vorherCents, a.fassung_name AS fassungName, " +
					"a.aktualisiert_am AS aktualisiertAm " +
					"FROM preis_alarm a JOIN release r ON r.id = a.release_id JOIN game g ON g.id = r.game_id " +
					`WHERE a.quittiert_am IS NULL AND a.entfallen_am IS NULL AND ${OFFENE_ABSICHT} ` +
					"ORDER BY a.aktualisiert_am DESC, a.id DESC",
			)
			.all<OffenerAlarm>();
		return results ?? [];
	}

	/** Quittieren ueber den Haken. Gibt zurueck, ob eine offene Meldung getroffen wurde. */
	async quittieren(id: number): Promise<boolean> {
		const r = await this.db
			.prepare("UPDATE preis_alarm SET quittiert_am = datetime('now') WHERE id = ? AND quittiert_am IS NULL AND entfallen_am IS NULL")
			.bind(id)
			.run();
		return (r.meta.changes ?? 0) > 0;
	}

	/**
	 * Was das Spieldetail zum Zuruecknehmen anbietet: je Release die Meldung
	 * mit dem Haken, wenn er juenger als GESEHEN_TAGE ist und zu Release und
	 * Kanal keine neuere folgte - dann kann `zuruecknehmen` nicht scheitern.
	 */
	async gesehen(releaseIds: readonly number[]): Promise<Map<number, { id: number; preisCents: number }>> {
		if (releaseIds.length === 0) return new Map();
		const { results } = await this.db
			.prepare(
				"SELECT a.id, a.release_id, a.preis_cents FROM preis_alarm a " +
					`WHERE a.release_id IN (${platzhalter(releaseIds.length)}) AND a.quittiert_am >= datetime('now', '-${GESEHEN_TAGE} days') ` +
					"AND a.entfallen_am IS NULL " +
					"AND NOT EXISTS (SELECT 1 FROM preis_alarm b WHERE b.release_id = a.release_id AND b.kanal = a.kanal AND b.id > a.id) " +
					"ORDER BY a.id",
			)
			.bind(...releaseIds)
			.all<{ id: number; release_id: number; preis_cents: number }>();
		return new Map((results ?? []).map((z) => [z.release_id, { id: z.id, preisCents: z.preis_cents }]));
	}

	/**
	 * Den Haken zuruecknehmen. Nur, wenn zu Release und Kanal inzwischen keine
	 * andere offen ist - der eindeutige Teilindex liesse das UPDATE sonst
	 * scheitern, und die neuere Meldung traegt ohnehin den aktuelleren Preis.
	 * Ist der Preis inzwischen ein anderer, korrigiert das der naechste Preislauf.
	 */
	async zuruecknehmen(id: number): Promise<boolean> {
		const r = await this.db
			.prepare(
				"UPDATE preis_alarm SET quittiert_am = NULL WHERE id = ? AND quittiert_am IS NOT NULL AND entfallen_am IS NULL " +
					"AND NOT EXISTS (SELECT 1 FROM preis_alarm b WHERE b.release_id = preis_alarm.release_id AND b.kanal = preis_alarm.kanal " +
					"AND b.id != preis_alarm.id AND b.quittiert_am IS NULL AND b.entfallen_am IS NULL)",
			)
			.bind(id)
			.run();
		return (r.meta.changes ?? 0) > 0;
	}
}
