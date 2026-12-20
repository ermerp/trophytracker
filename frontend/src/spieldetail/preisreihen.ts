import { euro } from '../geld'
import type { Release } from './typen'

/**
 * Die Preisreihen eines Release und ihr gemeinsames Diagramm (Stufe 20f, ein
 * Diagramm statt zwei seit f2l) – Rechnung ohne React.
 *
 * - **Eine Treppe, keine Linie von Punkt zu Punkt:** Geschrieben wird nur bei
 *   Änderung, dazwischen gilt der alte Preis; die letzte Stufe läuft bis heute.
 * - **Eine Achse für alle drei Reihen** (Entscheidung des Nutzers vom
 *   16.12.2026). Liegt der Store weit darüber, drückt er die anderen an den
 *   unteren Rand – dafür lässt sich jede Reihe ausblenden, und die Achse folgt
 *   dem, was zu sehen ist.
 */

export type Preisreihe = 'haendler' | 'markt' | 'store'
/** `fassung`: Name der höheren Store-Fassung, deren Preis der Punkt ist (20j-d) – sonst null. */
export type Preispunkt = { reihe: Preisreihe; stand: string; preisCents: number; quelle: string; fassung: string | null }
/** Eine Reihe vor dem Verdichten – was der Auslöser des Preisalarms über sie weiß. */
export type Reihenlage = {
  reihe: Preisreihe
  tiefCents: number
  ersterAm: string
  anzahl: number
  /** Der übliche Preis der letzten 30 Tage und der jüngste; fehlen in einer Antwort von vor 20g-b (Offline-Cache). */
  medianCents?: number | null
  juengsterCents?: number
}
/**
 * Die Antwort von `GET /api/releases/:id/preise`; `bis` ist die Uhr des
 * Servers. `punkte` sind verdichtet, nur für das Diagramm. `reihen` fehlt in
 * einer Antwort von vor f2l (Offline-Cache), `gemeldetCents` in einer von vor
 * 20g-b: je Kanal der tiefste in 30 Tagen gemeldete Preis, null ohne Meldung.
 */
export type Preisantwort = {
  bis: string
  punkte: Preispunkt[]
  reihen?: Reihenlage[]
  gemeldetCents?: Record<'gebraucht' | 'store', number | null>
}

export const PREISREIHEN: readonly Preisreihe[] = ['haendler', 'markt', 'store']
export const REIHENNAME: Record<Preisreihe, string> = { haendler: 'Händler', markt: 'Markt', store: 'Store' }

/** D1 schreibt `2026-09-26 08:14:12` in UTC, ohne es zu sagen. */
export const zeit = (wert: string): number => new Date(wert.includes('T') ? wert : `${wert.replace(' ', 'T')}Z`).getTime()

const QUELLENNAME: Record<string, string> = { ebay: 'eBay', psn: 'PlayStation Store', medimops: 'medimops', rebuy: 'rebuy' }
/** Die Quelle eines Punkts, wie sie gelesen wird – gespeichert ist sie klein geschrieben. */
export const quellenname = (quelle: string): string => QUELLENNAME[quelle] ?? quelle

/** Die Punkte einer Reihe, älteste zuerst. */
export const punkteDer = (punkte: readonly Preispunkt[], reihe: Preisreihe): Preispunkt[] =>
  punkte.filter((p) => p.reihe === reihe).sort((a, b) => zeit(a.stand) - zeit(b.stand))

/** Eine Reihe in der Legende: ihr letzter Punkt und ob dieser Preis noch gilt. */
export type Reihenstand = { reihe: Preisreihe; letzter: Preispunkt; aktuell: boolean }

/**
 * Was je Reihe gerade gilt. Ein Punkt entsteht nur bei einem Preis, nie bei
 * seinem Verschwinden – ob der letzte noch gilt, sagt das Release: Ohne
 * Gebrauchtpreis gibt es weder Händler noch Markt, und weil der Händler
 * Vorrang hat, heißt „eBay" als Anbieter: gerade kein Händlerangebot.
 */
export function reihenstaende(punkte: readonly Preispunkt[], r: Pick<Release, 'markt' | 'store'>): Reihenstand[] {
  const gebraucht = r.markt !== null && r.markt.preisCents !== null
  const gilt: Record<Preisreihe, boolean> = {
    haendler: gebraucht && r.markt?.anbieter !== 'eBay',
    markt: gebraucht,
    store: r.store !== null && r.store.preisCents !== null,
  }
  return PREISREIHEN.flatMap((reihe) => {
    const eigene = punkteDer(punkte, reihe)
    const letzter = eigene[eigene.length - 1]
    return letzter === undefined ? [] : [{ reihe, letzter, aktuell: gilt[reihe] }]
  })
}

/**
 * Der aktuelle Preis für die zugeklappte Kopfzeile. Der Gebrauchtpreis fehlt,
 * wenn die Disc im Regal liegt; was keine Quelle kennt, heißt „unbekannt". Für
 * PS3 und Vita erhebt der Store nichts, und „nicht im Store" ist eine Aussage
 * des Nutzers – beides ist kein unbekannter Preis.
 */
