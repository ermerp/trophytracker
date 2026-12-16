import type { HoehereFassung } from './hoeherefassung'
import type { Bewertung, DiscFassung, Platin, PlanArt, Plattform, Quelle, ReleaseStatus } from '../api'

/**
 * Die Typen der Spieldetail-Antwort (`GET /api/games/:id`), geteilt von der
 * Ansicht und ihren Teilen. Sie beschreiben, was der Worker liefert – nicht,
 * was die Datenbank hält: `markt`, `store`, `trophaeen` und `spielzeit` sind
 * null, solange keine Quelle gefragt wurde.
 */
export type Stufen = { bronze: number; silber: number; gold: number; platin: number }

export type Trophaeen = {
  npCommunicationId: string
  rohTitel: string
  /** Die Plattformen, für die Sony die Liste führt (nur die vier) – mehrere: umstellbar (f1z). */
  plattformen: Plattform[]
  fortschritt: number
  platin: Platin
  erspielt: Stufen
  definiert: Stufen
  zuletztGespielt: string | null
}

export type Exemplar = {
  id: number
  ean: string | null
  zustand: string | null
  anleitung: boolean
  kaufdatum: string | null
  kaufpreisCents: number | null
  notiz: string | null
  angelegtAm: string
  /** Andere Spiele derselben Hülle – gleicher Code, eine Disc (Nachtrag f1h). */
  gleicheHuelle?: Array<{ spielId: number; titel: string; plattform: string }>
}

export type Digital = {
  id: number
  quelle: Quelle
  erworbenAm: string | null
  herkunft: 'nutzer' | 'psn'
  /** Plattform, die derselbe Kauf zusätzlich abdeckt (Nachtrag f1o); null: keine erkannt. */
  auchPlattform: string | null
  /** Vom Nutzer abgelehnt („gilt nicht für …"); der Wochenlauf setzt sie nicht wieder. */
  auchPlattformNein: string | null
}

/** Beide Werte eines Cross-Gen-Vermerks (f1o) – so schickt „Rückgängig" den Stand von vorher zurück. */
export type VermerkStand = { auchPlattform: string | null; auchPlattformNein: string | null }

/** Spielzeit aus PSN (7.7); alle Felder können fehlen – PS3 und Vita liefern keine. */
export type Spielzeit = {
  sekunden: number | null
  anzahl: number | null
  erstesSpielAm: string | null
  letztesSpielAm: string | null
}

export type Release = {
  id: number
  plattform: Plattform
  edition: string | null
  region: string | null
  discFassung: DiscFassung
  discQuelle: string | null
  psnProductId: string | null
  /**
   * Vermerk „nicht im Store" (Nachtrag 20j-c-b): eine Aussage des Nutzers,
   * kein Befund des Store-Laufs. null: nicht vermerkt.
   */
  nichtImStoreAm: string | null
  /** Gebrauchtangebot aus eBay (Stufe 20); null heißt: noch nie gefragt. */
  markt: {
    geprueftAm: string
    rohangebote: number | null
    preisCents: number | null
    anbieter: string | null
    zustand: string | null
    url: string | null
    /** eBays Angebotskennung (Stufe 20h); null heißt: nicht verwerfbar. */
    itemId: string | null
    /** Wie viele Angebote hier verworfen sind. */
    verworfen: number
  } | null
  /**
   * Store-Preis (Stufe 21); null heißt: noch nie gefragt. `befund` sagt,
   * warum kein Preis da ist, statt ihn als 0 auszugeben (Abschnitt 3).
   */
  store: {
    geprueftAm: string
    befund: string | null
    preisCents: number | null
    grundpreisCents: number | null
    imAngebot: boolean
    imPlusKatalog: boolean
    produktName: string | null
    produktId: string | null
    conceptId: string | null
    /**
     * Die höhere Fassung, deren Preis oben steht (Nachtrag 20j-d); null: Es
     * gilt die eigene. `eigenGrundspiel` null heißt unbekannt.
     */
    hoeher: HoehereFassung | null
  } | null
  /**
   * Preisalarm (Stufe 20g); null heißt: keine offene Absicht, also keine
   * Grenze. `kanal` ist der Kanal, der gerade alarmiert, `aktuellCents` der
   * Preis, an dem die Grenze misst (null: unbekannt); `gesehen` der Haken,
   * solange er sich zurücknehmen lässt.
   */
  preisalarm: {
    grenzeCents: number | null
    kanal: 'gebraucht' | 'store'
    aktuellCents: number | null
    gesehen: { id: number; preisCents: number } | null
  } | null
  trophaeen: Trophaeen | null
  bewertung: Bewertung | null
  exemplare: Exemplar[]
  digital: Digital[]
  spielzeit: Spielzeit | null
  /**
   * Vermerk „Gespielt ohne Besitz" (Nachtrag f1u). Der Worker liefert ihn nur,
   * solange am Release kein Besitz steht; null: nicht vermerkt.
   */
  ohneBesitzAm: string | null
  /**
   * Vermerk „geschnitten" des Nutzers (Nachtrag f2f). false heißt „kein
   * Vermerk" – die Oberfläche sagt dann nichts, nie „ungeschnitten".
   */
  geschnitten: boolean
}

export type IgdbZustand = {
  id: number | null
  slug: string | null
  quelle: 'automatisch' | 'manuell' | null
  verknuepftAm: string | null
  aktualisiertAm: string | null
  gesuchtAm: string | null
  abgelehntAm: string | null
}

export type Kritik = { wert: number; anzahl: number | null; quelle: string | null; standVom: string | null }
/** Spielerwertung der IGDB-Nutzer (Stufe 20k) – ohne Quelle, sie kommt nur von IGDB. */
export type Spielerwertung = { wert: number; anzahl: number | null }

/** Offene Absicht am Spiel (releaseId null) oder an einem seiner Releases (Stufe 10). */
export type Plan = {
  id: number
  art: PlanArt
  releaseId: number | null
  plattform: Plattform | null
  favorit: boolean
  notiz: string | null
}

/**
 * Das Hintergrundbild hinter dem Kopf (f2l). `bild` ist die `image_id` von
 * IGDB, nie eine Adresse; `gesuchtAm` null heißt: noch nie gesucht.
 */
export type Hintergrund = { bild: string | null; wahl: 'automatisch' | 'nutzer' | 'keines'; gesuchtAm: string | null }

export type Spiel = {
  id: number
  titel: string
  bild: string | null
  igdbId: number | null
  igdb: IgdbZustand
  kritik: Kritik | null
  spieler: Spielerwertung | null
  erscheinungsdatum: string | null
  releaseStatus: ReleaseStatus
  /** Fehlt in Antworten aus der Zeit davor (Offline-Cache) – dann wie ohne Bild. */
  hintergrund?: Hintergrund
  plaene: Plan[]
  releases: Release[]
}
