/**
 * Anfragen, die gar keine Antwort bekommen (Nachtrag f2h, 13.3).
 *
 * `fetch` scheitert ohne Verbindung mit einem `TypeError` und dem englischen
 * Text des Browsers („Failed to fetch"). Offline kommt er auch beim Lesen:
 * Der Service Worker antwortet aus dem Cache und hat für nie Geöffnetes
 * nichts. Hier wird daraus ein `NetzFehler` mit deutschem Satz – an einer
 * Stelle, weil `fehlersatz` (api.ts) den Satz zeigt, wie er kommt.
 *
 * Eigene Datei ohne React und ohne DOM-Typen, damit ein Test sie erreicht.
 */

export const LESEN_OHNE_NETZ =
  'Keine Verbindung, und auf diesem Gerät liegt dafür kein gespeicherter Stand. Offline siehst du nur, was du online schon einmal geöffnet hast.'

export const SCHREIBEN_OHNE_NETZ = 'Nicht gespeichert – es besteht keine Verbindung. Bitte online noch einmal versuchen.'

/**
 * Das Gerät hielt sich für verbunden, die Antwort blieb trotzdem aus: Die
 * Anfrage kann den Server erreicht haben. „Nicht gespeichert" wäre dann eine
 * Behauptung.
 */
export const SCHREIBEN_ABGERISSEN =
  'Keine Verbindung zum Server – die Änderung ist vermutlich nicht gespeichert. Bitte nachsehen, sobald die Verbindung wieder steht.'

export class NetzFehler extends Error {}

/** `fetch`, das einen Netzausfall auf Deutsch meldet. Ein Abbruch (`AbortError`, `TimeoutError`) bleibt, was er ist. */
export async function holen(pfad: string, init?: RequestInit): Promise<Response> {
  // Vor der Anfrage gelesen: Geht die Verbindung erst währenddessen verloren, war sie womöglich schon draußen.
  const offline = (globalThis as { navigator?: { onLine?: boolean } }).navigator?.onLine === false
  try {
    return await fetch(pfad, init)
  } catch (f) {
    if (!(f instanceof TypeError)) throw f
    if ((init?.method ?? 'GET') === 'GET') throw new NetzFehler(LESEN_OHNE_NETZ)
    throw new NetzFehler(offline ? SCHREIBEN_OHNE_NETZ : SCHREIBEN_ABGERISSEN)
  }
}
