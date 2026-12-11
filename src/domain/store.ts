import type { Plattform } from "./titel";
import { titelSchluessel } from "./titel";

/**
 * Die Auswertung der PlayStation-Store-Seiten (Abschnitt 7.4, Stufe 21).
 *
 * Reine Funktionen, ohne Netz und ohne Datenbank testbar. Der Abruf selbst
 * steht in src/psn/store.ts.
 *
 * **Warum die Seite und nicht GraphQL** (gemessen am 02.10.2026): Sonys
 * GraphQL-Endpunkt ist unauthentifiziert erreichbar, fuehrt aber eine
 * Allowlist - ein unbekannter Hash *und* ein mitgesendeter Query-Text
 * antworten beide mit 400 "Query not whitelisted". Die Hashes sind
 * Pruefsummen ueber den Query-Text aus Sonys Bundle und rotieren mit jedem
 * Store-Deploy. Die Produktseite dagegen liefert den Preis serverseitig
 * gerendert mit, ohne Anmeldung und ohne User-Agent, und die robots.txt des
 * Store sperrt genau zwei Pfade (/chihiro-api/, /event/batch) - die
 * Produktseite ist nicht darunter, anders als die Suche bei rebuy, medimops
 * und Geizhals (7.3).
 */

/**
 * Ein Preis, so wie der Store ihn an einem Kaufknopf nennt. Werte in Cent.
 */
export type StorePreis = {
	preisCents: number;
	grundpreisCents: number;
	waehrung: string;
	istSale: boolean;
};

/**
 * Was zu einem Release am Ende in der Datenbank steht.
 *
 * `produktId` und `produktName` sind immer die EIGENE Fassung (die in
 * `release.psn_product_id`), der Preis (`StorePreis`) ist der GELTENDE
 * (Nachtrag 20j-d): Gilt eine hoehere Fassung, nennt `hoeher` sie und den
 * aktuellen Preis der eigenen. Fehlt `hoeher` oder ist es `null`, gilt die
 * eigene - beides heisst dasselbe, ein Aufrufer ohne Concept-Seite kennt
 * keine hoehere Fassung.
 */
export type StoreErgebnis = StorePreis & {
	produktId: string;
	produktName: string | null;
	imPlusKatalog: boolean;
	hoeher?: StoreHoeher | null;
	/** Ist die eigene Fassung das automatische Grundspiel? `null`/fehlend: unbekannt. */
	eigenGrundspiel?: boolean | null;
};

/** Die hoehere Fassung, deren Preis gilt (Nachtrag 20j-d). */
export type StoreHoeher = {
	produktId: string;
	produktName: string | null;
	/** Der aktuelle Preis der eigenen Fassung - fuer "guenstiger als …". */
	eigenCents: number;
};

/**
 * Warum kein Preis da ist. Unterscheidbar und nicht als Boolean (Abschnitt 3)
 * - "IGDB kennt das Spiel nicht" und "Sony verkauft es nicht mehr" sind
 * verschiedene Befunde, und nur der zweite ist eine Aussage ueber den Titel.
 */
export const STORE_BEFUNDE = [
	"preis",
	"ohne_id",
	"delistet",
	"ohne_kauf",
	"fremd",
	"unlesbar",
	"plattform",
	"regional",
] as const;
export type StoreBefund = (typeof STORE_BEFUNDE)[number];

/**
 * Sonys Titel-Id nennt die Plattform in ihrem Praefix, und die Produkt-Id
 * traegt sie in der Mitte: EP9000-**CUSA13323_00**-GHOSTSHIP0000000.
 *
 * Seit Nachtrag 20j-e nur noch der **Rueckfall**: Entschieden wird an Sonys
 * `platforms` je Produkt (`aufPlattform`), das Praefix gilt nur, wo die Seite
 * keine nennt. Es irrt bei Cross-Gen-Kaeufen - ein `PPSA`-Produkt mit
 * `platforms: ["PS4","PS5"]` ist auch ein PS4-Produkt (Befund vom 06.12.2026:
 * 8 von 11 Releases mit `fremd` waren deshalb falsch).
 */
export const PLATTFORM_PRAEFIX: Record<Plattform, readonly string[]> = {
	PS5: ["PPSA"],
	PS4: ["CUSA"],
	PS3: ["BLES", "BLUS", "BCES", "BCUS", "NPEB", "NPUB", "NPHB", "NPEA"],
	PSVITA: ["PCSB", "PCSE", "PCSF", "PCSA", "VLES", "VCES"],
};

/**
 * Knopftypen, die ein Kauf sind. `UPSELL_*` ist keiner - und `UNAVAILABLE`
 * heisst "gibt es, ist aber nicht kaeuflich" (gemessen an Mass Effect:
 * Andromeda).
 */
const KAUF_TYPEN = new Set(["ADD_TO_CART", "BUY_NOW", "PRE_ORDER"]);

/** Der Knopf, der die Mitgliedschaft im PS-Plus-Katalog anzeigt. */
const PLUS_KATALOG = "UPSELL_PS_PLUS_GAME_CATALOG";

/** Ein Kaufknopf, so weit wir ihn anfassen. */
export type CtaRoh = {
	type?: string;
	price?: {
		basePriceValue?: number;
		discountedValue?: number;
		currencyCode?: string;
		serviceBranding?: string[];
	} | null;
};

/** Der `cache` eines env-Blocks, so weit wir ihn anfassen. */
export type CacheRoh = Record<string, unknown>;

/**
 * Die Bloecke einer Store-Seite: `<script id="env:…" type="application/json">`.
 *
 * Eine Seite traegt ZWOELF BIS VIERZEHN davon, einen je Oberflaechenbaustein
 * (gemessen am 02.10.2026). Der Aufrufer sucht sich den richtigen heraus -
 * `preisBlock` und `conceptBlock` wissen, welcher das ist.
 */
