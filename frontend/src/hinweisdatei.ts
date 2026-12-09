/**
 * „Hinweise einlesen" unter „Disc unklar" (Nachtrag f1r): die Datei in
 * Portionen teilen. Geprüft wird sie im Worker (`src/domain/disc-hinweis.ts`)
 * – jede Portion ist ein Dokument desselben Formats, Kopf plus höchstens
 * `JE_PORTION` Einträge, und der Worker weist Format, Version und jeden
 * einzelnen Eintrag ab. Hier steht nur, was über Portionsgrenzen hinweg
 * gelten muss: **doppelte `releaseId` – der letzte gilt.** Der frühere zählt
 * als übersprungen (`doppelt`); sonst stünden beide in verschiedenen
 * Portionen und würden zweimal als eingelesen gezählt.
 */

/** Wie `HINWEISE_JE_PORTION` im Worker – mehr weist er ab. */
export const JE_PORTION = 40

export type Teilung = { portionen: Record<string, unknown>[]; doppelt: number } | { fehler: string }

export function hinweisdateiTeilen(text: string): Teilung {
  let wert: unknown
  try {
    wert = JSON.parse(text)
  } catch {
    return { fehler: 'Die Datei ist kein gültiges JSON.' }
  }
  if (typeof wert !== 'object' || wert === null || Array.isArray(wert)) return { fehler: 'Die Datei ist kein JSON-Objekt.' }
  const datei = wert as Record<string, unknown>
  // Keine Liste: unverändert schicken – der Worker sagt, was fehlt.
  if (!Array.isArray(datei.hinweise)) return { portionen: [datei], doppelt: 0 }

  const kopf = { format: datei.format, version: datei.version }
  const letzter = new Map<number, number>()
  datei.hinweise.forEach((e, i) => {
    const id = (e as { releaseId?: unknown } | null)?.releaseId
    if (typeof id === 'number') letzter.set(id, i)
  })
  const eintraege = datei.hinweise.filter((e, i) => {
    const id = (e as { releaseId?: unknown } | null)?.releaseId
    return typeof id !== 'number' || letzter.get(id) === i
  })
  const doppelt = datei.hinweise.length - eintraege.length

  const portionen: Record<string, unknown>[] = []
  for (let i = 0; i < eintraege.length; i += JE_PORTION) portionen.push({ ...kopf, hinweise: eintraege.slice(i, i + JE_PORTION) })
  if (portionen.length === 0) portionen.push({ ...kopf, hinweise: [] })
  return { portionen, doppelt }
}
