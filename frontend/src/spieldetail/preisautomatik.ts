import { euroInCents } from '../preisalarm'
import type { Preisreihe, Reihenlage } from './preisreihen'
import { zeit } from './preisreihen'

/**
 * Der automatische Wert im Feld „Preisalarm unter" (f2l, Entscheidung des
 * Nutzers vom 16.12.2026): der höchste Preis, bei dem das Allzeittief meldet –
 * 10 % unter dem bisherigen Tief. Bei der Anzeige gerechnet, nie gespeichert.
 *
 * **Die Definition gehört dem Auslöser** (`alarmPruefen`,
 * `src/domain/preisalarm.ts`); ein Test lässt beide gegeneinander laufen. Er
 * rechnet je Reihe und verrechnet Händler und Markt nie: mindestens 30 Tage
 * seit dem ersten Punkt, mindestens drei Punkte mit dem neuen – also zwei
 * vorhandene –, und `preis * 10 <= tief * 9` in ganzen Cent.
 *
 * Gerechnet wird aus `reihen`, dem Stand VOR dem Verdichten: In den Punkten des
 * Diagramms fehlt ein Tief, dem am selben Tag ein höherer Preis folgte.
 */

const ANLAUF_MS = 30 * 86_400_000
/** Drei mit dem neuen, der die Meldung auslöste. */
const PUNKTE_VORHER = 2

const REIHEN: Record<'gebraucht' | 'store', readonly Preisreihe[]> = {
  gebraucht: ['haendler', 'markt'],
  store: ['store'],
}

export type Automatik = {
  /** Je scharfer Reihe der höchste Preis, der meldet. */
  schwellen: Array<{ reihe: Preisreihe; cents: number }>
  /** Was im Feld steht: die höchste Schwelle; null, solange keine Reihe scharf ist. */
  cents: number | null
  /** Ab wann (ms) die erste Reihe alt genug ist – nur, solange keine es ist. */
  abMs: number | null
  /** Eine Reihe ist alt genug, hat aber erst einen Punkt. */
  wartet: boolean
}

/** `bis` ist die Uhr des Servers, wie sie mit den Reihen kommt. */
export function automatik(reihen: readonly Reihenlage[], kanal: 'gebraucht' | 'store', bis: string): Automatik {
  const jetzt = zeit(bis)
  const schwellen: Automatik['schwellen'] = []
  let ab: number | null = null
  for (const reihe of REIHEN[kanal]) {
    const lage = reihen.find((r) => r.reihe === reihe)
    if (lage === undefined) continue
    const frei = zeit(lage.ersterAm) + ANLAUF_MS
    ab = ab === null ? frei : Math.min(ab, frei)
    if (jetzt < frei || lage.anzahl < PUNKTE_VORHER) continue
    schwellen.push({ reihe, cents: Math.floor((lage.tiefCents * 9) / 10) })
  }
  return {
    schwellen,
    cents: schwellen.length === 0 ? null : Math.max(...schwellen.map((s) => s.cents)),
    abMs: ab !== null && ab > jetzt ? ab : null,
    wartet: ab !== null && ab <= jetzt && schwellen.length === 0,
  }
}

/** Was beim Verlassen des Feldes geschieht. */
export type Verlassen = { art: 'nichts' } | { art: 'falsch' } | { art: 'speichern'; cents: number | null }

/**
 * `eingabe` null heißt: unberührt. Der automatische Wert steht als Text im
 * Feld – wer es nur antippt oder denselben Wert wieder hineinschreibt, hat
 * nichts entschieden, und er wird nie zur eigenen Grenze. Ein geleertes Feld
 * heißt „keine eigene Grenze" (null, nicht 0).
 */
export function beimVerlassen(eingabe: string | null, gespeichert: number | null, automatisch: number | null): Verlassen {
  if (eingabe === null) return { art: 'nichts' }
  const cents = euroInCents(eingabe)
  if (cents === undefined) return { art: 'falsch' }
  if (cents === gespeichert || (gespeichert === null && cents === automatisch)) return { art: 'nichts' }
  return { art: 'speichern', cents }
}
