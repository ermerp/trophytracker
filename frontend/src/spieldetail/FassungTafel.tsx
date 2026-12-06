import { useCallback, useEffect, useState } from 'react'
import { anfrage, storeUrl } from '../api'
import { OhneStoreSeite } from './OhneStoreSeite'
import { PsnProduktId, storeAdresseSpeichern } from './PsnProduktId'
import {
  fassungPreisText,
  fassungStattText,
  probeText,
  type FassungenAntwort,
  type OhneListe,
  type StoreFassung,
} from './fassungen'
import type { Release } from './typen'
import { useEscape } from './useEscape'

type Zustand =
  | { art: 'laden' }
  | { art: 'fehler'; meldung: string }
  | { art: 'ohne'; grund: OhneListe }
  | { art: 'liste'; fassungen: StoreFassung[]; probeversionen: number }

/**
 * Die Fassungen eines Releases im Store zur Wahl (Nachtrag 20j-c, Variante B
 * vom Prototyp 06.12.2026): Name, Preis als Link auf die Produktseite,
 * „statt …" im Angebot, Inhaltsliste immer offen. Gewählt wird per Tipp auf
 * die Zeile – nur der Preis ist ein Link, damit der Tipp darauf den Store
 * öffnet statt zu wählen.
 *
 * Die Liste wird erst hier geholt (eine Concept-Seite, rund eine Sekunde);
 * gespeichert wird über die bestehenden Wege: die Produkt-Id als Adresse,
 * „automatisch (Grundspiel)" als Zurücksetzen und neu Auflösen.
 */
export function FassungTafel({
  release: r,
  titel,
  laeuft,
  schliessen,
  tue,
  onGrundspiel,
}: {
  release: Release
  /** Der Titel des Spiels, für „Im Store suchen" (20j-c-b). */
  titel: string
  laeuft: boolean
  schliessen: () => void
  tue: (aktion: () => Promise<unknown>, erfolg?: string) => Promise<void>
  /** Meldet, welche Fassung das Grundspiel ist – für die Zeile im Punktmenü. */
  onGrundspiel: (produktId: string | null) => void
}) {
  useEscape(schliessen)
  const [zustand, setZustand] = useState<Zustand>({ art: 'laden' })
  const [hand, setHand] = useState(false)

  const laden = useCallback(() => {
    setZustand({ art: 'laden' })
    anfrage<FassungenAntwort>(`/api/sync/store/${r.id}/fassungen`)
      .then((a) => {
        if (a.liste === null) {
          setZustand({ art: 'ohne', grund: a.grund })
          return
        }
        setZustand({ art: 'liste', fassungen: a.liste.fassungen, probeversionen: a.liste.probeversionen })
        onGrundspiel(a.liste.fassungen.find((f) => f.grundspiel)?.produktId ?? null)
      })
      .catch((fehler: unknown) =>
        setZustand({ art: 'fehler', meldung: fehler instanceof Error ? fehler.message : 'Der Store-Abruf ist fehlgeschlagen.' }),
      )
  }, [r.id, onGrundspiel])

  useEffect(() => laden(), [laden])

  const waehlen = (f: StoreFassung) => {
    if (laeuft) return
    schliessen()
    if (f.produktId === r.psnProductId) return
    void storeAdresseSpeichern(r.id, f.produktId, tue, 'Fassung gewählt, Preis geholt.')
  }

  const adressfeld = (
    <PsnProduktId
      key={r.psnProductId ?? ''}
      release={r}
      laeuft={laeuft}
      onSpeichern={(wert) => {
        schliessen()
        void storeAdresseSpeichern(r.id, wert, tue)
      }}
    />
  )
  const gewaehltName = r.store?.produktName ?? r.psnProductId

  return (
    <div className="wahltafel breit" role="group" aria-label="Store-Fassung wählen">
      <div className="tafelname">Fassung im Store · {r.plattform}</div>

      {zustand.art === 'laden' && <p className="still">Fassungen werden im Store nachgesehen …</p>}

      {zustand.art === 'fehler' && (
        <p className="menuezeile">
          <span className="still">
            {zustand.meldung}
            {gewaehltName !== null && <> Gewählt bleibt „{gewaehltName}".</>}
          </span>
          <button type="button" className="knopf" disabled={laeuft} onClick={laden}>
            nochmal
          </button>
        </p>
      )}

      {zustand.art === 'ohne' && (
        <OhneStoreSeite
          release={r}
          titel={titel}
          grund={zustand.grund}
          adressfeld={adressfeld}
          laeuft={laeuft}
          tue={tue}
          schliessen={schliessen}
        />
      )}

      {zustand.art === 'liste' && (
        <>
          {zustand.fassungen.length === 0 ? (
            <p className="still">Der Store führt für {r.plattform} keine Fassung dieses Spiels.</p>
          ) : (
            <ul className="fassungsliste" role="radiogroup" aria-label="Fassungen">
              {zustand.fassungen.map((f) => (
                <FassungZeile
                  key={f.produktId}
                  fassung={f}
                  gewaehlt={f.produktId === r.psnProductId}
                  laeuft={laeuft}
                  onWaehlen={() => waehlen(f)}
                />
              ))}
            </ul>
          )}
          {probeText(zustand.probeversionen) !== null && <p className="still">{probeText(zustand.probeversionen)}</p>}
          <p className="menuezeile knopfzeile">
            <button
              type="button"
              className="knopf"
              disabled={laeuft}
              onClick={() => {
                schliessen()
                void storeAdresseSpeichern(r.id, null, tue, 'Grundspiel automatisch gewählt.')
              }}
            >
              automatisch (Grundspiel)
            </button>
            <button type="button" className="handadresse" aria-expanded={hand} onClick={() => setHand(!hand)}>
              Adresse von Hand
            </button>
          </p>
          {hand && adressfeld}
        </>
      )}
    </div>
  )
}

function FassungZeile({
  fassung: f,
  gewaehlt,
  laeuft,
  onWaehlen,
}: {
  fassung: StoreFassung
  gewaehlt: boolean
  laeuft: boolean
  onWaehlen: () => void
}) {
  const statt = fassungStattText(f.preis)
  const zusatz = [f.grundspiel ? 'Grundspiel' : null, statt].filter((t) => t !== null).join(' · ')
  return (
    <li
      className={gewaehlt ? 'fassung gewaehlt' : 'fassung'}
      role="radio"
      aria-checked={gewaehlt}
      aria-disabled={laeuft}
      tabIndex={0}
      onClick={onWaehlen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
        e.preventDefault()
        onWaehlen()
      }}
    >
      <span className="fassungspunkt" aria-hidden="true" />
      <span className="fassungsname">{f.name ?? f.produktId}</span>
      {/* Der Preis ist der Link, nicht die Zeile: Der Tipp auf den Rest wählt. */}
      <a
        className={f.preis === null ? 'fassungspreis ohne' : 'fassungspreis'}
        href={storeUrl(f.produktId) ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        title="Im PlayStation Store ansehen"
        onClick={(e) => e.stopPropagation()}
      >
        {fassungPreisText(f.preis)}
      </a>
      {zusatz !== '' && <span className="fassungszusatz">{zusatz}</span>}
      {f.inhalt.length > 0 && (
        <ul className="fassungsinhalt">
          {f.inhalt.map((zeile, i) => (
            <li key={i}>{zeile}</li>
          ))}
        </ul>
      )}
    </li>
  )
}