const BLOCK_PRAEFIX = '<script id="env:';
const BLOCK_ANFANG = '<script id="env:[^"]*" type="application/json">';
const BLOCK_ENDE = "</script>";

/**
 * Die Bloecke einer Seite, die als Strom ankommt (Stufe 18l).
 *
 * `weiter` haengt ein Stueck an und liefert die Bloecke, die damit
 * vollstaendig geworden sind - `daten` ist `null` fuer einen Block, der kein
 * JSON ist (der ist nicht unser Block, aber auch kein Grund steckenzubleiben).
 *
 * **Gesucht wird nur im neuen Teil.** Bis 18l lag die ganze bisher gelesene
 * Seite in einem wachsenden Text, und jedes Stueck suchte ihn von der letzten
 * Blockgrenze an erneut ab - bei 60 KB bis zum Preisblock und kleinen
 * Stuecken ein Vielfaches der Seite. Jetzt merkt sich der Leser, bis wohin er
 * gesucht hat, und behaelt nur den unverarbeiteten Rest: hoechstens einen
 * halben Block oder ein paar Zeichen, die der Anfang eines Markers sein
 * koennten. Ein Marker oder ein `</script>` ueber eine Stueckgrenze hinweg
 * wird so trotzdem gefunden.
 */
export class BlockStrom {
	/** Was noch nicht verarbeitet ist - ab einer Blockgrenze. */
	private rest = "";
	/** Bis hierher ist `rest` nach einem Anfang abgesucht. */
	private sucheAb = 0;
	/** Ein Anfang ist gefunden, und `rest` beginnt mit seinem Inhalt. */
	private imBlock = false;
	/** Bis hierher ist der Inhalt nach `</script>` abgesucht. */
	private endeAb = 0;
	// Je Leser ein eigener Ausdruck: Ein geteiltes `lastIndex` am Modul waere
	// Zustand zwischen zwei Abrufen.
	private readonly anfangSuche = new RegExp(BLOCK_ANFANG, "y");

	weiter(stueck: string): unknown[] {
		this.rest += stueck;
		const raus: unknown[] = [];
		for (;;) {
			if (!this.imBlock) {
				const anfang = this.rest.indexOf(BLOCK_PRAEFIX, this.sucheAb);
				if (anfang < 0) {
					// Nichts gefunden: Behalten wird nur, was der Beginn eines
					// Markers sein koennte, der im naechsten Stueck weitergeht.
					this.rest = this.rest.slice(Math.max(0, this.rest.length - BLOCK_PRAEFIX.length + 1));
					this.sucheAb = 0;
					break;
				}
				this.anfangSuche.lastIndex = anfang;
				const treffer = this.anfangSuche.exec(this.rest);
				if (!treffer) {
					// Der Tag ist noch nicht ganz da - oder es ist kein Block.
					if (this.rest.indexOf(">", anfang) < 0) {
						this.rest = this.rest.slice(anfang);
						this.sucheAb = 0;
						break;
					}
					this.sucheAb = anfang + 1;
					continue;
				}
				this.rest = this.rest.slice(anfang + treffer[0].length);
				this.imBlock = true;
				this.endeAb = 0;
			}
			const ende = this.rest.indexOf(BLOCK_ENDE, this.endeAb);
			if (ende < 0) {
				// Noch nicht vollstaendig: Beim naechsten Stueck nur dort weiter,
				// wo ein `</script>` ueber die Grenze reichen koennte.
				this.endeAb = Math.max(0, this.rest.length - BLOCK_ENDE.length + 1);
				break;
			}
			let daten: unknown = null;
			try {
				daten = JSON.parse(this.rest.slice(0, ende));
			} catch {
				// Ein Block, der kein JSON ist, ist nicht unser Block.
			}
			raus.push(daten);
			this.rest = this.rest.slice(ende + BLOCK_ENDE.length);
			this.imBlock = false;
			this.sucheAb = 0;
		}
		return raus;
	}
}

/** Alle vollstaendigen Bloecke eines ganzen Textes - fuer Tests und Seiten am Stueck. */
export function bloeckeAus(text: string): unknown[] {
	return new BlockStrom().weiter(text);
}

function cacheVon(daten: unknown): CacheRoh | null {
	const c = (daten as { cache?: unknown } | null)?.cache;
	return c && typeof c === "object" ? (c as CacheRoh) : null;
}

/**
 * Ist das der Block mit den Kaufknoepfen dieses Produkts?
 *
 * Es genuegt NICHT, nach irgendeinem `GameCTA:` zu suchen: Mehrere Bausteine
 * einer Seite tragen einen `ADD_TO_CART`, und nur einer davon fuehrt den
 * Preis mit. Bei Horizon Forbidden West hat der Block bei Byte 50 111 einen
 * Knopf ohne Preis und der bei 62 420 denselben Knopf mit Preis - wer den
 * ersten nimmt, bekommt nichts (gemessen am 02.10.2026).
 */
export function istPreisBlock(daten: unknown, produktId: string): CacheRoh | null {
	const c = cacheVon(daten);
	if (!c || !c[`Product:${produktId}`]) return null;
	const hatPreis = Object.entries(c).some(
		([k, v]) =>
			k.startsWith("GameCTA:") &&
			k.includes(produktId) &&
			typeof (v as CtaRoh)?.price?.basePriceValue === "number",
	);
	return hatPreis ? c : null;
}

