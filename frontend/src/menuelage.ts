/**
 * Wohin ein verankertes Menü rückt, damit es ganz zu sehen ist (Nachtrag
 * f2j, 13.3) – die Rechnung ohne React und ohne DOM, damit ein Test sie
 * erreicht. Gemessen wird in `verankertesMenue.ts`.
 */

/** Eine senkrechte Strecke im Fenster, in CSS-Pixeln von oben. */
export type Strecke = { oben: number; unten: number }

/**
 * Wie weit die Seite scrollen muss, damit das Menü im sichtbaren Streifen
 * zwischen Kopfzeile und Leiste steht – positiv nach unten, 0 heißt: passt.
 *
 * Nie weiter, als dass sein oberer Rand noch unter der Kopfzeile steht: Ist
 * es höher als der Streifen, beginnt es oben und läuft unten hinaus – der
 * Anfang ist wichtiger als das Ende, und den Rest holt ein Wischen.
 */
export function scrollWeg(menue: Strecke, sichtbar: Strecke, luft: number): number {
  const zuTief = menue.unten - (sichtbar.unten - luft)
  const bisKopf = menue.oben - (sichtbar.oben + luft)
  if (zuTief > 0) return Math.min(zuTief, bisKopf)
  // Oben verdeckt: zurück nach unten, aber nicht so weit, dass es unten anstößt.
  if (bisKopf < 0) return Math.max(bisKopf, zuTief)
  return 0
}

/**
 * Wie weit das Menü nach rechts rückt. Es hängt rechtsbündig an seinem
 * Knopf; steht der mitten in einer Textzeile (Preis im Spieldetail), ragte
 * es sonst links aus dem Bild.
 */
export function rechtsVersatz(links: number, grenze: number, luft: number): number {
  return Math.max(0, grenze + luft - links)
}
