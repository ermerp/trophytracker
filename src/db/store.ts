import { OHNE_WEBSTORE, type StoreBefund, type StoreErgebnis } from "../domain/store";
import type { Plattform } from "../domain/titel";
import { eins, einzeln, zeilen, type Baustein } from "./baustein";
import type { EventRepository } from "./events";
import type { AlarmAusgang, AlarmLage } from "../domain/preisalarm";
import type { PreisalarmRepository } from "./preisalarm";

/**
 * PSN Store-Preise (Abschnitt 7.4, Stufe 21).
 *
 * Der Gegenpart zu `MarktRepository`: dort der Gebrauchtpreis einer Disc,
 * hier der Neupreis der digitalen Fassung. Die beiden Kanaele duerfen nie zu
 * einem Wert verrechnet werden (Abschnitt 6) - deshalb steht der Store-Preis
 * in eigenen Spalten an `release` und nicht als Zeile in `market_offer`.
 *
 * Alles zu einem Release geht in EINEN Batch: Preis, Verlauf, die
 * Protokollzeile zur Produkt-Id und der Pruefstempel. Entweder kommt es
 * zusammen an oder zusammen nicht.
 */

/**
 * Nach so vielen Stunden wird ein Release erneut gefragt. Als Text im
 * Statement, nie als Bind.
 *
 * Taeglich, wie der Gebrauchtpreis seit 20e - und hier mit mehr Grund:
 * Store-Angebote laufen ab. Gemessen am 02.10.2026 standen 18 von 57 Titeln
 * gerade im Angebot, und ein Rabatt, den man zwei Tage spaeter erfaehrt, ist
 * keiner. Zwoelf Stunden seit Stufe 20j, wie der Markt seit 20i-b: Der
 * Store laeuft seitdem als GitHub Action, und GitHub verschiebt den Start um
 * rund fuenf Stunden (7.3). Mit zwoelf ist nach jedem Lauf des Vortags alles
 * faellig, und der Rueckfall zwei Stunden nach einem puenktlichen Lauf findet
 * nichts. Vorher zwanzig (20i) und ein Tag: In der Nacht zum 19.10.2026
 * pruefte der Store um 04:10 neun Releases und lief erst ab 05:30 weiter -
 * zur Uhrzeit, zu der er am Vortag geprueft hatte.
 */
export const STORE_FRIST_STUNDEN = 12;

/**
 * Releases je Lage fuer die Action (Stufe 20j): alle faelligen, nicht eine
 * Portion. Das Netz gegen einen ausufernden Bestand, nicht die Erwartung
 * (79 am 22.10.2026) - wie `LAGE_HOECHSTENS` beim Markt.
 */
export const STORE_LAGE_HOECHSTENS = 2000;

/**
 * Welche Releases JETZT gefragt werden - die eine Bedingung fuer Auswahl und
 * Zaehlung, wie `FAELLIG_IN_AUSWAHL` beim Markt. Begruendung der Form an
 * `zuPruefen`. Die CTE steht vorn, Spalten und Reihenfolge setzt der Aufrufer.
 *
 * Drei Teile, je ein Index-Lookup (Nachtrag 20j-f, Entscheidung des Nutzers
 * vom 10.12.2026):
 *
 * 1. Offene Wunsch- und Kaufeintraege - jede Art ausser To-Do und Backlog.
 *    Als `IN ('wunsch','kauf')` geschrieben, nicht als `NOT IN`: Mehr Arten
 *    laesst das CHECK an `plan_entry.kind` nicht zu, und nur die Gleichheit
 *    nimmt `idx_plan_offen (kind, status)`.
 * 2. Offene To-Do- und Backlog-Eintraege, aber nur ohne eigene Disc. Wer die
 *    Disc hat, braucht den Neupreis der digitalen Fassung nicht; vorher war
 *    jeder offene Listeneintrag ein Ziel (am 10.12.2026 in der Produktion 21
 *    Releases nur deshalb, alle mit Disc). Der digitale Kauf ist ueber
 *    `FAELLIG_VON` ohnehin ausgenommen, `plus` zaehlt nicht als eigenes
 *    Exemplar - geliehen ist nicht gekauft.
 * 3. Die rein digitalen Releases ueber den Teilindex `idx_release_nur_digital`.
 *
 * Eigene Teile statt eines `OR` in einem Teil (CLAUDE.md, 7.4): Die Arten
 * stehen jeweils INNERHALB ihres Teils. Drei Terme, unter den fuenf, die D1
 * in einem zusammengesetzten SELECT erlaubt. Ein Release in mehreren Teilen
 * (Backlog ohne Disc und ein Wunsch) zaehlt einmal - `UNION`, nicht
 * `UNION ALL`.
 *
 * Wie jede Aenderung an einer Auswahlregel erreicht auch diese nur, was danach
 * frisch ausgewaehlt wird: Preise, die vorher an einem Backlog-Release mit
 * Disc geholt wurden, bleiben stehen und veralten, sie werden nicht geloescht.
 */
const ZIELE_CTE =
	"WITH ziele(id) AS (" +
	"SELECT pe.release_id FROM plan_entry pe WHERE pe.kind IN ('wunsch','kauf') AND pe.status = 'offen' AND pe.release_id IS NOT NULL " +
	"UNION SELECT pe.release_id FROM plan_entry pe WHERE pe.kind IN ('todo','backlog') AND pe.status = 'offen' AND pe.release_id IS NOT NULL " +
	"AND NOT EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = pe.release_id) " +
	"UNION SELECT id FROM release WHERE physical_release_status = 'nein') ";
