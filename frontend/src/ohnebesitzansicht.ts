/**
 * Die Ansicht „Gespielt ohne Besitz" (Nachtrag f1u, Abschnitt 13.1) – was dort
 * entschieden wird, ohne React und deshalb testbar
 * (`test/ohnebesitzansicht.spec.ts`): Ordnung, „nichts zu entscheiden", Zahlen
 * und die Zeilen mit Platzhalter an ihrer Stelle.
 *
 * Das Bild steht in `OhneBesitz.tsx`. Bewusst ohne `api.ts` (wie
 * `kaeufeansicht.ts`): Der Test lädt diese Datei, und `api.ts` zöge den
 * Browser-Teil in die Typprüfung der Tests.
 */

/** Der Ort der Ansicht – die Werkzeugliste verweist dorthin. */
export const OHNE_BESITZ_PFAD = '/gespielt-ohne-besitz'

/** Was `GET /api/ohne-besitz` je Release liefert. */
export type OhneBesitzEintrag = {
  releaseId: number
  spielId: number
  titel: string
  bild: string | null
  plattform: 'PS4' | 'PS5'
  discFassung: 'ja' | 'nein' | 'unbekannt'
  /** null: keine Trophäenliste – nur Spielzeit. */
  prozent: number | null
  /** Der eigene Zustand (`play_status`); null: keiner gesetzt. */
  status: string | null
  /** null: unbekannt. */
  spielzeitSekunden: number | null
  /** Der spätere Zeitpunkt aus Trophäenliste und Spielzeit; null: unbekannt. */
  zuletzt: string | null
  /** Offene Listeneinträge am Release. */
  listen: Array<'wunsch' | 'todo' | 'backlog' | 'kauf'>
  /** null: nicht vermerkt – der Reiter „Offen". */
  vermerktAm: string | null
}

/**
 * „Nichts zu entscheiden" (Entscheidung des Nutzers vom 10.12.2026): Ein
 * offener Wunsch oder Kauf am Release sagt schon, was der Nutzer will. Die
 * Zeile bleibt in „Offen", zählt aber nicht. Backlog und To-Do sind keine
 * Aussage über Besitz und machen nichts dazu. Dieselbe Regel steht im Worker
 * als `ABSICHT_OFFEN` (`src/db/ohne-besitz.ts`) – für die Zahl der Werkzeuge.
 */
export const nichtsZuEntscheiden = (e: Pick<OhneBesitzEintrag, 'listen'>): boolean =>
  e.listen.includes('wunsch') || e.listen.includes('kauf')

/** Die Liste, an der „nichts zu entscheiden" hängt – für den Hinweis in der Zeile. */
export const absichtText = (e: Pick<OhneBesitzEintrag, 'listen'>): string | null =>
  e.listen.includes('kauf') ? 'auf der Kaufliste' : e.listen.includes('wunsch') ? 'auf der Wunschliste' : null

/** Zeitpunkt (ISO mit Z, oder D1 ohne Zone) als Millisekunden; NaN, wenn er nicht taugt. */
const ms = (wert: string): number => Date.parse(wert.replace(' ', 'T') + (/Z|[+-]\d\d:\d\d$/.test(wert) ? '' : 'Z'))

/**
 * Die Ordnung (Entscheidung des Nutzers vom 10.12.2026): PS5 vor PS4, in der
 * Gruppe zuletzt gespielt zuerst. „Unbekannt" steht am Ende – die Richtung
 * steckt IM Vergleicher, ein umgedrehter stellte es sonst nach vorn
 * (Abschnitt 5.2). Bei Gleichstand nach Titel, dann nach Release.
 */
export function vergleiche(a: OhneBesitzEintrag, b: OhneBesitzEintrag): number {
  if (a.plattform !== b.plattform) return a.plattform === 'PS5' ? -1 : 1
  const za = a.zuletzt === null ? Number.NaN : ms(a.zuletzt)
  const zb = b.zuletzt === null ? Number.NaN : ms(b.zuletzt)
  const ua = Number.isNaN(za)
  const ub = Number.isNaN(zb)
  if (ua !== ub) return ua ? 1 : -1
  if (!ua && za !== zb) return zb - za
  return a.titel.localeCompare(b.titel, 'de') || a.releaseId - b.releaseId
}