/** Der Concept-Eintrag eines Blocks - der mit der Produktliste, nicht der mit dem Namen. */
export function istConceptBlock(daten: unknown): { cache: CacheRoh; concept: ConceptRoh } | null {
	const c = cacheVon(daten);
	if (!c) return null;
	const schluessel = Object.keys(c).find((k) => k.startsWith("Concept:"));
	if (!schluessel) return null;
	const concept = c[schluessel] as ConceptRoh;
	return concept && "products" in concept ? { cache: c, concept } : null;
}

export type ConceptRoh = {
	defaultProduct?: { __ref?: string } | null;
	products?: { __ref?: string }[] | null;
	isAnnounce?: boolean;
};

/**
 * Ein Produkt, so wie die Concept-Seite es nennt. `plattformen` ist Sonys
 * `platforms` (Nachtrag 20j-e); fehlt es oder ist es leer, entscheidet das
 * Praefix der Id (`aufPlattform`).
 */
export type ProduktRoh = { id: string; name: string | null; plattformen?: readonly string[] | null };

/**
 * Traegt `platforms` je Produkt aus einem Block in `ziel` ein - der erste
 * nichtleere Fund gilt (Nachtrag 20j-e). Rein, ohne Netz; fuer den
 * Concept-Leser im Store-Client und fuer `FassungsSammler` dieselbe Regel.
 *
 * **Ueber mehrere Bloecke**, weil der Concept-Block mit Produktliste und
 * Namen `platforms` NICHT traegt (gemessen am 07.12.2026): Es steht in
 * spaeteren Bausteinen derselben Seite, teils nur als Teilobjekt
 * `Product:<id>` mit `platforms` und ohne Namen - bei *Resident Evil 7*
 * (Concept 220037) in einem weiteren Block mit demselben Concept.
 */
export function plattformenSammeln(daten: unknown, ziel: Map<string, readonly string[]>): void {
	const cache = cacheVon(daten);
	if (!cache) return;
	for (const [schluessel, wert] of Object.entries(cache)) {
		if (!schluessel.startsWith("Product:")) continue;
		const id = schluessel.slice("Product:".length);
		if (ziel.has(id)) continue;
		const roh = (wert as { platforms?: unknown } | null)?.platforms;
		if (!Array.isArray(roh)) continue;
		const plattformen = roh.filter((x): x is string => typeof x === "string");
		if (plattformen.length > 0) ziel.set(id, plattformen);
	}
}

/**
 * Die Produkte eines Concepts, in der Reihenfolge, in der sie gefragt werden.
 *
 * Drei Regeln, jede an den echten 79 Releases gemessen (02.10.2026):
 *
 * 1. **Titelschluessel zuerst.** `titelSchluessel` ist genau dafuer da und
 *    traegt die Editionszusaetze bereits weg. 42 von 57 Treffern kommen so
 *    zustande, und er verwirft zugleich die Demos: "Kitchen [demo]" hat mit
 *    "resident evil 7 biohazard" nichts zu tun.
 * 2. **Dann Sonys Standardprodukt.** Es steht als `defaultProduct` am
 *    Concept und ist Sonys eigene Wahl - sie traegt 15 weitere Treffer, auch
 *    dort, wo der Name uebersetzt ist ("Mittelerde: Schatten des Krieges").
 * 3. **Ein Rueckfall nur bei verwandtem Namen.** Ohne diese Schranke nahm
 *    der Rueckfall fuer Resident Evil 7 das Produkt "Kitchen [demo]" fuer
 *    0,25 EUR. Verwandt heisst: ein Schluessel steckt im anderen.
 *
 * Vor allen drei Stufen fallen die Probespiele heraus (`PROBE_WOERTER`,
 * 20j-b) - "verwandt" allein haelt eine Demo nicht auf, deren Name den
 * Spieltitel enthaelt - und ebenso die Beigaben wie ein Soundtrack
 * (`BEIGABE_WOERTER`, 20j-g).
 *
 * Alles andere bleibt ungefragt. Lieber "unbekannt" als der Preis eines
 * fremden Produkts - dieselbe Linie wie beim Titelabgleich in 7.3.
 *
 * **Innerhalb der Treffergruppe gewinnt der KUERZESTE Name, nicht Sonys
 * Standardprodukt** (Nachtrag 21c). Das war im ersten Entwurf umgekehrt und
 * kostete bei *Outcast: Second Contact* den Faktor 3,3: Das Concept fuehrt
 * "Outcast - Second Contact" fuer 14,99 EUR und "Outcast - Second Contact
 * Deluxe Edition" fuer 49,99 EUR, Sonys Standard ist die Deluxe - und weil
 * `titelSchluessel` "deluxe edition" wegtraegt, haben BEIDE denselben
 * Schluessel. Wer schon weiss, dass alle Kandidaten dasselbe Spiel sind,
 * braucht Sonys Vorschlag nicht mehr: Dann ist der schlichteste Name das
 * Basisspiel. Umgekehrt bleibt der Standard die beste Auskunft, wo der Name
 * NICHT passt - dort gibt es keinen Titelbeleg.
 *
 * Der Fall faellt nur auf, wenn der Zusatz in der Abkuerzungsliste von
 * `titelSchluessel` steht: "SnowRunner - 5-Year Anniversary Edition" wird zu
 * "snowrunner 5 year anniversary" und landet gar nicht erst in der Gruppe.
 * Gemessen am 03.10.2026 ueber alle 57 Treffer: genau ein Fall.
 */
