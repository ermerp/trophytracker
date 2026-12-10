/**
 * Ob ein Ortswechsel an den Seitenanfang springt (`NeuerOrtBeginntOben`,
 * App.tsx, Abschnitt 13.3) – die Logik ohne React, damit ein Test sie
 * erreicht.
 *
 * Gesprungen wird nur, wenn
 * - sich der **Ort** geändert hat (Pfad oder Anker gegenüber dem letzten
 *   Stand) – nicht, wenn nur `state`, `search` oder die Navigationsart
 *   wechseln. Zeilenmenü, Filtertafel und Sortiermenü legen einen Eintrag
 *   mit derselben Adresse und neuem `state` an (PUSH) und schließen per
 *   Zurück (POP); bis Nachtrag f1w hing der Sprung an der Navigationsart
 *   und schlug beim Wechsel POP → PUSH zu, obwohl der Ort derselbe war;
 * - per PUSH oder REPLACE navigiert wurde, **nicht bei POP**: Ein „Zurück"
 *   soll die Liste dort zeigen, wo man sie verlassen hat;
 * - die neue Adresse **keinen Anker** trägt: `/einstellungen#igdb` will an
 *   eine Stelle, den Sprung macht die Ansicht selbst (`useSprung`).
 */

export type Ort = { pathname: string; hash: string }
export type Navigationsart = 'PUSH' | 'POP' | 'REPLACE'

/** `vorher` ist `null` beim ersten Aufruf nach dem Laden – das zählt als neuer Ort. */
export function sollNachObenSpringen(vorher: Ort | null, jetzt: Ort, art: Navigationsart): boolean {
  if (art === 'POP' || jetzt.hash) return false
  return vorher === null || vorher.pathname !== jetzt.pathname || vorher.hash !== jetzt.hash
}
