/**
 * Kleiner Helfer für JSON-Aufrufe der eigenen API.
 *
 * Die API antwortet bei Fehlern mit `{ fehler }`. Der Helfer macht daraus
 * einen `ApiFehler` mit Status und Antwortkörper – der 409 beim Anlegen eines
 * Spiels trägt zum Beispiel Kandidaten, die die Oberfläche zeigen will.
 * Bleibt die Antwort ganz aus, wirft `holen` einen `NetzFehler` (netz.ts).
 */

import { holen } from './netz'

export class ApiFehler extends Error {
  readonly status: number
  readonly antwort: Record<string, unknown>

  constructor(status: number, antwort: Record<string, unknown>) {
    super(typeof antwort.fehler === 'string' ? antwort.fehler : `HTTP ${status}`)
    this.status = status
    this.antwort = antwort
  }
}

/** Der Satz zu einem Fehler: was Netz oder Worker sagen, sonst `ersatz` – nie „HTTP 500". */
export function fehlersatz(f: unknown, ersatz: string): string {
  if (f instanceof ApiFehler) return typeof f.antwort.fehler === 'string' ? f.antwort.fehler : ersatz
  return f instanceof Error ? f.message : ersatz
}

export async function anfrage<T>(
  pfad: string,
  init?: { methode?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; koerper?: unknown },
): Promise<T> {
  const antwort = await holen(pfad, {
    method: init?.methode ?? 'GET',
    headers: init?.koerper === undefined ? undefined : { 'content-type': 'application/json' },
    body: init?.koerper === undefined ? undefined : JSON.stringify(init.koerper),
  })
  // Keine JSON-Antwort heisst seit der PWA (Stufe 18): Die Access-Sitzung ist
  // abgelaufen, und statt der API kam die Anmeldeseite. Ein stilles `{}`
  // liesse die Ansicht leer aussehen; ein Neuladen geht durch die Anmeldung.
  if (antwort.ok && !(antwort.headers.get('content-type') ?? '').includes('json')) {
    throw new ApiFehler(antwort.status, { fehler: 'Anmeldung abgelaufen – bitte die Seite neu laden.' })
  }
  const daten = (await antwort.json().catch(() => ({}))) as Record<string, unknown>
  if (!antwort.ok) throw new ApiFehler(antwort.status, daten)
  return daten as T
}

/**
 * Die neueste zuerst – so stehen Plattformen überall in der Oberfläche,
 * in Filtern, Chips und Auswahlen (Entscheidung des Nutzers vom 07.11.2026,
 * Stufe 24). Dieselbe Reihenfolge wie `ANZEIGE_PLATTFORMEN` im Worker.
 */
export const PLATTFORMEN = ['PS5', 'PS4', 'PS3', 'PSVITA'] as const
export type Plattform = (typeof PLATTFORMEN)[number]

/** Die neueste der genannten Plattformen – der Vorschlag für einen Wunsch (Abschnitt 5); '' wenn keine. */
export function neuestePlattform(liste: readonly string[]): Plattform | '' {
  const rang: Record<string, number> = { PS5: 4, PS4: 3, PS3: 2, PSVITA: 1 }
  const erlaubt = liste.filter((p): p is Plattform => (PLATTFORMEN as readonly string[]).includes(p))
  return erlaubt.length === 0 ? '' : erlaubt.reduce((a, b) => (rang[b] > rang[a] ? b : a))
}

export const ZUSTAENDE = ['neu', 'sehr gut', 'gut', 'akzeptabel'] as const
export type Zustand = (typeof ZUSTAENDE)[number]

export const QUELLEN = ['kauf', 'plus', 'trial', 'sonstiges'] as const
export type Quelle = (typeof QUELLEN)[number]

export const QUELLENTEXT: Record<Quelle, string> = {
  kauf: 'Kauf',
  plus: 'PS Plus',
  trial: 'Testversion',
  sonstiges: 'Sonstiges',
}


export type Platin = 'erspielt' | 'offen' | 'nicht_verfuegbar'

