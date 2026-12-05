/**
 * Was die Einstellungen sagen, ohne React (Stufe f1l) – damit ein Test es
 * erreicht (`test/einstellungstexte.spec.ts`): die Anker der Bereiche, wohin
 * die Glocke springt, die Zu-tun-Zeilen und die Standzeilen der Automatik.
 *
 * Fehlende Werte heißen „unbekannt" (CLAUDE.md, dreiwertige Felder); was eine
 * Quelle gar nicht kennt, steht gar nicht da.
 */

/** Der Ort der Einstellungen. */
export const EINSTELLUNGEN_PFAD = '/einstellungen'

/** Die Arbeitsansicht „Store-Einträge nachtragen" (Stufe f1l, aus den Einstellungen herausgelöst). */
export const STORE_NACHTRAGEN_PFAD = '/store-nachtragen'

/**
 * Die Suche des deutschen Stores nach einem Titel (Stufe f1l) – für die
 * Ansicht unter `STORE_NACHTRAGEN_PFAD`: Dort fehlt die Adresse, und die Suche
 * ist der kürzeste Weg zu ihr. Format am 05.12.2026 geprüft: Die Seite
 * antwortet mit 200 und lädt die Treffer im Browser nach. Der Titel wird
 * ganz kodiert – ein „/" oder „?" darin wäre sonst Teil der Adresse.
 */
export const storeSuchUrl = (titel: string) =>
  `https://store.playstation.com/de-de/search/${encodeURIComponent(titel.trim())}`

/** Die fünf Ziele der Sprungleiste, in der Reihenfolge der Seite. */
export const ABSCHNITTE = [
  ['verbindungen', 'Verbindungen'],
  ['automatik', 'Automatik'],
  ['sicherung', 'Sicherung'],
  ['werkzeuge', 'Werkzeuge'],
  ['diagnose', 'Diagnose'],
] as const

/**
 * Die Anker der Bereiche. Jeder ist ein `id` auf der Seite; ein Sprung auf
 * einen zugeklappten Bereich klappt ihn auf.
 */
export const ANKER = {
  playstation: 'playstation',
  igdb: 'igdb',
  ebay: 'ebay',
  trophaeen: 'trophaeen',
  einzeltrophaeen: 'einzeltrophaeen',
  kaufliste: 'kaufliste',
  gebrauchtpreise: 'gebrauchtpreise',
  storepreise: 'store-preise',
  wartung: 'wartung',
  backup: 'wochensicherung',
  handgriffe: 'handgriffe',
  abweichungen: 'abweichungen',
  verlauf: 'verlauf',
  anzeige: 'anzeige',
} as const

export type Anker = (typeof ANKER)[keyof typeof ANKER] | (typeof ABSCHNITTE)[number][0]

/** Die Adresse eines Bereichs der Einstellungen. */
export const einstellungenZiel = (anker: Anker): string => `${EINSTELLUNGEN_PFAD}#${anker}`

/**
 * Wohin eine Betriebswarnung springt (`src/domain/betrieb.ts`, `ziel:
 * 'einstellungen'`). Der Server nennt nur „Einstellungen" und einen Linktext;
 * welcher Bereich gemeint ist, sagt die Art. Was als „Verlauf" verlinkt ist,
 * landet bei den letzten Cron-Aufrufen – dort steht, was nachts geschah.
 * Ein Test hält fest, dass jede Art des Servers hier vorkommt.
 */
export const WARNUNG_ANKER: Record<string, Anker> = {
  automatik_still: ANKER.verlauf,
  zugang_abgelaufen: ANKER.playstation,
  sync_gescheitert: ANKER.trophaeen,
  sicherung: ANKER.backup,
  ohne_ausgang: ANKER.verlauf,
  meldung: ANKER.verlauf,
  kaufliste: ANKER.kaufliste,
  markt_leer: ANKER.verlauf,
  store_leer: ANKER.verlauf,
  auffrischen_stau: ANKER.verlauf,
  fenster_offen: ANKER.verlauf,
}

