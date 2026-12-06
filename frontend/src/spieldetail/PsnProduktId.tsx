import { useState } from 'react'
import { anfrage } from '../api'
import type { Release } from './typen'

/**
 * Eine Store-Adresse speichern und sofort den Preis holen – oder, mit
 * `null`, die Zuordnung zurücksetzen und neu auflösen (Stufe 21e): Das ist
 * auch „automatisch (Grundspiel)" in der Fassungswahl (20j-c). Ohne den
 * zweiten Schritt bliebe die Zeile wegen der Tagesfrist bis zum nächsten
 * Morgen stumm, und genau das ist der Weg, mit dem man eine falsche
 * Zuordnung loswird.
 */
export function storeAdresseSpeichern(
  releaseId: number,
  wert: string | null,
  tue: (aktion: () => Promise<unknown>, erfolg?: string) => Promise<void>,
  erfolg?: string,
): Promise<void> {
  if (wert === null) {
    return tue(async () => {
      await anfrage(`/api/releases/${releaseId}`, { methode: 'PATCH', koerper: { psnProductId: null } })
      return anfrage(`/api/sync/store/${releaseId}`, { methode: 'POST', koerper: {} })
    }, erfolg ?? 'Zurückgesetzt und neu aufgelöst.')
  }
  return tue(
    () => anfrage(`/api/sync/store/${releaseId}`, { methode: 'POST', koerper: { adresse: wert } }),
    erfolg ?? 'Eingetragen, Preis geholt.',
  )
}

/**
 * Die Store-Zuordnung eines Releases (Stufe 21, Feld seit 21d toleranter).
 *
 * Gebraucht wird sie, wenn IGDB den PlayStation-Store-Eintrag nicht kennt –
 * gemessen am 03.10.2026 bei 9 von 79 Releases. Eingefügt wird die aus dem
 * Browser kopierte Adresse; eine Produktseite gilt für dieses Release, eine
 * Concept-Seite für beide Plattformen des Spiels.
 */
export function PsnProduktId({
  release: r,
  laeuft,
  onSpeichern,
}: {
  release: Release
  laeuft: boolean
  onSpeichern: (wert: string | null) => void
}) {
  const [wert, setWert] = useState(r.psnProductId ?? '')
  const geaendert = wert.trim() !== (r.psnProductId ?? '')
  return (
    <p className="menuezeile">
      <label>
        <span className="nur-vorlesen">Store-Adresse oder Produkt-Id</span>
        <input
          type="text"
          value={wert}
          placeholder="Store-Adresse einfügen"
          disabled={laeuft}
          onChange={(e) => setWert(e.target.value)}
        />
      </label>
      {geaendert && (
        <button type="button" className="knopf" disabled={laeuft} onClick={() => onSpeichern(wert.trim() === '' ? null : wert.trim())}>
          speichern
        </button>
      )}
    </p>
  )
}
