/**
 * Wann „nach oben" erscheint und wann die Seite Platz dafür hält
 * (`NachOben.tsx`, 13.3) – ohne React, damit ein Test es erreicht.
 */

/** Ab dieser Scrolltiefe steht der Knopf da. */
export const AB_TIEFE = 600

/**
 * Ob unter dem letzten Inhalt Platz für den Knopf gehört: nur, wo er
 * überhaupt erscheinen kann. Eine kürzere Seite bekäme sonst Höhe, die
 * niemand braucht, und ließe sich schieben, obwohl alles zu sehen ist.
 *
 * `eigenerPlatz` ist, was der Platz selbst gerade zur Höhe beiträgt – ohne
 * ihn abzuziehen, hielte er sich an der Grenze selbst am Leben.
 */
export function platzNoetig(seitenhoehe: number, eigenerPlatz: number, fensterhoehe: number): boolean {
  return seitenhoehe - eigenerPlatz - fensterhoehe > AB_TIEFE
}
