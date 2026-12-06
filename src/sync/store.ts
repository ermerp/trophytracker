import type { Repositories } from "../db";
import type { ZuPruefen } from "../db/store";
import { storeConceptIds } from "../domain/igdb";
import { ergebnisAusFassungen, OHNE_WEBSTORE, produktReihe, type StoreBefund, type StoreErgebnis, type StoreFassungen } from "../domain/store";
import type { IgdbClient } from "../igdb/client";
import { StoreAbrufError, type StoreClient } from "../psn/store";

/**
 * PSN Store-Preise (Abschnitt 7.4, Stufe 21).
 *
 * Seit Stufe 20j laeuft der Nachtlauf als GitHub Action (`storeLauf`,
 * src/sync/store-lauf.ts), nicht mehr im PSN-Fenster. Hier steht, was beide
 * Wege teilen: die Pruefung EINES Releases (`pruefeZiel`) - und der
 * Einzelabruf, der im Worker bleibt (21d). Es ist Sonys Schnittstelle, sie
 * braucht aber **kein Token**; ein abgelaufenes NPSSO legt die Preise nicht
 * still.
 *
 * Im Worker zaehlt der Einzelabruf seine FREMDANFRAGEN selbst (CLAUDE.md: 50
 * je Aufruf auf dem Free Tier). Ein Release kostet beim ersten Mal bis zu
 * vier Anfragen - eine Concept-Seite und bis zu drei Produktseiten -, danach
 * genau eine.
 */

/**
 * Hoechstzahl eigener Fremdanfragen je Aufruf. Vierzig von fuenfzig - die
 * zehn Reserve sind dieselbe Vorsicht wie in Stufe 20e.
 */
export const FREMDANFRAGEN_HOECHSTENS = 40;

/**
 * Wie viele Produktseiten je Release hoechstens gefragt werden.
 *
 * Drei, weil Sonys Standardprodukt nicht immer kaeuflich ist: Bei Mass
 * Effect: Andromeda antwortet es mit `UNAVAILABLE`, und der naechste
 * Kandidat traegt den Preis (gemessen am 02.10.2026).
 */
export const PRODUKTE_JE_RELEASE = 3;

/**
 * Releases je POST der Store-Action (Stufe 20j). Ein Preis kostet drei
 * Anweisungen, ein Befund eine - zehn Preise sind also 30, mit der Abfrage
 * davor 31 von den 50 je Aufruf, die D1 dokumentiert. Startwert wie
 * `MARKT_JE_POST`, nach den ersten Laeufen an der gemessenen CPU je POST
 * angepasst.
 */
export const STORE_JE_POST = 10;

/** Was ein Lauf der Store-Action vermerkt (Stufe 20j) - nur Zahlen und feste Texte. */
export type StoreActionErgebnis = {
	status: "erfolg" | "fehler";
	geprueft: number;
	mitPreis: number;
	imAngebot: number;
	imPlusKatalog: number;
	zugeordnet: number;
	ohneTreffer: number;
	/** Wie viele Releases nach dem Lauf noch faellig sind - dieselbe Bedingung wie die Auswahl. */
	nochOffen: number;
	meldung?: string;
};

/** Die Verlaufszeile eines Laufs der Store-Action, im Format der Cron-Zeilen. */
export function storeActionZeile(e: StoreActionErgebnis): string {
	const teile = [
		"cron: store bereich=action",
		`store=${e.status}`,
		`geprueft=${e.geprueft}`,
		`preis=${e.mitPreis}`,
		`angebot=${e.imAngebot}`,
		`plus=${e.imPlusKatalog}`,
		`zugeordnet=${e.zugeordnet}`,
		`offen=${e.nochOffen}`,
	];
	if (e.meldung) teile.push(`meldung="${e.meldung}"`);
	return teile.join(" ");
}

export type StoreSchrittErgebnis = {
	status: "erfolg" | "fehler";
	geprueft: number;
	mitPreis: number;
	imAngebot: number;
	imPlusKatalog: number;
	/** Releases, die in diesem Lauf erstmals eine Produkt-Id bekamen. */
	zugeordnet: number;
	ohneTreffer: number;
	nochOffen: number;
	anfragen: number;
	weiter: boolean;
	meldung?: string;
};

/**
 * EIN Release jetzt pruefen - ohne Frist, ohne Zuschnitt (Nachtrag 21d).
 *
 * Dieselbe Pruefung wie im Nachtlauf (`pruefeZiel`), nur mit einer
 * einelementigen Portion: Wer von Hand eine Adresse eintraegt, soll den Preis
 * sofort sehen. Zwei Eingaenge auf dieselbe Maschinerie - damit kann die
 * Regel nicht auseinander laufen.
 *
 * `null` heisst: Dieses Release gibt es nicht.
 */