export function kopfpreise(
  r: Pick<Release, 'plattform' | 'markt' | 'store' | 'exemplare' | 'nichtImStoreAm'>,
): Array<{ name: string; preis: string }> {
  const gebraucht = r.exemplare.length > 0 ? undefined : (r.markt?.preisCents ?? null)
  const ohneStore = r.plattform === 'PS3' || r.plattform === 'PSVITA' || r.nichtImStoreAm !== null
  const store = r.store?.preisCents ?? (ohneStore ? undefined : null)
  const bekannt = [
    { name: 'gebraucht', cents: gebraucht },
    { name: 'Store', cents: store },
  ].filter((p): p is { name: string; cents: number | null } => p.cents !== undefined)
  const mitPreis = bekannt.filter((p) => p.cents !== null)
  if (mitPreis.length > 0) return mitPreis.map((p) => ({ name: p.name, preis: euro(p.cents) }))
  return bekannt.length > 0 ? [{ name: '', preis: euro(null) }] : []
}

// --- Geometrie ------------------------------------------------------------

export const RAND = { oben: 10, links: 46, rechts: 10, unten: 24 }

export type Masse = {
  breite: number
  hoehe: number
  x: (t: number) => number
  y: (cents: number) => number
  /** Die Preise der waagerechten Netzlinien, in Cent. */
  netz: number[]
}

/**
 * Die Maße für die sichtbaren Punkte. Die Zeitachse gehört dem ganzen Verlauf
 * (`x0` bis `x1`), damit sie beim Ausblenden einer Reihe stehen bleibt.
 */
export function masse(sichtbar: readonly Preispunkt[], breite: number, x0: number, x1: number): Masse {
  const hoehe = breite < 480 ? 170 : 220
  const preise = sichtbar.map((p) => p.preisCents)
  let lo = Math.min(...preise)
  let hi = Math.max(...preise)
  // Ein einziger Preis bekommt eine Achse um seinen Wert herum.
  if (hi === lo) {
    lo -= 100
    hi += 100
  }
  const luft = (hi - lo) * 0.1
  lo = Math.max(0, lo - luft)
  hi += luft
  const flaeche = hoehe - RAND.oben - RAND.unten
  return {
    breite,
    hoehe,
    x: (t) => RAND.links + ((t - x0) / Math.max(1, x1 - x0)) * (breite - RAND.links - RAND.rechts),
    y: (c) => RAND.oben + (1 - (c - lo) / (hi - lo)) * flaeche,
    netz: netzpreise(lo, hi),
  }
}

/** Höchstens fünf runde Preise zwischen `lo` und `hi` – die Beschriftung stimmt dann genau, statt gerundet zu sein. */
function netzpreise(lo: number, hi: number): number[] {
  const schritte = [1, 5, 10, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10_000]
  const schritt = schritte.find((s) => Math.floor(hi / s) - Math.ceil(lo / s) < 5) ?? 20_000
  const linien: number[] = []
  for (let c = Math.ceil(lo / schritt) * schritt; c <= hi; c += schritt) linien.push(c)
  return linien
}

/** „12 €" oder „12,50 €" – ganze Euro ohne Nachkommastellen. */
export const achsentext = (cents: number): string => (cents % 100 === 0 ? `${cents / 100} €` : euro(cents))

/** Waagerecht bis zum neuen Datum, dann senkrecht auf den neuen Preis – und zuletzt bis heute. */
export function treppe(punkte: readonly Preispunkt[], m: Masse, x1: number): string {
  let d = `M ${m.x(zeit(punkte[0].stand)).toFixed(1)} ${m.y(punkte[0].preisCents).toFixed(1)}`
  for (const p of punkte.slice(1)) d += ` H ${m.x(zeit(p.stand)).toFixed(1)} V ${m.y(p.preisCents).toFixed(1)}`
  return `${d} H ${m.x(x1).toFixed(1)}`
}

/**
 * Die Stufe EINES Punkts: der Anstieg auf seinen Preis und die Waagerechte,
 * solange er gilt. Sie ist sein Tastaturziel – der Zeitraum, nicht der 3,5 px
 * breite Punkt.
 */
export function stufe(punkte: readonly Preispunkt[], i: number, m: Masse, x1: number): string {
  const p = punkte[i]
  const bis = i + 1 < punkte.length ? zeit(punkte[i + 1].stand) : x1
  const vorher = i > 0 ? punkte[i - 1].preisCents : p.preisCents
  return `M ${m.x(zeit(p.stand)).toFixed(1)} ${m.y(vorher).toFixed(1)} V ${m.y(p.preisCents).toFixed(1)} H ${m.x(bis).toFixed(1)}`
}

/**
 * Welcher Punkt zu einem Tippen gehört: in jeder Reihe die Stufe, die den
 * Zeitpunkt enthält, und davon die nächste. Ein Trefferfeld je Stufe reicht
 * nicht: Händler und Markt liegen oft dicht beieinander oder genau
 * übereinander, und das obere verdeckte das andere.
 */
export function naechsterPunkt(sichtbar: readonly Preispunkt[], m: Masse, zx: number, zy: number): Preispunkt | null {
  let bester: Preispunkt | null = null
  let abstand = Infinity
  for (const reihe of PREISREIHEN) {
    const eigene = punkteDer(sichtbar, reihe)
    if (eigene.length === 0) continue
    // Links vom ersten Punkt gilt der erste.
    let treffer = eigene[0]
    for (const p of eigene) if (m.x(zeit(p.stand)) <= zx) treffer = p
    const d = Math.abs(m.y(treffer.preisCents) - zy)
    if (d < abstand) {
      abstand = d
      bester = treffer
    }
  }
  return bester
}
