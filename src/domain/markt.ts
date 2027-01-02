import { sammlungstreffer, worteAus, type SammlungsSpiel, type VorbereitetesSpiel } from "./scan-titel";
import type { Plattform } from "./titel";

/**
 * Gebrauchtangebote einem Release zuordnen (Abschnitt 7.3, Stufe 20).
 *
 * Die Quelle ist die eBay Browse API, die seit Stufe 17c fuer die
 * EAN-Aufloesung laeuft. Dort wird nach einem Barcode gefragt und die
 * Sammlung gesucht; hier ist es umgekehrt - das Release steht fest, gesucht
 * wird sein guenstigstes Angebot. Der Abgleich bleibt derselbe
 * (`sammlungstreffer`), weil eBays Relevanzsortierung keine Zuordnung ist:
 * Gemessen am 02.10.2026 ueber alle 490 Releases waere der roh guenstigste
 * Markttreffer in 21 % der Faelle ein anderes Spiel gewesen.
 *
 * Drei Bedingungen muessen zusammenkommen, alle drei gegen den echten
 * Bestand gemessen:
 *
 * 1. `sammlungstreffer` findet genau dieses Spiel und ist eindeutig.
 * 2. Der Titel nennt keine ANDERE Plattform - weder eine der eigenen vier
 *    (eBays Aspekt `Plattform` ist verkaeufergepflegt und manchmal falsch)
 *    noch eine fremde wie PS2 oder Xbox.
 * 3. Das Angebot ist ueberhaupt ein Datentraeger, kein Konto und keine
 *    Dienstleistung.
 * 4. Bei ein- und zweiwortigen Titeln steht unser Wort vorn.
 * 5. Kein fremdes Wort ist eine blanke Ziffer, solange unser Titel keine traegt.
 * 6. Das Angebot traegt hoechstens `zusatzwortGrenze` fremde Worte.
 * 7. Es nennt keinen Teil derselben Reihe aus `VERWECHSELBAR`.
 *
 * Davor steht seit Stufe 20h die Sperrliste des Releases: Was der Nutzer
 * einmal verworfen hat, wird uebergangen, ohne dass irgendwo etwas geloescht
 * wird (`market_offer_verworfen`, Migration 0033).
 *
 * Die Bedingungen 2 bis 5 sind am 02.10.2026 an den 79 Releases nachgemessen
 * worden, die der erste Entwurf automatisch auf `ja` gesetzt haette: Fuenf
 * davon waren falsch, und diese vier Regeln beseitigen alle fuenf. Sie kosten
 * dabei genau einen belegten und vier unbekannte Treffer (214 -> 213 und
 * 79 -> 75).
 */

/**
 * eBays strukturierter Aspekt fuer die Plattform. Er kennt auch "Keine
 * Angabe" - ein Angebot ohne Plattformangabe faellt damit heraus, genau wie
 * Abschnitt 7.6 es fuer jede Fremdquelle verlangt: fehlende Angabe ist kein
 * "vielleicht". Gegenprobe am 02.10.2026: PS5-Aspekt auf ein PS4-Spiel
 * liefert 0 Treffer.
 */
export const EBAY_ASPEKT_PLATTFORM: Record<Plattform, string> = {
	PS3: "Sony PlayStation 3",
	PS4: "Sony PlayStation 4",
	PS5: "Sony PlayStation 5",
	PSVITA: "Sony PlayStation Vita",
};

/** eBay-Kategorie "Videospiele" auf dem deutschen Marktplatz. */
export const EBAY_KATEGORIE_SPIELE = "139973";

/**
 * Die beiden Haendler, deren Produktdatenfeed ueber AWIN nicht zu bekommen
 * war (7.3) - sie verkaufen ihren Bestand selbst ueber eBay. Ihr Name wird
 * zur Beschriftung: "ab 12,77 EUR bei rebuy".
 *
 * Es zaehlt der VERKAEUFERNAME, nicht der Name des eBay-Shops: Bis zum
 * 26.12.2026 stand hier `medimops_shop`, und eBay beantwortet einen
 * unbekannten Verkaeufer mit 0 Treffern statt mit einem Fehler (7.3).
 */