/** Das Ziel einer Warnung; eine unbekannte Art führt an den Anfang der Einstellungen. */
export const warnungsZiel = (art: string): string =>
  WARNUNG_ANKER[art] ? einstellungenZiel(WARNUNG_ANKER[art]) : EINSTELLUNGEN_PFAD

// --- Zu tun ---------------------------------------------------------------------------

/** Eine Zu-tun-Zeile: die Zahl hervorgehoben, dahinter der Satz. `null`: nichts zu tun. */
export type Zutun = { zahl: number; text: string } | null

function zutun(n: number | null | undefined, einzahl: string, mehrzahl: string): Zutun {
  if (n === null || n === undefined || n <= 0) return null
  return { zahl: n, text: n === 1 ? einzahl : mehrzahl }
}

export const igdbUngesucht = (n: number | null | undefined) =>
  zutun(n, 'Spiel wurde noch nicht bei IGDB gesucht.', 'Spiele wurden noch nicht bei IGDB gesucht.')

export const igdbZurPruefung = (n: number | null | undefined) =>
  zutun(
    n,
    'Spiel wartet auf deine Wahl zwischen mehreren Treffern.',
    'Spiele warten auf deine Wahl zwischen mehreren Treffern.',
  )

export const kaeufeOhneSpiel = (n: number | null | undefined) =>
  zutun(n, 'Kauf hat kein Spiel in der Sammlung.', 'Käufe haben kein Spiel in der Sammlung.')

export const storeOhneEintrag = (n: number | null | undefined) =>
  zutun(n, 'Eintrag hat keinen Store-Eintrag.', 'Einträge haben keinen Store-Eintrag.')

// --- Zeiten ---------------------------------------------------------------------------

/** D1 schreibt `2026-09-26 08:14:12` ohne Zone – das ist UTC (dieselbe Regel wie `alsDatum` in api.ts). */
function alsZeit(wert: string): Date | null {
  const d = new Date(wert.replace(' ', 'T') + (/Z|[+-]\d\d:\d\d$/.test(wert) ? '' : 'Z'))
  return Number.isNaN(d.getTime()) ? null : d
}

/** Kalendertag in der Zone als `JJJJ-MM-TT`, zum Vergleichen. */
function tagIn(d: Date, zone?: string): string {
  return new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone }).format(d)
}

function uhr(d: Date, zone?: string): string {
  return new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).format(d)
}

/** „heute", „gestern" oder „am 03.12.2026" – in der Ortszeit des Geräts. */
export function tagWort(d: Date, jetzt: Date, zone?: string): string {
  const tag = tagIn(d, zone)
  if (tag === tagIn(jetzt, zone)) return 'heute'
  if (tag === tagIn(new Date(jetzt.getTime() - 86_400_000), zone)) return 'gestern'
  return `am ${new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: zone }).format(d)}`
}

/** Ein Tag ohne Uhrzeit (`JJJJ-MM-TT`, wie die Marken der Kaufliste) als „29.11.2026". */
export function tagText(wert: string | null): string {
  const m = wert ? /^(\d{4})-(\d\d)-(\d\d)/.exec(wert) : null
  return m ? `${m[3]}.${m[2]}.${m[1]}` : 'unbekannt'
}

const zahl = (n: number) => n.toLocaleString('de-DE')

// --- Stand je Bereich -----------------------------------------------------------------

/** Der Teil eines Sync-Laufs, den die Standzeile braucht (`GET /api/sync/status`). */
export type LaufFelder = {
  status: string
  gestartetAm: string
  beendetAm: string | null
  titlesSeen: number | null
}

/**
 * „heute 01:00–01:50 · 432 Titel" – der letzte automatische Lauf der
 * Trophäen. Ein laufender sagt, seit wann; ein gescheiterter, wann.
 */
