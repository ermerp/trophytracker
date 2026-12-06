import { euro } from '../geld'

/**
 * Die Store-Fassung eines Releases (Nachtrag 20j-c) – Texte und Typen ohne
 * React, damit ein Test sie erreicht.
 *
 * Die Liste kommt von `GET /api/sync/store/:releaseId/fassungen` und wird nur
 * auf „ändern" geholt: Ein Abruf ist eine Concept-Seite beim Store, rund
 * eine Sekunde.
 */

export type FassungPreis = {
  preisCents: number
  grundpreisCents: number
  waehrung: string
  istSale: boolean
}

export type StoreFassung = {
  produktId: string
  name: string | null
  /** null: Der Store nennt für diese Fassung keinen Kaufknopf. */
  preis: FassungPreis | null
  /** Sonys Inhaltsliste; leer heißt „keine Angabe", nicht „nichts enthalten". */
  inhalt: string[]
  grundspiel: boolean
}

/** Warum es keine Liste gibt – dann bleibt das Adressfeld. */
export type OhneListe = 'plattform' | 'ohne_concept' | 'fehlt'

export type FassungenAntwort =
  | { liste: { fassungen: StoreFassung[]; probeversionen: number }; gewaehlt: string | null }
  | { liste: null; grund: OhneListe }

/** „2 Probeversionen ausgeblendet" – oder nichts, wenn keine da sind. */
export function probeText(anzahl: number): string | null {
  if (anzahl <= 0) return null
  return anzahl === 1 ? '1 Probeversion ausgeblendet' : `${anzahl} Probeversionen ausgeblendet`
}

/** Der Satz über dem Adressfeld, wenn es keine Liste gibt. */
export function ohneListeText(grund: OhneListe): string {
  return grund === 'plattform'
    ? 'Für diese Plattform führt der Web-Store keine Seiten. Adresse einfügen:'
    : 'Der Store kennt für dieses Spiel keine Seite. Adresse einfügen:'
}

/**
 * Ob unter dem Adressfeld „Im Store suchen" und „Nicht im Store" stehen
 * (Nachtrag 20j-c-b): nur, wenn der Store die Plattform führt. Bei PS3 und
 * Vita gibt es keine Seite zu suchen, und „nicht im Store" wäre dort keine
 * Aussage über das Spiel.
 */
export const storeSucheMoeglich = (grund: OhneListe): boolean => grund !== 'plattform'

/** Der Satz an einem vermerkten Release, statt Adressfeld und Knopf. */
export const NICHT_IM_STORE_TEXT = 'Nicht im Store – von dir vermerkt'

/** Die Digital-Zeile der Karte an einem vermerkten Release (20j-c-b). */
export const NICHT_IM_STORE_KARTE = 'Digital: nicht im Store (von dir vermerkt)'

/**
 * Befunde, die nur sagen, dass die Quelle nichts weiß – dort füllt der
 * Vermerk des Nutzers die Lücke. `null` heißt „noch nie gefragt".
 */
const OHNE_AUSSAGE: ReadonlyArray<string | null> = [null, 'ohne_id', 'unlesbar']

/**
 * Was die Digital-Zeile der Release-Karte zeigt, wenn kein Store-Preis
 * dasteht (Nachtrag 20j-c-b): den Vermerk des Nutzers, den Befund des Stores
 * (`storeBefundText`) oder nichts. Ohne `api.ts`, damit der Test sie erreicht.
 *
 * Fremdbefund und Vermerk werden nicht vermischt: Der Vermerk ersetzt nur
 * einen Befund ohne Aussage (`ohne_id`, `unlesbar`, nie gefragt). Sagt der
 * Store selbst etwas – ein Preis, „nicht mehr im Store", „nicht einzeln
 * käuflich", eine fremde Plattform, eine andere Region oder der
 * PS-Plus-Katalog –, gilt seine Auskunft; ein Preis steht ohnehin in eigener
 * Zeile. Das kann vorkommen: Der Store-Lauf fasst den Vermerk nicht an, und
 * liefert IGDB später eine Concept-Id nach, findet er einen Preis.
 */
export function digitalOhnePreis(
  store: { befund: string | null; imPlusKatalog: boolean; preisCents: number | null } | null,
  nichtImStoreAm: string | null,
): 'vermerk' | 'befund' | null {
  if (store !== null && store.preisCents !== null) return null
  const ohneAussage = store === null || (OHNE_AUSSAGE.includes(store.befund) && !store.imPlusKatalog)
  if (nichtImStoreAm !== null && ohneAussage) return 'vermerk'
  return store === null ? null : 'befund'
}

/** Der Preis einer Fassung in der Liste: Kaufpreis oder „kein Kaufpreis", nie „0". */
export function fassungPreisText(preis: FassungPreis | null): string {
  return preis === null ? 'kein Kaufpreis' : euro(preis.preisCents)
}

/** „statt 14,99 €" – nur im Angebot, wie beim Store-Preis der Karte. */
export function fassungStattText(preis: FassungPreis | null): string | null {
  return preis !== null && preis.istSale ? `statt ${euro(preis.grundpreisCents)}` : null
}

/**
 * Die Zeile „Store-Fassung" im Punktmenü: Name und darunter Preis, dazu
 * „Grundspiel", wenn bekannt ist, dass die gewählte Fassung es ist.
 *
 * `grundspielId` kennt das Menü erst, nachdem die Liste einmal geholt wurde –
 * das Menü selbst lädt nichts (Variante B, Prototyp vom 06.12.2026).
 * `undefined` heißt „noch nicht geholt", dann steht nichts dazu.
 */
export function menueZeile(
  produktId: string | null,
  store: { produktName: string | null; preisCents: number | null; grundpreisCents: number | null; imAngebot: boolean } | null,
  grundspielId: string | null | undefined,
): { name: string | null; zusatz: string } {
  if (produktId === null) {
    return { name: null, zusatz: store === null ? 'noch nicht im Store gefragt' : 'keine Fassung zugeordnet' }
  }
  const teile: string[] = []
  if (store?.preisCents != null) {
    teile.push(
      store.imAngebot && store.grundpreisCents !== null
        ? `${euro(store.preisCents)} statt ${euro(store.grundpreisCents)}`
        : euro(store.preisCents),
    )
  } else if (store !== null) {
    teile.push('kein Kaufpreis')
  }
  if (grundspielId === produktId) teile.push('Grundspiel')
  return { name: store?.produktName ?? produktId, zusatz: teile.join(' · ') }
}