export const HAENDLER_VERKAEUFER: Record<string, string> = {
	"rebuy-shop": "rebuy",
	medimops: "medimops",
};

/** Zustandsstufen, die als "gebraucht" gelten (eBay conditionIds). */
export const EBAY_ZUSTAENDE_GEBRAUCHT = ["5000", "4000", "3000", "2750", "2500"] as const;

export type MarktAngebot = {
	titel: string;
	preisCents: number;
	zustand: string | null;
	verkaeufer: string | null;
	url: string | null;
	/**
	 * eBays Angebotskennung (`legacyItemId`), zwoelfstellig - oder null,
	 * wenn die Antwort keine nennt. Ein Angebot ohne Kennung bleibt GUELTIG,
	 * ist aber nicht verwerfbar: Die Sperrliste braucht etwas, worauf sie
	 * zeigen kann (Stufe 20h). Ein Fall fuer null, nicht fuer ein Verwerfen
	 * des Angebots.
	 */
	itemId: string | null;
};

/** 'haendler' = rebuy/medimops, 'markt' = alle Verkaeufer. Zwei Zeilen je Release, hoechstens. */
export type MarktKanal = "haendler" | "markt";

const PLATTFORM_IM_TEXT: Record<Plattform, RegExp[]> = {
	PS3: [/\bps\s?3\b/i, /playstation\s?3\b/i],
	PS4: [/\bps\s?4\b/i, /playstation\s?4\b/i],
	PS5: [/\bps\s?5\b/i, /playstation\s?5\b/i],
	PSVITA: [/\bvita\b/i],
};

/**
 * Plattformen, die wir gar nicht fuehren - sie sind IMMER ein Widerspruch.
 *
 * Gemessen am 02.10.2026: "Metal Gear Solid 2" (PS3) bekam ein Angebot
 * "Metal Gear Solid 3 PlayStation 2 Ps2". Die Pruefung kannte nur die eigenen
 * vier Plattformen und sah deshalb keinen Widerspruch. Mit dieser Liste faellt
 * das PS2-Angebot heraus - und darunter liegt die HD Collection fuer PS3, auf
 * der das Spiel tatsaechlich ist. Aus einem Fehlgriff wird ein Treffer.
 */
const FREMDE_PLATTFORM: RegExp[] = [
	/\bps\s?[12]\b/i,
	/playstation\s?[12]\b/i,
	/\bpsp\b/i,
	/\bxbox\b/i,
	/\bx360\b/i,
	/\bswitch\b/i,
	/\bnintendo\b/i,
	/\bwii\b/i,
	/\bgamecube\b/i,
	/\bdreamcast\b/i,
	/\bpc\b/i,
];

/**
 * Angebote, die in der Videospiel-Kategorie stehen, aber kein Datentraeger
 * sind. Gemessen am 02.10.2026 unter den 79 automatisch gesetzten
 * Disc-Fassungen: "Genshin Impact Account" (261 EUR) und "Yakuza Kiwami 2 PS5
 * Platinum Trophy Service" (226 EUR) - beides keine Disc, beides ein falsches
 * `ja`. Die Liste kostete in derselben Messung keinen einzigen richtigen
 * Treffer.
 */
const KEIN_DATENTRAEGER =
	/\b(account|service|boosting|leerh[üu]lle|nur h[üu]lle|ohne spiel|poster|sticker|aufkleber|schl[üu]sselanh[äa]nger|key|download\s?code|freischaltung(?:en)?)\b/i;

