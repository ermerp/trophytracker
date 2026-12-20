import { euro } from '../geld'
import { euroInCents } from '../preisalarm'
import type { Preisreihe, Reihenlage } from './preisreihen'
import { REIHENNAME, zeit } from './preisreihen'

/**
 * Der automatische Wert im Feld „Preisalarm unter" (f2l, Entscheidung des
 * Nutzers vom 16.12.2026): der höchste Preis, bei dem eine der beiden Regeln
 * meldet – 10 % unter dem bisherigen Tief oder 25 % und mindestens 5 € unter
 * dem üblichen Preis (20g-b). Bei der Anzeige gerechnet, nie gespeichert.
 *
 * **Die Definition gehört dem Auslöser** (`alarmPruefen`,
 * `src/domain/preisalarm.ts`); ein Test lässt beide gegeneinander laufen. Er
 * rechnet je Reihe und verrechnet Händler und Markt nie: mindestens 30 Tage
 * seit dem ersten Punkt, mindestens drei Punkte mit dem neuen – also zwei
 * vorhandene –, und `preis * 10 <= tief * 9` in ganzen Cent; beim üblichen
 * Preis `preis * 4 <= median * 3` und `median - preis >= 500`. Der meldet nur
 * beim Unterschreiten: Liegt der jüngste Preis schon unter seiner Schwelle,
 * kann er nicht auslösen, und es bleibt das Tief. Und er wiederholt sich
 * nicht: Was in 30 Tagen schon gemeldet wurde, muss er um mindestens einen
 * Cent unterbieten (`tiefsterGemeldeter`, gerechnet im Worker).
 *
 * Gerechnet wird aus `reihen`, dem Stand VOR dem Verdichten: In den Punkten des
 * Diagramms fehlt ein Tief, dem am selben Tag ein höherer Preis folgte.
 */

const ANLAUF_MS = 30 * 86_400_000
/** Drei mit dem neuen, der die Meldung auslöste. */
const PUNKTE_VORHER = 2

/** Mindestabstand zum üblichen Preis. */
const ABSTAND = 500

const REIHEN: Record<'gebraucht' | 'store', readonly Preisreihe[]> = {
  gebraucht: ['haendler', 'markt'],
  store: ['store'],
}

/**
 * Der höchste Preis, bei dem eine Reihe meldet, und die Regel dahinter:
 * `tief`, oder der übliche Preis – dort sagt `prozent`, ob die 25 % oder
 * (unter 20 €) die 5 € den Ausschlag geben. `gemeldet`: Der übliche Preis
 * meldete schon früher, aber nur ein Preis unter dem zuletzt gemeldeten zählt.
 */
export type Schwelle = { reihe: Preisreihe; cents: number } & (
  | { regel: 'tief' }
  | { regel: 'median'; medianCents: number; prozent: boolean }
  | { regel: 'gemeldet'; gemeldetCents: number }
)

export type Automatik = {
  /** Je scharfer Reihe eine: die höhere der beiden Regeln. Darunter meldet die Reihe immer. */
  schwellen: Schwelle[]
  /** Was im Feld steht: die höchste Schwelle; null, solange keine Reihe scharf ist. */
  cents: number | null
  /** Ab wann (ms) die erste Reihe alt genug ist – nur, solange keine es ist. */
  abMs: number | null
  /** Eine Reihe ist alt genug, hat aber erst einen Punkt. */
  wartet: boolean
}

function schwelleDer(lage: Reihenlage, gemeldet: number | null): Schwelle {
  const tief = Math.floor((lage.tiefCents * 9) / 10)
  const median = lage.medianCents ?? null
  if (median !== null && lage.juengsterCents !== undefined) {
    const viertel = Math.floor((median * 3) / 4)
    const schwelle = Math.min(viertel, median - ABSTAND)
    const gebremst = gemeldet !== null && gemeldet <= schwelle
    const cents = gebremst ? gemeldet - 1 : schwelle
    // Das Unterschreiten misst an der Schwelle, nicht am gebremsten Wert. Bei
    // Gleichstand das Tief, wie in der Meldung.
    if (cents > tief && lage.juengsterCents > schwelle) {
      if (gebremst) return { reihe: lage.reihe, cents, regel: 'gemeldet', gemeldetCents: gemeldet }
      return { reihe: lage.reihe, cents, regel: 'median', medianCents: median, prozent: viertel <= median - ABSTAND }
    }
  }
  return { reihe: lage.reihe, cents: tief, regel: 'tief' }
}

/**
 * `bis` ist die Uhr des Servers, wie sie mit den Reihen kommt; `gemeldet` der
 * tiefste in 30 Tagen gemeldete Preis dieses Kanals, null: keiner.
 */
export function automatik(reihen: readonly Reihenlage[], kanal: 'gebraucht' | 'store', bis: string, gemeldet: number | null): Automatik {
  const jetzt = zeit(bis)
  const schwellen: Automatik['schwellen'] = []
  let ab: number | null = null
  for (const reihe of REIHEN[kanal]) {
    const lage = reihen.find((r) => r.reihe === reihe)
    if (lage === undefined) continue
    const frei = zeit(lage.ersterAm) + ANLAUF_MS
    ab = ab === null ? frei : Math.min(ab, frei)
    if (jetzt < frei || lage.anzahl < PUNKTE_VORHER) continue
    schwellen.push(schwelleDer(lage, gemeldet))
  }
  return {
    schwellen,
    cents: schwellen.length === 0 ? null : Math.max(...schwellen.map((s) => s.cents)),
    abMs: ab !== null && ab > jetzt ? ab : null,
    wartet: ab !== null && ab <= jetzt && schwellen.length === 0,
  }
}

function regelText(s: Schwelle): string {
  if (s.regel === 'tief') return '10 % unter dem bisherigen Tief'
  if (s.regel === 'gemeldet') return `tiefer als die zuletzt gemeldeten ${euro(s.gemeldetCents)}`
  return `${s.prozent ? '25 %' : '5 €'} unter dem üblichen Preis von ${euro(s.medianCents)}`
}

/**
 * Welche Regel den Wert im Feld ergibt. Händler und Markt haben je eine eigene
 * Schwelle; im Feld steht die höhere, der Text nennt beide.
 */
export function schwellenText(schwellen: readonly Schwelle[]): string {
  const wert = (s: Schwelle) => `${REIHENNAME[s.reihe]} ${euro(s.cents)}`
  if (schwellen.length === 1) return regelText(schwellen[0])
  if (schwellen.every((s) => s.regel === 'tief')) return `${regelText(schwellen[0])} (${schwellen.map(wert).join(', ')})`
  return schwellen.map((s) => `${wert(s)} (${regelText(s)})`).join(', ')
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
