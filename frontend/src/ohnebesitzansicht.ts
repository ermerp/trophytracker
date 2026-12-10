/**
 * Die Ansicht „Gespielt ohne Besitz" (Nachtrag f1u, Abschnitt 13.1) – was dort
 * entschieden wird, ohne React und deshalb testbar
 * (`test/ohnebesitzansicht.spec.ts`): der Reiter einer Zeile (seit Nachtrag
 * f1y drei: „Offen", „Auf der Liste", „Vermerkt"), Ordnung, Zahlen und die
 * Zeilen mit Platzhalter an ihrer Stelle.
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
  /** null: nicht vermerkt – der Reiter „Offen" oder „Auf der Liste". */
  vermerktAm: string | null
}

/**
 * „Nichts zu entscheiden" (Entscheidung des Nutzers vom 10.12.2026): Ein
 * offener Wunsch oder Kauf am Release sagt schon, was der Nutzer will – die
 * Zeile steht im Reiter „Auf der Liste" und zählt nicht als offen. Backlog und
 * To-Do sind keine Aussage über Besitz und machen nichts dazu. Dieselbe Regel
 * steht im Worker als `ABSICHT_OFFEN` (`src/db/ohne-besitz.ts`) – für die Zahl
 * der Werkzeuge.
 */
export const nichtsZuEntscheiden = (e: Pick<OhneBesitzEintrag, 'listen'>): boolean =>
  e.listen.includes('wunsch') || e.listen.includes('kauf')

/** Die Liste, an der „nichts zu entscheiden" hängt – für den Hinweis in der Zeile. */
export const absichtText = (e: Pick<OhneBesitzEintrag, 'listen'>): string | null =>
  e.listen.includes('kauf') ? 'auf der Kaufliste' : e.listen.includes('wunsch') ? 'auf der Wunschliste' : null

/** Die drei Reiter (Nachtrag f1y); in der URL `?reiter=liste` bzw. `?reiter=vermerkt`. */
export type Reiter = 'offen' | 'liste' | 'vermerkt'

/**
 * Der Reiter einer Zeile, wie der Worker sie nennt. Ein Vermerk geht vor:
 * vermerkt und auf der Wunschliste steht unter „Vermerkt". Danach entscheidet
 * ein offener Wunsch oder Kauf („Auf der Liste"); alles andere ist offen.
 */
export const reiterVon = (e: Pick<OhneBesitzEintrag, 'listen' | 'vermerktAm'>): Reiter =>
  e.vermerktAm !== null ? 'vermerkt' : nichtsZuEntscheiden(e) ? 'liste' : 'offen'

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
 * Was an der Stelle einer Zeile steht, nachdem sie vermerkt (aus „Offen" oder
 * „Auf der Liste"), ihr Vermerk entfernt („Vermerkt") oder sie auf die
 * Wunschliste gesetzt wurde („Offen", Nachtrag f1y) – mit Rückgängig, bis die
 * Ansicht verlassen wird. Der Worker nennt die Zeile danach in einem anderen
 * Reiter; der Platzhalter steht in dem Reiter, in den `eintrag` (der Stand
 * **vor** der Aktion) gehört, und die Stelle ergibt sich aus der Ordnung, die
 * für alle Reiter gilt. `vermerktAm` ist beim Entfernen der Zeitpunkt von
 * vorher, `planId` der neue Wunsch – „Rückgängig" schickt den einen zurück und
 * löscht den anderen.
 */
export type Platz =
  | { art: 'vermerkt'; eintrag: OhneBesitzEintrag }
  | { art: 'entfernt'; eintrag: OhneBesitzEintrag; vermerktAm: string | null }
  | { art: 'wunsch'; eintrag: OhneBesitzEintrag; planId: number }

/** Eine Zeile eines Reiters: ein Eintrag des Workers oder ein Platzhalter. */
export type Zeile = { eintrag: OhneBesitzEintrag; platz: Platz | null }

/**
 * Die Zeilen eines Reiters, geordnet, mit den Platzhaltern dieses Reiters an
 * ihrer Stelle. Nennt der Worker eine Zeile noch im alten Reiter (ein
 * Neuladen kam dem Schreiben zuvor), gilt der Platzhalter – für jede Art. In
 * den anderen Reitern steht sie, wie der Worker sie nennt.
 */
export function zeilenFuer(reiter: Reiter, eintraege: readonly OhneBesitzEintrag[], platz: ReadonlyMap<number, Platz>): Zeile[] {
  const eigene = [...platz.values()].filter((p) => reiterVon(p.eintrag) === reiter)
  const belegt = new Set(eigene.map((p) => p.eintrag.releaseId))
  const zeilen: Zeile[] = eintraege
    .filter((e) => reiterVon(e) === reiter)
    .filter((e) => !belegt.has(e.releaseId))
    .map((e) => ({ eintrag: e, platz: null }))
  for (const p of eigene) zeilen.push({ eintrag: p.eintrag, platz: p })
  return zeilen.sort((a, b) => vergleiche(a.eintrag, b.eintrag))
}

/** Die zwei Gruppen von „Offen" und „Auf der Liste": PS5 oben, PS4 darunter. */
export function gruppen(zeilen: readonly Zeile[]): Array<{ plattform: 'PS5' | 'PS4'; zeilen: Zeile[] }> {
  return (['PS5', 'PS4'] as const)
    .map((plattform) => ({ plattform, zeilen: zeilen.filter((z) => z.eintrag.plattform === plattform) }))
    .filter((g) => g.zeilen.length > 0)
}

/**
 * Die Zahl eines Reiters – am Reiter, im Listenkopf und je Gruppe: seine
 * Zeilen ohne Platzhalter. Für „Offen" ist das „zu entscheiden", dieselbe Zahl
 * wie in den Werkzeugen (`OHNE_BESITZ_ZAHL_SQL` im Worker).
 */
export const reiterZahl = (zeilen: readonly Zeile[]): number => zeilen.filter((z) => z.platz === null).length

/**
 * Der Satz, wenn „Offen" leer ist: Er nennt, was in den anderen Reitern
 * steht, und lässt leere Teile weg (Nachtrag f1y). Ist auch dort nichts, der
 * Satz von vorher.
 */
export function leerOffen(liste: number, vermerkt: number): string {
  const teile = [liste > 0 ? `${liste} auf der Liste` : null, vermerkt > 0 ? `${vermerkt} vermerkt` : null].filter((t) => t !== null)
  return teile.length === 0
    ? 'Nichts offen. Alles, was du auf PS4 oder PS5 gespielt hast, steht mit Besitz in der Sammlung.'
    : `Nichts offen – ${teile.join(', ')}.`
}