/**
 * Huelle oder Heft ohne das Spiel: "Box Case", "Innenheft Spielhülle"
 * (gemessen am 02.01.2027, zwei der 436 angezeigten Preise).
 *
 * Anders als die Worte oben nennen auch vollstaendige Angebote diese Teile,
 * "mit Anleitung und Spielhülle" zum Beispiel. Deshalb zaehlt das Wort nicht,
 * wenn bis zu zwei Worte davor `mit`, `inkl.` oder `samt` steht oder direkt
 * davor `in`. `ohne` ist ebenfalls ausgenommen: "ohne Spielhülle" ist ein
 * loser Datentraeger und gehoert zu UNVOLLSTAENDIG.
 */
const BEIWERK =
	/(?<!\b(?:(?:mit|inkl|inklusive|samt|ohne)\b\.?\s+(?:\S+\s+){0,2}|in\s+))\b(?:box\s+case|spielh(?:\u00fc|ue|u)lle|innenheft)\b/i;

/**
 * Ein loser Datentraeger: die Disc ohne Huelle, das Vita-Modul ohne alles.
 *
 * ER IST EIN ANGEBOT, ABER KEIN PREIS - und das ist der Unterschied zu
 * KEIN_DATENTRAEGER. Ein Konto belegt gar nichts; eine lose Disc belegt die
 * Disc-Fassung sogar besonders gut, taugt aber nicht als Vergleichspreis.
 * Deshalb zwei Listen und zwei Antworten aus `guenstigstesGeprueft`
 * (Entscheidung des Nutzers vom 11.10.2026, Stufe 20h-b).
 *
 * Anlass waren zwei Angebote, die er am 11.10.2026 nacheinander von Hand
 * verworfen hat - beide zu "11-11: Memories Retold", beide mit "Nur Disc"
 * im Titel (6,98 und 8,37 EUR). Gemessen ueber die 355 damals vorliegenden
 * Angebote trifft das Muster **9 (2,5 %)**, alle im Marktkanal, keines bei
 * rebuy oder medimops.
 *
 * Die Fuellworte zwischen "nur" und dem Datentraeger sind gemessen, nicht
 * vorsichtshalber da: "Knowledge is Power Playstation PS4 Videospiel NUR PAL
 * DISC". Und `ohne` zaehlt NUR mit einem Verpackungswort dahinter - sonst
 * faellt "PS5 Marvel's Spider-Man: Miles Morales (ohne Spiderman
 * remastered)" mit heraus, wo nicht die Huelle fehlt, sondern das zweite
 * Spiel des Buendels.
 */
const UNVOLLSTAENDIG: RegExp[] = [
	/\bnur\s+(?:\w+\s+){0,2}(discs?|disks?|cds?|dvds?|module?|spiel|game|cart(?:ridge)?)\b/i,
	/\bohne\s+((?:spiel)?h[\u00fcu]lle|ovp|cover|box|case|verpackung)\b/i,
	// Dasselbe auf Englisch: "Disc only", "DATA DISK ONLY" (02.01.2027, vier der
	// 436 angezeigten Preise).
	/\b(?:dis[ck]s?|cds?|dvds?|cart(?:ridge)?|game)[\s-]+only\b/i,
	/\bonly\s+(?:the\s+)?dis[ck]s?\b/i,
];

/** Fehlt dem Angebot die Verpackung? Dann ist es ein Beleg, aber kein Preis. */
export function unvollstaendig(angebotstitel: string): boolean {
	return UNVOLLSTAENDIG.some((re) => re.test(angebotstitel));
}

