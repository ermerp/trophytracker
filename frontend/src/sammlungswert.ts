/**
 * Der Wert, nach dem die Sammlung sortiert ist (Nachtrag f2n) – ohne React,
 * damit ein Test ihn erreicht. Wertungen und Erscheinungsdatum haben dieselben
 * Texte wie die Preislisten (`preisliste.ts`).
 *
 * Drei Fälle, die nicht zusammenfallen dürfen:
 * - **Wert da:** er steht betont.
 * - **`null`:** Die Angabe fehlt – „unbekannt", leise. Bei Spielzeit und
 *   „zuletzt gespielt" nur, wo eine zu erwarten wäre: Ein nie gespieltes Spiel
 *   hat keine, und für PS3 und Vita erhebt Sony keine Spielzeit (Abschnitt 3).
 * - **`undefined`:** Eine ältere Antwort (Offline-Speicher, alte Instanz des
 *   Workers) kennt das Feld nicht. Dann steht nichts da, denn „unbekannt" wäre
 *   eine Aussage über das Spiel.
 */

import type { PlayStatus, Plattform, ReleaseStatus } from './api'
import { ortstag } from './ortszeit'
import { kritikWert, releaseWert, wertungsWert, type Sortierwert } from './preisliste'
import { spielzeitText } from './spielzeit'

export type SammlungSortierung = 'titel' | 'zuletzt' | 'spielzeit' | 'wertung' | 'kritik' | 'release'

export type SammlungswertFelder = {
  kritik: number | null
  spieler: number | null
  zuletztGespielt: string | null
  spielzeitSekunden?: number | null
  erscheinungsdatum?: string | null
  releaseStatus?: ReleaseStatus
  releases: ReadonlyArray<{ plattform: Plattform; status: PlayStatus | null }>
}

const unbekannt = (vor: string): Sortierwert => ({ vor, wert: 'unbekannt', fehlt: true })

/** Gespielt: ein Datum von Sony oder eine Bewertung, die das sagt. */
function gespielt(s: SammlungswertFelder): boolean {
  return (
    s.zuletztGespielt !== null ||
    s.releases.some((r) => r.status !== null && r.status !== 'nicht_gespielt' && r.status !== 'unentschieden')
  )
}

/** Was an Kachel und Zeile steht; `null` heißt: gar nichts. `zeitzone` ist nur für den Test da. */
export function sammlungswert(sortierung: SammlungSortierung, s: SammlungswertFelder, zeitzone?: string): Sortierwert | null {
  switch (sortierung) {
    case 'titel':
      return null
    case 'kritik':
      return s.kritik === null ? unbekannt('Kritik') : kritikWert(s)
    case 'wertung':
      return s.spieler === null ? unbekannt('Wertung') : wertungsWert(s)
    case 'release': {
      if (s.erscheinungsdatum === undefined) return null
      const wert = releaseWert({ erscheinungsdatum: s.erscheinungsdatum, angekuendigt: s.releaseStatus === 'angekuendigt' })
      return s.erscheinungsdatum === null ? { ...wert, fehlt: true } : wert
    }
    case 'zuletzt':
      if (s.zuletztGespielt !== null) return { vor: 'zuletzt', wert: ortstag(new Date(s.zuletztGespielt), zeitzone) }
      return gespielt(s) ? unbekannt('zuletzt') : null
    case 'spielzeit':
      if (s.spielzeitSekunden === undefined) return null
      if (s.spielzeitSekunden !== null) return { vor: null, wert: spielzeitText(s.spielzeitSekunden) }
      return s.releases.some((r) => r.plattform === 'PS4' || r.plattform === 'PS5') && gespielt(s) ? unbekannt('Spielzeit') : null
  }
}