// Dreiwertig, nicht Boolean: 93 von 431 Titeln haben gar keine Platin-Trophäe.
export const PLATINTEXT: Record<Platin, string> = {
  erspielt: 'Platin',
  offen: 'Platin offen',
  nicht_verfuegbar: 'kein Platin vorgesehen',
}

export const DISC_FASSUNGEN = ['ja', 'nein', 'unbekannt'] as const
export type DiscFassung = (typeof DISC_FASSUNGEN)[number]

/** Herkunft der Disc-Fassung (Abschnitt 3): IGDB-Haendlereintrag, von Hand, Angebot bei eBay. */
export const DISCQUELLE: Record<string, string> = { igdb: 'aus IGDB', manuell: 'von Hand', ebay: 'von eBay' }

// 'unbekannt' bleibt "unbekannt" – nie "–" und nie "nicht verfügbar" (Abschnitt 13).
export const DISCTEXT: Record<DiscFassung, string> = {
  ja: 'Disc-Fassung: ja',
  nein: 'Disc-Fassung: nein',
  unbekannt: 'Disc-Fassung: unbekannt',
}

/**
 * Ein Datum, egal in welcher Schreibweise es ankommt.
 *
 * Drei Formen treffen hier aufeinander: PSN liefert ISO mit `T` und `Z`,
 * SQLites `datetime()` schreibt „2026-09-22 12:59:31" mit Leerzeichen, und
 * manche Spalte hält nur den Tag. Die mittlere fehlte und ergab „Invalid
 * Date" – gesehen am 01.10.2026 im Block „Letztes Platin".
 */
export const datum = (wert: string | null) => {
  if (!wert) return 'unbekannt'
  const mitT = wert.includes('T') ? wert : wert.includes(' ') ? wert.replace(' ', 'T') : `${wert}T00:00:00`
  const d = new Date(mitT)
  return Number.isNaN(d.getTime()) ? 'unbekannt' : d.toLocaleDateString('de-DE')
}

import { euro } from './geld'
import { erledigteListe } from './preisliste'
export { euro }

/**
 * Der Gebrauchtpreis als Satz (Stufe 20).
 *
 * „ab" und der Anbietername sind keine Zierde: Die Zahl ist eine
 * **Forderung** bei genau diesem Anbieter, kein Marktwert. eBays verkaufte
 * Preise sind für neue Anwendungen nicht zu bekommen, und die Risikozeile in
 * Abschnitt 17 verlangt genau diese Beschriftung – „Angebot bei Händler X",
 * nicht „Wert". Fehlt die Zahl, heißt es „unbekannt", nie „0" oder „–".
 */
export const gebrauchtpreisText = (cents: number | null, anbieter: string | null) =>
  cents === null ? 'unbekannt' : `ab ${euro(cents)}${anbieter ? ` bei ${anbieter}` : ''}`

/** Eine Zeile der Sperrliste (Stufe 20h): was verworfen wurde, und für wie viel. */
export type VerworfenesAngebot = {
  itemId: string
  titel: string
  preisCents: number
  verworfenAm: string
}

/**
 * Was die eBay-Suche über eine unbekannte Disc-Fassung sagt (Stufe 20, 5.3).
 *
 * Gemessen am 02.10.2026: Von 235 durch IGDB belegten Discs hat eBay bei nur
 * 8 gar kein Angebot – 3 %. „Kein Angebot" ist deshalb ein belastbarer
 * Hinweis auf eine reine Download-Fassung. Ein Angebot, das den Titelabgleich
 * nicht übersteht, ist dagegen ein schwacher Befund und sagt das auch.
 *
 * Geschrieben wird `nein` trotzdem nur von dir (Abschnitt 3): „nur digital"
 * ist keine stabile Tatsache – Limited Run hat über 160 digitale Titel
 * nachträglich auf Disc gebracht.
 */
