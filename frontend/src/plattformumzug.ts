/**
 * Plattform umstellen per Umzug (Nachtrag f1z, Abschnitt 7.2): Auswahl,
 * Hinweis und Bestätigung – eigene Datei ohne React, damit der Test sie
 * erreicht (`test/plattformumzug.spec.ts`).
 *
 * Eine geteilte Trophäenliste („PS3,PSVITA,PS4") hängt an einem Release,
 * vorbelegt die neueste Plattform. Umstellen zieht die Bewertung auf das
 * Release einer anderen Plattform, die Sony für die Liste nennt; das alte
 * Release bleibt mit Wunsch, Kauf, Preisen und Sonys Spielzeit stehen.
 *
 * **Der Hinweis zeigt nur, was Sony meldet.** Fehlende Spielzeit ist kein
 * Beleg, dass nicht auf der Plattform gespielt wurde – Sonys Liste der
 * gespielten Titel führt manche auf PS4 gespielten Spiele gar nicht (Befund
 * vom 10.12.2026). Meldet Sony nichts, steht nichts da; für PS3 und Vita
 * erhebt Sony keine Spielzeit, dort steht ebenfalls nichts (CLAUDE.md,
 * dreiwertige Felder).
 */

export type UmzugRelease = {
  id: number
  plattform: string
  edition: string | null
  region: string | null
  trophaeen: { plattformen: string[] } | null
  bewertung: { status: string } | null
  exemplare: readonly unknown[]
  digital: ReadonlyArray<{ quelle: string; herkunft: string }>
  spielzeit: { sekunden: number | null } | null
  ohneBesitzAm: string | null
}

export type UmzugPlan = { art: string; releaseId: number | null }

export type UmzugZiel = {
  plattform: string
  /** „Sony meldet 7,4 h auf PS5" – nur, wenn Sony für das Release dieser Plattform Spielzeit meldet. */
  hinweis: string | null
  /** Warum der Umzug hierhin nicht geht; null: Er geht. */
  sperre: string | null
  /** Das vorhandene Release der Plattform (gleiche Edition und Region); null: wird angelegt. */
  zielId: number | null
}

/** Die vier Plattformen, die neueste zuerst – wie überall in der Oberfläche. */
const REIHENFOLGE = ['PS5', 'PS4', 'PS3', 'PSVITA']

export const plattformName = (p: string): string => (p === 'PSVITA' ? 'Vita' : p)

const STATUS: Record<string, string> = {
  nicht_gespielt: 'nicht gespielt',
  am_spielen: 'am Spielen',
  pausiert: 'pausiert',
  durchgespielt: 'durchgespielt',
  komplettiert: 'komplettiert',
  abgebrochen: 'abgebrochen',
  unentschieden: 'unentschieden',
}

const QUELLE: Record<string, string> = { kauf: 'Kauf', plus: 'PS Plus', trial: 'Testversion', sonstiges: 'Sonstiges' }

/** Wie `spielzeitText`, ohne den Fall „unbekannt" – der kommt hier nicht vor. */
function dauer(sekunden: number): string {
  if (sekunden < 60) return 'unter 1 min'
  if (sekunden < 3600) return `${Math.round(sekunden / 60)} min`
  const stunden = sekunden / 3600
  if (stunden < 10) return `${stunden.toFixed(1).replace('.', ',')} h`
  return `${Math.round(stunden)} h`
}

/** „Sony meldet 7,4 h auf PS4" – oder null, wenn Sony nichts meldet oder für die Plattform nichts erhebt. */
export function spielzeitHinweis(r: Pick<UmzugRelease, 'plattform' | 'spielzeit'> | null | undefined): string | null {
  if (!r || (r.plattform !== 'PS4' && r.plattform !== 'PS5')) return null
  const s = r.spielzeit?.sekunden ?? null
  return s === null ? null : `Sony meldet ${dauer(s)} auf ${plattformName(r.plattform)}`
}

/** Das Release derselben Edition und Region auf der Plattform – das Ziel des Worker. */
function releaseAuf(r: UmzugRelease, plattform: string, alle: readonly UmzugRelease[]): UmzugRelease | null {
  return alle.find((x) => x.id !== r.id && x.plattform === plattform && x.edition === r.edition && x.region === r.region) ?? null
}

/**
 * Die Zielplattformen eines Release: die übrigen, die Sony für die Liste
 * nennt, nur die vier erlaubten. Leer: kein Eintrag im Menü (keine Liste,
 * oder sie gilt nur für eine Plattform). Die Sperren sind dieselben, die der
 * Worker mit 409 beantwortet – hier stehen sie, bevor jemand fragt.
 */
