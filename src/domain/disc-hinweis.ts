/**
 * Recherche-Hinweise zur Disc-Fassung (Nachtrag f1r, Block B in 16.4).
 *
 * Der Assistent recherchiert je Release unter "Disc unklar" im Web und
 * liefert eine Datei; der Nutzer liest sie in der App ein. Ein Hinweis ist
 * **kein Wert in `physical_release_status`** (Abschnitt 3: "nur digital" ist
 * keine stabile Tatsache, eine begruendete Abwesenheit steht als Hinweis da),
 * er steht in `disc_hinweis` und wird nur gezeigt, solange die Disc-Fassung
 * `unbekannt` ist.
 *
 * Dateiformat:
 *
 *     { "format": "trophytracker-disc-hinweise", "version": 1,
 *       "hinweise": [ { "releaseId": 44, "tendenz": "keine_disc", "grund": "…",
 *                       "quelle": "https://…", "sonderfall": "code_in_box" } ] }
 *
 * Der Client teilt die Datei in Portionen und schickt jede als eigenes
 * Dokument DESSELBEN Formats (Kopf plus hoechstens `HINWEISE_JE_PORTION`
 * Eintraege). So gibt es genau eine Pruefung, hier, und der Client kennt nur
 * das Teilen. Doppelte `releaseId` innerhalb einer Datei: **der letzte gilt**
 * - der Client fasst vor dem Teilen zusammen (`frontend/src/hinweisdatei.ts`),
 * diese Pruefung tut es innerhalb einer Portion noch einmal, damit auch ein
 * anderer Aufrufer nicht zweimal zaehlt.
 */

export const HINWEIS_FORMAT = "trophytracker-disc-hinweise";
export const HINWEIS_VERSION = 1;

/** 40 Eintraege, je eine INSERT-Anweisung: unter den 50 Abfragen je Aufruf (D1 Free Tier). */
export const HINWEISE_JE_PORTION = 40;
export const GRUND_HOECHSTENS = 600;
export const QUELLE_HOECHSTENS = 500;

export const TENDENZEN = ["disc", "keine_disc", "unklar"] as const;
export type Tendenz = (typeof TENDENZEN)[number];
export const SONDERFAELLE = ["code_in_box"] as const;
export type Sonderfall = (typeof SONDERFAELLE)[number];

export type DiscHinweis = {
	releaseId: number;
	tendenz: Tendenz;
	grund: string;
	quelle: string;
	sonderfall: Sonderfall | null;
};

/** Ein Eintrag, der nicht eingelesen wird - mit dem Grund fuer die Antwort. */
export type Abweisung = { releaseId: unknown; grund: string };

export type Portion = {
	/** Die Kennung der Einlesung aus der ersten Antwort; null bei der ersten Portion. */
	einlesung: string | null;
	hinweise: DiscHinweis[];
	abgewiesen: Abweisung[];
};

/**
 * Die Kennung einer Einlesung: der UTC-Zeitstempel, den der Server bei der
 * ersten Portion vergibt (`Date.toISOString()`). Lexikografisch sortierbar -
 * der juengste Hinweis je Release ist der mit der groessten Kennung.
 */
const EINLESUNG = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function istEinlesung(wert: unknown): wert is string {
	return typeof wert === "string" && EINLESUNG.test(wert) && !Number.isNaN(Date.parse(wert));
}

const istObjekt = (w: unknown): w is Record<string, unknown> => typeof w === "object" && w !== null && !Array.isArray(w);

/**
 * Nur http und https. Ein `javascript:` oder `data:` landete sonst als
 * Linkziel in der Zeile.
 */
export function istWebadresse(wert: string): boolean {
	let url: URL;
	try {
		url = new URL(wert);
	} catch {
		return false;
	}
	return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
}