export function marktBefund(rohangebote: number | null, geprueftAm: string | null): string | null {
  if (rohangebote === null || geprueftAm === null) return null
  const wann = datum(geprueftAm)
  if (rohangebote === 0) return `eBay kennt kein Angebot für diese Plattform (${wann}) – spricht für „nur digital"`
  return `${rohangebote} ${rohangebote === 1 ? 'Angebot' : 'Angebote'} bei eBay, keines eindeutig diesem Spiel zuzuordnen (${wann})`
}

/**
 * Sonys Produktname, aber nur wenn er wirklich abweicht.
 *
 * Markenzeichen und Groß-/Kleinschreibung zählen nicht als Abweichung –
 * sonst stünde an fast jedem Preis ein „als …", und der Hinweis verlöre
 * genau die Bedeutung, für die er da ist: dass dort eine ANDERE Fassung
 * verkauft wird.
 */
export function produktNameAbweichend(name: string | null, titel: string): string | null {
  if (name === null) return null
  const sauber = (t: string) => t.replace(/[™®©]/g, '').trim().toLowerCase()
  return sauber(name) === sauber(titel) ? null : name
}

/**
 * Warum es keinen Store-Preis gibt (Stufe 21, Abschnitt 7.4).
 *
 * Jeder Befund sagt etwas anderes, und nur zwei davon sind eine Aussage über
 * das Spiel. Deshalb nicht „keine Daten" für alles – und nie „0".
 */
export const STORE_BEFUNDTEXT: Record<string, string> = {
  ohne_id: 'Digital: unbekannt – zu diesem Spiel ist kein brauchbarer Store-Eintrag bekannt',
  delistet: 'Digital: nicht mehr im Store',
  ohne_kauf: 'Digital: im Store, aber nicht einzeln käuflich',
  fremd: 'Digital: keine Fassung für diese Plattform im Store',
  plattform: 'Digital: unbekannt – der Web-Store führt diese Plattform nicht mehr',
  regional: 'Digital: im deutschen Store nicht erhältlich',
  unlesbar: 'Digital: unbekannt',
}

/**
 * Warum kein Preis dasteht – und, wo es zutrifft, die wichtigere Auskunft
 * daneben (Stufe 21e): Ein Titel ohne Kaufknopf kann trotzdem im
 * PS-Plus-Katalog liegen. Für die Kaufentscheidung zählt das mehr als
 * „kein Preis“.
 */
export function storeBefundText(befund: string | null, geprueftAm: string | null, imPlusKatalog = false): string {
  const text = STORE_BEFUNDTEXT[befund ?? ''] ?? 'Digital: unbekannt'
  const katalog = imPlusKatalog ? ' · im PS Plus-Katalog' : ''
  return geprueftAm === null ? `${text}${katalog}` : `${text}${katalog} (${datum(geprueftAm)})`
}

export const PLAY_STATUS = [
  'nicht_gespielt',
  'am_spielen',
  'pausiert',
  'durchgespielt',
  'komplettiert',
  'abgebrochen',
  'unentschieden',
] as const
export type PlayStatus = (typeof PLAY_STATUS)[number]

export const STATUSTEXT: Record<PlayStatus, string> = {
  nicht_gespielt: 'nicht gespielt',
  am_spielen: 'am Spielen',
  pausiert: 'pausiert',
  durchgespielt: 'durchgespielt',
  komplettiert: 'komplettiert',
  abgebrochen: 'abgebrochen',
  unentschieden: 'unentschieden',
}

export type Bewertung = {
  releaseId: number
  status: PlayStatus
  begonnenAm: string | null
  beendetAm: string | null
  bewertung: number | null
  notiz: string | null
  geaendertAm: string
}

export const REVIEW_AKTIONEN = [
  'durchgespielt',
  'abgebrochen',
  'auf_todo',
  'ins_backlog',
  'unveraendert',
  'ueberspringen',
] as const
export type ReviewAktion = (typeof REVIEW_AKTIONEN)[number]

