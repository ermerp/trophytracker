/**
 * Die Ansicht „Store-Einträge nachtragen" (Stufe 21d, f1l, Nachtrag
 * 20j-c-b) – was dort entschieden wird, ohne React und deshalb testbar
 * (`test/storenachtragen.spec.ts`): der Reiter aus der Adresse und der
 * Platzhalter an der Stelle einer Zeile. Das Muster ist das von „Käufe ohne
 * Spiel" (`platzhalter.ts`), mit der Release-Id als Schlüssel.
 */

import { einsetzen, type PlatzZeile, type Stelle } from './platzhalter'

/** Die zwei Reiter: „Offen" und „Nicht im Store". */
export type NachpflegeReiter = 'offen' | 'vermerkt'

/** Der Reiter steht in der Adresse, damit Zurück und Neuladen ihn behalten – „Offen" ist der ohne Parameter. */
export const REITER_PARAM = 'reiter'
export const REITER_VERMERKT = 'nicht-im-store'

export const reiterAus = (wert: string | null): NachpflegeReiter => (wert === REITER_VERMERKT ? 'vermerkt' : 'offen')

/**
 * Was an der Stelle einer Zeile steht, nachdem sie als „nicht im Store"
 * vermerkt wurde – mit Rückgängig, bis die Ansicht verlassen wird.
 */
export type Platz<E> = Stelle<number> & { eintrag: E }

type MitId = { releaseId: number }

export const mitPlatzhaltern = <E extends MitId>(eintraege: readonly E[], platz: ReadonlyMap<number, Platz<E>>): PlatzZeile<number, E, Platz<E>>[] =>
  einsetzen(eintraege, platz, (e) => e.releaseId)

/**
 * Die Zahl im Reiter „Nicht im Store": was der Worker nennt, dazu die
 * gerade vermerkten, die er noch nicht kennt (ein Neuladen kam zuvor).
 */
export function vermerktZahl(vermerkt: ReadonlyArray<MitId>, platz: ReadonlyMap<number, unknown>): number {
  const ids = new Set(vermerkt.map((v) => v.releaseId))
  return ids.size + [...platz.keys()].filter((id) => !ids.has(id)).length
}
