/**
 * Die Ansicht „Store-Einträge nachtragen" (Stufe 21d, f1l, Nachtrag
 * 20j-c-b) – was dort entschieden wird, ohne React und deshalb testbar
 * (`test/storenachtragen.spec.ts`): der Reiter aus der Adresse und der
 * Platzhalter an der Stelle einer Zeile. Das Muster ist das von „Käufe ohne
 * Spiel" (`kaeufeansicht.ts`), mit der Release-Id als Schlüssel.
 */

/** Die zwei Reiter: „Offen" und „Nicht im Store". */
export type NachpflegeReiter = 'offen' | 'vermerkt'

/** Der Reiter steht in der Adresse, damit Zurück und Neuladen ihn behalten – „Offen" ist der ohne Parameter. */
export const REITER_PARAM = 'reiter'
export const REITER_VERMERKT = 'nicht-im-store'

export const reiterAus = (wert: string | null): NachpflegeReiter => (wert === REITER_VERMERKT ? 'vermerkt' : 'offen')

/**
 * Was an der Stelle einer Zeile steht, nachdem sie als „nicht im Store"
 * vermerkt wurde – mit Rückgängig, bis die Ansicht verlassen wird. Der
 * Worker nennt die Zeile danach unter „Offen" nicht mehr; die Stelle merkt
 * sich deshalb der Platzhalter: hinter welcher Zeile er stand (`nach`,
 * `null` = ganz oben) und, falls die inzwischen fehlt, an welchem Index.
 */
export type Platz<E> = { eintrag: E; nach: number | null; index: number }

export type Zeile<E> = { eintrag: E; platz: Platz<E> | null }

type MitId = { releaseId: number }

/**
 * Die Liste mit den Platzhaltern an ihrer Stelle. Nennt der Worker ein
 * Release noch, für das ein Platzhalter steht (ein Neuladen kam dem
 * Schreiben zuvor), gilt der Platzhalter – er trägt das Rückgängig.
 */
export function mitPlatzhaltern<E extends MitId>(eintraege: readonly E[], platz: ReadonlyMap<number, Platz<E>>): Zeile<E>[] {
  const zeilen: Zeile<E>[] = eintraege.filter((e) => !platz.has(e.releaseId)).map((e) => ({ eintrag: e, platz: null }))
  // In der Reihenfolge ihrer alten Stelle: Wer hinter einem anderen
  // Platzhalter stand, findet ihn dann schon vor.
  const offen = [...platz.values()].sort((a, b) => a.index - b.index)
  for (const p of offen) {
    const neu: Zeile<E> = { eintrag: p.eintrag, platz: p }
    if (p.nach === null) {
      zeilen.splice(0, 0, neu)
      continue
    }
    const vor = zeilen.findIndex((z) => z.eintrag.releaseId === p.nach)
    zeilen.splice(vor >= 0 ? vor + 1 : Math.min(p.index, zeilen.length), 0, neu)
  }
  return zeilen
}

/** Wo eine Zeile steht – für ihren Platzhalter. */
export function stelleVon<E extends MitId>(zeilen: readonly Zeile<E>[], releaseId: number): { nach: number | null; index: number } {
  const index = zeilen.findIndex((z) => z.eintrag.releaseId === releaseId)
  return { nach: index > 0 ? zeilen[index - 1].eintrag.releaseId : null, index: Math.max(0, index) }
}

/** Was „Offen n" zählt: die Zeilen ohne Platzhalter – ein vermerktes Release ist nicht mehr offen. */
export const offeneZahl = (zeilen: readonly Zeile<unknown>[]): number => zeilen.filter((z) => z.platz === null).length

/**
 * Die Zahl im Reiter „Nicht im Store": was der Worker nennt, dazu die
 * gerade vermerkten, die er noch nicht kennt (ein Neuladen kam zuvor).
 */
export function vermerktZahl(vermerkt: ReadonlyArray<MitId>, platz: ReadonlyMap<number, unknown>): number {
  const ids = new Set(vermerkt.map((v) => v.releaseId))
  return ids.size + [...platz.keys()].filter((id) => !ids.has(id)).length
}