const FAELLIG_VON =
	"FROM ziele z JOIN release r ON r.id = z.id JOIN game g ON g.id = r.game_id " +
	`WHERE (r.store_geprueft_am IS NULL OR r.store_geprueft_am < datetime('now', '-${STORE_FRIST_STUNDEN} hours')) ` +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = 'kauf') ";

/**
 * Die Auswahl der Lage (`zuPruefenBaustein`) als Text, ohne `LIMIT`-Wert:
 * exportiert, damit test/lesekosten.spec.ts genau sie misst, statt einer
 * Abschrift, die still auseinanderlaeuft. Gebunden wird nur das Limit.
 */
export const ZU_PRUEFEN_SQL =
	ZIELE_CTE +
	"SELECT r.id AS releaseId, r.game_id AS gameId, g.igdb_id AS igdbId, g.title AS titel, r.platform AS plattform, " +
	"g.store_concept_id AS conceptId, g.store_concept_am AS conceptAm, r.psn_product_id AS produktId " +
	FAELLIG_VON +
	"ORDER BY r.store_geprueft_am, r.id LIMIT ?";

/**
 * Seit wann das am laengsten ungepruefte Ziel auf dem Stand ist - fuer
 * das Sicherheitsnetz der Warnung `store_leer` (Stufe 20j, Rueckfrage des
 * Nutzers vom 22.10.2026).
 *
 * **Bewusst NICHT ueber `ZIELE_CTE` und `FAELLIG_VON`:** Liefert die
 * Auswahl durch einen Fehler immer 0, findet die Lage nichts, die
 * Zaehlung im Ausgang (`ausgangLage`) ebenso - und der leere Lauf gaelte als "auf
 * dem Stand". Diese Abfrage teilt keinen Text mit der Auswahl; sie nimmt
 * die offenen Absichten ohne gekaufte Berechtigung, also den Kern des
 * Zuschnitts, mit derselben fachlichen Grenze (Nachtrag 20j-f): Wunsch und
 * Kauf immer, To-Do und Backlog nur ohne Disc. Die Grenze steht hier ein
 * zweites Mal, von Hand und in anderer Form (Join und `UNION ALL` unter
 * `MIN` statt CTE) - wer die Auswahl aendert, aendert sie hier ausdruecklich
 * mit; ein gemeinsamer Text hiesse, dass ein Fehler in ihm beide stumm
 * macht. Ohne die Grenze warnte das Netz dauerhaft: Ein Backlog-Release mit
 * Disc ist kein Ziel mehr, bekommt also keinen Stempel und wuerde ab dem
 * Anlegen des Eintrags immer aelter. Ein Ziel ohne Stempel zaehlt ab dem
 * Anlegen der Absicht, sonst warnte jeder neue Wunsch bis zum naechsten
 * Lauf. Die `nein`-Releases ohne Absicht deckt das Netz nicht ab (7.4).
 */
const AELTESTER_STEMPEL =
	"SELECT MIN(am) AS am FROM (" +
	"SELECT MIN(COALESCE(r.store_geprueft_am, pe.created_at)) AS am FROM plan_entry pe " +
	"JOIN release r ON r.id = pe.release_id WHERE pe.kind IN ('wunsch','kauf') AND pe.status = 'offen' " +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = 'kauf') " +
	"UNION ALL " +
	"SELECT MIN(COALESCE(r.store_geprueft_am, pe.created_at)) AS am FROM plan_entry pe " +
	"JOIN release r ON r.id = pe.release_id WHERE pe.kind IN ('todo','backlog') AND pe.status = 'offen' " +
	"AND NOT EXISTS (SELECT 1 FROM physical_copy c WHERE c.release_id = r.id) " +
	"AND NOT EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id AND d.source = 'kauf'))";

/**
 * Was die Action je Release zurueckmeldet (Stufe 20j): ein Preis oder ein
 * Befund. `unlesbar` kommt nie an - es stempelt nicht, also gibt es nichts
 * zu schreiben.
 */
export type Rueckbefund = Exclude<StoreBefund, "preis" | "unlesbar">;
export type StoreRueckmeldung =
	| { releaseId: number; preis: StoreErgebnis }
	| { releaseId: number; befund: Rueckbefund; nurKatalog: boolean };

/**
 * Nach so vielen Tagen wird IGDB erneut nach einer Concept-Id gefragt.
 *
 * Dreissig, nicht taeglich: Zu 13 der 79 Spiele kennt IGDB keinen
 * Store-Eintrag, und die jede Nacht erneut zu fragen waere eine Anfrage fuer
 * eine Antwort, die sich selten aendert. Ganz ruhen darf die Frage auch
 * nicht - IGDB waechst.
 */
export const CONCEPT_FRIST_TAGE = 30;

/**
 * Releases je Aufruf der Concept-Route (Nachtrag 20j-b). Die Route liest
 * die Releases in EINER Anweisung (`einige`, Stuecke zu 100 Binds - bei 40
 * genau eines) und schreibt je Spiel EINE (`conceptSetzen`): hoechstens
 * 1 + 40 = 41 Anweisungen in zwei D1-Aufrufen, unter den 50, die D1 je
 * Aufruf dokumentiert, mit neun Reserve. Die IGDB-Anfrage traegt damit
 * hoechstens 40 Ids, unter IGDB_IDS_JE_ANFRAGE (50) - der Client wirft
 * darueber, statt zu kuerzen. Mehr weist die Route mit 400 ab.
 */
export const STORE_CONCEPTS_JE_POST = 40;

export type ZuPruefen = {
	releaseId: number;
	gameId: number;
	/** Fuer die IGDB-Anfrage: sie kennt Spiele nur unter ihrer eigenen Id. */
	igdbId: number | null;
	titel: string;
	plattform: Plattform;
	conceptId: string | null;
	conceptAm: string | null;
	produktId: string | null;
};