export const AKTIONSTEXT: Record<ReviewAktion, string> = {
  durchgespielt: 'Durchgespielt',
  abgebrochen: 'Abgebrochen',
  auf_todo: 'Auf To-Do (spiele gerade)',
  ins_backlog: 'Ins Backlog (pausiert)',
  unveraendert: 'Unverändert lassen',
  ueberspringen: 'Überspringen',
}

export type ReviewFortschritt = { offen: number; erledigt: number; gesamt: number; unentschieden: number }

/** Ein IGDB-Treffer, wie /api/igdb/search und die Prüfansicht ihn liefern (Stufe 9). */
export type IgdbKandidat = {
  igdbId: number
  name: string
  slug: string | null
  cover: string | null
  erscheinungsdatum: string | null
  plattformen: string[]
  typ: string | null
  kritik: { wert: number; anzahl: number | null } | null
  /** Spielerwertung (IGDB-Nutzer, Stufe 20k). */
  spieler: { wert: number; anzahl: number | null } | null
  /** Nachtrag f1b: offene Wünsche mit ähnlichem Titel - nur bei `wunsch=1`. */
  aehnlich?: AehnlicherWunsch[]
  /** Nachtrag f1d: genau dieser Eintrag als offener Wunsch, je Plattform. */
  aufWunschliste?: Array<{ plattform: string | null }>
  /** Nachtrag f1d: was die Sammlung je Plattform hat. */
  inSammlung?: Array<{ plattform: string; art: string }>
}

export { standText } from './trefferstand'

export type AehnlicherWunsch = { titel: string; plattform: string | null }

/** „Marvel's Wolverine (PS5), Ghost of Yotei (PS5)" - für den Hinweis auf ähnliche Wünsche. */
export const aehnlichText = (liste: readonly AehnlicherWunsch[]) =>
  liste.map((w) => (w.plattform ? `${w.titel} (${w.plattform === 'PSVITA' ? 'Vita' : w.plattform})` : w.titel)).join(', ')

/** Eine Meldung des Preisalarms (Stufe 20g) - steht in `preisalarm.ts`, das ohne diese Datei auskommt. */
export type { Preisalarm } from './preisalarm'

export type IgdbStatus = {
  zugangsdaten: boolean
  gesamt: number
  verknuepft: number
  zurPruefung: number
  ungeprueft: number
  abgelehnt: number
  letzteAktualisierung: string | null
  /** Disc-Fassung aus IGDB (Stufe 14): belegte Releases und Spiele, die der Schritt noch anfragt. */
  discBelegt: number
  discOffen: number
}

export type ReleaseStatus = 'erschienen' | 'angekuendigt' | 'unbekannt'

export const RELEASE_STATUS_TEXT: Record<ReleaseStatus, string> = {
  erschienen: 'erschienen',
  angekuendigt: 'angekündigt',
  unbekannt: 'unbekannt',
}

export const igdbLink = (slug: string | null) => (slug ? `https://www.igdb.com/games/${slug}` : null)

/** Zeitstempel aus D1 (`datetime('now')`, UTC ohne Zone) oder ISO – als Datum und Uhrzeit. */
export const zeitpunkt = (wert: string | null) =>
  wert ? alsDatum(wert).toLocaleString('de-DE') : 'unbekannt'

/**
 * Derselbe Zeitstempel als kurzes Datum („26.09."), für Spalten, in denen
 * die Uhrzeit nur Platz kostet – etwa den Feed des Dashboards.
 *
 * `datum()` taugt dafür nicht: Es hängt an ein Datum ohne Uhrzeit ein
 * `T00:00:00` an und macht aus `2026-09-26 08:14:12` eine ungültige Angabe
 * (gesehen im Bild vom 27.09.2026).
 */
export const kurzesDatum = (wert: string | null) =>
  wert ? alsDatum(wert).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : 'unbekannt'

/** D1 schreibt `2026-09-26 08:14:12` ohne Zone – das ist UTC, nicht Ortszeit. */
export const alsDatum = (wert: string) =>
  new Date(wert.replace(' ', 'T') + (/Z|[+-]\d\d:\d\d$/.test(wert) ? '' : 'Z'))