/**
 * Nennt der Angebotstitel eine andere PlayStation-Plattform als die gesuchte?
 *
 * Nennt er beide ("PS3 / PS4"), ist es eine Mehrfachangabe und kein
 * Widerspruch - solche Angebote enthalten die gesuchte Fassung.
 *
 * AUSNAHME PS5 (Nachtrag f1t, Entscheidung des Nutzers vom 10.12.2026): Fuer
 * ein PS5-Release ist ein Titel, der auch PS4 nennt, ein Widerspruch - meist
 * ist das eine PS4-Disc mit PS5-Upgrade. Weil `guenstigstesGeprueft` hier
 * zuerst prueft, zaehlt so ein Angebot weder als Preis noch als Disc-Beleg.
 * Nur PS5/PS4, keine Verallgemeinerung: Bei "PS3 PS4" ist die Disc die
 * neuere Plattform. Vorbeugend: Am 07.12.2026 war keiner der 103 PS5-Releases
 * mit physical_source='ebay' allein durch eine Doppelangabe belegt (3 mit
 * Doppelangabe daneben), am 10.12.2026 nannte keiner der 201 PS5-
 * Gebrauchtpreise PS4. Als Auswahlregel erreicht sie nur frisch Geprueftes:
 * Ein bestehendes `ja` fasst keine Automatik an, Preise ordnet der naechste
 * Lauf der Preis-Action neu ein.
 */
export function plattformWiderspruch(angebotstitel: string, meine: Plattform): boolean {
	if (meine === "PS5" && PLATTFORM_IM_TEXT.PS4.some((re) => re.test(angebotstitel))) return true;
	const eigene = PLATTFORM_IM_TEXT[meine].some((re) => re.test(angebotstitel));
	if (eigene) return false;
	const andereEigene = Object.entries(PLATTFORM_IM_TEXT).some(
		([p, muster]) => p !== meine && muster.some((re) => re.test(angebotstitel)),
	);
	return andereEigene || FREMDE_PLATTFORM.some((re) => re.test(angebotstitel));
}

/** Ist das Angebot gar keine Disc, sondern ein Konto, eine Dienstleistung oder Beiwerk? */
export function keinDatentraeger(angebotstitel: string): boolean {
	return KEIN_DATENTRAEGER.test(angebotstitel) || BEIWERK.test(angebotstitel);
}

/**
 * Bei kurzen Titeln muss das erste Inhaltswort des Angebots unseres sein.
 *
 * "Journey" (PS4) bekam sonst "Robinson: The Journey": Unser einziges Wort
 * steckt darin, und "robinson" ist nur EIN fremdes Wort - genau die Grenze.
 * Ein Angebot fuer unser Spiel beginnt dagegen mit unserem Titel, sobald der
 * Ballast weg ist ("PS4 Spiel Journey" wird zu ["journey"]).
 *
 * Nur fuer ein- und zweiwortige Titel: Ab drei Worten traegt die Wortmenge
 * selbst genug, und die Regel wuerde Angebote verwerfen, die mit dem
 * Herausgeber beginnen ("2K BioShock ...").
 */
export const KURZER_TITEL_BIS = 2;

export function beginntMitTitel(angebotstitel: string, meinTitel: string): boolean {
	const mein = [...worteAus(meinTitel)];
	if (mein.length === 0 || mein.length > KURZER_TITEL_BIS) return true;
	const imAngebot = [...worteAus(angebotstitel)];
	return imAngebot.length > 0 && imAngebot[0] === mein[0];
}

/**
 * Eine blanke Ziffer als fremdes Wort heisst Nachfolger.
 *
 * "SteamWorld Dig" (PS4) bekam "SteamWorld Dig 2". Traegt unser Titel selbst
 * eine Zahl ("Borderlands 2", "Far Cry 2"), greift die Regel nicht - dort ist
 * die Ziffer Teil des Namens, und ein zusaetzlicher Jahrgang im Angebot
 * ("Sony PlayStation 3, 2009") waere sonst ein Ausschlussgrund.
 */
export function nachfolgerZiffer(angebotstitel: string, meinTitel: string): boolean {
	const mein = worteAus(meinTitel);
	if ([...mein].some((w) => /^\d+$/.test(w))) return false;
	for (const wort of worteAus(angebotstitel)) {
		if (!mein.has(wort) && /^\d+$/.test(wort)) return true;
	}
	return false;
}

