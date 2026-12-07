import type { Repositories } from "../db";
import type { GespielterTitel, OffenerKauf } from "../db/besitz";
import { absteigendNachLetztemSpiel, dauerInSekunden, plattformAusKategorie, plattformDesProdukts, spitzeReichtWeiter } from "../domain/psn-besitz";
import { titelSchluessel } from "../domain/titel";
import { PsnAbrufError, PsnAuthError, type PsnClient } from "../psn/client";

/**
 * Spielzeit und digitaler Besitz aus PSN holen (Abschnitt 7.7, Stufe 18c).
 *
 * Beide Schritte holen EINE Seite je Aufruf und halten den Fortschritt in
 * app_setting - wie der Trophaeen-Sync, aus demselben Grund (10-ms-Grenze,
 * Abschnitt 2). Die Rohantworten werden NICHT abgelegt: klein und jederzeit
 * neu abrufbar, dieselbe Begruendung wie bei IGDB (ausdrueckliche Ausnahme,
 * Entscheidung des Nutzers vom 22.09.2026).
 *
 * Zugeordnet wird wie bei den Trophaeenlisten (`ordneAutomatischZu`): ueber
 * den Titelschluessel, und nur bei GENAU EINEM Release mit passender
 * Plattform. Alles andere bleibt liegen - importiert wird nichts.
 */

/**
 * Eine Seite des Volllaufs (Nachtrag 18o-b; bis dahin 200). Der Volllauf war
 * mit 12-35 ms CPU der teuerste Cron-Aufruf gegen ein Budget von 10 (gemessen
 * bis 04.12.2026) - die halbe Seite halbiert die Arbeit je Aufruf. Rund 380
 * Titel sind damit vier Aufrufe statt zwei, und weil der Anlass "neu" seit
 * 18o-b entfaellt (`spielzeitZuordnenSchritt`), laeuft er nur noch monatlich
 * (`VOLLLAUF_FRIST_TAGE`) oder nach einer unsortierten Spitze.
 */
export const GESPIELTE_JE_SEITE = 100;
/**
 * Die naechtliche Spitze (Stufe 18o, 7.7): Sony sortiert nach "zuletzt
 * gespielt", und in sieben Tagen wurde ein Titel gespielt, nicht 303. Fest
 * die ersten 25 statt nur der neuen, damit auch ein Titel vom Vortag noch
 * einmal geschrieben wird, dessen Spielzeit Sony erst spaeter nachzog.
 */
export const SPITZE_JE_SEITE = 25;
export const KAEUFE_JE_SEITE = 50;

/**
 * "spitze" oder der Anlass des Volllaufs (Stufe 18o). "neu" entsteht seit
 * Nachtrag 18o-b nicht mehr; es bleibt im Typ, weil ein Stand von davor
 * ("datum:offset:versuche:neu") es noch tragen kann - ein solcher Lauf
 * laeuft als Volllauf zu Ende wie jeder andere.
 */
export type SpielzeitLauf = "spitze" | "neu" | "frist" | "sortierung";

/** Wie `spielzeitSchritt` eine Seite holt; ohne Angabe wie der Volllauf. */
export type SpielzeitOptionen = {
	/** Nur die Spitze holen, zurueck bis zu diesem Zeitpunkt. */
	spitzeBis?: string;
	/**
	 * Was in den Schreib-Batch der Seite gehoert (Stand, Fehlerstatus) - das
	 * haengt am Ergebnis, deshalb erst hier bekannt.
	 */
	abschluss?: (e: { geholt: number; weiter: boolean; ungeordnet: boolean }) => D1PreparedStatement[];
};

export type SpielzeitErgebnis = {
	status: "erfolg" | "fehler";
	/** Titel der Seite, wie Sony sie liefert - VOR dem Plattformfilter. */
	geholt: number;
	/** Was den Filter ueberlebt hat und gespeichert wurde (PS4/PS5). */
	geschrieben: number;
	/** Teilmenge von `geschrieben`, die an genau einem Release haengt. */
	zugeordnet: number;
	weiter: boolean;
	meldung?: string;
	/** Spitze oder Volllauf mit Anlass (Stufe 18o) - setzt `spielzeitLauf`. */
	lauf?: SpielzeitLauf;
	/** Die Spitze kam nicht nach "zuletzt gespielt" sortiert (Stufe 18o). */
	ungeordnet?: boolean;
	/**
	 * Fehlversuche an DERSELBEN Seite, wenn dieser Aufruf einen hatte
	 * (Stufe 18f). Wie beim Sync seit 18e: Die Zahl gehoert in die
	 * Verlaufszeile, damit "dreimal dieselbe Seite" nicht wie "drei Seiten
	 * geholt" aussieht.
	 */
	versuche?: number;
};