/**
 * Woerter, an denen ein Probespiel zu erkennen ist (Nachtrag 20j-b). Als
 * ganzes Wort, gleich ob frei oder in Klammern ("Kitchen [demo]").
 *
 * Ein Produkt mit einem davon kommt weder in die Treffergruppe noch in den
 * Rueckfall - es sei denn, der Spieltitel selbst traegt dasselbe Wort. Der
 * Rueckfall "verwandt" liess sonst die Demo durch, sobald der Spieltitel im
 * Demo-Namen steckt: "RESIDENT EVIL 2 R.P.D. Demo" fuer 0,25 EUR stand seit
 * dem ersten Store-Lauf an Resident Evil 2 (PS4), und der erste Lauf nach
 * 20j-b haette "Resident Evil 3: Raccoon City Demo" an Resident Evil 3
 * gehaengt. Die Schranke aus 21 (Kitchen [demo]) fing nur Demos mit fremdem
 * Namen.
 */
export const PROBE_WOERTER = ["demo", "trial", "testversion", "probeversion", "beta", "prologue", "prolog"] as const;

/**
 * Woerter, an denen eine Beigabe zum Spiel zu erkennen ist - kein Spiel,
 * also nie der Preis (Nachtrag 20j-g). Dieselbe Regel wie bei
 * `PROBE_WOERTER` (ganzes Wort, ausser der Spieltitel traegt es), aber eine
 * eigene Liste: Ein Soundtrack ist kein Probespiel, und die Fassungsliste
 * zaehlt nur die Probespiele als ausgeblendet.
 *
 * Anlass (11.12.2026): Der Store-Lauf hing an RESOGUN (PS4) das Produkt
 * "RESOGUN™: Original-Soundtrack" - das Spiel selbst wird nicht mehr
 * verkauft, und der Rueckfall "verwandt" nahm den Soundtrack, weil der
 * Spieltitel in seinem Namen steckt. Unter 331 Produktnamen der Produktion
 * der einzige Soundtrack; kein anderer Name traegt "soundtrack" oder "ost"
 * als ganzes Wort (nur in Wortteilen wie Ghost, Frostpunk, Lost Judgment).
 * Ein Buendel "Spiel + Soundtrack" fiele ebenso heraus - unter den 331
 * keines.
 */
export const BEIGABE_WOERTER = ["soundtrack", "ost"] as const;

/** Ganzes Wort: weder Buchstabe noch Ziffer davor oder danach - "Original-Soundtrack" ja, "Ghost" nein. */
const wortMuster = (woerter: readonly string[]) =>
	new RegExp(`(?<![\\p{L}\\p{N}])(${woerter.join("|")})(?![\\p{L}\\p{N}])`, "giu");

const PROBE_MUSTER = wortMuster(PROBE_WOERTER);
const BEIGABE_MUSTER = wortMuster(BEIGABE_WOERTER);

const merkmale = (name: string, muster: RegExp): Set<string> =>
	new Set([...name.matchAll(muster)].map((m) => m[1]!.toLowerCase()));

/** Die Probe-Woerter eines Namens, klein geschrieben. */
export function probeMerkmale(name: string): Set<string> {
	return merkmale(name, PROBE_MUSTER);
}

/**
 * Der Schluessel, mit dem `produktReihe` Produktnamen und Spieltitel
 * vergleicht (Nachtrag 20j-b): `titelSchluessel`, dazu ohne die
 * Plattform-Woerter ps3/ps4/ps5 und ohne Leerzeichen. NUR hier -
 * `titelSchluessel` selbst gilt fuer alle Abgleiche und bleibt unberuehrt
 * (CLAUDE.md, "Titelnormalisierung ist geteilte Logik").
 *
 * Zwei der drei Ursachen, aus denen am 04.12.2026 eine Edition statt des
 * Grundspiels gewaehlt wurde: Sony schreibt "Atomic Heart (PS4 & PS5)" - der
 * Schluessel war "atomic heart ps4" (so auch Atomfall, Expeditions, Darkest
 * Dungeon II) -, und "FARCRY 6" bzw. "Borderlands®4" ohne Leerzeichen.
 * "fuer" bleibt stehen: Ohne es landete Midnight Suns bei der "Digital+
 * Edition fuer PS5".
 */
export function vergleichsSchluessel(name: string): string {
	return titelSchluessel(name).replace(/\b(ps[345])\b/g, " ").replace(/\s+/g, "");
}

/**
 * Der Name ohne "Standard Edition", ohne ™/® und ohne Plattformangabe wie
 * "(PS4 & PS5)" oder "PS4™ & PS5™" - fuer die Laenge in der Treffergruppe
 * (20j-b). Die dritte Ursache: "Forza Horizon 5 Standard Edition" ist laenger
 * als "Forza Horizon 5 Deluxe Edition", und der kuerzeste Name gewann.
 */
export function namensKern(name: string): string {
	return name
		.replace(/[™®]/g, "")
		.replace(/\(?\s*(fuer|für)?\s*ps[45]\s*((&|und|\/)\s*ps[45]\s*)?\)?/gi, " ")
		.replace(/standard edition/gi, "")
		.replace(/[\s\-–:,]+$/g, "")
		.trim();
}

/**
 * Gilt das Produkt fuer diese Plattform? (Nachtrag 20j-e)
 *
 * Nennt Sony `platforms`, entscheidet allein das: Ein Cross-Gen-Kauf traegt
 * `PPSA` in der Id und gilt laut Store fuer PS4 UND PS5. Am Praefix allein
 * bekamen 8 von 11 Releases mit Befund `fremd` diesen Befund zu Unrecht -
 * alles PS4-Releases, deren Concept das Spiel nur als ein solches Produkt
 * fuehrt (06.12.2026). Umgekehrt bleibt ein `CUSA`-Produkt mit `["PS4"]` fuer
 * PS5 fremd (die 3 PS5-Releases mit `fremd` zu Recht). Gemessen am
 * 07.12.2026 ueber alle 250 Store-Ziele: genau 7 PS4-Releases loesen sich
 * zum Cross-Gen-Grundspiel auf, bei keinem Release mit Preis wechselt die
 * geltende Fassung.
 *
 * Ohne `platforms` (leer, fehlend, nicht gelesen) gilt das Praefix der Id
 * (`PLATTFORM_PRAEFIX`) wie vor 20j-e.
 */