export async function einesPruefen(
	repos: Repositories,
	store: StoreClient,
	igdb: IgdbClient,
	releaseId: number,
): Promise<StoreSchrittErgebnis | null> {
	const ziel = await repos.store.eines(releaseId);
	if (ziel === null) return null;
	return portion(repos, store, igdb, [ziel], 1);
}

async function portion(
	repos: Repositories,
	store: StoreClient,
	igdb: IgdbClient,
	ziele: ZuPruefen[],
	n: number,
): Promise<StoreSchrittErgebnis> {
	if (ziele.length === 0) return leer({ status: "erfolg" });

	let anfragen = 0;

	// Die Concept-Ids fuer die ganze Portion in EINER IGDB-Anfrage, nicht je
	// Release. Ohne IGDB-Zugang laeuft der Schritt mit dem, was schon da ist.
	// PS3 und Vita bleiben aussen vor - fuer sie fuehrt der Web-Store nichts,
	// also waere schon die IGDB-Frage vergebliche Arbeit (21d).
	// Wer schon eine Produkt-Id hat, braucht keine Concept-Id - die ist nur
	// der Weg dorthin. Gefragt wird deshalb nur, wenn mindestens ein Ziel
	// wirklich eine braucht: Beim Einzelabruf mit eingefuegter Produktadresse
	// spart das die halbe Wartezeit, im Nachtlauf aendert es nichts, weil dort
	// ohnehin fast immer eines ohne Id dabei ist.
	// Gestempelt wird nur, was in der IGDB-Anfrage stand (Nachtrag 20j-b):
	// Ein Spiel ohne IGDB-Id kann nicht gefragt werden, und mehr als
	// IGDB_IDS_JE_ANFRAGE wirft der Client, statt still zu kuerzen - hier
	// kommt ohnehin nur ein Release an (`einesPruefen`).
	const offen = repos.store
		.nochOhneConcept(ziele)
		.filter((z) => !OHNE_WEBSTORE.includes(z.plattform) && z.produktId === null)
		.flatMap((z) => (z.igdbId === null ? [] : [{ gameId: z.gameId, igdbId: z.igdbId }]));
	if (offen.length > 0 && igdb.konfiguriert()) {
		try {
			const roh = await igdb.storeNachIds(offen.map((z) => z.igdbId));
			anfragen++;
			const treffer = storeConceptIds(roh);
			await repos.store.conceptSetzen(treffer, offen);
			for (const z of ziele) {
				const neu = z.igdbId === null ? undefined : treffer.get(z.igdbId);
				if (neu !== undefined) z.conceptId = neu;
			}
		} catch {
			// Ein IGDB-Ausfall darf die Portion nicht kosten: Was schon eine
			// Concept-Id hat, wird trotzdem gefragt. Dieselbe Linie wie 18b.
		}
	}

	// Dieselbe Concept-Seite nicht zweimal: Ein Concept deckt alle Fassungen
	// eines Spiels ab, und bei einem Cross-Gen-Titel stehen PS4- und
	// PS5-Release beide in der Portion (Horizon Forbidden West). Der Puffer
	// gilt nur fuer diesen Aufruf - zwischen zwei Naechten soll nichts
	// veralten.
	const conceptPuffer = new Map<string, Awaited<ReturnType<StoreClient["holeConcept"]>>>();

	let geprueft = 0;
	let mitPreis = 0;
	let imAngebot = 0;
	let imPlusKatalog = 0;
	let zugeordnet = 0;
	let ohneTreffer = 0;

	for (const ziel of ziele) {
		// Aufhoeren, bevor die naechste Runde das Budget ueberzieht. Die
		// uebrigen Releases bleiben ungestempelt und kommen beim naechsten
		// Aufruf wieder. PS3 und Vita kosten nichts und laufen trotzdem durch.
		if (!OHNE_WEBSTORE.includes(ziel.plattform) && anfragen + 1 + PRODUKTE_JE_RELEASE > FREMDANFRAGEN_HOECHSTENS) break;

		const aus = await pruefeZiel(store, ziel, conceptPuffer, FREMDANFRAGEN_HOECHSTENS - anfragen);
		anfragen += aus.anfragen;
		if (aus.art === "abruffehler") continue;
		if (aus.art === "preis") {
			const { neuZugeordnet } = await repos.store.preisSchreiben(ziel, aus.ergebnis);
			geprueft++;
			mitPreis++;
			if (aus.ergebnis.istSale) imAngebot++;
			if (aus.ergebnis.imPlusKatalog) imPlusKatalog++;
			if (neuZugeordnet) zugeordnet++;
			continue;
		}
		await repos.store.befundSchreiben(ziel.releaseId, aus.befund, aus.nurKatalog);
		if (aus.befund !== "unlesbar") {
			geprueft++;
			ohneTreffer++;
		}
	}

	const nochOffen = await repos.store.offeneAnzahl();
	// `weiter` kommt aus der Portionsgroesse, nicht aus einem Zaehler - wie
	// in Stufe 20e. Eine volle Portion heisst, dass wahrscheinlich mehr
	// wartet; der naechste Aufruf korrigiert sich ohnehin selbst.
	return {
		status: "erfolg",
		geprueft,
		mitPreis,
		imAngebot,
		imPlusKatalog,
		zugeordnet,
		ohneTreffer,
		nochOffen,
		anfragen,
		weiter: ziele.length === n,
	};
}