export function umzugZiele(r: UmzugRelease, alle: readonly UmzugRelease[], plaene: readonly UmzugPlan[]): UmzugZiel[] {
  const genannt = r.trophaeen?.plattformen ?? []
  return REIHENFOLGE.filter((p) => p !== r.plattform && genannt.includes(p)).map((p) => {
    const ziel = releaseAuf(r, p, alle)
    const offen = ziel !== null && plaene.some((e) => e.releaseId === ziel.id && (e.art === 'todo' || e.art === 'backlog'))
    const quellen = new Set(ziel?.digital.map((d) => d.quelle) ?? [])
    const doppelt = r.digital.find((d) => d.herkunft === 'nutzer' && quellen.has(d.quelle))
    const name = plattformName(p)
    const sperre =
      ziel === null
        ? null
        : ziel.trophaeen
          ? `Das ${name}-Release trägt eine eigene Trophäenliste.`
          : ziel.bewertung
            ? `Das ${name}-Release hat schon einen Status.`
            : offen
              ? `Das ${name}-Release steht schon auf To-Do oder im Backlog.`
              : ziel.ohneBesitzAm
                ? `Das ${name}-Release ist als gespielt ohne Besitz vermerkt.`
                : doppelt
                  ? `Das ${name}-Release hat schon „${QUELLE[doppelt.quelle] ?? doppelt.quelle}".`
                  : null
    return { plattform: p, hinweis: spielzeitHinweis(ziel), sperre, zielId: ziel?.id ?? null }
  })
}

/** Warum das ganze Release nicht umziehen kann; null: Es kann. */
export function umzugSperre(r: UmzugRelease): string | null {
  return r.exemplare.length > 0 ? `Mit Disc nicht umstellbar – die Disc gilt für ${plattformName(r.plattform)}.` : null
}

/**
 * Die Frage vor dem Umzug: was mitzieht, was bleibt – und, wenn Sony für die
 * alte Plattform Spielzeit meldet, dass das alte Release als gespielt in der
 * Sammlung bleibt (es trägt dann noch Sonys Spielzeit, Abschnitt 3).
 */
export function umzugFrage(
  titel: string,
  r: UmzugRelease,
  ziel: UmzugZiel,
  plaene: readonly UmzugPlan[],
): string {
  const von = plattformName(r.plattform)
  const nach = plattformName(ziel.plattform)
  const eigene = plaene.filter((e) => e.releaseId === r.id)
  const zieht: string[] = ['Trophäenliste']
  if (r.bewertung) zieht.push(`Status „${STATUS[r.bewertung.status] ?? r.bewertung.status}"`)
  if (eigene.some((e) => e.art === 'todo')) zieht.push('To-Do-Eintrag')
  if (eigene.some((e) => e.art === 'backlog')) zieht.push('Backlog-Eintrag')
  if (r.ohneBesitzAm) zieht.push('Vermerk „gespielt ohne Besitz"')
  // Nur von Hand Erfasstes zieht; was PSN erkannt hat, meldet Sony für die alte Plattform (Entscheidung vom 10.12.2026).
  for (const d of r.digital) if (d.herkunft === 'nutzer') zieht.push(`digitale Berechtigung (${QUELLE[d.quelle] ?? d.quelle})`)

  const bleibt: string[] = []
  if (eigene.some((e) => e.art === 'wunsch')) bleibt.push('offener Wunsch')
  if (eigene.some((e) => e.art === 'kauf')) bleibt.push('Kaufliste')
  for (const d of r.digital) if (d.herkunft !== 'nutzer') bleibt.push(`${QUELLE[d.quelle] ?? d.quelle} von PSN`)
  bleibt.push('Preise und Store-Daten')
  const gemeldet = spielzeitHinweis(r)
  if (gemeldet) bleibt.push('Sonys Spielzeit')

  const zeilen = [
    `„${titel}" von ${von} auf ${nach} umstellen?`,
    `Zieht mit: ${zieht.join(', ')}.`,
    `Bleibt bei ${von}: ${bleibt.join(', ')}.`,
    ziel.zielId === null ? `Ein ${nach}-Release wird angelegt.` : `Das vorhandene ${nach}-Release wird genutzt.`,
  ]
  if (gemeldet && (r.spielzeit?.sekunden ?? 0) > 0) {
    zeilen.push(`${gemeldet} – das ${von}-Release bleibt deshalb als gespielt in der Sammlung.`)
  }
  return zeilen.join('\n')
}