export function aufPlattform(produktId: string, plattform: Plattform, plattformen?: readonly string[] | null): boolean {
	if (plattformen && plattformen.length > 0) return plattformen.includes(plattform);
	return (PLATTFORM_PRAEFIX[plattform] ?? []).some((pre) => produktId.includes(`-${pre}`));
}

const wortFilter = (spielTitel: string, muster: RegExp): ((p: ProduktRoh) => boolean) => {
	const imTitel = merkmale(spielTitel, muster);
	return (p) => p.name !== null && [...merkmale(p.name, muster)].some((w) => !imTitel.has(w));
};

/**
 * Ist das ein Probespiel? Ein Wort aus `PROBE_WOERTER` im Namen, das der
 * Spieltitel nicht selbst traegt (20j-b). Allein zum Zaehlen der
 * ausgeblendeten Probeversionen - ausgeschlossen wird ueber
 * `ausschlussFilter`.
 */
export function probeFilter(spielTitel: string): (p: ProduktRoh) => boolean {
	return wortFilter(spielTitel, PROBE_MUSTER);
}

/**
 * Faellt das Produkt vor jeder Wahl heraus? Ein Probespiel (`PROBE_WOERTER`,
 * 20j-b) oder eine Beigabe (`BEIGABE_WOERTER`, 20j-g), jeweils ausser der
 * Spieltitel traegt das Wort selbst. Fuer die Produktwahl und die
 * Fassungsliste (20j-c) dieselbe Regel.
 */
export function ausschlussFilter(spielTitel: string): (p: ProduktRoh) => boolean {
	const istProbe = wortFilter(spielTitel, PROBE_MUSTER);
	const istBeigabe = wortFilter(spielTitel, BEIGABE_MUSTER);
	return (p) => istProbe(p) || istBeigabe(p);
}

export function produktReihe(
	produkte: readonly ProduktRoh[],
	spielTitel: string,
	plattform: Plattform,
	standardId: string | null,
): ProduktRoh[] {
	// Probespiele (20j-b) und Beigaben (20j-g) raus, bevor gruppiert wird -
	// es sei denn, der Titel traegt dasselbe Wort.
	const raus = ausschlussFilter(spielTitel);
	const kandidaten = produkte.filter((p) => aufPlattform(p.id, plattform, p.plattformen) && !raus(p));
	const schluessel = vergleichsSchluessel(spielTitel);
	const gleich = kandidaten.filter((p) => p.name !== null && vergleichsSchluessel(p.name) === schluessel);
	const verwandt = (p: ProduktRoh) => {
		if (p.name === null) return false;
		const k = vergleichsSchluessel(p.name);
		return k !== "" && (k.includes(schluessel) || schluessel.includes(k));
	};
	const rest = kandidaten.filter((p) => !gleich.includes(p) && (p.id === standardId || verwandt(p)));
	const laenge = (p: ProduktRoh) => p.name?.length ?? 0;
	const kernLaenge = (p: ProduktRoh) => (p.name === null ? 0 : namensKern(p.name).length);
	const standardZuerst = (p: ProduktRoh) => (p.id === standardId ? -1 : 0);
	// In der Treffergruppe ist der schlichteste Name das Basisspiel - gemessen
	// ohne "Standard Edition" und Plattformangabe (20j-b); Sonys
	// Standardprodukt entscheidet dort nur bei gleicher Laenge.
	const kuerzesterZuerst = (a: ProduktRoh, b: ProduktRoh) =>
		kernLaenge(a) - kernLaenge(b) || standardZuerst(a) - standardZuerst(b);
	// Ausserhalb gibt es keinen Titelbeleg - dort ist Sonys Wahl die beste.
	const standardVorn = (a: ProduktRoh, b: ProduktRoh) =>
		standardZuerst(a) - standardZuerst(b) || laenge(a) - laenge(b);
	return [...gleich].sort(kuerzesterZuerst).concat([...rest].sort(standardVorn));
}

/** Die Produktliste eines Concept-Blocks, mit den Namen aus demselben Cache. */
export function produkteAus(cache: CacheRoh, concept: ConceptRoh): ProduktRoh[] {
	return (concept.products ?? [])
		.map((p) => p.__ref?.slice("Product:".length))
		.filter((id): id is string => typeof id === "string" && id.length > 0)
		.map((id) => ({ id, name: (cache[`Product:${id}`] as { name?: string } | undefined)?.name ?? null }));
}

/** Sonys Standardprodukt eines Concepts, falls es eines nennt. */
export function standardProdukt(concept: ConceptRoh): string | null {
	return concept.defaultProduct?.__ref?.slice("Product:".length) ?? null;
}

/**
 * Die Kaufknoepfe, die zu DIESEM Produkt gehoeren.
 *
 * Der Schluessel eines Knopfs traegt die Sku-Id und darin die Produkt-Id:
 * `GameCTA:ADD_TO_CART:ADD_TO_CART:EP9000-PPSA01521_00-FORBIDDENWESTPS5-E005:OUTRIGHT`.
 * Danach wird gefiltert, und das ist nicht Vorsicht: Eine Produktseite traegt
 * weiter unten einen Baustein mit den anderen FASSUNGEN des Spiels, samt
 * ihren Knoepfen und Preisen (bei Horizon Forbidden West drei Stueck). Ohne
 * den Filter koennte der Preis einer Complete Edition am Basisspiel landen.
 */