export const ordne = (eintraege: readonly OhneBesitzEintrag[]): OhneBesitzEintrag[] => [...eintraege].sort(vergleiche)

/**
 * „11/2024" – Monat und Jahr in der Ortszeit des Geräts; „unbekannt" ohne
 * Zeitpunkt. Mehr braucht die Zeile nicht: Es geht um „lange her" oder „eben".
 */
export function monatJahr(wert: string | null): string {
  if (wert === null) return 'unbekannt'
  const t = ms(wert)
  if (Number.isNaN(t)) return 'unbekannt'
  const d = new Date(t)
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

// --- Platzhalter: die Zeile bleibt an ihrer Stelle ------------------------------

/**
 * Was an der Stelle einer Zeile steht, nachdem sie vermerkt (Reiter „Offen")
 * oder ihr Vermerk entfernt wurde (Reiter „Vermerkt") – mit Rückgängig, bis
 * die Ansicht verlassen wird. Der Worker nennt die Zeile danach im anderen
 * Reiter; die Stelle ergibt sich aus der Ordnung, die für beide Reiter gilt.
 * `vermerktAm` ist beim Entfernen der Zeitpunkt von vorher – „Rückgängig"
 * schickt ihn zurück.
 */
export type Platz = { art: 'vermerkt' | 'entfernt'; eintrag: OhneBesitzEintrag; vermerktAm: string | null }

/** Eine Zeile eines Reiters: ein Eintrag des Workers oder ein Platzhalter. */
export type Zeile = { eintrag: OhneBesitzEintrag; platz: Platz | null }

/**
 * Die Zeilen eines Reiters, geordnet, mit den Platzhaltern dieses Reiters an
 * ihrer Stelle. Nennt der Worker eine Zeile noch im alten Reiter (ein
 * Neuladen kam dem Schreiben zuvor), gilt der Platzhalter. Im anderen Reiter
 * steht sie, wie der Worker sie nennt.
 */
export function zeilenFuer(
  reiter: 'offen' | 'vermerkt',
  eintraege: readonly OhneBesitzEintrag[],
  platz: ReadonlyMap<number, Platz>,
): Zeile[] {
  const art = reiter === 'offen' ? 'vermerkt' : 'entfernt'
  const eigene = [...platz.values()].filter((p) => p.art === art)
  const belegt = new Set(eigene.map((p) => p.eintrag.releaseId))
  const zeilen: Zeile[] = eintraege
    .filter((e) => (reiter === 'offen' ? e.vermerktAm === null : e.vermerktAm !== null))
    .filter((e) => !belegt.has(e.releaseId))
    .map((e) => ({ eintrag: e, platz: null }))
  for (const p of eigene) zeilen.push({ eintrag: p.eintrag, platz: p })
  return zeilen.sort((a, b) => vergleiche(a.eintrag, b.eintrag))
}

/** Die zwei Gruppen von „Offen": PS5 oben, PS4 darunter. */
export function gruppen(zeilen: readonly Zeile[]): Array<{ plattform: 'PS5' | 'PS4'; zeilen: Zeile[] }> {
  return (['PS5', 'PS4'] as const)
    .map((plattform) => ({ plattform, zeilen: zeilen.filter((z) => z.eintrag.plattform === plattform) }))
    .filter((g) => g.zeilen.length > 0)
}

/**
 * Was „zu entscheiden" zählt – in den Werkzeugen, am Reiter und je Gruppe:
 * Zeilen ohne Platzhalter und ohne offenen Wunsch oder Kauf.
 */
export const zuEntscheiden = (zeilen: readonly Zeile[]): number =>
  zeilen.filter((z) => z.platz === null && !nichtsZuEntscheiden(z.eintrag)).length

/** Zeilen ohne Platzhalter, die nichts zu entscheiden haben – für den Kopf der Liste. */
export const nichtsZuEntscheidenZahl = (zeilen: readonly Zeile[]): number =>
  zeilen.filter((z) => z.platz === null && nichtsZuEntscheiden(z.eintrag)).length

/** Was „Vermerkt n" zählt: die vermerkten Zeilen ohne Platzhalter. */
export const vermerkteZahl = (zeilen: readonly Zeile[]): number => zeilen.filter((z) => z.platz === null).length
