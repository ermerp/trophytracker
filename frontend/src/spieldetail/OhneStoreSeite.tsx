import type { ReactNode } from 'react'
import { anfrage } from '../api'
import { storeSuchUrl } from '../einstellungstexte'
import { NICHT_IM_STORE_TEXT, ohneListeText, storeSucheMoeglich, type OhneListe } from './fassungen'
import type { Release } from './typen'

/**
 * Was im Block „Fassung im Store" steht, wenn es keine Liste gibt (Nachtrag
 * 20j-c-b): der Satz, das Adressfeld und – wo der Store die Plattform führt –
 * „Im Store suchen" und „Nicht im Store", wie je Zeile in `/store-nachtragen`.
 *
 * Ist das Release als „nicht im Store" vermerkt, steht statt Feld und Knopf
 * der Satz mit „zurücknehmen". Eine eingetragene Adresse löscht den Vermerk
 * im Worker; dafür braucht es hier nichts.
 */
export function OhneStoreSeite({
  release: r,
  titel,
  grund,
  adressfeld,
  laeuft,
  tue,
  schliessen,
}: {
  release: Release
  /** Der Titel des Spiels, für die Suche im Store. */
  titel: string
  grund: OhneListe
  adressfeld: ReactNode
  laeuft: boolean
  tue: (aktion: () => Promise<unknown>, erfolg?: string) => Promise<void>
  schliessen: () => void
}) {
  const pfad = `/api/sync/store/${r.id}/nicht-im-store`
  if (storeSucheMoeglich(grund) && r.nichtImStoreAm !== null) {
    return (
      <p className="menuezeile">
        <span>{NICHT_IM_STORE_TEXT}</span>
        <button
          type="button"
          className="knopf"
          disabled={laeuft}
          onClick={() => {
            schliessen()
            void tue(() => anfrage(pfad, { methode: 'DELETE' }), 'Vermerk zurückgenommen.')
          }}
        >
          zurücknehmen
        </button>
      </p>
    )
  }
  return (
    <>
      <p className="menuezeile">
        <span className="still">{ohneListeText(grund)}</span>
      </p>
      {adressfeld}
      {storeSucheMoeglich(grund) && (
        <p className="menuezeile knopfzeile">
          <a href={storeSuchUrl(titel)} target="_blank" rel="noopener">
            Im Store suchen
          </a>
          <button
            type="button"
            className="knopf"
            disabled={laeuft}
            onClick={() => {
              schliessen()
              void tue(() => anfrage(pfad, { methode: 'POST' }), 'Als nicht im Store vermerkt.')
            }}
          >
            Nicht im Store
          </button>
        </p>
      )}
    </>
  )
}