/**
 * Datum mit Jahr („28.11.2026") – für Fristen, die Monate entfernt liegen.
 * `kurzesDatum` lässt das Jahr weg und taugt dafür nicht (Stufe 19e).
 */
export const datumMitJahr = (wert: string | null) =>
  wert ? alsDatum(wert).toLocaleDateString('de-DE') : 'unbekannt'

export const KRITIKQUELLE: Record<string, string> = { igdb: 'IGDB', opencritic: 'OpenCritic', manuell: 'von Hand' }

/** Absichten (Abschnitt 5, ab Stufe 10): eine Tabelle, vier Listen. */
export const PLAN_ARTEN = ['wunsch', 'todo', 'backlog', 'kauf'] as const
export type PlanArt = (typeof PLAN_ARTEN)[number]

export const PLAN_ARTTEXT: Record<PlanArt, string> = {
  wunsch: 'Wunschliste',
  todo: 'To-Do',
  backlog: 'Backlog',
  kauf: 'Kaufliste',
}

export type PlanStatus = 'offen' | 'erledigt' | 'verworfen'

export const PLAN_STATUSTEXT: Record<PlanStatus, string> = {
  offen: 'offen',
  erledigt: 'erledigt',
  verworfen: 'verworfen',
}

export type PlanEintrag = {
  id: number
  art: PlanArt
  status: PlanStatus
  titel: string
  /** null nur bei Freitext ohne Zuordnung. */
  spielId: number | null
  releaseId: number | null
  plattform: Plattform | null
  bild: string | null
  kritik: number | null
  /** Spielerwertung (Stufe 20k); auf der Karte „Wertung". */
  spieler: number | null
  erscheinungsdatum: string | null
  releaseStatus: ReleaseStatus | null
  favorit: boolean
  notiz: string | null
  herkunft: string | null
  /** Manuelle Reihenfolge, nur To-Do (Stufe 12); null sortiert ans Ende. */
  position: number | null
  angelegtAm: string
  erledigtAm: string | null
  /** Eigene Bewertung am Release (4.2); bei To-Do und Backlog gekoppelt (5.5). */
  eigenerStatus: PlayStatus | null
  /** Offener Kaufeintrag am selben Ziel (Stufe 15); null, wenn keiner. */
  aufKaufliste: number | null
  /** Gebrauchtpreis am Eintrag (Stufe 20e); null heißt unbekannt, nie 0. */
  preisCents: number | null
  preisAnbieter: string | null
  /** Link auf das Angebot; kann bis zu einer Auffrischung alt sein. */
  preisUrl: string | null
  /** eBays Angebotskennung (Stufe 20h); null heißt: nicht verwerfbar. */
  preisItemId: string | null
  /** Wie viele Angebote hier verworfen sind. */
  preisVerworfen: number
  /** Disc oder digitale Berechtigung am Release – der Eintrag ist damit eigentlich erfüllt. */
  imBesitz: boolean
  /** Vermerk „geschnitten" am Release (Nachtrag f2f); false: kein Vermerk, nie „ungeschnitten". */
  geschnitten: boolean
  /** Store-Preis (Stufe 21); null heißt „nicht gefragt oder kein Kaufknopf". */
  store: StorePreis | null
}

/**
 * Antwort von `POST /api/plans`, wenn To-Do oder Backlog einen offenen
 * Eintrag der anderen Art umgehängt hat (Nachtrag f1m, 5.5): dessen alte Art
 * und Position. „Rückgängig" schickt beides per `PATCH` zurück.
 */
export type Umgehaengt = { art: PlanArt; position: number | null }

/** Der Körper für „Rückgängig" nach dem Umhängen: alte Art, auf To-Do auch die alte Stelle. */
export function umhaengenZuruecknehmen(u: Umgehaengt): Record<string, unknown> {
  return u.art === 'todo' && u.position !== null ? { art: u.art, position: u.position } : { art: u.art }
}

