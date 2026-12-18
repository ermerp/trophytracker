import { euro, storeUrl, type StorePreis as StorePreisDaten } from '../api'
import { hoehererName, vergleichsZeile, type HoehereFassung } from './hoeherefassung'

/**
 * Der Store-Preis im Spieldetail (Nachtrag 20j-d, am Prototyp entschieden:
 * Variante D, Entscheidung des Nutzers vom 06.12.2026).
 *
 * - **Mit Doppelpunkt**: „Digital: 79,99 €". Die Listen zeigen den Preis mit
 *   der Wolke statt des Wortes und ohne Namen (`Digital`, `PreisZeile.tsx`).
 * - **Gilt eine höhere Fassung**, zwei Zeilen mit hängendem Einzug unter
 *   „Digital:" – ihr Name ohne den Spieltitel, der Preis als Link auf IHRE
 *   Produktseite, „statt …" ihr Normalpreis im Angebot; darunter der
 *   Vergleich mit der eigenen Fassung. Beträge brechen nie mitten um.
 * - Der Link umfasst nur den Preis, wie bisher.
 */
export function StoreZeile({
  store,
  hoeher,
  eigenerName,
  titel,
}: {
  store: StorePreisDaten
  hoeher: HoehereFassung | null
  /** Sonys Name der eigenen Fassung, ungekürzt. */
  eigenerName: string | null
  titel: string
}) {
  const statt = store.imAngebot && store.grundpreisCents !== null ? ` statt ${euro(store.grundpreisCents)}` : null
  const plus = store.imPlusKatalog && <span> · im PS Plus-Katalog</span>

  if (hoeher === null) {
    const url = storeUrl(store.produktId)
    return (
      <p className="still storezeile">
        <span>Digital:</span>
        <span>
          <span className="betrag">
            {url === null ? euro(store.preisCents) : <Preislink url={url} cents={store.preisCents} />}
            {statt}
          </span>
          {plus}
          {store.produktName !== null && <span> · als „{store.produktName}"</span>}
        </span>
      </p>
    )
  }

  const url = storeUrl(hoeher.produktId)
  const name = hoehererName(hoeher, titel)
  const vergleich = vergleichsZeile(hoeher, eigenerName, titel)
  return (
    <p className="still storezeile">
      <span>Digital:</span>
      <span>
        {name !== '' && `${name} `}
        <span className="betrag">
          {url === null ? euro(store.preisCents) : <Preislink url={url} cents={store.preisCents} />}
          {statt}
        </span>
        <br />
        {vergleich.vorn}
        <span className="betrag">{vergleich.vergleich}</span>
        {plus}
      </span>
    </p>
  )
}

function Preislink({ url, cents }: { url: string; cents: number }) {
  return (
    <a href={url} target="_blank" rel="noreferrer noopener" title="Im PlayStation Store ansehen">
      {euro(cents)}
    </a>
  )
}