/** Eine Zeile der Nachpflegeliste (`GET /api/sync/store/offen`). */
export type StoreNachpflege = { releaseId: number; gameId: number; titel: string; plattform: Plattform };
/** Eine Zeile im Reiter "Nicht im Store" (Nachtrag 20j-c-b): dazu, seit wann vermerkt. */
export type StoreVermerkt = StoreNachpflege & { vermerktAm: string };

export type NichtImStoreAusgang =
	| { art: "unbekannt" }
	| { art: "plattform" }
	| { art: "ok"; geaendert: boolean; am: string | null };

/** Das Feld im Ereignis - `src/domain/ereignis.ts` bildet daraus den Satz. */
export const NICHT_IM_STORE_FELD = "store_nicht_im_store_am";

const OHNE_WEBSTORE_SQL = OHNE_WEBSTORE.map((p) => `'${p}'`).join(", ");

/**
 * Die offenen Eintraege der Nachpflege - exportiert, damit
 * test/lesekosten.spec.ts dieselbe Abfrage misst.
 *
 * Nur `ohne_id`: Dort fehlt die Zuordnung, und genau die laesst sich mit
 * einer eingefuegten Adresse nachtragen. `delistet` und `plattform` sind
 * Auskuenfte ueber das Spiel - da gibt es nichts einzufuegen -, und bei
 * `fremd` fuehrt der Store fuer diese Plattform wirklich nichts. Eine
 * Arbeitsliste mit unerledigbaren Posten wird nach zwei Wochen ignoriert;
 * das war die Lehre aus den offenen Scans (Stufe 17d).
 *
 * `regional` gehoert aus demselben Grund nicht hinein: Der deutsche Store
 * fuehrt den Titel nicht, ein anderer schon - da ist keine Adresse
 * einzufuegen (21f).
 *
 * **PS3 und Vita bleiben auch dann draussen, wenn an ihnen noch ein altes
 * `ohne_id` steht.** Der Befund stammt dann aus einem Lauf vor 21d und
 * wird beim naechsten korrigiert - bis dahin stuenden vier unloesbare
 * Posten in der Liste. Die Plattform entscheidet, nicht der Stempel.
 *
 * **Ohne die vermerkten** (Nachtrag 20j-c-b): Was der Nutzer als "nicht im
 * Store" festgehalten hat, ist erledigt - sonst bliebe ein Disc-Buendel
 * ewig in Liste und Glocke.
 */
export const NACHPFLEGE_OFFEN_SQL =
	"SELECT r.id AS releaseId, r.game_id AS gameId, g.title AS titel, r.platform AS plattform " +
	"FROM release r JOIN game g ON g.id = r.game_id " +
	`WHERE r.store_befund = 'ohne_id' AND r.platform NOT IN (${OHNE_WEBSTORE_SQL}) AND r.store_nicht_im_store_am IS NULL ` +
	"ORDER BY g.title, r.platform";

/**
 * Die vermerkten Releases (Nachtrag 20j-c-b), gleich welcher Befund - auch
 * einer, dessen Befund sich seitdem geaendert hat, muss sich zuruecknehmen
 * lassen. Ueber den Teilindex `idx_release_nicht_im_store` (0047): so viele
 * Zeilen wie Vermerke, nicht der Bestand.
 */
export const NACHPFLEGE_VERMERKT_SQL =
	"SELECT r.id AS releaseId, r.game_id AS gameId, g.title AS titel, r.platform AS plattform, " +
	"r.store_nicht_im_store_am AS vermerktAm " +
	"FROM release r JOIN game g ON g.id = r.game_id " +
	`WHERE r.store_nicht_im_store_am IS NOT NULL AND r.platform NOT IN (${OHNE_WEBSTORE_SQL}) ` +
	"ORDER BY g.title, r.platform";

/** Jetzt in UTC, in der Form von `datetime('now')`. */
const jetztUtc = (): string => new Date().toISOString().slice(0, 19).replace("T", " ");

/**
 * Siehe `StoreRepository.vermerkLoeschenAnweisungen` - als freie Funktion,
 * damit `GamesRepository.releaseAendern` sie ohne StoreRepository nutzt.
 */
export function nichtImStoreLoeschen(db: D1Database, events: EventRepository, releaseId: number): D1PreparedStatement[] {
	return [
		events.insertSelect(
			"SELECT 'nutzer', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'release_geaendert', " +
				`'${NICHT_IM_STORE_FELD}', r.store_nicht_im_store_am, NULL, 'adresse' ` +
				"FROM release r JOIN game g ON g.id = r.game_id WHERE r.id = ? AND r.store_nicht_im_store_am IS NOT NULL",
			releaseId,
		),
		db.prepare("UPDATE release SET store_nicht_im_store_am = NULL WHERE id = ? AND store_nicht_im_store_am IS NOT NULL").bind(releaseId),
	];
}

export class StoreRepository {
	constructor(
		private readonly db: D1Database,
		private readonly events: EventRepository,
		private readonly preisalarm: PreisalarmRepository,
	) {}

