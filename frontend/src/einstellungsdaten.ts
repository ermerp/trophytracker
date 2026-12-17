import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { anfrage, fehlersatz, type IgdbStatus } from './api'
import type { OffeneKaeufe } from './Offenes'

/**
 * Was die Einstellungen lesen (Stufe f1l). Bis dahin lud jeder Abschnitt
 * für sich; seit der Gliederung nach Prototyp braucht eine Zahl oft zwei
 * Stellen – die IGDB-Prüffälle stehen an der Karte und am Werkzeug, die
 * offenen Store-Einträge im Bereich und am Werkzeug. Deshalb lädt die Seite
 * einmal und reicht herunter. Keine Route ändert sich.
 */

export type Zugang = {
  eingerichtet: boolean
  status: 'ok' | 'abgelaufen' | 'fehler' | null
  npssoHinterlegtAm: string | null
  /** Sonys Ankündigung aus `expires_in` – eine Angabe, keine Zusage (7.1). */
  npssoLaeuftAbUm: string | null
  refreshLaeuftAbUm: string | null
  letzterErfolgAm: string | null
}

/** Ein aufgezeichneter Zugang (Stufe 19e) – nur Zeitpunkte, nie ein Token. */
export type ZugangVerlauf = {
  eingetragenAm: string
  angekuendigtBis: string | null
  letzterErfolgAm: string | null
  ausgang: 'gestorben' | 'ersetzt' | 'offen'
  endeAm: string | null
}

export type Lauf = {
  status: string
  ausloeser: 'nutzer' | 'cron'
  gestartetAm: string
  beendetAm: string | null
  titlesSeen: number | null
  offset: number
  meldung: string | null
} | null

/** Seit Stufe 18 auch der juengste Lauf des Cron (Abschnitt 10.1). */
export type StatusAntwort = {
  zugang: Zugang
  letzterLauf: Lauf
  letzterAutomatischerLauf: Lauf
  /** Was die letzten Cron-Aufrufe taten, neueste zuerst (Stufe 18b). */
  cronVerlauf: string[]
  trophaeen: number
  /** Stand der wöchentlichen Kaufliste (Stufe 18e, 7.7). */
  besitz?: { fertigAm: string | null; fehlerAm: string | null; laeuft: boolean }
  /** Wie lange die bisherigen Zugänge gehalten haben (Stufe 19e). */
  zugaenge?: ZugangVerlauf[]
}

/** Was `GET /api/sync/trophaeen` sagt (Stufe 19b). */
export type TrophaeenStand = {
  offen: number
  gesamt: number
  gespeichert: number
  level: { level: number; punkte: number; bisNaechstes: number; prozent: number } | null
  /** Ausgang des letzten Drucks – überlebt das Neuladen (Stufe 19b, 01.10.2026). */
  letzte: { am: string; listen: number; trophaeen: number; offen: number; meldung?: string } | null
}

/** Was `GET /api/sync/markt` sagt (Stufe 20). */
export type MarktStand = {
  zugangsdaten: boolean
  mitPreis: number
  geprueft: number
  ohneAngebot: number
  offen: number
}

/** Was `GET /api/sync/store` sagt (Stufe 21). */
export type StoreStand = {
  mitPreis: number
  imAngebot: number
  imPlusKatalog: number
  geprueft: number
  ohneId: number
  ohneWebstore: number
}

/** Ein Eintrag der Nachpflegeliste (`GET /api/sync/store/offen`, Stufe 21d). */
export type StoreOffen = { releaseId: number; gameId: number; titel: string; plattform: string }

/** Ein als „nicht im Store" vermerktes Release (dieselbe Route, Feld `vermerkt`, Nachtrag 20j-c-b). */
export type StoreVermerkt = StoreOffen & { vermerktAm: string }

/** Was `GET /api/backup/status` sagt (Abschnitt 14). */
export type Sicherungsstand = {
  letzterErfolgAm: string | null
  letzterCommit: string | null
  tageSeit: number | null
}

