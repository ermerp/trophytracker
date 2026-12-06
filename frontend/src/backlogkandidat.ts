/**
 * Ob eine Zeile der Backlog-Kandidaten „auf die Wunschliste" anbietet
 * (Nachtrag f1e-b, Entscheidung des Nutzers vom 06.12.2026, Abschnitt 5.4).
 *
 * Nur bei reinem PS-Plus-Besitz: keine Disc, keine Berechtigung außer PS Plus.
 * Ein Abo ist kein Besitz (Abschnitt 5) – wer einen solchen Titel spielen
 * möchte, aber nicht jetzt, hält das als Wunsch fest; der offene Wunsch am
 * selben Release nimmt ihn aus den Kandidaten. Wer die Disc oder einen Kauf
 * hat, braucht keinen Wunsch – dort fehlt der Knopf.
 *
 * Ohne React, damit ein Test es erreicht. Fehlt das Feld (ältere Antwort),
 * heißt das „nicht bekannt", und der Knopf erscheint nicht.
 */
export function wunschAnbieten(k: { nurPlus?: boolean | null }): boolean {
  return k.nurPlus === true
}