export function ctasAus(cache: CacheRoh, produktId: string): CtaRoh[] {
	return Object.entries(cache)
		.filter(([k]) => k.startsWith("GameCTA:") && k.includes(produktId))
		.map(([, v]) => v as CtaRoh);
}

/**
 * Der Kaufpreis aus den Knoepfen einer Produktseite.
 *
 * **Nicht `activeCtaId`** - das war der erste Entwurf und er war falsch: Der
 * aktive Knopf ist bei Abo-Titeln die PS-Plus-Werbung. Baldur's Gate 3 kam
 * so mit 0,00 EUR heraus, obwohl der Kauf 48,99 EUR kostet (gemessen am
 * 02.10.2026, 17 von 57 Titeln betroffen). Gesucht ist der Knopf, der
 * wirklich kauft: ein Kauftyp mit `serviceBranding` = NONE.
 */
export function kaufpreisAus(ctas: readonly CtaRoh[]): StorePreis | null {
	const kauf = ctas.find(
		(c) =>
			KAUF_TYPEN.has(c.type ?? "") &&
			(c.price?.serviceBranding ?? []).includes("NONE") &&
			typeof c.price?.discountedValue === "number" &&
			typeof c.price?.basePriceValue === "number",
	);
	if (!kauf?.price) return null;
	const preisCents = kauf.price.discountedValue as number;
	const grundpreisCents = kauf.price.basePriceValue as number;
	return {
		preisCents,
		grundpreisCents,
		waehrung: kauf.price.currencyCode ?? "EUR",
		istSale: preisCents < grundpreisCents,
	};
}

/**
 * Plattformen, fuer die der Web-Store keine Produktseiten mehr fuehrt
 * (Nachtrag 21d, gemessen am 03.10.2026).
 *
 * PS3 und Vita sind nur noch an der Konsole erreichbar. Gemessen auf drei
 * Wegen, alle mit demselben Ergebnis:
 *
 * - Von 30 reinen PS3-Spielen der Sammlung haben **2** ueberhaupt eine
 *   Concept-Id bei IGDB, und **keine** der beiden Concept-Seiten fuehrt ein
 *   Produkt mit PS3-Praefix - nur PS4- und PS5-Fassungen.
 * - Bei Vita dasselbe: 2 von 20 mit Concept-Id, **0** mit Vita-Produkt.
 * - Drei echte, dokumentierte PS3-Produkt-Ids direkt abgerufen
 *   (`EP9000-NPEA00412_00-MOVEFITBUND00001` und zwei weitere): **alle 302**,
 *   in `de-de` wie in `en-us`.
 *
 * Fuer diese Plattformen fragt der Schritt deshalb gar nicht erst - weder
 * IGDB noch den Store. Der Preis bleibt "unbekannt", und das ist hier keine
 * Luecke, sondern die Auskunft (Abschnitt 3).
 */
export const OHNE_WEBSTORE: readonly Plattform[] = ["PS3", "PSVITA"];

/**
 * Eine eingefuegte Store-Adresse auswerten (Nachtrag 21d).
 *
 * Erlaubt ist, was beim Nachtragen von Hand tatsaechlich anfaellt: die aus
 * dem Browser kopierte Adresse einer Produkt- oder Concept-Seite, in jeder
 * Sprachfassung, oder die blosse Id. Mehr nicht - wer hier raet, traegt den
 * Preis eines fremden Spiels ein.
 *
 * Die beiden Formen tun Verschiedenes: Eine **Produkt**-Id haengt am Release
 * und gilt fuer genau eine Plattform. Eine **Concept**-Id haengt am Spiel,
 * und der normale Weg loest daraus die Fassungen je Plattform auf - bei
 * einem Cross-Gen-Titel genuegt also ein Eintrag fuer beide Releases.
 */
export type StoreAdresse = { art: "produkt"; id: string } | { art: "concept"; id: string };

/**
 * Produkt-Ids sehen aus wie EP9000-CUSA13323_00-GHOSTSHIP0000000. Auch die
 * Schreibroute der Store-Action prueft damit (Stufe 20j; alle 66 Ids der
 * Produktion passten am 22.10.2026).
 */
export const PRODUKT_ID = /^[A-Z]{2}\d{4}-[A-Z]{4}\d{5}_\d{2}-[A-Za-z0-9_]{16}$/;