	/**
	 * Welche Releases gefragt werden - und ausdruecklich nicht alle.
	 *
	 * Der Zuschnitt aus 7.4, geschaerft durch eine Entscheidung des Nutzers
	 * vom 02.10.2026: offene Absichten (To-Do und Backlog seit 20j-f nur
	 * ohne Disc, `ZIELE_CTE`) und "nur digital"-Titel, **ohne** die
	 * Releases, zu denen eine digitale Berechtigung mit `source = 'kauf'`
	 * steht. Die besitzt er dauerhaft - der Neupreis hilft dort so wenig wie
	 * bei einer Luecke, wo der Titel ohnehin schon gespielt ist. `plus`
	 * schliesst dagegen nicht aus: Ein Katalogtitel ist geliehen, nicht
	 * gekauft, und kann morgen aus dem Katalog fallen.
	 *
	 * Ausgeschrieben und NICHT ueber `v_luecken` - dieselbe Messung wie bei
	 * `MarktRepository.zuPruefen` (0028): Die View rechnet fuer alle Zeilen
	 * die Preis-Unterabfragen aus, nur um Ids zu liefern.
	 *
	 * **Die Menge kommt als `UNION` zweier Index-Lookups, nicht als `OR`**
	 * (Nachtrag 21b, Migration 0032). Die erste Fassung schrieb
	 * `EXISTS(plan_entry …) OR physical_release_status = 'nein'` - und weil
	 * die zweite Haelfte keinen Index hatte, musste SQLite jede der 430
	 * Zeilen anfassen, auch wenn keine faellig war. Im Leerlauf las der
	 * Schritt damit 430 Zeilen, 36-mal je Nacht; die Nacht stieg von rund
	 * 54 000 auf 69 444. Das ist dieselbe Regel wie in Stufe 15 (kein `OR`
	 * ueber zwei Spalten) und wie beim Feed am 01.10.2026: Die Frage "ist
	 * etwas offen?" beantwortet die kleine Menge, nicht die grosse.
	 *
	 * Jetzt bildet eine CTE die Zielmenge - `plan_entry` liefert seine
	 * offenen Eintraege (seit 20j-f in zwei Teilen nach Art, To-Do und
	 * Backlog mit einem Lookup in `physical_copy`), der Teilindex
	 * `idx_release_nur_digital` die rein digitalen Releases -, und der Rest
	 * sind Lookups ueber den Primaerschluessel. Die Tabelle unten ist der
	 * Stand von 21b, vor dieser Teilung.
	 *
	 * Gemessen gegen 430 Releases mit 90 offenen Absichten:
	 *
	 * | Fassung | mit Arbeit | im Leerlauf | je Nacht |
	 * |---|---|---|---|
	 * | `OR` (erste) | 90 | 430 | 12 760 |
	 * | `IN` + `UNION` | 431 | 4 | 3 560 |
	 * | CTE (diese) | **341** | **4** | **2 840** |
	 *
	 * Die erste Fassung war mit Arbeit die billigste und im Leerlauf die
	 * teuerste - und der Leerlauf ueberwiegt: Der Schritt arbeitet an rund
	 * acht der 36 Aufrufe einer Nacht, in den uebrigen 28 stellt er nur fest,
	 * dass nichts zu tun ist.
	 */
	async zuPruefen(limit: number): Promise<ZuPruefen[]> {
		return einzeln(this.db, this.zuPruefenBaustein(limit));
	}

	/** Dieselbe Auswahl als Baustein - fuer den Lage-Batch des Cron (Stufe 18j). */
	zuPruefenBaustein(limit: number): Baustein<ZuPruefen[]> {
		const statement = this.db.prepare(ZU_PRUEFEN_SQL).bind(limit);
		return eins(statement, (e) => zeilen<ZuPruefen>(e));
	}



	/**
	 * Was der Ausgang der Action braucht, in EINEM D1-Aufruf: die Zahl der
	 * Faelligen (aus der Auswahl) und der aelteste Stempel (ausdruecklich
	 * nicht aus der Auswahl, `AELTESTER_STEMPEL`). Unabhaengig voneinander, also ein
	 * Batch (CLAUDE.md).
	 */
	async ausgangLage(): Promise<{ faellig: number; aeltester: string | null }> {
		const [f, a] = await this.db.batch([
			this.db.prepare(ZIELE_CTE + "SELECT COUNT(*) AS n " + FAELLIG_VON),
			this.db.prepare(AELTESTER_STEMPEL),
		]);
		return {
			faellig: (f.results[0] as { n: number } | undefined)?.n ?? 0,
			aeltester: (a.results[0] as { am: string | null } | undefined)?.am ?? null,
		};
	}

	/**
	 * Welche der Ids es als Release gibt - fuer die Schreibroute der Action,
	 * die eine unbekannte Id uebergeht und zaehlt, statt sie anzulegen.
	 * Hoechstens STORE_JE_POST Ids, weit unter 100 Binds.
	 */
	async vorhandene(releaseIds: readonly number[]): Promise<Set<number>> {
		return (await this.vorhandeneMitAlarm(releaseIds)).vorhanden;
	}

	/**
	 * Dasselbe mit der Lage des Preisalarms (Stufe 20g) - der Lese-Batch der
	 * Portionsroute, vier Anweisungen in EINEM Aufruf.
	 */
	async vorhandeneMitAlarm(
		releaseIds: readonly number[],
	): Promise<{ vorhanden: Set<number>; alarmLage: Map<number, AlarmLage> }> {
		if (releaseIds.length === 0) return { vorhanden: new Set(), alarmLage: new Map() };
		const lage = this.preisalarm.lageAnweisungen(releaseIds, "store");
		const [ids, ...rest] = await this.db.batch([
			this.db.prepare(`SELECT id FROM release WHERE id IN (${releaseIds.map(() => "?").join(", ")})`).bind(...releaseIds),
			...lage.anweisungen,
		]);
		return {
			vorhanden: new Set(((ids?.results ?? []) as Array<{ id: number }>).map((z) => z.id)),
			alarmLage: lage.lesen(rest),
		};
	}