export type Einstellungsdaten = {
  status: StatusAntwort | null
  /** Warum `status` fehlt (Nachtrag f2m); `null`, sobald ein Stand da ist – auch einer aus dem Offline-Cache. */
  ladefehler: string | null
  trophaeen: TrophaeenStand | null
  markt: MarktStand | null
  store: StoreStand | null
  storeOffen: StoreOffen[] | null
  kaeufe: OffeneKaeufe | null
  /** Zu entscheiden in „Gespielt ohne Besitz" (Nachtrag f1u) – nur die Zahl der Werkzeugliste. */
  ohneBesitz: number | null
  igdb: IgdbStatus | null
  sicherung: Sicherungsstand | null
  /** Alle ersten Anfragen sind beantwortet (oder gescheitert) – erst dann steht die Seite in ihrer Höhe. */
  bereit: boolean
  statusLaden: () => Promise<void>
  trophaeenLaden: () => Promise<void>
  storeLaden: () => Promise<void>
  kaeufeLaden: () => Promise<void>
  igdbLaden: () => Promise<void>
  /** Für den Fortschritt der Einzeltrophäen: die Zahl mitziehen, ohne neu zu laden. */
  setTrophaeen: Dispatch<SetStateAction<TrophaeenStand | null>>
}

/**
 * Eine Anfrage, deren Fehler still bleibt: Was sich nicht laden lässt, fehlt –
 * der Rest steht. Ausgenommen ist `/api/sync/status`: An ihm hängen Zugang und
 * Automatik, und ohne Satz stünde dort endlos „wird geladen …".
 */
const still = async <T>(pfad: string, setzen: (wert: T) => void) => {
  try {
    setzen(await anfrage<T>(pfad))
  } catch {
    /* Anzeige bleibt „wird geladen" bzw. leer */
  }
}

export function useEinstellungsdaten(): Einstellungsdaten {
  const [status, setStatus] = useState<StatusAntwort | null>(null)
  const [ladefehler, setLadefehler] = useState<string | null>(null)
  const [trophaeen, setTrophaeen] = useState<TrophaeenStand | null>(null)
  const [markt, setMarkt] = useState<MarktStand | null>(null)
  const [store, setStore] = useState<StoreStand | null>(null)
  const [storeOffen, setStoreOffen] = useState<StoreOffen[] | null>(null)
  const [kaeufe, setKaeufe] = useState<OffeneKaeufe | null>(null)
  const [ohneBesitz, setOhneBesitz] = useState<number | null>(null)
  const [igdb, setIgdb] = useState<IgdbStatus | null>(null)
  const [sicherung, setSicherung] = useState<Sicherungsstand | null>(null)
  const [bereit, setBereit] = useState(false)

  const statusLaden = useCallback(async () => {
    try {
      setStatus(await anfrage<StatusAntwort>('/api/sync/status'))
      setLadefehler(null)
    } catch (f) {
      setLadefehler(fehlersatz(f, 'Laden fehlgeschlagen.'))
    }
  }, [])
  const trophaeenLaden = useCallback(() => still<TrophaeenStand>('/api/sync/trophaeen', setTrophaeen), [])
  const storeLaden = useCallback(async () => {
    await Promise.all([
      still<StoreStand>('/api/sync/store', setStore),
      still<{ eintraege: StoreOffen[] }>('/api/sync/store/offen', (a) => setStoreOffen(a.eintraege)),
    ])
  }, [])
  const kaeufeLaden = useCallback(() => still<OffeneKaeufe>('/api/psn/kaeufe-offen', setKaeufe), [])
  const igdbLaden = useCallback(() => still<IgdbStatus>('/api/igdb/status', setIgdb), [])

  useEffect(() => {
    void Promise.all([
      statusLaden(),
      trophaeenLaden(),
      still<MarktStand>('/api/sync/markt', setMarkt),
      storeLaden(),
      kaeufeLaden(),
      still<{ anzahl: number }>('/api/ohne-besitz/anzahl', (a) => setOhneBesitz(a.anzahl)),
      igdbLaden(),
      still<Sicherungsstand>('/api/backup/status', setSicherung),
    ]).then(() => setBereit(true))
  }, [statusLaden, trophaeenLaden, storeLaden, kaeufeLaden, igdbLaden])

  return {
    status,
    ladefehler: status === null ? ladefehler : null,
    trophaeen,
    markt,
    store,
    storeOffen,
    kaeufe,
    ohneBesitz,
    igdb,
    sicherung,
    bereit,
    statusLaden,
    trophaeenLaden,
    storeLaden,
    kaeufeLaden,
    igdbLaden,
    setTrophaeen,
  }
}
