import { useCallback, useEffect, useState } from 'react'
import { PLATTFORMEN, anfrage } from './api'
import type { StoreOffen } from './einstellungsdaten'
import { storeSuchUrl } from './einstellungstexte'
import { Kopfzeile } from './Kopfzeile'

/**
 * Store-Einträge nachtragen (Stufe 21d, seit Stufe f1l eine eigene Ansicht
 * unter `STORE_NACHTRAGEN_PFAD`; bis dahin eine Liste in den Einstellungen).
 *
 * Warum es diese Liste gibt: Die Store-Id kommt von IGDB, und für manche
 * Spiele hat dort niemand den PlayStation-Store-Eintrag hinterlegt – gemessen
 * am 03.10.2026 für 9 von 79 Releases. Verhindern lässt sich das nicht, die
 * Lücke sitzt in fremden Daten. Was sich bauen lässt, ist, dass sie nicht
 * still bleibt: Der Zähler steht an der Glocke, und hier steht die Arbeit.
 *
 * Eingefügt wird die aus dem Browser kopierte Adresse. Eine **Produkt**-Adresse
 * gilt für dieses Release, eine **Concept**-Adresse für das ganze Spiel – bei
 * einem Cross-Gen-Titel also für beide Fassungen auf einmal. Den Weg zur
 * Adresse kürzt seit f1l je Zeile „Im Store suchen" (`storeSuchUrl`).
 *
 * Gespeichert wird und der Preis kommt im selben Aufruf: Ohne das stünde die
 * Zeile bis zum nächsten Preislauf stumm da, weil die Tagesfrist greift.
 */

/** Was der Einzelabruf zurueckgibt (`POST /api/sync/store/:releaseId`, Stufe 21d). */
type StoreAntwort = {
  status: 'erfolg' | 'fehler'
  geprueft: number
  mitPreis: number
  imAngebot: number
  imPlusKatalog: number
  zugeordnet: number
  ohneTreffer: number
  nochOffen: number
  anfragen: number
  weiter: boolean
  meldung?: string
  fehler?: string
}

export function StoreNachtragen() {
  const [eintraege, setEintraege] = useState<StoreOffen[] | null>(null)
  const [ladefehler, setLadefehler] = useState<string | null>(null)
  const [werte, setWerte] = useState<Record<number, string>>({})
  const [aktiv, setAktiv] = useState<number | null>(null)
  const [meldungen, setMeldungen] = useState<Record<number, string>>({})

  const laden = useCallback(async () => {
    try {
      setEintraege((await anfrage<{ eintraege: StoreOffen[] }>('/api/sync/store/offen')).eintraege)
    } catch (f) {
      setLadefehler(f instanceof Error ? f.message : 'Laden fehlgeschlagen.')
    }
  }, [])

  useEffect(() => {
    void laden()
  }, [laden])

  async function eintragen(e: StoreOffen) {
    const adresse = (werte[e.releaseId] ?? '').trim()
    if (adresse === '') return
    setAktiv(e.releaseId)
    try {
      const antwort = await fetch(`/api/sync/store/${e.releaseId}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ adresse }),
        signal: AbortSignal.timeout(30_000),
      })
      const daten = (await antwort.json()) as StoreAntwort & { fehler?: string }
      if (!antwort.ok) throw new Error(daten.fehler ?? 'Das hat nicht geklappt.')
      setMeldungen((m) => ({
        ...m,
        [e.releaseId]: daten.mitPreis > 0 ? 'Preis geholt.' : 'Gespeichert, aber der Store nennt dazu keinen Kaufpreis.',
      }))
      if (daten.mitPreis > 0) await laden()
    } catch (fehler) {
      setMeldungen((m) => ({ ...m, [e.releaseId]: fehler instanceof Error ? fehler.message : 'Unbekannter Fehler' }))
    } finally {
      setAktiv(null)
    }
  }

  const jePlattform = PLATTFORMEN.map((p) => [p, eintraege?.filter((e) => e.plattform === p).length ?? 0] as const).filter(
    ([, n]) => n > 0,
  )

  return (
    <>
      <Kopfzeile titel="Store-Einträge nachtragen" zurueck />
      <div className="seite nachpflegeseite">
        <p className="hinweiszeile">
          Für diese Releases kennt IGDB keinen Eintrag im PlayStation Store, deshalb fehlt ihr Digitalpreis. Öffne das
          Spiel im Store, kopiere die Adresse und füge sie ein – eine Produktseite gilt für dieses Release, eine
          Concept-Seite für beide Plattformen.
        </p>
        {ladefehler && <p role="alert">{ladefehler}</p>}
        {eintraege === null ? (
          !ladefehler && <p className="ruhig">wird geladen …</p>
        ) : eintraege.length === 0 ? (
          <p className="hinweiszeile">Nichts nachzutragen – jedes gefragte Release hat einen Store-Eintrag.</p>
        ) : (
          <>
            <div className="nachpflegekopf">
              <span className="pille">Alle {eintraege.length}</span>
              {jePlattform.map(([p, n]) => (
                <span key={p} className="pille">
                  {p} {n}
                </span>
              ))}
            </div>
            <div className="nachpflege">
              {eintraege.map((e) => (
                <div key={e.releaseId} className="nachpflegezeile">
                  <span className="nachpflegetitel">
                    <span>
                      {e.titel} <span className="still">· {e.plattform}</span>
                    </span>
                    <a href={storeSuchUrl(e.titel)} target="_blank" rel="noopener">
                      Im Store suchen
                    </a>
                  </span>
                  <input
                    type="url"
                    inputMode="url"
                    placeholder="Store-Adresse einfügen"
                    value={werte[e.releaseId] ?? ''}
                    onChange={(ev) => setWerte((w) => ({ ...w, [e.releaseId]: ev.target.value }))}
                    disabled={aktiv !== null}
                    aria-label={`Store-Adresse für ${e.titel}`}
                  />
                  <button
                    type="button"
                    onClick={() => void eintragen(e)}
                    disabled={aktiv !== null || (werte[e.releaseId] ?? '').trim() === ''}
                  >
                    {aktiv === e.releaseId ? 'läuft …' : 'eintragen'}
                  </button>
                  {meldungen[e.releaseId] && (
                    <span className="still" role="status">
                      {meldungen[e.releaseId]}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  )
}