	/**
	 * Die Rueckmeldungen MEHRERER Releases in EINEM Batch (Stufe 20j) - fuer
	 * die Portionen der Action. Je Release dieselben Anweisungen wie
	 * `preisSchreiben` (drei: Protokoll, Preis mit Stempel, Verlauf) oder
	 * `befundSchreiben` (eine), hintereinander.
	 *
	 * Scheitert eine Anweisung, scheitert der Batch ganz: Kein Release der
	 * Portion bekommt Preis oder Stempel, alle bleiben faellig, und der
	 * naechste Lauf fragt sie neu. Stillstehen kann nur diese Portion.
	 *
	 * Die Meldungen des Preisalarms (Stufe 20g) stehen am ENDE, hoechstens
	 * eine je Release, nach den Preisen, auf denen sie beruhen - mit ihnen
	 * hoechstens 4 Anweisungen je Release, 40 bei STORE_JE_POST = 10.
	 */
	async rueckmeldungenSchreiben(
		liste: readonly StoreRueckmeldung[],
		alarme: readonly AlarmAusgang[] = [],
	): Promise<Array<{ neuZugeordnet: boolean }>> {
		const teile = liste.map((r) =>
			"preis" in r ? this.preisAnweisungen(r.releaseId, r.preis) : [this.befundAnweisung(r.releaseId, r.befund, r.nurKatalog)],
		);
		if (teile.length === 0) return [];
		const ergebnisse = await this.db.batch([...teile.flat(), ...alarme.map((a) => this.preisalarm.schreibAnweisung(a))]);
		let pos = 0;
		return teile.map((t, i) => {
			const erstes = ergebnisse[pos];
			pos += t.length;
			// Nur aus dem Protokoll-Statement, nie als Summe ueber den Batch.
			return { neuZugeordnet: "preis" in liste[i]! && (erstes?.meta.changes ?? 0) > 0 };
		});
	}

	/** Welche Spiele der Portion noch keine Concept-Id haben oder eine alte Frage. */
	nochOhneConcept(ziele: readonly ZuPruefen[], heute: number = Date.now()): ZuPruefen[] {
		const grenze = heute - CONCEPT_FRIST_TAGE * 86_400_000;
		return ziele.filter((z) => {
			if (z.conceptId !== null) return false;
			if (z.conceptAm === null) return true;
			const gefragt = Date.parse(`${z.conceptAm.replace(" ", "T")}Z`);
			return Number.isNaN(gefragt) || gefragt < grenze;
		});
	}

	/**
	 * Die Antwort von IGDB festschreiben - auch die leere, aber **nur fuer
	 * die gefragten Spiele** (Nachtrag 20j-b).
	 *
	 * Ein Spiel ohne Store-Eintrag bekommt `store_concept_am` ohne
	 * `store_concept_id`: Der Stempel ist die Antwort "gefragt, nichts da".
	 * Ohne ihn fragte der Schritt dieselben dreizehn Spiele jede Nacht
	 * erneut - derselbe Fehler, den Stufe 18d beim IGDB-Auffrischen behoben
	 * hat.
	 *
	 * `gefragt` ist die Liste der Spiele, deren IGDB-Id tatsaechlich in der
	 * Anfrage stand - nicht die, die der Aufrufer gern gefragt haette. Bis
	 * 20j-b stempelte die Concept-Route alle uebergebenen Spiele, waehrend
	 * der IGDB-Client still auf 50 kuerzte: Am 27.11.2026 standen danach 207
	 * Spiele als gefragt da, nur 46 mit Id. Ein Spiel ohne IGDB-Id wird
	 * deshalb nie gestempelt - es kann gar nicht gefragt werden.
	 *
	 * Eine Anweisung je Spiel, hoechstens STORE_CONCEPTS_JE_POST.
	 *
	 * Kein Ereignis: Die Concept-Id ist IGDB-Metadatum wie `cover_url` und
	 * wird wie dieses nicht protokolliert. Protokolliert wird, was daraus
	 * entsteht - die Produkt-Id am Release.
	 */
	async conceptSetzen(
		treffer: ReadonlyMap<number, string>,
		gefragt: readonly { gameId: number; igdbId: number }[],
	): Promise<number> {
		if (gefragt.length === 0) return 0;
		const einmal = new Map(gefragt.map((g) => [g.gameId, g.igdbId]));
		const anweisungen = [...einmal].map(([gameId, igdbId]) =>
			this.db
				.prepare("UPDATE game SET store_concept_id = ?, store_concept_am = datetime('now') WHERE id = ?")
				.bind(treffer.get(igdbId) ?? null, gameId),
		);
		await this.db.batch(anweisungen);
		return [...einmal.values()].filter((id) => treffer.has(id)).length;
	}

	/**
	 * EIN Release, ohne Frist und ohne Zuschnitt (Nachtrag 21d).
	 *
	 * Der Weg fuer "jetzt sofort": Wer von Hand eine Adresse eintraegt, will
	 * den Preis sehen und nicht bis morgen warten - und ohne das waere die
	 * Nachpflegeliste unbrauchbar. Dieselbe Luecke war am 03.10.2026 schon
	 * einmal spuerbar, als sich der falsche Outcast-Preis nach der Korrektur
	 * nicht erneuern liess.
	 */
	/**
	 * Mehrere Releases per Id, ohne Frist und ohne Zuschnitt - fuer die
	 * Concept-Route der Action (Stufe 20j), die selbst liest, wer eine
	 * Concept-Id braucht, statt es dem Aufrufer zu glauben. Die Route gibt
	 * hoechstens STORE_CONCEPTS_JE_POST Ids (20j-b), also eine Anweisung; die
	 * Stuecke zu 100 Binds bleiben als Netz.
	 */
	async einige(releaseIds: readonly number[]): Promise<ZuPruefen[]> {
		const stuecke: number[][] = [];
		for (let i = 0; i < releaseIds.length; i += 100) stuecke.push(releaseIds.slice(i, i + 100));
		if (stuecke.length === 0) return [];
		const ergebnisse = await this.db.batch(
			stuecke.map((ids) =>
				this.db
					.prepare(
						"SELECT r.id AS releaseId, r.game_id AS gameId, g.igdb_id AS igdbId, g.title AS titel, r.platform AS plattform, " +
							"g.store_concept_id AS conceptId, g.store_concept_am AS conceptAm, r.psn_product_id AS produktId " +
							`FROM release r JOIN game g ON g.id = r.game_id WHERE r.id IN (${ids.map(() => "?").join(", ")})`,
					)
					.bind(...ids),
			),
		);
		return ergebnisse.flatMap((e) => e.results as ZuPruefen[]);
	}