export type BesitzErgebnis = {
	status: "erfolg" | "fehler";
	geholt: number;
	kauf: number;
	plus: number;
	/** Offene Kauf-/Wunscheintraege, die ein erkannter Kauf geschlossen hat (nur bei "nur digital"). */
	erledigt: number;
	entfallen: number;
	/**
	 * Kaeufe ohne eindeutiges Release, gemerkt in `psn_purchase_open`
	 * (Stufe 18t) - und wie viele davon eine conceptId tragen. Aus
	 * `besitzSchritt` je Seite, aus `besitzLauf` fuer den Lauf bisher.
	 */
	gemerkt: number;
	mitKonzept: number;
	/**
	 * Kaufmeldungen der Seite, die als Cross-Gen-Kauf am Release der
	 * Produktplattform gelten (Nachtrag f1o) - gleich, ob der Vermerk dort
	 * neu ist.
	 */
	auchPlattform: number;
	weiter: boolean;
	meldung?: string;
	/** Warum der Lauf laeuft (Stufe 18t) - nur aus `besitzLauf`. */
	lauf?: BesitzAnlass;
};

/**
 * Warum die Kaufliste laeuft (Stufe 18t): `woche` die Frist, `neu` eine
 * Trophaeenliste ohne Release, die der letzte Lauf nicht kannte, `hand` der
 * Knopf in den Einstellungen.
 */
export type BesitzAnlass = "woche" | "neu" | "hand";

/** Wie `besitzSchritt` die offenen Kaeufe fuehrt (Stufe 18t). */
export type BesitzOptionen = {
	/** Zeitpunkt der Seite, Format von `datetime('now')`; ohne Angabe jetzt. */
	jetzt?: string;
	/**
	 * Laufbeginn. Nur mit ihm raeumt die letzte Seite auf, was seit dem
	 * Beginn nicht mehr kam - ein Lauf von vor 18t hat keinen und raeumt nicht.
	 */
	begonnen?: string;
};

/** Ein Zeitpunkt im Format von `datetime('now')` - so vergleicht SQLite Text richtig. */
export const zeitpunkt = (d = new Date()) => d.toISOString().slice(0, 19).replace("T", " ");

/** Die vier Plattformen, die ein offener Kauf tragen darf (CLAUDE.md, Migration 0040). */
const PLATTFORMEN = new Set(["PS3", "PS4", "PS5", "PSVITA"]);

/** Ein Feld von Sony als Text oder null - leere Angaben sind keine Kennung. */
const kennung = (wert: unknown) => {
	if (typeof wert === "number" && Number.isFinite(wert)) return String(wert);
	return typeof wert === "string" && wert.trim() !== "" ? wert.trim() : null;
};

/** Eine Seite gespielter Titel holen, zuordnen und schreiben. */
export async function spielzeitSchritt(
	repos: Repositories,
	psn: PsnClient,
	accessToken: Parameters<PsnClient["holeGespielteSeite"]>[0],
	offset: number,
	optionen: SpielzeitOptionen = {},
): Promise<SpielzeitErgebnis> {
	try {
		const { spitzeBis } = optionen;
		const limit = spitzeBis === undefined ? GESPIELTE_JE_SEITE : SPITZE_JE_SEITE;
		const { gesamt, titel } = await psn.holeGespielteSeite(accessToken, offset, limit);

		// Streaming-Apps und Unbestimmtes fallen hier heraus, bevor
		// irgendetwas gespeichert wird.
		const gueltig = titel.flatMap((t) => {
			const plattform = plattformAusKategorie(t.category);
			return plattform && t.titleId && t.name
				? [{ t, titleId: t.titleId, name: t.name, plattform, schluessel: titelSchluessel(t.name) }]
				: [];
		});

		// Alle Kandidaten der Seite in EINEM D1-Aufruf (Stufe 18k) statt einer
		// Abfrage je Titel - dieselbe Regel wie `releaseZu`, nur gebuendelt.
		const kandidaten = await repos.games.releasesNachSchluesseln(
			gueltig.map((g) => g.schluessel).filter((s) => s !== ""),
		);

		let zugeordnet = 0;
		const gefiltert: GespielterTitel[] = gueltig.map(({ t, titleId, name, plattform, schluessel }) => {
			const passend = (kandidaten.get(schluessel) ?? []).filter((k) => k.platform === plattform);
			const releaseId = passend.length === 1 ? passend[0].id : null;
			if (releaseId !== null) zugeordnet++;
			return {
				titleId,
				name,
				platform: plattform,
				spielzeitSekunden: dauerInSekunden(t.playDuration),
				spielzahl: typeof t.playCount === "number" ? t.playCount : null,
				erstesSpielAm: t.firstPlayedDateTime ?? null,
				letztesSpielAm: t.lastPlayedDateTime ?? null,
				releaseId,
			};
		});

		// Geprueft wird, was gespeichert wird (PS4/PS5): Dafuer ist die
		// Reihenfolge gemessen, fuer die Streaming-Apps nicht.
		const ungeordnet = spitzeBis !== undefined && !absteigendNachLetztemSpiel(gueltig.map((g) => g.t));
		const weiter =
			offset + titel.length < gesamt &&
			titel.length > 0 &&
			!ungeordnet &&
			(spitzeBis === undefined || spitzeReichtWeiter(titel, spitzeBis));

		// Die ganze Seite in einem Batch (Stufe 18k), samt Stand (18o).
		const geschrieben = await repos.besitz.spielzeitSchreiben(
			gefiltert,
			optionen.abschluss?.({ geholt: titel.length, weiter, ungeordnet }),
		);

		return {
			status: "erfolg",
			geholt: titel.length,
			geschrieben,
			zugeordnet,
			weiter,
			...(ungeordnet ? { ungeordnet } : {}),
		};
	} catch (fehler) {
		return { status: "fehler", geholt: 0, geschrieben: 0, zugeordnet: 0, weiter: false, meldung: meldungFuer(fehler) };
	}
}

