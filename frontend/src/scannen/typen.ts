import type { ErfasstAntwort, Plattform } from '../api'
import type { SuchSpiel } from '../ScanAuswahl'
import type { AntwortDisc, Erfassung, FehlendesSpiel, HuellenWahl, Schritt, Ziel } from '../scanner'

export type HuellenSpiel = { releaseId: number; spielId: number; titel: string; plattform: Plattform; bild: string | null; exemplare: number }

export type Treffer = {
  ean: string
  treffer: 'mapping' | 'angebot' | 'keiner'
  release?: HuellenSpiel
  /** Alle Spiele der Hülle, das Mapping-Release vorn (Nachtrag f1h); fehlt bei einem älteren Worker. */
  huelle?: HuellenSpiel[]
  angebot?: { titel: string; plattform: string | null }
  scans: number
}

/** Eine Disc des Zugs, wie der Worker sie nennt (Nachtrag f1h). */
export type ZugDisc = AntwortDisc &
  Pick<ErfasstAntwort, 'absichtenErledigt' | 'aufListe'> & {
    spiel: { spielId: number; titel: string; plattform: Plattform } | null
    bild?: string | null
  }

export type Zuordnung = ErfasstAntwort & {
  ean: string
  releaseId: number
  spiel: { spielId: number; titel: string; plattform: Plattform } | null
  discs?: ZugDisc[]
}

/**
 * Antwort der Live-Auflösung bei eBay (Stufe 17c). `null` als Titel heißt:
 * eBay kennt den Code nicht – ein Ergebnis, kein Fehler.
 */
export type Kandidat = {
  spielId: number
  titel: string
  bild: string | null
  releases: Array<{ releaseId: number; plattform: Plattform; exemplare: number; ohneCode?: number }>
}
export type Online = { titel: string | null; angebote: number; eindeutig: boolean; zielSpielId: number | null; kandidaten: Kandidat[] }

/** Stand der Live-Abfrage, je Code: läuft, Ergebnis, oder nicht verfügbar. */
export type OnlineStand = { ean: string } & ({ art: 'laeuft' } | { art: 'da'; o: Online } | { art: 'aus'; grund: string })

/** Was zum Zuordnen gehört, aber nicht in den Körper der Anfrage. */
export type Zusammenhang = {
  /** Fall 3: Spiel und Release, die `POST /api/games` eben angelegt hat. */
  angelegt: { releaseId: number; spielNeu: boolean; releaseNeu: boolean } | null
  bild: string | null
  vorherMapping: Erfassung['vorherMapping']
  /** „+ weiteres Spiel dieser Hülle" an einem bekannten Code: Das Mapping bleibt (Nachtrag f1j). */
  anhaengen: boolean
}

/** Was „Nochmal versuchen" wiederholt. */
export type Wiederholung =
  | { art: 'aufloesen'; roh: string; zaehlen: boolean }
  | { art: 'zuordnen'; ean: string; ziele: Ziel[]; z: Zusammenhang }
  | { art: 'zurueck'; rest: Schritt[]; erfasst: ErfasstKarte }

/**
 * `weitere`: die Suche für ein weiteres Spiel eines schon erfassten Codes (Nachtrag f1h).
 * `huelle`: die Spiele einer Collection aus IGDB (Nachtrag f1i).
 */
export type Modus = 'vorschlag' | 'suche' | 'anlegen' | 'weitere' | 'huelle'

export type ErfasstKarte = {
  art: 'erfasst'
  e: Erfassung
  z: Zuordnung
  /** Die Discs dieses Zugs mit Titel und Plattform – eine je Spiel der Hülle. */
  discs: ZugDisc[]
  bild: string | null
  eintragId: string
}

/** Die Collection aus IGDB, deren Spiele die Karte zeigt (Nachtrag f1i). */
export type Huelle = {
  /** Cover der Collection – für den Erfasst-Block und „Letzte Scans". */
  bild: string | null
  /** Die Spiele der Sammlung im Bundle; leer, wenn nichts traf oder die Route scheiterte. */
  spiele: SuchSpiel[]
  /** Der ruhige Satz über der Liste (`bundleHinweis`). */
  hinweis: string
  /** Vorbelegung der Suche: leer, wenn Spiele dastehen, sonst der Reihenname. */
  vorgabe: string
  /** Die Spiele des Bundles, die die Sammlung nicht hat – ankreuzbar, nie vorgewählt (Nachtrag f1j). */
  fehlend: FehlendesSpiel[]
  /** Die Plattform der Hülle – auf ihr entstehen die angekreuzten fehlenden Spiele. */
  plattform: Plattform
}

/** Antwort von `GET /api/igdb/bundle/:id/inhalt`. */
export type BundleInhalt = {
  imBundle: number
  spiele: Array<{ spielId: number; titel: string; bild: string | null; releases: Array<{ releaseId: number; plattform: Plattform; exemplare: number; ohneCode?: number }> }>
  /** Seit Nachtrag f1j; fehlt bei einem älteren Worker. */
  fehlend?: FehlendesSpiel[]
}

export type Karte =
  | { art: 'leer'; hinweis: string | null }
  | { art: 'code'; t: Treffer; modus: Modus; vorwahl?: HuellenWahl[]; huelle?: Huelle; anhaengen?: boolean }
  | ErfasstKarte
  | { art: 'fehler'; ean: string | null; meldung: string; nochmal: Wiederholung | null }

export type OnModus = (m: Modus, vorwahl?: HuellenWahl[], huelle?: Huelle) => void