/**
 * Die Fassungslisten eines Laufs, je Concept, Plattform und Titel (Nachtrag
 * 20j-d). Je Plattform, weil der Leser abbricht, sobald jede Fassung DIESER
 * Plattform einen Preis hat - bei einem Cross-Gen-Titel kostet das eine
 * Concept-Seite je Release, so viele Anfragen wie vorher die Produktseiten.
 */
export type FassungsPuffer = Map<string, StoreFassungen | "fehlt" | null>;

/** Was die Pruefung EINES Releases ergab - geschrieben wird erst danach. */
export type ZielAusgang = { anfragen: number } & (
	| { art: "preis"; ergebnis: StoreErgebnis }
	| { art: "befund"; befund: StoreBefund; nurKatalog: boolean }
	/** Ein einzelner Fehlschlag: ungestempelt, beim naechsten Lauf wieder faellig (wie Stufe 20). */
	| { art: "abruffehler" }
);

/**
 * EIN Release beim Store pruefen, ohne zu schreiben (Stufe 20j).
 *
 * Derselbe Weg fuer den Worker (Einzelabruf, 21d) und die Store-Action (in
 * Node, ohne CPU-Grenze): Wie aus Produkt-Id, Concept und Region ein Preis
 * oder ein Befund wird, steht nur hier. Geschrieben wird beim Aufrufer - im
 * Worker sofort, in der Action ueber `POST /api/sync/store/ergebnisse`.
 *
 * `hoechstens` begrenzt die Anfragen dieses Releases; die Action hat keine
 * Grenze je Aufruf und gibt `Infinity`.
 *
 * **Hoehere Fassung (Nachtrag 20j-d) nur mit `fassungsPuffer`**, also nur in
 * der Action: Mit Produkt- UND Concept-Id liest sie statt der Produktseite die
 * Concept-Seite (`holeFassungen`) und nimmt den Preis nach `geltendeFassung`.
 * Der Einzelabruf im Worker gibt keinen Puffer und liest wie bisher nur die
 * Produktseite - die Concept-Seite bis 384 KB kostete die Fassungsroute in der
 * Produktion schon 6-12 ms CPU (06.12.2026), zwei Seiten in einem Aufruf waeren
 * mehr. Dort gilt bis zum naechsten Lauf der Preis der eigenen Fassung.
 * Rueckfall auf die Produktseite, wenn die Concept-Seite fehlt (302), nicht
 * lesbar ist oder die eigene Fassung dort keinen Kaufpreis hat (dann kann es
 * ein `nur_katalog` sein, und das liest nur die Produktseite).
 */
