/**
 * Preisalarm im Frontend (Stufe 20g): der Typ einer Meldung, der Satz darunter
 * und die Euro-Eingabe der Grenze. Eine eigene Datei ohne React und ohne
 * `api.ts`, damit ein Test sie erreicht, ohne die ganze API mitzuprüfen.
 */
import { euro } from './geld'
import { fassungKurzname } from './spieldetail/hoeherefassung'

/** Eine Meldung hinter der Glocke (`GET /api/preisalarme`). */
export type Preisalarm = {
  id: number
  releaseId: number
  gameId: number
  titel: string
  plattform: string
  kanal: 'gebraucht' | 'store'
  /**
   * `tief`: Allzeittief seiner Reihe; `median`: deutlich unter ihrem üblichen
   * Preis (20g-b); `grenze`: unter der Grenze am Release.
   */
  art: 'tief' | 'grenze' | 'median'
  reihe: 'haendler' | 'markt' | 'store'
  preisCents: number
  /** Das bisherige Tief (`tief`), der übliche Preis (`median`) oder die Grenze (`grenze`). */
  vorherCents: number
  /** Name der höheren Store-Fassung, deren Preis gemeldet ist (20j-d) – sonst null. */
  fassungName: string | null
  aktualisiertAm: string
}


const REIHE: Record<Preisalarm['reihe'], string> = { haendler: 'Händler', markt: 'Markt', store: 'Store' }

/**
 * Der Satz unter einer Meldung. Stammt der Store-Preis von einer höheren
 * Fassung (20j-d), steht ihr Name ohne den Spieltitel hinter dem Preis.
 */
export function preisalarmText(
  a: Pick<Preisalarm, 'art' | 'reihe' | 'preisCents' | 'vorherCents'> & Partial<Pick<Preisalarm, 'fassungName' | 'titel'>>,
): string {
  const kurz = a.fassungName ? fassungKurzname(a.fassungName, a.titel ?? '') : ''
  const fassung = a.fassungName ? ` · ${kurz === '' ? a.fassungName : kurz}` : ''
  const prozent = Math.round((1 - a.preisCents / a.vorherCents) * 100)
  const grund: Record<Preisalarm['art'], string> = {
    tief: `Allzeittief, ${prozent} % unter ${euro(a.vorherCents)}`,
    median: `${prozent} % unter dem üblichen Preis von ${euro(a.vorherCents)}`,
    grenze: `unter deiner Grenze von ${euro(a.vorherCents)}`,
  }
  return `${REIHE[a.reihe]} ${euro(a.preisCents)}${fassung} · ${grund[a.art]}`
}

/**
 * Eine Eingabe in Euro als Cent: „10", „10,5", „10,50" und „10.50" gehen,
 * ein leeres Feld heißt **keine Grenze** (null) – nie 0 (Abschnitt 3).
 * `undefined` heißt: keine gültige Zahl, das Feld bleibt stehen.
 */
export function euroInCents(text: string): number | null | undefined {
  const t = text.trim().replace(/\s*€$/, '')
  if (t === '') return null
  const m = /^(\d{1,4})(?:[.,](\d{1,2}))?$/.exec(t)
  if (!m) return undefined
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return cents > 0 ? cents : undefined
}

/** Cent als Eingabetext („10,50"), ohne Währungszeichen – das steht neben dem Feld. */
export function centsAlsEingabe(cents: number | null): string {
  return cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',')
}