/** Worte im Angebotstitel, die im eigenen Titel nicht vorkommen (Ballast zaehlt nicht mit). */
export function zusatzworte(angebotstitel: string, meinTitel: string): number {
	const mein = worteAus(meinTitel);
	let fremd = 0;
	for (const wort of worteAus(angebotstitel)) if (!mein.has(wort)) fremd++;
	return fremd;
}

/**
 * Wie viele fremde Worte ein Angebot tragen darf - skaliert mit der Laenge
 * des eigenen Titels.
 *
 * Gemessen am 02.10.2026 ueber alle 490 Releases, fuenf Varianten verglichen.
 * Eine flache Grenze von drei Worten liess zwei Fehlgriffe stehen, beide vom
 * selben Muster: Ein kurzer Titel geht in einem laengeren fremden auf -
 * "Brothers" steckt in "Brothers in Arms: Hell's Highway", und "Disc Jam"
 * schrumpft auf "jam", weil `disc` in `BALLAST` steht, und passt damit auf
 * "Monster Jam Steel Titans". Mit dieser Grenze faellt kein bekannter
 * Fehlgriff mehr durch; sie kostet 7 von 221 belegten und 21 von 100
 * unbekannten Treffern. Die Begruendung fuer die strengere Wahl steht in
 * `scan-titel.ts`: lieber kein Vorschlag als ein falscher.
 */
export function zusatzwortGrenze(meinTitel: string): number {
	return Math.max(1, worteAus(meinTitel).size - 1);
}

/**
 * Teile einer Reihe, die wie ein laengerer Titel des gesuchten Spiels aussehen.
 *
 * "Resident Evil: Revelations" traegt gegen "Resident Evil" nur EIN fremdes
 * Wort, genau wie "Resident Evil Remastered" - an der Zahl der Worte sind die
 * beiden nicht zu unterscheiden. Eine allgemeine Regel fuer kurze Titel wurde
 * am 02.01.2027 an 678 Angeboten gemessen und verworfen: Sie haette zehn
 * richtige angezeigte Preise gekostet, diese Liste keinen (7.3).
 *
 * Ein Eintrag gilt nur fuer Spiele, deren Titel alle Worte der `reihe` traegt,
 * und nie, wenn der eigene Titel einen der Namen in `nicht` selbst fuehrt.
 * Mehrere Namen in `nicht` sind Schreibweisen desselben Spiels. Eine neue
 * Verwechslung kommt hier als Zeile dazu.
 */
export const VERWECHSELBAR: ReadonlyArray<{ reihe: string; nicht: readonly string[] }> = [
	{ reihe: "Brothers", nicht: ["Brothers in Arms"] },
	{ reihe: "Life Is Strange", nicht: ["Before the Storm"] },
	// Eine Hardline-Disc in der Huelle des anderen Spiels.
	{ reihe: "Mirror's Edge Catalyst", nicht: ["Battlefield Hardline"] },
	{ reihe: "Prince of Persia", nicht: ["Trilogie", "Trilogy"] },
	{ reihe: "Resident Evil", nicht: ["Revelations"] },
	{ reihe: "Silent Hill", nicht: ["Homecoming"] },
	{ reihe: "Superhot", nicht: ["VR"] },
	{ reihe: "Yakuza: Like a Dragon", nicht: ["Infinite Wealth"] },
];

const alleIn = (teil: ReadonlySet<string>, ganzes: ReadonlySet<string>) => [...teil].every((w) => ganzes.has(w));

const VERWECHSELBAR_WORTE = VERWECHSELBAR.map(({ reihe, nicht }) => ({
	reihe: worteAus(reihe),
	nicht: nicht.map((n) => worteAus(n)),
}));

