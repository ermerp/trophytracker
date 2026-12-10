/**
 * Vermerk "Gespielt ohne Besitz" (Nachtrag f1u, Abschnitt 3 und 13.1) - was
 * daran ohne Datenbank entschieden wird: die Form des Zeitpunkts, den
 * "Rueckgaengig" zurueckschickt, und welcher der beiden Zeitpunkte "zuletzt
 * gespielt" ist.
 */

/** Der Zeitpunkt eines Vermerks, wie `datetime('now')` ihn schreibt: UTC ohne Zone. */
export const VERMERK_ZEITPUNKT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

/** Jetzt in derselben Form (UTC). */
export const jetztUtc = (jetzt = new Date()): string => jetzt.toISOString().slice(0, 19).replace("T", " ");

/**
 * Das Feld `vermerktAm` aus dem Koerper von `POST /api/releases/:id/ohne-besitz`.
 *
 * Fehlender Schluessel und ausdrueckliches `null` sind zweierlei (CLAUDE.md):
 * Fehlt er, gilt "jetzt" - ein neuer Vermerk. `null` hiesse "keiner", und ein
 * Vermerk ohne Zeitpunkt ist keiner; das ist ein Fehler, kein stiller
 * Standardwert. Ein Wert muss die Form haben, die `DELETE` zurueckgibt -
 * das Rueckgaengig des Entfernens stellt genau ihn wieder her.
 */
export function vermerktAmAus(k: Record<string, unknown>, jetzt = new Date()): { wert: string } | { fehler: string } {
	if (!("vermerktAm" in k) || k.vermerktAm === undefined) return { wert: jetztUtc(jetzt) };
	const v = k.vermerktAm;
	if (v === null) return { fehler: "Feld 'vermerktAm' darf nicht null sein – ohne das Feld gilt jetzt." };
	if (typeof v === "string" && VERMERK_ZEITPUNKT.test(v) && !Number.isNaN(Date.parse(`${v.replace(" ", "T")}Z`))) return { wert: v };
	return { fehler: "Feld 'vermerktAm' muss die Form JJJJ-MM-TT hh:mm:ss (UTC) haben." };
}

/**
 * Der spaetere zweier Zeitpunkte - Trophaeenliste und Spielzeit nennen je
 * einen, in verschiedener Form (`…:22Z` gegen `…:24.990000Z`). Verglichen
 * werden die ersten 19 Zeichen (Datum und Uhrzeit, Sekunden genau); fehlt
 * einer, gilt der andere, fehlen beide: null ("unbekannt").
 */
export function zuletztGespielt(a: string | null, b: string | null): string | null {
	const schluessel = (w: string) => w.replace(" ", "T").slice(0, 19);
	if (a === null || a === "") return b === "" ? null : b;
	if (b === null || b === "") return a;
	return schluessel(b) > schluessel(a) ? b : a;
}
