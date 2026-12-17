/**
 * „Alle auf dieser Seite übernehmen" in der Zuordnung (Nachtrag f2m) – ohne
 * React, damit ein Test den Abbruch mittendrin erreicht.
 */

import { ApiFehler, fehlersatz } from './api'

const gruppenText = (n: number) => `${n} ${n === 1 ? 'Gruppe' : 'Gruppen'}`

export type Uebernahme<G> = { uebernommen: G[]; abgebrochen: boolean; meldung: string }

/**
 * Übernimmt Gruppe für Gruppe. `uebernehmen` gibt `false` zurück, wo nichts zu
 * übernehmen ist, und wirft sonst.
 *
 * Weist der Worker **eine** Gruppe ab (4xx), geht es mit der nächsten weiter,
 * und die Meldung nennt den ersten Grund. Alles andere – keine Verbindung,
 * Anmeldung abgelaufen, Serverfehler – träfe auch jede folgende: Dann ist
 * Schluss, und die Meldung sagt, wie viele schon übernommen sind.
 */
export async function alleUebernehmen<G extends { titel: string }>(
  gruppen: readonly G[],
  uebernehmen: (g: G) => Promise<boolean>,
): Promise<Uebernahme<G>> {
  const uebernommen: G[] = []
  const abgewiesen: string[] = []
  for (const g of gruppen) {
    try {
      if (await uebernehmen(g)) uebernommen.push(g)
    } catch (f) {
      const grund = fehlersatz(f, 'Übernahme fehlgeschlagen.')
      if (f instanceof ApiFehler && f.status >= 400 && f.status < 500) {
        abgewiesen.push(`„${g.titel}": ${grund}`)
        continue
      }
      const bisher = uebernommen.length === 0 ? 'Bis dahin war nichts übernommen.' : `${gruppenText(uebernommen.length)} vorher schon übernommen.`
      return { uebernommen, abgebrochen: true, meldung: `Abgebrochen bei „${g.titel}": ${grund} ${bisher}` }
    }
  }
  if (abgewiesen.length > 0) {
    const rest = abgewiesen.length > 1 ? ` Dazu ${abgewiesen.length - 1} weitere abgewiesen.` : ''
    return { uebernommen, abgebrochen: false, meldung: `${gruppenText(uebernommen.length)} übernommen, nicht übernommen ${abgewiesen[0]}${rest}` }
  }
  return {
    uebernommen,
    abgebrochen: false,
    meldung:
      uebernommen.length === 0
        ? 'Nichts übernommen – alle Gruppen auf dieser Seite sind übersprungen.'
        : `${gruppenText(uebernommen.length)} übernommen.`,
  }
}