/**
 * Der Neupreis der digitalen Fassung (Stufe 21, Abschnitt 7.4).
 *
 * Steht **neben** dem Gebrauchtpreis und wird nie mit ihm verrechnet
 * (Abschnitt 6): „neu digital" und „gebraucht als Disc" sind zwei Aussagen.
 */
export type StorePreis = {
  preisCents: number
  grundpreisCents: number | null
  imAngebot: boolean
  imPlusKatalog: boolean
  /** Sonys Produktname, nur wenn er vom eigenen Titel abweicht – dann lohnt das Nachsehen. */
  produktName: string | null
  produktId: string | null
}

/** Die Adresse des Angebots im Store. Aus der Produkt-Id gebildet, nicht gespeichert. */
export const storeUrl = (produktId: string | null) =>
  produktId === null ? null : `https://store.playstation.com/de-de/product/${produktId}`

/**
 * Die Seite im britischen Store – für Titel, die es hier nicht gibt
 * (Stufe 21f). Aus der Concept-Id gebildet, nicht gespeichert. Der Preis
 * dort steht in Pfund und wird deshalb **nicht** angezeigt: Zwei Währungen
 * nebeneinander wären zwei Zahlen, von denen niemand weiß, welche gilt.
 */
export const storeUrlAndereRegion = (conceptId: string | null) =>
  conceptId === null ? null : `https://store.playstation.com/en-gb/concept/${conceptId}`

/**
 * Der Store-Preis als Satz (Stufe 21).
 *
 * „Digital" ist keine Zierde, sondern die Kanalbezeichnung aus Abschnitt 6 –
 * ohne sie steht eine Zahl neben einer anderen, und niemand weiß, welche
 * welche ist. Im Angebot kommt der Grundpreis dazu („statt 69,99 €"), weil
 * ein Rabatt nur gegen seinen Ausgangswert etwas bedeutet.
 *
 * „im PS Plus-Katalog" ist eine **Beschriftung**, kein Zeichen: Ein
 * gezeichnetes „PS+" wäre ein Monogramm und fiele unter die Markenregel.
 */
export function storepreisText(store: StorePreis | null): string {
  return store === null ? 'unbekannt' : `Digital ${euro(store.preisCents)}`
}

/** „statt 69,99 €" – nur im Angebot, und bewusst NICHT Teil des Links. */
export function storeGrundpreisText(store: StorePreis): string | null {
  return store.imAngebot && store.grundpreisCents !== null ? ` statt ${euro(store.grundpreisCents)}` : null
}

/** Herkunft eines Eintrags (plan_entry.origin), für die Kaufliste (Stufe 15). */
export const HERKUNFTTEXT: Record<string, string> = {
  luecke: 'aus Lücke',
  wunsch: 'aus Wunsch',
  manuell: 'von Hand',
  import: 'aus Import',
  triage: 'aus Prüfliste',
}

/** Vorgemerkter, noch nicht erschienener Titel aus v_erscheint_bald (Use Case 11). */
export type ErscheintBaldEintrag = {
  planId: number
  art: PlanArt
  spielId: number
  releaseId: number | null
  titel: string
  bild: string | null
  plattform: Plattform | null
  erscheinungsdatum: string | null
  favorit: boolean
}

/** Antwort von POST /api/physical-copies und /api/digital-entitlements (Stufe 15): erledigte Absichten. */
export type ErfasstAntwort = {
  id: number
  absichtenErledigt: Array<{ id: number; art: PlanArt; titel: string }>
  /** Offener To-Do-/Backlog-Eintrag am Release – dann kein „ins Backlog"-Angebot. */
  aufListe: boolean
  /**
   * Nur bei der Disc: Das Erfassen hat die Disc-Fassung von „unbekannt" auf
   * „ja" gesetzt. Ein Rückgängig setzt sie dann zurück (Nachtrag f2e).
   */
  physischStatusGesetzt?: boolean
}