/** Was die lokale Zuordnung getan hat (Nachtrag 18o-b) - nur Zahlen. */
export type ZuordnungErgebnis = {
	status: "erfolg" | "fehler";
	/** Gespielte Titel ohne Release, die geprueft wurden. */
	geprueft: number;
	/** Davon jetzt an genau einem Release. */
	zugeordnet: number;
	/** Fester Text, nie Fremdtext. */
	meldung?: string;
};

/**
 * Gespielte Titel ohne Release lokal zuordnen, ohne Sony (Nachtrag 18o-b,
 * 7.7). Nur ein neues Release kann einem solchen Titel ein Ziel geben, und
 * Name und Plattform stehen schon in `psn_played_title` - dafuer lief bis
 * 18o-b ein ganzer Volllauf bei Sony.
 *
 * Drei D1-Aufrufe, jeder haengt vom Ergebnis davor ab: die Titel lesen, ihre
 * Kandidaten in EINEM Aufruf (`releasesNachSchluesseln`), dann der
 * Schreib-Batch mit Ereignissen, Zuordnung und `abschluss` (dem Stand). Ohne
 * Titel oder ohne Schluessel entfaellt der mittlere. Zugeordnet wird nach
 * derselben Regel wie in `spielzeitSchritt`: genau ein Release mit passender
 * Plattform, sonst bleibt der Titel liegen.
 *
 * Wirft bei einem D1-Fehler - den Fehlerstand schreibt der Aufrufer.
 */
export async function spielzeitZuordnenSchritt(
	repos: Repositories,
	abschluss: () => D1PreparedStatement[],
): Promise<ZuordnungErgebnis> {
	const titel = (await repos.besitz.gespielteOhneRelease()).map((t) => ({ ...t, schluessel: titelSchluessel(t.name) }));
	const schluessel = titel.map((t) => t.schluessel).filter((s) => s !== "");
	const kandidaten =
		schluessel.length > 0
			? await repos.games.releasesNachSchluesseln(schluessel)
			: new Map<string, Array<{ id: number; platform: string }>>();
	const treffer = titel.flatMap((t) => {
		const passend = (kandidaten.get(t.schluessel) ?? []).filter((k) => k.platform === t.platform);
		return passend.length === 1 ? [{ titleId: t.title_id, releaseId: passend[0].id }] : [];
	});
	const zugeordnet = await repos.besitz.spielzeitZuordnen(treffer, abschluss());
	return { status: "erfolg", geprueft: titel.length, zugeordnet };
}

/**
 * Eine Seite der Kaufliste holen und in Berechtigungen uebersetzen.
 *
 * `gesehen` sammelt die Releases, die PSN in diesem Durchlauf als PS+ nennt.
 * Erst wenn ALLE Seiten geholt sind, raeumt der Aufrufer damit auf - ein
 * abgebrochener Lauf loescht nichts (7.7).
 */