/**
 * Welche Namen ein Angebot fuer dieses Spiel nicht tragen darf. Einmal je
 * Release gerechnet, nicht je Angebot: Fuer fast jedes Spiel ist die Liste
 * leer, und die Schleife prueft dann nichts (CPU-Grenze, CLAUDE.md).
 */
export function verwechselbareNamen(meinTitel: string): ReadonlyArray<ReadonlySet<string>> {
	const mein = worteAus(meinTitel);
	return VERWECHSELBAR_WORTE.filter(
		({ reihe, nicht }) => alleIn(reihe, mein) && !nicht.some((n) => alleIn(n, mein)),
	).flatMap(({ nicht }) => nicht);
}

/** Nennt der Angebotstitel einen dieser Namen? */
export function nenntVerwechselbares(angebotstitel: string, namen: ReadonlyArray<ReadonlySet<string>>): boolean {
	if (namen.length === 0) return false;
	const imAngebot = worteAus(angebotstitel);
	return namen.some((n) => alleIn(n, imAngebot));
}

export type AngebotUrteil = { angebot: MarktAngebot; anbieter: string };

/**
 * Was eine Suche je Kanal ergibt - ZWEI Antworten, nicht eine (Stufe 20h-b).
 *
 * `preis` ist das guenstigste **vollstaendige** Angebot und das einzige, das
 * in `market_offer` und in den Verlauf kommt. `beleg` ist das guenstigste
 * geprueffte Angebot ueberhaupt, auch ein loser Datentraeger, und entscheidet
 * allein ueber `physical_release_status: unbekannt -> ja`.
 *
 * `beleg` ist nie null, wenn `preis` es nicht ist: Jedes vollstaendige
 * Angebot ist auch ein Beleg.
 */
export type AngebotWahl = { preis: AngebotUrteil | null; beleg: AngebotUrteil | null };

/** Leere Sperrliste - der Normalfall, und eine Menge statt eines Sonderwegs. */
const KEINE: ReadonlySet<string> = new Set();

/**
 * Das guenstigste geprueffte Angebot - als PREIS und als BELEG getrennt.
 *
 * `sammlung` ist der EINMAL zerlegte Bestand (`vorbereiten`), nicht je
 * Angebot neu: Bei 490 Releases und 20 Angeboten waeren das sonst Zehntausende
 * Zerlegungen in einem Aufruf (CPU-Grenze, CLAUDE.md).
 */
export function guenstigstesGeprueft<T extends SammlungsSpiel>(
	angebote: readonly MarktAngebot[],
	release: { gameId: number; titel: string; plattform: Plattform },
	sammlung: readonly VorbereitetesSpiel<T>[],
	verworfen: ReadonlySet<string> = KEINE,
): AngebotWahl {
	const grenze = zusatzwortGrenze(release.titel);
	const verwechselbar = verwechselbareNamen(release.titel);
	// Zwei Sieger aus EINEM Durchlauf: der guenstigste ueberhaupt (Beleg) und
	// der guenstigste vollstaendige (Preis). Ein zweiter Durchlauf waere
	// dieselbe Arbeit noch einmal - bei 20 Angeboten x 20 Releases je Aufruf
	// zaehlt das gegen die CPU-Grenze (CLAUDE.md).
	let bestes: MarktAngebot | null = null;
	let bestesVollstaendig: MarktAngebot | null = null;
	for (const angebot of angebote) {
		// Die Sperrliste ZUERST: Sie ist die billigste der acht Pruefungen,
		// ein Lookup in einer Menge mit wenigen Eintraegen. Das naechste
		// gueltige Angebot wird damit von selbst das guenstigste - es braucht
		// keine Sonderlogik. Ein Angebot ohne Kennung kann nicht auf der
		// Liste stehen und bleibt waehlbar.
		if (angebot.itemId !== null && verworfen.has(angebot.itemId)) continue;
		if (plattformWiderspruch(angebot.titel, release.plattform)) continue;
		if (keinDatentraeger(angebot.titel)) continue;
		if (!beginntMitTitel(angebot.titel, release.titel)) continue;
		if (nachfolgerZiffer(angebot.titel, release.titel)) continue;
		if (zusatzworte(angebot.titel, release.titel) > grenze) continue;
		if (nenntVerwechselbares(angebot.titel, verwechselbar)) continue;
		const { treffer, eindeutig } = sammlungstreffer(angebot.titel, sammlung);
		if (!eindeutig || treffer[0]?.spielId !== release.gameId) continue;
		if (bestes === null || angebot.preisCents < bestes.preisCents) bestes = angebot;
		if (unvollstaendig(angebot.titel)) continue;
		if (bestesVollstaendig === null || angebot.preisCents < bestesVollstaendig.preisCents) {
			bestesVollstaendig = angebot;
		}
	}
	return { preis: urteil(bestesVollstaendig), beleg: urteil(bestes) };
}

