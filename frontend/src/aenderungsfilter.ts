/**
 * Der Filter der Ansicht „Änderungen" (Nachtrag f2i) – ohne React und ohne
 * `api.ts`, damit ein Test ihn erreicht.
 */

/**
 * Die gesetzte Quelle aus der URL. Eine unbekannte gilt als keine – so hält es
 * auch `/api/events`: Ein alter Link zeigt die Liste, und der leere Satz
 * spricht dann nicht von einem Filter, der nicht wirkt.
 */
export function gesetzteQuelle<Q extends string>(wert: string | null, quellen: readonly Q[]): Q | null {
  return quellen.find((q) => q === wert) ?? null
}

/** Der Satz der leeren Liste: ohne Protokoll ein anderer als ohne Treffer. */
export function leererSatz(gefiltert: boolean): string {
  return gefiltert ? 'Nichts passt zum Filter.' : 'Noch keine Änderungen protokolliert.'
}