/** „Von der Wunsch- und Kaufliste erledigt." – je nachdem, was der Worker erledigt hat (Stufe 15). */
export function erledigtText(absichten: ErfasstAntwort['absichtenErledigt']): string {
  return `Von der ${erledigteListe(absichten.map((a) => a.art))} erledigt.`
}

/** Kandidat für den Backlog aus v_backlog_kandidaten: im Besitz, nie angefasst (Stufe 12). */
export type BacklogKandidat = {
  releaseId: number
  spielId: number
  titel: string
  plattform: Plattform
  bild: string | null
  kritik: number | null
  spieler: number | null
  /** Nur über PS Plus im Besitz – die Zeile bietet „auf die Wunschliste" an (Nachtrag f1e-b). */
  nurPlus: boolean
}

/** Wunschlisten-Import (Abschnitt 8.2, Stufe 11). */
export type ImportZaehler = {
  gesamt: number
  ungeprueft: number
  klar: number
  mehrdeutig: number
  ohneTreffer: number
  uebernommen: number
  uebersprungen: number
  schonVorhanden: number
  /** Nachtrag f1a: wegen Disc oder Kauf am Ziel nicht übernommen. */
  imBesitz: number
}

export type ImportLauf = {
  id: number
  quelle: string | null
  jahr: number | null
  form: 'jahresliste' | 'plattformliste' | 'tabelle' | 'einfach'
  angelegtAm: string
  zaehler: ImportZaehler
}

export type ImportTreffer = 'sammlung' | 'vorhanden' | 'eindeutig' | 'mehrdeutig' | 'ohne_treffer'
export type ImportEntscheidung = 'offen' | 'uebernommen' | 'uebersprungen' | 'schon_vorhanden' | 'aufgeteilt'
export type ImportGruppe = 'klar' | 'unklar' | 'uebersprungen' | 'uebernommen'

export type ImportZeile = {
  id: number
  position: number
  titel: string
  originals: string[]
  plattform: Plattform | null
  listenDatum: string | null
  geprueft: boolean
  suchweg: string | null
  treffer: ImportTreffer | null
  spielId: number | null
  spielTitel: string | null
  spielBild: string | null
  releaseId: number | null
  releasePlattform: string | null
  igdbId: number | null
  entscheidung: ImportEntscheidung
  planId: number | null
  entschiedenAm: string | null
  /** Nachtrag f1a: 'jahr' – einziger Titeltreffer neben dem Listenjahr; 'besitz' – Disc oder Kauf am Ziel. */
  hinweis: 'jahr' | 'besitz' | null
  /** Nachtrag f1b: offene Wünsche mit ähnlichem Titel, ohne den eigenen. */
  aehnlich: AehnlicherWunsch[]
  kandidaten: IgdbKandidat[]
}

export type ImportSeite = ImportLauf & { gruppe: ImportGruppe; gesamt: number; limit: number; offset: number; zeilen: ImportZeile[] }

export const FORMTEXT: Record<ImportLauf['form'], string> = {
  jahresliste: 'Jahresliste mit Monaten',
  plattformliste: 'Liste mit Plattform-Abschnitten',
  tabelle: 'bereinigte Tabelle',
  einfach: 'einfache Liste',
}

/**
 * Textdatei lesen: UTF-8, sonst Windows-1252 – vier der echten Dateien
 * tragen ein BOM, eine ist in Windows-1252 (8.2). Der Parser im Worker
 * bekommt immer sauberen Text.
 */
