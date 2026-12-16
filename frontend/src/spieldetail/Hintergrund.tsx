import { useEffect, useRef, useState } from 'react'
import { anfrage } from '../api'
import { scrollVerhalten } from '../verankertesMenue'
import { hintergrundUrl, vorschauUrl, type Bildwahl, type Bildwunsch } from './bildwahl'
import type { Hintergrund } from './typen'
import { useEscape } from './useEscape'

/**
 * Das Bild hinter dem Kopf (f2l). Reine Zierde, deshalb für Vorlesegeräte
 * nicht da; lädt es nicht – offline, gesperrt, gelöscht –, sieht die Ansicht
 * aus wie ohne Bild.
 */
export function Hintergrundbild({ bild }: { bild: string }) {
  const [fehlt, setFehlt] = useState(false)
  if (fehlt) return null
  return (
    <div className="detailbild" aria-hidden="true">
      <img src={hintergrundUrl(bild)} alt="" decoding="async" onError={() => setFehlt(true)} />
    </div>
  )
}

/**
 * „Hintergrundbild ändern": die Bilder des Spiels live aus IGDB, dazu „kein
 * Bild" und „wieder automatisch". Ein Fehler steht hier in der Tafel, und sie
 * bleibt offen; gelingt es, schließt die Ansicht sie und bietet „Rückgängig" an.
 */
export function HintergrundTafel({
  spielId,
  aktuell,
  schliessen,
  onWaehlen,
}: {
  spielId: number
  aktuell: Hintergrund
  schliessen: () => void
  onWaehlen: (wunsch: Bildwunsch, satz: string) => Promise<void>
}) {
  useEscape(schliessen)
  const [bilder, setBilder] = useState<Bildwahl[] | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const tafel = useRef<HTMLElement>(null)

  // Geöffnet wird sie aus der Kopfzeile, womöglich weit unten auf der Seite.
  // Mit Klammern: Neue Browser geben aus `scrollIntoView` ein Promise zurück,
  // und React riefe es beim Schließen als Aufräumfunktion auf.
  useEffect(() => {
    tafel.current?.scrollIntoView({ block: 'nearest', behavior: scrollVerhalten() })
  }, [])

  useEffect(() => {
    let aktiv = true
    anfrage<{ bilder: Bildwahl[] }>(`/api/games/${spielId}/hintergrund/bilder`)
      .then((a) => {
        if (aktiv) setBilder(a.bilder)
      })
      .catch((f: unknown) => {
        if (aktiv) setFehler(f instanceof Error ? f.message : 'Die Bilder ließen sich nicht laden.')
      })
    return () => {
      aktiv = false
    }
  }, [spielId])

  async function waehlen(wunsch: Bildwunsch, satz: string) {
    setLaeuft(true)
    setFehler(null)
    try {
      await onWaehlen(wunsch, satz)
    } catch (f) {
      setFehler(f instanceof Error ? f.message : 'Fehlgeschlagen.')
      setLaeuft(false)
    }
  }

  return (
    <section className="karte bildtafel" ref={tafel} aria-label="Hintergrundbild ändern">
      <h2>Hintergrundbild</h2>
      {fehler !== null && <p role="alert">{fehler}</p>}
      {bilder === null && fehler === null && <p className="still">Bilder werden bei IGDB nachgesehen …</p>}
      {bilder?.length === 0 && <p className="still">IGDB hat kein Bild zu diesem Spiel.</p>}
      {bilder !== null && bilder.length > 0 && (
        <div className="bildauswahl">
          {bilder.map((b, i) => (
            <button
              key={b.bild}
              type="button"
              aria-pressed={b.bild === aktuell.bild}
              aria-label={`${b.art === 'artwork' ? 'Artwork' : 'Screenshot'} ${i + 1}${b.breite !== null && b.hoehe !== null ? `, ${b.breite} × ${b.hoehe}` : ''}`}
              disabled={laeuft}
              onClick={() => void waehlen({ wahl: 'nutzer', bild: b.bild }, 'Hintergrundbild geändert.')}
            >
              <img src={vorschauUrl(b.bild)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <p className="menuezeile knopfzeile">
        <button
          type="button"
          className="knopf"
          disabled={laeuft || aktuell.wahl === 'keines'}
          onClick={() => void waehlen({ wahl: 'keines' }, 'Kein Hintergrundbild.')}
        >
          kein Bild
        </button>
        <button
          type="button"
          className="knopf"
          disabled={laeuft || aktuell.wahl === 'automatisch'}
          onClick={() => void waehlen({ wahl: 'automatisch' }, 'Hintergrundbild wieder automatisch.')}
        >
          wieder automatisch
        </button>
        <button type="button" className="knopf leiser" onClick={schliessen}>
          schließen
        </button>
      </p>
    </section>
  )
}