export async function besitzSchritt(
	repos: Repositories,
	psn: PsnClient,
	accessToken: Parameters<PsnClient["holeKaeufeSeite"]>[0],
	start: number,
	gesehen: number[],
	optionen: BesitzOptionen = {},
): Promise<BesitzErgebnis> {
	try {
		const { gesamt, eintraege } = await psn.holeKaeufeSeite(accessToken, start, KAEUFE_JE_SEITE);
		const weiter = start + eintraege.length < gesamt && eintraege.length > 0;

		// Die ganze Seite in einem Lese- und einem Schreib-Batch (Stufe 18k-b)
		// statt zwei bis drei D1-Aufrufen je Eintrag. Zugeordnet wird wie
		// bisher: genau ein Release mit passender Plattform, sonst nichts -
		// zwei Treffer bedeuten, dass die Entscheidung dem Nutzer gehoert (7).
		const gueltig = eintraege.flatMap((e) =>
			e.name && e.platform
				? [{ e, plattform: e.platform.trim().toUpperCase(), schluessel: titelSchluessel(e.name) }]
				: [],
		);
		const kandidaten = await repos.games.releasesNachSchluesseln(
			gueltig.map((g) => g.schluessel).filter((s) => s !== ""),
			{ mitKauf: true },
		);
		const kaufNeu: number[] = [];
		const plusNeu: Array<{ id: number; hatKauf: boolean }> = [];
		// Kaeufe ohne eindeutiges Release werden seit Stufe 18t gemerkt statt
		// verworfen; ein Kauf mit Treffer faellt aus der Liste. PS Plus nie -
		// ein Katalogtitel ist kein Besitz (7.7). Ohne Berechtigungs-Id gibt es
		// keinen stabilen Schluessel, ohne eine der vier Plattformen keinen
		// Platz in der Sammlung: beides bleibt liegen wie bisher.
		const merken: OffenerKauf[] = [];
		const treffer: Array<{ entitlementId: string; platform: string }> = [];
		// Kaeufe, deren Produkt zu einer ANDEREN Plattform gehoert, ohne
		// eindeutiges Release auf der eigenen (Nachtrag f1o) - entschieden wird
		// erst nach der Schleife, wenn alle Kaeufe der Seite bekannt sind.
		const crossGen: Array<{ kauf: OffenerKauf; schluessel: string; produkt: string }> = [];
		for (const { e, plattform, schluessel } of gueltig) {
			const passend = (kandidaten.get(schluessel) ?? []).filter((k) => k.platform === plattform);
			const entitlementId = kennung(e.entitlementId);
			if (e.subscriptionService === "NONE" && entitlementId !== null && PLATTFORMEN.has(plattform)) {
				const kauf: OffenerKauf = {
					entitlementId,
					platform: plattform,
					titel: e.name!,
					productId: kennung(e.productId),
					conceptId: kennung(e.conceptId),
					titleId: kennung(e.titleId),
				};
				// Ein ungemessenes Praefix ist keine Aussage (`null`): wie bis f1o.
				const produkt = plattformDesProdukts(kauf.productId);
				if (passend.length === 1) treffer.push({ entitlementId, platform: plattform });
				else if (produkt !== null && produkt !== plattform) crossGen.push({ kauf, schluessel, produkt });
				else merken.push(kauf);
			}
			if (passend.length !== 1) continue;
			const { id, hatKauf } = passend[0];
			if (e.subscriptionService === "PS_PLUS") {
				gesehen.push(id);
				plusNeu.push({ id, hatKauf: hatKauf === true });
			} else {
				kaufNeu.push(id);
			}
		}
		// Kauf schlaegt PS+: Wer gekauft hat, behaelt - da ist das Abo
		// gleichgueltig (Entscheidung des Nutzers vom 22.09.2026). Auch ein
		// Kauf auf DERSELBEN Seite zaehlt; bis 18k-b hing das an der
		// Reihenfolge der Eintraege.
		const gekauft = new Set(kaufNeu);
		// Cross-Gen-Kauf (Nachtrag f1o, Entscheidungen des Nutzers vom
		// 07.12.2026): Sony meldet ihn je Plattform. Eine Meldung fuer X mit
		// einem Produkt von Y gilt als erfasst, wenn der Schluessel GENAU EIN
		// Release auf Y hat und das den Kauf traegt - aus der Datenbank
		// (`hatKauf`, auch von frueheren Seiten des Laufs) oder von dieser
		// Seite (`gekauft`) - und der Nutzer "gilt nicht fuer X" dort nicht
		// gesagt hat (`kaufNicht`, gelesen im selben Lookup). Dann: kein
		// offener Kauf, kein neues Release, am Kauf von Y der Vermerk X. Ein
		// Kauf auf einer SPAETEREN Seite zaehlt nicht - das kostete einen
		// D1-Aufruf; der naechste Lauf holt es nach. Sonst bleibt die Meldung
		// gemerkt wie bis f1o. Kein Ausweg fuer Betas.
		const vermerke: Array<{ releaseId: number; plattform: string }> = [];
		for (const { kauf, schluessel, produkt } of crossGen) {
			const ziel = (kandidaten.get(schluessel) ?? []).filter((k) => k.platform === produkt);
			const z = ziel.length === 1 ? ziel[0] : null;
			if (z !== null && (z.hatKauf === true || gekauft.has(z.id)) && z.kaufNicht !== kauf.platform) {
				treffer.push({ entitlementId: kauf.entitlementId, platform: kauf.platform });
				vermerke.push({ releaseId: z.id, plattform: kauf.platform });
			} else {
				merken.push(kauf);
			}
		}
		// Aufgeraeumt wird nur am Ende eines vollstaendigen Laufs: alle Seiten
		// bis zur Gesamtzahl geholt, und die ist nicht null. Eine leere oder
		// vorzeitig endende Antwort ist kein Beweis, dass Kaeufe fort sind -
		// ein Teil-Ergebnis darf nie zu einem Loeschen fuehren (7.7).
		const vollstaendig = !weiter && gesamt > 0 && start + eintraege.length >= gesamt;
		const aufraeumen = vollstaendig && optionen.begonnen !== undefined;
		const angelegt = await repos.besitz.berechtigungenErkennen(
			{
				kauf: kaufNeu,
				plus: plusNeu.filter((p) => !p.hatKauf && !gekauft.has(p.id)).map((p) => p.id),
			},
			[
				// Hinter den Berechtigungen: Ein Kauf derselben Seite steht dann.
				...repos.besitz.auchPlattformAnweisungen(vermerke),
				...repos.besitz.offeneKaeufeAnweisungen({
					merken,
					treffer,
					jetzt: optionen.jetzt ?? zeitpunkt(),
					...(aufraeumen ? { ungesehenVor: optionen.begonnen } : {}),
				}),
			],
		);

		// Ein erkannter Kauf erledigt offene Kauf- und Wunscheintraege NUR,
		// wenn es das Spiel ausschliesslich digital gibt. Sonst koennte der
		// Wunsch der Disc gelten (Entscheidung des Nutzers vom 22.09.2026) -
		// die Ausnahme zur Regel aus Abschnitt 5, die beim Erfassen von Hand
		// ohne Rueckfrage greift. Selten (neu erkannte Kaeufe), deshalb je
		// Release einzeln ueber die Kopplung.
		let erledigt = 0;
		for (const releaseId of await repos.besitz.nurDigitalUnter(angelegt.kauf)) {
			const offen = await repos.plan.offeneAmZiel(["kauf", "wunsch"], { releaseId });
			erledigt += await repos.plan.erledigen(
				offen.map((o) => o.id),
				"besitz",
			);
		}
		const kauf = angelegt.kauf.length;
		const plus = angelegt.plus.length;

		// Nur am Ende eines vollstaendigen Durchlaufs aufraeumen.
		const entfallen = weiter ? 0 : await repos.besitz.plusAufraeumen(gesehen);

		const gemerkt = new Set(merken.map((k) => `${k.entitlementId} ${k.platform}`)).size;
		const mitKonzept = new Set(merken.filter((k) => k.conceptId !== null).map((k) => `${k.entitlementId} ${k.platform}`)).size;
		return {
			status: "erfolg",
			geholt: eintraege.length,
			kauf,
			plus,
			erledigt,
			entfallen,
			gemerkt,
			mitKonzept,
			auchPlattform: vermerke.length,
			weiter,
		};
	} catch (fehler) {
		return {
			status: "fehler",
			geholt: 0,
			kauf: 0,
			plus: 0,
			erledigt: 0,
			entfallen: 0,
			gemerkt: 0,
			mitKonzept: 0,
			auchPlattform: 0,
			weiter: false,
			meldung: meldungFuer(fehler),
		};
	}
}

/**
 * Nur eigene Fehlertypen woertlich - kein Fremdtext, der ein Geheimnis
 * zitieren koennte.
 *
 * `PsnAbrufError` kam mit Stufe 18e dazu: Sein Text ist eine eigene
 * Schablone plus der HTTP-Status ("Abruf der Kaufliste antwortete mit 403."),
 * und genau der fehlte, als der Kauflisten-Schritt am 23.09.2026 stumm
 * scheiterte (7.7).
 */
function meldungFuer(fehler: unknown): string {
	if (fehler instanceof PsnAuthError || fehler instanceof PsnAbrufError) return fehler.message;
	return "Der PSN-Abruf ist fehlgeschlagen.";
}