const urteil = (a: MarktAngebot | null): AngebotUrteil | null =>
	a === null ? null : { angebot: a, anbieter: anbieterName(a.verkaeufer) };

/** Wer verkauft - der Haendlername, wenn es einer der beiden ist, sonst "eBay". */
export function anbieterName(verkaeufer: string | null): string {
	if (verkaeufer === null) return "eBay";
	return HAENDLER_VERKAEUFER[verkaeufer] ?? "eBay";
}

/**
 * Eine `AngebotWahl` aus einem fremden JSON-Koerper lesen - oder null
 * (Stufe 20i: die Action schickt ihre Ergebnisse an den Worker).
 *
 * Streng, weil daraus Zeilen in `market_offer` und `price_snapshot` werden:
 * jede Laenge begrenzt, der Preis eine ganze Zahl von Cent, die Kennung eine
 * Zahlenfolge wie bei der Sperrliste, die Adresse https. Den Anbieter nimmt
 * die Funktion NICHT aus dem Koerper, sondern bildet ihn wie die Auswertung
 * selbst aus dem Verkaeufer (`anbieterName`) - eine Quelle fuer die Anzeige.
 */
export function angebotWahlAus(roh: unknown): AngebotWahl | null {
	if (roh === null || typeof roh !== "object") return null;
	const w = roh as Record<string, unknown>;
	const preis = urteilAus(w.preis);
	const beleg = urteilAus(w.beleg);
	if (preis === undefined || beleg === undefined) return null;
	return { preis, beleg };
}

/** null bleibt null (kein Angebot); undefined heisst "ungueltig". */
function urteilAus(roh: unknown): AngebotUrteil | null | undefined {
	if (roh === null) return null;
	if (typeof roh !== "object") return undefined;
	const a = (roh as Record<string, unknown>).angebot;
	if (a === null || typeof a !== "object") return undefined;
	const { titel, preisCents, zustand, verkaeufer, url, itemId } = a as Record<string, unknown>;
	const text = (w: unknown, max: number) => typeof w === "string" && w.length > 0 && w.length <= max;
	const oderNull = (w: unknown, max: number) => w === null || text(w, max);
	if (!text(titel, 500)) return undefined;
	if (typeof preisCents !== "number" || !Number.isInteger(preisCents) || preisCents <= 0 || preisCents > 10_000_000) return undefined;
	if (!oderNull(zustand, 100) || !oderNull(verkaeufer, 100)) return undefined;
	if (!(url === null || (text(url, 1000) && (url as string).startsWith("https://")))) return undefined;
	if (!(itemId === null || (typeof itemId === "string" && /^\d{1,20}$/.test(itemId)))) return undefined;
	const angebot: MarktAngebot = {
		titel: titel as string,
		preisCents,
		zustand: zustand as string | null,
		verkaeufer: verkaeufer as string | null,
		url: url as string | null,
		itemId: itemId as string | null,
	};
	return { angebot, anbieter: anbieterName(angebot.verkaeufer) };
}
