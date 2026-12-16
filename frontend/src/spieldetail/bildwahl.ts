import type { Hintergrund, Spiel } from './typen'

/**
 * Das Hintergrundbild des Spieldetails (f2l) – Adressen und Entscheidungen
 * ohne React. Gespeichert ist nur die `image_id` von IGDB.
 */

/** Ein Bild zur Wahl, aus `GET /api/games/:id/hintergrund/bilder`. */
export type Bildwahl = { bild: string; art: 'artwork' | 'screenshot'; breite: number | null; hoehe: number | null }

/**
 * Was `PUT /api/games/:id/hintergrund` annimmt: eine neue Wahl – oder der
 * ganze Stand von vorher, den „Rückgängig" unverändert zurückschickt.
 */
export type Bildwunsch = { wahl: 'nutzer'; bild: string } | { wahl: 'keines' } | { wahl: 'automatisch' } | Hintergrund

const IGDB_BILD = 'https://images.igdb.com/igdb/image/upload'
export const hintergrundUrl = (bild: string) => `${IGDB_BILD}/t_1080p/${encodeURIComponent(bild)}.jpg`
export const vorschauUrl = (bild: string) => `${IGDB_BILD}/t_screenshot_med/${encodeURIComponent(bild)}.jpg`

/** Automatisch und noch nie gesucht – nur dann gibt es etwas zu suchen. */
export const ungesucht = (h: Hintergrund) => h.wahl === 'automatisch' && h.gesuchtAm === null

/**
 * Ob die Ansicht beim Öffnen einmal nach einem Bild suchen lässt. `versucht`
 * ist der IGDB-Eintrag, für den sie schon gefragt hat: Nach einem Fehler fragt
 * sie erst beim nächsten Öffnen wieder, nach einer anderen IGDB-Zuordnung
 * sofort. Fehlt das Feld (alter Worker, Offline-Cache), gibt es nichts zu suchen.
 */
export function sollSuchen(spiel: Pick<Spiel, 'hintergrund' | 'igdb'>, versucht: number | null): boolean {
  if (!spiel.hintergrund || spiel.igdb.id === null || spiel.igdb.id === versucht) return false
  return ungesucht(spiel.hintergrund)
}