export async function pruefeZiel(
	store: StoreClient,
	ziel: ZuPruefen,
	conceptPuffer: Map<string, Awaited<ReturnType<StoreClient["holeConcept"]>>>,
	hoechstens = Number.POSITIVE_INFINITY,
	fassungsPuffer?: FassungsPuffer,
): Promise<ZielAusgang> {
	// PS3 und Vita: Befund ohne einen einzigen Abruf (21d). Der Web-Store
	// fuehrt fuer sie keine Produktseiten mehr - dreifach gemessen am
	// 03.10.2026 (OHNE_WEBSTORE). Hier zu fragen waere Verkehr fuer eine
	// Antwort, die feststeht.
	if (OHNE_WEBSTORE.includes(ziel.plattform)) return { art: "befund", befund: "plattform", nurKatalog: false, anfragen: 0 };

	let anfragen = 0;
	let befund: StoreBefund = "unlesbar";
	// Ueberlebt den Weg bis zum Stempel: Ein Titel ohne Kaufknopf kann im
	// PS-Plus-Katalog liegen, und das soll nicht verlorengehen (21e).
	let nurKatalog = false;
	try {
		// 0. In der Action: die Concept-Seite mit allen Fassungen (20j-d).
		if (ziel.produktId !== null && ziel.conceptId !== null && fassungsPuffer !== undefined) {
			const schluessel = `${ziel.conceptId}|${ziel.plattform}|${ziel.titel}`;
			let liste = fassungsPuffer.get(schluessel);
			if (liste === undefined) {
				liste = await store.holeFassungen(ziel.conceptId, ziel.titel, ziel.plattform);
				anfragen++;
				fassungsPuffer.set(schluessel, liste);
			}
			if (liste !== null && liste !== "fehlt") {
				const ergebnis = ergebnisAusFassungen(liste.fassungen, ziel.produktId);
				if (ergebnis) return { art: "preis", ergebnis, anfragen };
			}
		}

		// 1. Eine bekannte Produkt-Id ist der billige Weg: eine Anfrage.
		if (ziel.produktId !== null) {
			const ergebnis = await store.holePreis(ziel.produktId);
			anfragen++;
			if (ergebnis === "nur_katalog") nurKatalog = true;
			else if (ergebnis) return { art: "preis", ergebnis, anfragen };
			// Die gespeicherte Id traegt keinen Kaufknopf mehr. Mit einer
			// Concept-Id laesst sich das aufloesen, ohne sie nicht.
			befund = "ohne_kauf";
		}

		// 2. Sonst ueber das Concept aufloesen.
		if (ziel.conceptId === null) {
			befund = ziel.produktId === null ? "ohne_id" : befund;
		} else {
			let stand = conceptPuffer.get(ziel.conceptId);
			if (stand === undefined) {
				stand = await store.holeConcept(ziel.conceptId);
				anfragen++;
				conceptPuffer.set(ziel.conceptId, stand);
			}
			// Drei verschiedene Antworten, drei verschiedene Befunde
			// (Nachtrag 21e): Eine Seite, die es gar nicht gibt, ist
			// endgueltig und gehoert in die Nachpflege; eine, die wir nicht
			// lesen konnten, ist einen weiteren Versuch wert. Vorher waren
			// beide `unlesbar` - und *Dying Light* versuchte es fuenf
			// Naechte lang vergeblich, weil IGDBs Concept 201129 im
			// deutschen Store mit 302 antwortet.
			if (stand === "fehlt") {
				// Gibt es die Seite anderswo? Eine Anfrage, nur hier (21f).
				// Antwortet ein anderer Store mit Produkten, liegt es an der
				// REGION und nicht am Spiel - und dann gibt es nichts
				// nachzutragen, also gehoert es auch nicht in die
				// Nachpflegeliste. Ohne diese Unterscheidung stuende dort
				// ein Posten, an dem niemand arbeiten kann.
				befund = (await store.kenntAndereRegion(ziel.conceptId)) ? "regional" : "ohne_id";
				anfragen++;
			} else if (stand === null) befund = "unlesbar";
			else if (stand.ohneProdukt) befund = "delistet";
			else {
				const reihe = produktReihe(stand.produkte, ziel.titel, ziel.plattform, stand.standardId);
				befund = reihe.length === 0 ? "fremd" : "ohne_kauf";
				for (const produkt of reihe.slice(0, PRODUKTE_JE_RELEASE)) {
					if (anfragen >= hoechstens) break;
					const ergebnis = await store.holePreis(produkt.id);
					anfragen++;
					if (ergebnis === "nur_katalog") {
						nurKatalog = true;
						continue;
					}
					if (ergebnis) return { art: "preis", ergebnis, anfragen };
				}
			}
		}
	} catch (fehler) {
		if (fehler instanceof StoreAbrufError) return { art: "abruffehler", anfragen };
		throw fehler;
	}
	return { art: "befund", befund, nurKatalog, anfragen };
}

function leer(teil: { status: "erfolg" | "fehler"; meldung?: string }): StoreSchrittErgebnis {
	return {
		geprueft: 0,
		mitPreis: 0,
		imAngebot: 0,
		imPlusKatalog: 0,
		zugeordnet: 0,
		ohneTreffer: 0,
		nochOffen: 0,
		anfragen: 0,
		weiter: false,
		...teil,
	};
}

export type { ZuPruefen };