export function storeAdresse(eingabe: string): StoreAdresse | null {
	const text = eingabe.trim();
	if (text === "") return null;

	// Aus einer Adresse den letzten Pfadteil nehmen - Sprachfassung, Fragezeichen
	// und Anker sind egal.
	const ausUrl = /store\.playstation\.com\/[^/]+\/(product|concept)\/([^/?#]+)/i.exec(text);
	if (ausUrl) {
		const art = ausUrl[1].toLowerCase() === "concept" ? "concept" : "produkt";
		const id = decodeURIComponent(ausUrl[2]);
		if (art === "concept") return /^\d+$/.test(id) ? { art, id } : null;
		return PRODUKT_ID.test(id) ? { art: "produkt", id } : null;
	}

	// Blosse Id: Ziffern sind ein Concept, das lange Muster ein Produkt.
	if (/^\d+$/.test(text)) return { art: "concept", id: text };
	if (PRODUKT_ID.test(text)) return { art: "produkt", id: text };
	return null;
}

/**
 * Liegt der Titel im PS-Plus-Katalog?
 *
 * Nur `UPSELL_PS_PLUS_GAME_CATALOG` zaehlt. Ein PS-Plus-PROBESPIEL
 * (`UPSELL_PS_PLUS_TRIAL`, `UPSELL_PS_PLUS_FULL_GAME_TRIAL`) ist keine
 * Mitgliedschaft im Katalog, und `isTiedToSubscription` taugt nicht als
 * Unterscheidung: Bei Mass Effect: Andromeda stand es am Probe-Knopf auf
 * `false` (gemessen am 02.10.2026). Der Typ ist der Unterschied.
 */
export function imPlusKatalog(ctas: readonly CtaRoh[]): boolean {
	return ctas.some((c) => c.type === PLUS_KATALOG);
}

/**
 * Eine Fassung eines Releases im Store, wie das Punktmenue sie zur Wahl
 * stellt (Nachtrag 20j-c).
 *
 * `preis` ist `null`, wenn die Concept-Seite fuer diese Fassung keinen
 * Kaufknopf nennt (ein reines PS-Plus-Produkt) - die Fassung bleibt trotzdem
 * in der Liste, denn sie existiert. `inhalt` ist Sonys Inhaltsliste
 * (`edition.features`); leer heisst "keine Angabe", nicht "nichts enthalten".
 */
export type StoreFassung = {
	produktId: string;
	name: string | null;
	preis: StorePreis | null;
	inhalt: string[];
	/** Das erste der heutigen `produktReihe` - das, was die Automatik naehme. */
	grundspiel: boolean;
	/**
	 * Fuehrt die Seite einen Katalog-Knopf zu dieser Fassung? Er steht im
	 * selben Block wie der Kaufpreis (gemessen am 06.12.2026 an zwei
	 * Concept-Seiten), der Leser hat ihn also, sobald der Preis da ist.
	 */
	imPlusKatalog: boolean;
};

export type StoreFassungen = {
	fassungen: StoreFassung[];
	/**
	 * Wie viele Probespiele der Plattform ausgeblendet sind (`PROBE_WOERTER`).
	 * Beigaben (`BEIGABE_WOERTER`, 20j-g) fehlen in der Liste ebenso, zaehlen
	 * hier aber nicht mit - die Oberflaeche sagt "Probeversionen".
	 */
	probeversionen: number;
};

/**
 * Sammelt aus den Bloecken einer Concept-Seite, was die Fassungsliste
 * braucht (Nachtrag 20j-c). Rein, ohne Netz - der Leser im Store-Client
 * reicht jeden Block herein und fragt danach `vollstaendig`.
 *
 * **Ein Produkt steht in mehreren Bloecken mit verschiedenen Feldern**
 * (gemessen am 06.12.2026): Der Concept-Block traegt Liste und Namen, die
 * Inhaltsliste (`edition.features`) und die Preise aller Fassungen stehen in
 * einem spaeteren Baustein - bei *Far Cry 6* im Block ab Byte 201 744. Die
 * Felder werden deshalb zusammengefuehrt, nicht der erste Fund genommen.
 * Ein Kaufknopf kommt ebenso mehrfach vor, einmal ohne und einmal mit Preis
 * (Falle 2 in 7.4) - behalten wird der mit Preis.
 */
export class FassungsSammler {
	private concept: { ids: string[]; standardId: string | null } | null = null;
	private readonly namen = new Map<string, string>();
	/** Sonys `platforms` je Produkt - steht nicht im Concept-Block (20j-e). */
	private readonly plattformen = new Map<string, readonly string[]>();
	private readonly inhalte = new Map<string, string[]>();
	/** Nur die Kaufknoepfe aller Bloecke, als ein zusammengefuehrter Cache - fuer `ctasAus`. */
	private readonly knoepfe: CacheRoh = {};
	private readonly istProbe: (p: ProduktRoh) => boolean;
	/** Probespiele und Beigaben - was die Liste nicht zeigt (20j-g). */
	private readonly raus: (p: ProduktRoh) => boolean;

	constructor(
		private readonly spielTitel: string,
		private readonly plattform: Plattform,
	) {
		this.istProbe = probeFilter(spielTitel);
		this.raus = ausschlussFilter(spielTitel);
	}

	aufnehmen(daten: unknown): void {
		const cache = cacheVon(daten);
		if (!cache) return;
		if (this.concept === null) {
			const block = istConceptBlock(daten);
			if (block) {
				this.concept = {
					ids: produkteAus(block.cache, block.concept).map((p) => p.id),
					standardId: standardProdukt(block.concept),
				};
			}
		}
		plattformenSammeln(daten, this.plattformen);
		for (const [schluessel, wert] of Object.entries(cache)) {
			if (schluessel.startsWith("Product:")) {
				const id = schluessel.slice("Product:".length);
				const p = wert as { name?: unknown; edition?: { features?: unknown } | null } | null;
				if (typeof p?.name === "string" && !this.namen.has(id)) this.namen.set(id, p.name);
				const features = p?.edition?.features;
				if (Array.isArray(features) && features.length > 0 && !this.inhalte.has(id)) {
					this.inhalte.set(id, features.filter((f): f is string => typeof f === "string"));
				}
			} else if (schluessel.startsWith("GameCTA:")) {
				const mitPreis = typeof (wert as CtaRoh | null)?.price?.basePriceValue === "number";
				if (mitPreis || !(schluessel in this.knoepfe)) this.knoepfe[schluessel] = wert;
			}
		}
	}

	private produkte(): ProduktRoh[] {
		return (this.concept?.ids ?? []).map((id) => ({
			id,
			name: this.namen.get(id) ?? null,
			plattformen: this.plattformen.get(id) ?? null,
		}));
	}

	private kaufpreis(produktId: string): StorePreis | null {
		return kaufpreisAus(ctasAus(this.knoepfe, produktId));
	}

	/**
	 * Ist alles da? Der Concept-Block ist gesehen, und jede Fassung der
	 * Plattform - ohne Probespiele und Beigaben - hat einen Kaufpreis. Eine Fassung ohne
	 * Kaufknopf (ein reines PS-Plus-Produkt) haelt den Leser bis zum
	 * Seitenende oder zur Lesegrenze auf; das ist der seltene Fall.
	 *
	 * Dazu muss jedes Produkt des Concepts seine `platforms` haben (20j-e):
	 * Vorher ist nicht entschieden, welche Fassungen zur Plattform gehoeren -
	 * am Praefix allein waere ein Cross-Gen-Produkt fuer PS4 schon "fertig",
	 * bevor es gesehen ist.
	 */
	vollstaendig(): boolean {
		if (this.concept === null) return false;
		const produkte = this.produkte();
		if (!produkte.every((p) => this.plattformen.has(p.id))) return false;
		return produkte
			.filter((p) => aufPlattform(p.id, this.plattform, p.plattformen) && !this.raus(p))
			.every((p) => this.kaufpreis(p.id) !== null);
	}

	/**
	 * Die Fassungen des Releases - `null`, solange kein Concept-Block gesehen
	 * ist (dann war die Seite nicht lesbar).
	 *
	 * **Reihenfolge:** das Grundspiel vorn (Entscheidung vom 06.12.2026), danach
	 * nach Grundpreis aufsteigend, ohne Kaufpreis zuletzt. Der Grundpreis und
	 * nicht der Kaufpreis, damit ein Sale die Liste nicht umsortiert; nicht
	 * `edition.ordering`, weil das bei der Haelfte fehlt und bei *Far Cry 6*
	 * die teuerste Fassung zuerst nennt.
	 */
	fassungen(): StoreFassungen | null {
		if (this.concept === null) return null;
		const eigene = this.produkte().filter((p) => aufPlattform(p.id, this.plattform, p.plattformen));
		const gezeigt = eigene.filter((p) => !this.raus(p));
		const grundId = produktReihe(this.produkte(), this.spielTitel, this.plattform, this.concept.standardId)[0]?.id ?? null;
		const fassungen = gezeigt.map(
			(p): StoreFassung => ({
				produktId: p.id,
				name: p.name,
				preis: this.kaufpreis(p.id),
				inhalt: this.inhalte.get(p.id) ?? [],
				grundspiel: p.id === grundId,
				imPlusKatalog: imPlusKatalog(ctasAus(this.knoepfe, p.id)),
			}),
		);
		const rang = (f: StoreFassung) => (f.grundspiel ? 0 : 1);
		const grund = (f: StoreFassung) => f.preis?.grundpreisCents ?? Number.POSITIVE_INFINITY;
		fassungen.sort(
			(a, b) => rang(a) - rang(b) || grund(a) - grund(b) || (a.name ?? "").localeCompare(b.name ?? "", "de"),
		);
		return { fassungen, probeversionen: eigene.filter((p) => this.istProbe(p)).length };
	}
}

/**
 * Welche Fassung den Preis stellt (Nachtrag 20j-d, Entscheidung des Nutzers
 * vom 06.12.2026). Rein, ohne Netz.
 *
 * Im Rennen sind die eigene Fassung und jede Fassung derselben Plattform mit
 * **strikt hoeherem regulaerem Preis** (`grundpreisCents`) - der regulaere
 * Preis ist der Rang. Gleicher regulaerer Preis heisst gleicher Rang und kein
 * Wechsel (*Blair Witch*: normale und VR Edition beide 29,99). Unter ihnen
 * gewinnt der tiefste aktuelle Preis; **bei Gleichstand die hoehere Fassung**
 * (hoeherer regulaerer Preis), die eigene verliert ihn. Eine Fassung ohne
 * Kaufpreis ist nicht im Rennen.
 *
 * `null`: Die eigene Fassung steht nicht auf der Seite oder hat keinen
 * Kaufpreis - dann entscheidet die Produktseite wie bisher.
 */
export function geltendeFassung(
	fassungen: readonly StoreFassung[],
	eigeneId: string,
): { eigene: StoreFassung & { preis: StorePreis }; geltend: StoreFassung & { preis: StorePreis } } | null {
	const eigene = fassungen.find((f) => f.produktId === eigeneId);
	if (!eigene?.preis) return null;
	const mitPreis = (f: StoreFassung): f is StoreFassung & { preis: StorePreis } => f.preis !== null;
	const eigen = eigene as StoreFassung & { preis: StorePreis };
	let geltend = eigen;
	for (const f of fassungen.filter(mitPreis)) {
		if (f.produktId === eigeneId || f.preis.grundpreisCents <= eigen.preis.grundpreisCents) continue;
		const tiefer = f.preis.preisCents < geltend.preis.preisCents;
		const gleichUndHoeher =
			f.preis.preisCents === geltend.preis.preisCents && f.preis.grundpreisCents > geltend.preis.grundpreisCents;
		if (tiefer || gleichUndHoeher) geltend = f;
	}
	return { eigene: eigen, geltend };
}

/**
 * Das Ergebnis eines Releases aus seiner Fassungsliste (20j-d) - oder `null`,
 * wenn die eigene Fassung dort keinen Kaufpreis hat. Produkt-Id, Name und
 * PS-Plus-Katalog bleiben die der EIGENEN Fassung; der Preis ist der geltende.
 */
export function ergebnisAusFassungen(fassungen: readonly StoreFassung[], eigeneId: string): StoreErgebnis | null {
	const wahl = geltendeFassung(fassungen, eigeneId);
	if (wahl === null) return null;
	const { eigene, geltend } = wahl;
	return {
		...geltend.preis,
		produktId: eigene.produktId,
		produktName: eigene.name,
		imPlusKatalog: eigene.imPlusKatalog,
		hoeher:
			geltend === eigene
				? null
				: { produktId: geltend.produktId, produktName: geltend.name, eigenCents: eigene.preis.preisCents },
		eigenGrundspiel: eigene.grundspiel,
	};
}
