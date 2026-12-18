/**
 * Platzhalter an der Stelle einer Zeile – das gemeinsame Muster von „Käufe
 * ohne Spiel" (`kaeufeansicht.ts`) und „Store-Einträge nachtragen"
 * (`storenachtragen.ts`), ohne React und deshalb testbar. „Gespielt ohne
 * Besitz" braucht es nicht: Dort ergibt sich die Stelle aus der Ordnung.
 */

/**
 * Wo eine Zeile stand. Der Worker nennt sie nach der Aktion nicht mehr; die
 * Stelle merkt sich deshalb der Platzhalter selbst: hinter welcher Zeile er
 * stand (`nach`, `null` = ganz oben) und, falls die inzwischen fehlt, an
 * welchem Index.
 */
export type Stelle<K> = { nach: K | null; index: number }

/** Eine Zeile der Liste: ein Eintrag, wie der Worker ihn nennt, oder ein Platzhalter. */
export type PlatzZeile<K, E, P> = { key: K; eintrag: E; platz: P | null }

/**
 * Die Liste mit den Platzhaltern an ihrer Stelle. Nennt der Worker einen
 * Eintrag noch, für den ein Platzhalter steht (ein Neuladen kam dem Schreiben
 * zuvor), gilt der Platzhalter – er trägt das Rückgängig.
 */
export function einsetzen<K, E, P extends Stelle<K> & { eintrag: E }>(
  eintraege: readonly E[],
  platz: ReadonlyMap<K, P>,
  schluessel: (e: E) => K,
): PlatzZeile<K, E, P>[] {
  const zeilen: PlatzZeile<K, E, P>[] = eintraege
    .filter((e) => !platz.has(schluessel(e)))
    .map((e) => ({ key: schluessel(e), eintrag: e, platz: null }))
  // In der Reihenfolge ihrer alten Stelle: Wer hinter einem anderen
  // Platzhalter stand, findet ihn dann schon vor.
  const offen = [...platz.entries()].sort(([, a], [, b]) => a.index - b.index)
  for (const [key, p] of offen) {
    const neu = { key, eintrag: p.eintrag, platz: p }
    if (p.nach === null) {
      zeilen.splice(0, 0, neu)
      continue
    }
    const vor = zeilen.findIndex((z) => z.key === p.nach)
    zeilen.splice(vor >= 0 ? vor + 1 : Math.min(p.index, zeilen.length), 0, neu)
  }
  return zeilen
}

/** Wo eine Zeile steht – für ihren Platzhalter. */
export function stelleVon<K>(zeilen: ReadonlyArray<{ key: K }>, key: K): Stelle<K> {
  const index = zeilen.findIndex((z) => z.key === key)
  return { nach: index > 0 ? zeilen[index - 1].key : null, index: Math.max(0, index) }
}

/** Was „Offen n" zählt: die Zeilen ohne Platzhalter – was übernommen, ausgeblendet oder vermerkt ist, ist nicht mehr offen. */
export const offeneZahl = (zeilen: ReadonlyArray<{ platz: unknown }>): number => zeilen.filter((z) => z.platz === null).length