export async function textAusDatei(datei: File): Promise<string> {
  const bytes = await datei.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Änderungsprotokoll (Abschnitt 8.5, Stufe 16): eine Zeile aus game_event, der Satz kommt vom Server. */
export const EREIGNIS_QUELLEN = ['nutzer', 'sync', 'igdb', 'import', 'feed', 'migration'] as const
export type EreignisQuelle = (typeof EREIGNIS_QUELLEN)[number]

export const QUELLETEXT: Record<EreignisQuelle, string> = {
  nutzer: 'du',
  sync: 'PSN-Sync',
  igdb: 'IGDB',
  import: 'Import',
  feed: 'eBay',
  migration: 'Migration',
}

export type Ereignis = {
  id: number
  zeitpunkt: string
  quelle: EreignisQuelle
  /** null, wenn das Spiel inzwischen gelöscht ist oder die Liste noch keinem gehört. */
  spielId: number | null
  releaseId: number | null
  /** Titel (und Plattform) zum Zeitpunkt des Ereignisses. */
  titel: string
  art: string
  feld: string | null
  alt: string | null
  neu: string | null
  detail: string | null
  text: string
  /** Nachtrag f1c: die übrigen Schritte desselben Vorgangs, knapp; null bei einem einzelnen. */
  zusatz: string | null
  /** Wie viele Ereignisse die Zeile zusammenfasst. */
  anzahl: number
}

export type EreignisSeite = { weiter: boolean; ereignisse: Ereignis[] }

/* --- Dashboard (Stufe 19a, GET /api/stats) -------------------------------- */

export const TROPHAEENSTUFEN = ['platin', 'gold', 'silber', 'bronze'] as const
export type TrophaeenStufe = (typeof TROPHAEENSTUFEN)[number]

export const STUFENTEXT: Record<TrophaeenStufe, string> = {
  platin: 'Platin',
  gold: 'Gold',
  silber: 'Silber',
  bronze: 'Bronze',
}

export type PlattformZahlen = {
  plattform: Plattform
  releases: number
  spiele: number
  mitListe: number
  /** Dreiwertig: `platinMoeglich` zählt nur Listen, die überhaupt ein Platin kennen. */
  platin: number
  platinMoeglich: number
  disc: number
  digital: number
  /** Davon nur über PS Plus – im Abo, nicht gekauft (Stufe 24). */
  nurPlus: number
}

/** Die zuletzt erspielte Trophäe, gleich welcher Stufe (Stufe 24). */
export type LetzteTrophaee = {
  name: string
  stufe: TrophaeenStufe
  erspieltAm: string
  /** Anteil der Spieler in Prozent; `null` heißt unbekannt und wird weggelassen, nie „0 %". */
  seltenheit: number | null
  /** Das Trophäensymbol aus PSN (Stufe 24b); `null`, dann steht unser Pokal in der Stufenfarbe. */
  symbol: string | null
  titel: string
  /** `null`, solange die Liste keinem Spiel zugeordnet ist – dann ohne Link. */
  spielId: number | null
  plattform: Plattform | null
}

/** Das zuletzt **gespielte** Spiel mit Platin – nicht das zuletzt erspielte (19b, 7.7). */
export type LetztesPlatin = {
  spielId: number
  titel: string
  bild: string | null
  plattform: Plattform
  fortschritt: number
  /** Wann das Platin erspielt wurde (Stufe 19b – vorher gab es den Zeitpunkt nicht). */
  erspieltAm: string
  /** Name der Platin-Trophäe. */
  platinName: string
  bronze: number
  silber: number
  gold: number
  platin: number
}

export type Kennzahlen = {
  spiele: number
  releases: number
  plattformen: PlattformZahlen[]
  status: Record<PlayStatus, number>
  trophaeen: {
    listen: number
    ohneZuordnung: number
    erspielt: number
    definiert: number
    platinErspielt: number
    platinMoeglich: number
    stufen: Array<{ stufe: TrophaeenStufe; erspielt: number; definiert: number }>
  }
  listen: { backlog: number; todo: number }
  letztesPlatin: LetztesPlatin | null
  letzteTrophaee: LetzteTrophaee | null
  /**
   * Das Trophäen-Level von Sony (Stufe 19b). `null`, solange der nächtliche
   * Schritt es noch nicht geholt hat – dann zeigt die Oberfläche es gar
   * nicht, statt eine 0 zu erfinden (Abschnitt 3).
   */
  level: { level: number; punkte: number; bisNaechstes: number; prozent: number } | null
}