	async eines(releaseId: number): Promise<ZuPruefen | null> {
		return this.db
			.prepare(
				"SELECT r.id AS releaseId, r.game_id AS gameId, g.igdb_id AS igdbId, g.title AS titel, r.platform AS plattform, " +
					"g.store_concept_id AS conceptId, g.store_concept_am AS conceptAm, r.psn_product_id AS produktId " +
					"FROM release r JOIN game g ON g.id = r.game_id WHERE r.id = ?",
			)
			.bind(releaseId)
			.first<ZuPruefen>();
	}

	/**
	 * Eine von Hand eingetragene Concept-Id (Nachtrag 21d).
	 *
	 * Sie haengt am Spiel, nicht am Release - damit loest der normale Weg
	 * beide Fassungen eines Cross-Gen-Titels auf einmal auf. Der Stempel geht
	 * mit, sonst ueberschriebe die naechste IGDB-Runde den Handeintrag mit
	 * ihrem `null`.
	 *
	 * Kein Ereignis zur Concept-Id: Sie ist ein Nachschlagewert wie
	 * `cover_url`, und was daraus entsteht - die Produkt-Id am Release - wird
	 * protokolliert. Ein Ereignis entsteht nur, wenn dabei der Vermerk "nicht
	 * im Store" faellt.
	 */
	async conceptVonHand(gameId: number, conceptId: string, releaseId: number): Promise<void> {
		// Eingetragen ist eingetragen: Ein Vermerk "nicht im Store" an DIESEM
		// Release faellt mit (Nachtrag 20j-c-b) - im selben Batch, damit die
		// Nebenwirkung am Schritt haengt und nicht an der Route. Nur an diesem
		// Release: Die andere Plattform kann trotzdem fehlen.
		await this.db.batch([
			...this.vermerkLoeschenAnweisungen(releaseId),
			this.db
				.prepare("UPDATE game SET store_concept_id = ?, store_concept_am = datetime('now') WHERE id = ?")
				.bind(conceptId, gameId),
		]);
	}

	/**
	 * Die Eintraege, bei denen Nachpflege ueberhaupt etwas bringt - ohne die,
	 * die der Nutzer als "nicht im Store" vermerkt hat (Nachtrag 20j-c-b).
	 * Dieselbe Liste zaehlen Glocke und Einstellungen.
	 */
	async ohneZuordnung(): Promise<StoreNachpflege[]> {
		const { results } = await this.db.prepare(NACHPFLEGE_OFFEN_SQL).all<StoreNachpflege>();
		return results ?? [];
	}

	/**
	 * Beide Reiter von `/store-nachtragen` in EINEM D1-Aufruf (Nachtrag
	 * 20j-c-b): die offenen Eintraege (`ohneZuordnung`) und die vermerkten.
	 * Unabhaengig voneinander, also ein Batch.
	 */
	async nachpflege(): Promise<{ eintraege: StoreNachpflege[]; vermerkt: StoreVermerkt[] }> {
		const [offen, vermerkt] = await this.db.batch([this.db.prepare(NACHPFLEGE_OFFEN_SQL), this.db.prepare(NACHPFLEGE_VERMERKT_SQL)]);
		return {
			eintraege: (offen?.results ?? []) as StoreNachpflege[],
			vermerkt: (vermerkt?.results ?? []) as StoreVermerkt[],
		};
	}

	/**
	 * "Nicht im Store" vermerken oder zuruecknehmen (Nachtrag 20j-c-b) - ein
	 * Vermerk des NUTZERS, in eigener Spalte neben dem Fremdbefund
	 * `store_befund`, den der Store-Lauf alle zwoelf Stunden ueberschreibt.
	 * Der Lauf fasst die Spalte nicht an.
	 *
	 * Der alte Wert wird per Primaerschluessel gelesen; steht schon, was
	 * kommen soll, wird nichts geschrieben und nichts protokolliert. Sonst
	 * EIN Batch: Ereignis, dann das UPDATE mit derselben Bedingung. Scheitert
	 * eine Anweisung, bleibt beides aus und der Vermerk wie vorher.
	 *
	 * PS3 und Vita lehnt der Schreibpfad ab (`plattform`): Der Web-Store
	 * fuehrt sie gar nicht, "nicht im Store" waere dort keine Aussage.
	 */
	async nichtImStoreSetzen(releaseId: number, vermerken: boolean): Promise<NichtImStoreAusgang> {
		const vorher = await this.db
			.prepare("SELECT platform, store_nicht_im_store_am AS am FROM release WHERE id = ?")
			.bind(releaseId)
			.first<{ platform: Plattform; am: string | null }>();
		if (!vorher) return { art: "unbekannt" };
		if (OHNE_WEBSTORE.includes(vorher.platform)) return { art: "plattform" };
		if ((vorher.am !== null) === vermerken) return { art: "ok", geaendert: false, am: vorher.am };
		const am = vermerken ? jetztUtc() : null;
		const [, update] = await this.db.batch([
			this.events.statement({
				source: "nutzer",
				kind: "release_geaendert",
				releaseId,
				field: NICHT_IM_STORE_FELD,
				alt: vorher.am,
				neu: am,
			}),
			this.db
				.prepare(
					`UPDATE release SET store_nicht_im_store_am = ? WHERE id = ? AND store_nicht_im_store_am IS ${vermerken ? "NULL" : "NOT NULL"}`,
				)
				.bind(am, releaseId),
		]);
		return { art: "ok", geaendert: (update?.meta.changes ?? 0) > 0, am };
	}