export function trophaeenStand(lauf: LaufFelder | null, jetzt = new Date(), zone?: string): string {
  if (!lauf) return 'noch kein automatischer Lauf'
  const start = alsZeit(lauf.gestartetAm)
  if (!start) return 'letzter Lauf unbekannt'
  const ende = lauf.beendetAm ? alsZeit(lauf.beendetAm) : null
  const titel = lauf.titlesSeen !== null ? ` · ${zahl(lauf.titlesSeen)} Titel` : ''
  const wann = tagWort(start, jetzt, zone)
  if (lauf.status === 'laufend') return `läuft seit ${wann} ${uhr(start, zone)}${titel}`
  const spanne = ende ? `${uhr(start, zone)}–${uhr(ende, zone)}` : uhr(start, zone)
  if (lauf.status === 'fehler') return `zuletzt gescheitert ${wann} ${spanne}`
  return `${wann} ${spanne}${titel}`
}

/** Der Stand der wöchentlichen Kaufliste (`status.besitz`). */
export function kauflisteStand(besitz: { fertigAm: string | null; fehlerAm: string | null; laeuft: boolean } | undefined): string {
  if (!besitz) return 'wöchentlich · Stand unbekannt'
  const teile = [besitz.fertigAm ? `zuletzt vollständig ${tagText(besitz.fertigAm)}` : 'noch kein vollständiger Durchlauf', 'wöchentlich']
  if (besitz.fehlerAm) teile.push(`Fehlversuch ${tagText(besitz.fehlerAm)}`)
  if (besitz.laeuft) teile.push('ein Durchlauf ist offen')
  return teile.join(' · ')
}

/** Was `GET /api/sync/trophaeen` für die Standzeile liefert. */
export type EinzelFelder = { offen: number; gesamt: number; gespeichert: number; level: { level: number } | null }

export function einzeltrophaeenStand(t: EinzelFelder): string {
  const level = t.level ? ` · Level ${t.level.level}` : ''
  if (t.offen === 0) return `vollständig · ${zahl(t.gespeichert)} Trophäen aus ${zahl(t.gesamt)} Listen${level}`
  return `${zahl(t.gesamt - t.offen)} von ${zahl(t.gesamt)} Listen geholt · ${zahl(t.gespeichert)} Trophäen${level}`
}

/** Gebrauchtpreise (`GET /api/sync/markt`); `uhrzeit` ist die Ortszeit des Laufs. */
export function marktStand(m: { zugangsdaten: boolean; geprueft: number; mitPreis: number; ohneAngebot: number }, uhrzeit: string): string {
  if (!m.zugangsdaten) return 'ruht – keine eBay-Zugangsdaten, Preise bleiben „unbekannt"'
  return `täglich ${uhrzeit} · ${zahl(m.geprueft)} gefragt, ${zahl(m.mitPreis)} mit Preis, ${zahl(m.ohneAngebot)} ohne Angebot`
}

/** Store-Preise (`GET /api/sync/store`). */
export function storeStand(s: { geprueft: number; mitPreis: number; imAngebot: number; imPlusKatalog: number }, uhrzeit: string): string {
  return (
    `täglich ${uhrzeit} · ${zahl(s.geprueft)} gefragt, ${zahl(s.mitPreis)} mit Preis, ` +
    `${zahl(s.imAngebot)} im Angebot, ${zahl(s.imPlusKatalog)} im PS Plus-Katalog`
  )
}

/** Die wöchentliche Sicherung (`GET /api/backup/status`). */
export function sicherungStand(s: { letzterErfolgAm: string | null; tageSeit: number | null }, zone?: string): string {
  if (!s.letzterErfolgAm) return 'noch keine Sicherung · sonntags automatisch'
  const d = alsZeit(s.letzterErfolgAm)
  const wann = d
    ? new Intl.DateTimeFormat('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: zone,
      })
        .format(d)
        .replace(',', '')
    : 'unbekannt'
  const vor = s.tageSeit === null ? '' : s.tageSeit === 0 ? ' – heute' : s.tageSeit === 1 ? ' – gestern' : ` – vor ${s.tageSeit} Tagen`
  return `${wann}${vor} · sonntags automatisch`
}

/** Ab wann eine Sicherung als ausgeblieben gilt – dieselbe Grenze wie bisher in `Sicherung.tsx`. */
export const sicherungVeraltet = (s: { letzterErfolgAm: string | null; tageSeit: number | null }): boolean =>
  s.letzterErfolgAm === null || (s.tageSeit !== null && s.tageSeit > 8)