/** Ein Eintrag: der Hinweis oder der Grund, warum er nicht eingelesen wird. */
export function pruefeEintrag(e: unknown): DiscHinweis | { grund: string } {
	if (!istObjekt(e)) return { grund: "Eintrag ist kein Objekt." };
	const { releaseId, tendenz, grund, quelle, sonderfall } = e;
	if (typeof releaseId !== "number" || !Number.isSafeInteger(releaseId) || releaseId <= 0) {
		return { grund: "releaseId ist keine positive Ganzzahl." };
	}
	if (typeof tendenz !== "string" || !(TENDENZEN as readonly string[]).includes(tendenz)) {
		return { grund: "Tendenz ist nicht disc, keine_disc oder unklar." };
	}
	if (typeof grund !== "string" || grund.trim() === "") return { grund: "Grund fehlt." };
	if (grund.trim().length > GRUND_HOECHSTENS) return { grund: `Grund ist länger als ${GRUND_HOECHSTENS} Zeichen.` };
	if (typeof quelle !== "string" || quelle.trim() === "") return { grund: "Quelle fehlt." };
	if (quelle.trim().length > QUELLE_HOECHSTENS) return { grund: `Quelle ist länger als ${QUELLE_HOECHSTENS} Zeichen.` };
	if (!istWebadresse(quelle.trim())) return { grund: "Quelle ist keine http(s)-Adresse." };
	// Fehlend und null heissen beide "kein Sonderfall" - ausdruecklich so
	// festgelegt: Es gibt keinen Standardwert, der still geschrieben wuerde.
	if (sonderfall !== undefined && sonderfall !== null && !(typeof sonderfall === "string" && (SONDERFAELLE as readonly string[]).includes(sonderfall))) {
		return { grund: "Sonderfall ist unbekannt." };
	}
	return {
		releaseId,
		tendenz: tendenz as Tendenz,
		grund: grund.trim(),
		quelle: quelle.trim(),
		sonderfall: (sonderfall ?? null) as Sonderfall | null,
	};
}

/**
 * Eine Portion pruefen. `{ fehler }` weist die ganze Portion ab (falsches
 * Format, falsche Version, keine Liste, zu viele Eintraege, kaputte
 * Kennung); sonst die gueltigen Hinweise und die abgewiesenen Eintraege.
 */
export function pruefePortion(wert: unknown): Portion | { fehler: string } {
	if (!istObjekt(wert)) return { fehler: "Die Datei ist kein JSON-Objekt." };
	if (wert.format !== HINWEIS_FORMAT) return { fehler: `Unbekanntes Format – erwartet „${HINWEIS_FORMAT}".` };
	if (wert.version !== HINWEIS_VERSION) return { fehler: `Unbekannte Version – erwartet ${HINWEIS_VERSION}.` };
	if (!Array.isArray(wert.hinweise)) return { fehler: "Die Datei enthält keine Liste „hinweise“." };
	if (wert.hinweise.length > HINWEISE_JE_PORTION) {
		return { fehler: `Höchstens ${HINWEISE_JE_PORTION} Hinweise je Portion.` };
	}
	let einlesung: string | null = null;
	if (wert.einlesung !== undefined && wert.einlesung !== null) {
		if (!istEinlesung(wert.einlesung)) return { fehler: "Ungültige Kennung der Einlesung." };
		einlesung = wert.einlesung;
	}

	const gueltig = new Map<number, DiscHinweis>();
	const abgewiesen: Abweisung[] = [];
	for (const e of wert.hinweise) {
		const p = pruefeEintrag(e);
		if (!("releaseId" in p)) {
			abgewiesen.push({ releaseId: istObjekt(e) ? (e.releaseId ?? null) : null, grund: p.grund });
			continue;
		}
		// Der letzte gilt: der fruehere zaehlt als uebersprungen.
		if (gueltig.has(p.releaseId)) {
			abgewiesen.push({ releaseId: p.releaseId, grund: "doppelt in der Datei, der spätere gilt." });
			gueltig.delete(p.releaseId);
		}
		gueltig.set(p.releaseId, p);
	}
	return { einlesung, hinweise: [...gueltig.values()], abgewiesen };
}