	/**
	 * Die beiden Anweisungen, mit denen das Eintragen einer Adresse den
	 * Vermerk "nicht im Store" loescht (Nachtrag 20j-c-b) - fuer die
	 * Schreibpfade des Nutzers (`conceptVonHand`, `GamesRepository.releaseAendern`),
	 * nie fuer den Store-Lauf. Das Ereignis steht VOR dem UPDATE und traegt
	 * dieselbe Bedingung (8.5): Ohne Vermerk entsteht keines, und das UPDATE
	 * laeuft ins Leere.
	 */
	vermerkLoeschenAnweisungen(releaseId: number): D1PreparedStatement[] {
		return nichtImStoreLoeschen(this.db, this.events, releaseId);
	}

	/**
	 * Ein gefundener Preis. EIN Batch: Protokoll, Preis, Verlauf, Stempel.
	 *
	 * Die Protokollzeile steht VOR dem UPDATE und traegt dieselbe Bedingung
	 * (8.5) - so steht der alte Wert noch, und bei gleicher Produkt-Id
	 * entsteht gar kein Ereignis. Protokolliert wird nur die **Zuordnung**
	 * (die Produkt-Id), nie der Preis: Preise haben mit `price_snapshot`
	 * ihre eigene Historie, und ein Ereignis je Preisaenderung waere eine
	 * Flut - dieselbe Entscheidung wie bei den Trophaeen in 19b und den
	 * Gebrauchtpreisen in 20.
	 */
	async preisSchreiben(ziel: ZuPruefen, ergebnis: StoreErgebnis): Promise<{ neuZugeordnet: boolean }> {
		const anweisungen = this.preisAnweisungen(ziel.releaseId, ergebnis);
		const ergebnisse = await this.db.batch(anweisungen);
		// Nur aus dem Protokoll-Statement, nie als Summe ueber den Batch -
		// sonst zaehlen Preis und Verlauf mit (der Fehler aus Stufe 16).
		return { neuZugeordnet: (ergebnisse[0]?.meta.changes ?? 0) > 0 };
	}

	/** Die drei Anweisungen eines Preises - fuer `preisSchreiben` und die Portionen der Action. */
	private preisAnweisungen(releaseId: number, ergebnis: StoreErgebnis): D1PreparedStatement[] {
		return [
			this.events.insertSelect(
				"SELECT 'sync', r.game_id, r.id, g.title || ' (' || r.platform || ')', 'release_geaendert', " +
					"'psn_product_id', r.psn_product_id, ?, 'store' " +
					"FROM release r JOIN game g ON g.id = r.game_id " +
					"WHERE r.id = ? AND (r.psn_product_id IS NULL OR r.psn_product_id <> ?)",
				ergebnis.produktId,
				releaseId,
				ergebnis.produktId,
			),
			// Der Preis ist der GELTENDE (20j-d), Produkt-Id und Name bleiben die
			// der eigenen Fassung; die hoehere steht daneben oder wird geleert.
			this.db
				.prepare(
					"UPDATE release SET psn_product_id = ?, store_produkt_name = ?, store_price_cents = ?, " +
						"store_base_price_cents = ?, store_is_sale = ?, store_plus = ?, store_befund = 'preis', " +
						"store_hoeher_id = ?, store_hoeher_name = ?, store_eigen_cents = ?, store_eigen_grundspiel = ?, " +
						"store_geprueft_am = datetime('now') WHERE id = ?",
				)
				.bind(
					ergebnis.produktId,
					ergebnis.produktName,
					ergebnis.preisCents,
					ergebnis.grundpreisCents,
					ergebnis.istSale ? 1 : 0,
					ergebnis.imPlusKatalog ? 1 : 0,
					ergebnis.hoeher?.produktId ?? null,
					ergebnis.hoeher?.produktName ?? null,
					ergebnis.hoeher?.eigenCents ?? null,
					ergebnis.eigenGrundspiel === undefined || ergebnis.eigenGrundspiel === null ? null : ergebnis.eigenGrundspiel ? 1 : 0,
					releaseId,
				),
			this.verlaufSchreiben(releaseId, ergebnis),
		];
	}

	/**
	 * Kein Preis - und warum.
	 *
	 * `imPlusKatalog` ueberlebt dabei: Ein Titel ohne Kaufknopf kann trotzdem
	 * im Katalog liegen, und das ist fuer die Kaufentscheidung die wichtigere
	 * Auskunft als "kein Preis" (Nachtrag 21e).
	 *
	 * `unlesbar` stempelt NICHT: Eine Seite, die gerade nicht antwortete, ist
	 * keine Aussage ueber das Spiel, und der naechste Aufruf nimmt das
	 * Release wieder. Jeder andere Befund stempelt und raeumt den alten Preis
	 * weg - ein Titel, den der Store nicht mehr fuehrt, hat keinen Preis
	 * mehr, und der letzte waere eine Luege (Abschnitt 3). `psn_product_id`
	 * bleibt dabei stehen: Sie ist eine Zuordnung und wird von keinem
	 * automatischen Prozess zurueckgenommen.
	 */
	async befundSchreiben(releaseId: number, befund: StoreBefund, imPlusKatalog = false): Promise<void> {
		if (befund === "unlesbar") return;
		await this.befundAnweisung(releaseId, befund, imPlusKatalog).run();
	}

	/** Die eine Anweisung eines Befunds - fuer `befundSchreiben` und die Portionen der Action. */
	private befundAnweisung(releaseId: number, befund: StoreBefund, imPlusKatalog: boolean): D1PreparedStatement {
		return this.db
			.prepare(
				"UPDATE release SET store_price_cents = NULL, store_base_price_cents = NULL, store_is_sale = 0, " +
					"store_hoeher_id = NULL, store_hoeher_name = NULL, store_eigen_cents = NULL, " +
					"store_plus = ?, store_befund = ?, store_geprueft_am = datetime('now') WHERE id = ?",
			)
			.bind(imPlusKatalog ? 1 : 0, befund, releaseId);
	}

	/**
	 * Preisverlauf, nur bei Aenderung (Abschnitt 6): Der INSERT laeuft ins
	 * Leere, wenn der juengste Eintrag denselben Preis **derselben Fassung**
	 * nennt. Set-basiert, weil ein Lesen davor eine zweite Abfrage je Release
	 * waere.
	 *
	 * `product_id` ist die Fassung, deren Preis der Punkt ist (20j-d), der
	 * Name steht nur bei einer hoeheren Fassung (fuer das Diagramm). Weil die
	 * Fassung zum Vergleich gehoert, schreibt der erste Lauf nach Migration 0046
	 * je Release mit Preis einen Punkt, auch bei gleichem Preis: Die alten
	 * Punkte tragen keine Produkt-Id. Daran erkennt der Preisalarm danach, dass
	 * der erste Lauf vorbei ist.
	 *
	 * `kanal` bleibt NULL - er trennt die beiden Reihen INNERHALB des
	 * Gebrauchtkanals (haendler/markt, 0030). Der Store hat nur eine Reihe,
	 * und `channel = 'psn_store'` trennt sie schon vom Gebrauchtpreis. Das
	 * Diagramm aus 20f filtert erst nach `channel`, dann nach `kanal`.
	 */
	private verlaufSchreiben(releaseId: number, ergebnis: StoreErgebnis): D1PreparedStatement {
		const produkt = ergebnis.hoeher?.produktId ?? ergebnis.produktId;
		return this.db
			.prepare(
				"INSERT INTO price_snapshot (release_id, channel, source, price_cents, is_sale, currency, captured_at, product_id, product_name) " +
					"SELECT ?, 'psn_store', 'psn', ?, ?, ?, datetime('now'), ?, ? " +
					"WHERE NOT EXISTS (SELECT 1 FROM price_snapshot p WHERE p.release_id = ? AND p.channel = 'psn_store' " +
					"AND p.price_cents = ? AND p.product_id IS ? AND p.captured_at = " +
					"(SELECT MAX(q.captured_at) FROM price_snapshot q WHERE q.release_id = ? AND q.channel = 'psn_store'))",
			)
			.bind(
				releaseId,
				ergebnis.preisCents,
				ergebnis.istSale ? 1 : 0,
				ergebnis.waehrung,
				produkt,
				ergebnis.hoeher ? ergebnis.hoeher.produktName : null,
				releaseId,
				ergebnis.preisCents,
				produkt,
				releaseId,
			);
	}

	/**
	 * Wie viele Releases des Zuschnitts noch nie gefragt wurden - EINE
	 * Abfrage ueber idx_release_store, nicht die vier Zaehler von `stand()`
	 * (der Lesekosten-Fehler aus Stufe 20).
	 */
	async offeneAnzahl(): Promise<number> {
		const z = await this.db
			.prepare("SELECT COUNT(*) AS n FROM release WHERE store_geprueft_am IS NULL AND psn_product_id IS NOT NULL")
			.first<{ n: number }>();
		return z?.n ?? 0;
	}

	/** Zaehler fuer die Einstellungen. Zaehlt RELEASES, nicht Verlaufszeilen (der Fehler aus 20c). */
	async stand(): Promise<{
		mitPreis: number;
		imAngebot: number;
		imPlusKatalog: number;
		geprueft: number;
		ohneId: number;
		ohneWebstore: number;
	}> {
		const z = await this.db
			.prepare(
				"SELECT SUM(store_price_cents IS NOT NULL) AS mitPreis, " +
					"SUM(store_is_sale = 1) AS imAngebot, " +
					"SUM(store_plus = 1) AS imPlusKatalog, " +
					"SUM(store_geprueft_am IS NOT NULL) AS geprueft, " +
					"SUM(store_befund = 'ohne_id') AS ohneId, " +
					"SUM(store_befund = 'plattform') AS ohneWebstore " +
					"FROM release",
			)
			.first<{
				mitPreis: number;
				imAngebot: number;
				imPlusKatalog: number;
				geprueft: number;
				ohneId: number;
				ohneWebstore: number;
			}>();
		return {
			mitPreis: z?.mitPreis ?? 0,
			imAngebot: z?.imAngebot ?? 0,
			imPlusKatalog: z?.imPlusKatalog ?? 0,
			geprueft: z?.geprueft ?? 0,
			ohneId: z?.ohneId ?? 0,
			ohneWebstore: z?.ohneWebstore ?? 0,
		};
	}
}
