import { useCallback, useEffect, useState } from 'react'
import { anfrage, fehlersatz } from './api'

/**
 * Sammlung prüfen: alle Zuordnungen als Tabelle, eine Zeile je Release.
 *
 * Zugleich Arbeitsliste und Gesamtdurchsicht. Voreingestellt ist
 * „nur Auffälligkeiten", weil das die Arbeit ist; „alle" ist die Kontrolle.
 */

const SEITE = 100

type Filter = 'auffaellig' | 'mehrfach' | 'alle'

type Zeile = {
  spielId: number
  titel: string
  releaseId: number
  plattform: string
  rohTitel: string | null
  fortschritt: number | null
  struktur: string | null
  hatPlatin: boolean
  releasesImSpiel: number
  strukturWeichtAb: boolean
  ohneListe: boolean
  titelWirktAbgekuerzt: boolean
  schluesselVeraltet: boolean
}

type Antwort = { gesamt: number; filter: Filter; zeilen: Zeile[] }

const FILTERTEXT: Record<Filter, string> = {
  auffaellig: 'nur Auffälligkeiten',
  mehrfach: 'nur Mehrfach-Releases',
  alle: 'alle',
}

export function SammlungPruefen() {
  const [daten, setDaten] = useState<Antwort | null>(null)
  const [filter, setFilter] = useState<Filter>('auffaellig')
  const [suche, setSuche] = useState('')
  const [offset, setOffset] = useState(0)
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [ladefehler, setLadefehler] = useState<string | null>(null)
  /** releaseId der Zeile, deren Abtrenn-Formular offen ist. */
  const [trenntGerade, setTrenntGerade] = useState<number | null>(null)
  const [neuerTitel, setNeuerTitel] = useState('')

  const laden = useCallback(async () => {
    const abfrage = new URLSearchParams({
      filter,
      suche,
      limit: String(SEITE),
      offset: String(offset),
    })
    try {
      setDaten(await anfrage<Antwort>(`/api/games/uebersicht?${abfrage}`))
      setLadefehler(null)
    } catch (f) {
      setLadefehler(fehlersatz(f, 'Laden fehlgeschlagen.'))
    }
  }, [filter, suche, offset])

  useEffect(() => {
    void laden()
  }, [laden])

  /** Eine Änderung: erst die Anfrage, dann ihr Satz, dann neu laden. `true`, wenn sie ankam. */
  async function aendern(tue: () => Promise<string>, ersatz: string): Promise<boolean> {
    setLaeuft(true)
    setMeldung(null)
    try {
      setMeldung(await tue())
      await laden()
      return true
    } catch (f) {
      setMeldung(fehlersatz(f, ersatz))
      return false
    } finally {
      setLaeuft(false)
    }
  }

  const schluesselNeu = () =>
    aendern(async () => {
      const d = await anfrage<{ geprueft: number; geaendert: number }>('/api/games/schluessel-neu-berechnen', { methode: 'POST' })
      return `${d.geaendert} von ${d.geprueft} Sortierschlüsseln neu berechnet.`
    }, 'Neu berechnen fehlgeschlagen.')

  const umbenennen = (spielId: number, titel: string) =>
    aendern(async () => {
      await anfrage(`/api/games/${spielId}`, { methode: 'PATCH', koerper: { titel } })
      return `Umbenannt: ${titel}`
    }, 'Umbenennen fehlgeschlagen.')

  async function abtrennen(releaseId: number) {
    if (neuerTitel.trim() === '') return
    const geklappt = await aendern(async () => {
      await anfrage(`/api/games/release/${releaseId}/abtrennen`, { methode: 'POST', koerper: { titel: neuerTitel } })
      return `Abgetrennt: ${neuerTitel}`
    }, 'Abtrennen fehlgeschlagen.')
    // Nach einem Fehler bleibt das Feld offen, mit dem getippten Titel.
    if (!geklappt) return
    setTrenntGerade(null)
    setNeuerTitel('')
  }

  function wechsle(neu: Partial<{ filter: Filter; suche: string }>) {
    if (neu.filter !== undefined) setFilter(neu.filter)
    if (neu.suche !== undefined) setSuche(neu.suche)
    setOffset(0)
  }

  const fehlerzeile = ladefehler && <p role="alert" className="auffaellig">{ladefehler}</p>

  if (!daten) return <section><h2>Sammlung prüfen</h2>{fehlerzeile || <p>wird geladen …</p>}</section>

  const bis = Math.min(offset + SEITE, daten.gesamt)

  return (
    <section>
      <h2>Sammlung prüfen</h2>

      <p className="steuerung">
        <label>
          Ansicht{' '}
          <select value={filter} onChange={(e) => wechsle({ filter: e.target.value as Filter })}>
            {Object.entries(FILTERTEXT).map(([wert, text]) => (
              <option key={wert} value={wert}>{text}</option>
            ))}
          </select>
        </label>{' '}
        <input
          type="search"
          value={suche}
          onChange={(e) => wechsle({ suche: e.target.value })}
          placeholder="Titel suchen"
          aria-label="Titel suchen"
        />
      </p>

      {daten.zeilen.some((z) => z.schluesselVeraltet) && (
        <p className="hinweis">
          Einige Sortierschlüssel stammen aus einer älteren Fassung der Titelnormalisierung.
          Solange sie veraltet sind, findet die automatische Zuordnung beim nächsten Sync
          falsche oder gar keine Kandidaten.{' '}
          <button type="button" onClick={() => void schluesselNeu()} disabled={laeuft}>
            Jetzt neu berechnen
          </button>
        </p>
      )}

      <p className={daten.gesamt === 0 ? 'ruhig' : undefined}>
        {daten.gesamt === 0
          ? filter === 'auffaellig'
            ? 'Keine Auffälligkeiten.'
            : 'Nichts gefunden.'
          : `${offset + 1}–${bis} von ${daten.gesamt} Releases`}
      </p>
      {fehlerzeile}
      {meldung && <p role="status">{meldung}</p>}

      {daten.gesamt > 0 && (
        <div className="tabelle">
          <table>
            <thead>
              <tr>
                <th>Spiel</th>
                <th>Plattform</th>
                <th>Trophäen</th>
                <th>Fortschritt</th>
                <th>Rohtitel von Sony</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {daten.zeilen.map((z) => (
                <tr key={z.releaseId}>
                  <td>
                    <input
                      type="text"
                      defaultValue={z.titel}
                      onBlur={(e) => {
                        if (e.target.value.trim() && e.target.value !== z.titel) {
                          void umbenennen(z.spielId, e.target.value.trim())
                        }
                      }}
                      aria-label={`Titel von ${z.titel}`}
                      className={z.titelWirktAbgekuerzt ? 'auffaellig' : undefined}
                    />
                    {z.releasesImSpiel > 1 && (
                      <span className="zeile"> {z.releasesImSpiel} Releases</span>
                    )}
                  </td>
                  <td>{z.plattform}</td>
                  <td className={z.strukturWeichtAb ? 'auffaellig' : undefined}>
                    {z.struktur ?? '—'}
                  </td>
                  <td>
                    {z.ohneListe ? (
                      <span className="auffaellig">keine Liste</span>
                    ) : (
                      <>
                        {z.fortschritt} %{z.hatPlatin && ' · Platin'}
                      </>
                    )}
                  </td>
                  <td className="zeile">
                    {z.rohTitel ?? '—'}
                    {z.schluesselVeraltet && (
                      <div className="auffaellig">Sortierschlüssel veraltet</div>
                    )}
                  </td>
                  <td>
                    {trenntGerade === z.releaseId ? (
                      <>
                        <input
                          type="text"
                          value={neuerTitel}
                          onChange={(e) => setNeuerTitel(e.target.value)}
                          placeholder="Neuer Spieltitel"
                          aria-label="Neuer Spieltitel"
                        />
                        <button
                          type="button"
                          onClick={() => abtrennen(z.releaseId)}
                          disabled={laeuft || neuerTitel.trim() === ''}
                        >
                          Anlegen
                        </button>{' '}
                        <button type="button" onClick={() => setTrenntGerade(null)}>
                          Abbrechen
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTrenntGerade(z.releaseId)
                          setNeuerTitel(z.titel)
                        }}
                        disabled={laeuft}
                      >
                        Abtrennen
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {daten.gesamt > SEITE && (
        <p>
          <button
            type="button"
            onClick={() => setOffset(Math.max(0, offset - SEITE))}
            disabled={offset === 0 || laeuft}
          >
            Zurück
          </button>{' '}
          <button
            type="button"
            onClick={() => setOffset(offset + SEITE)}
            disabled={bis >= daten.gesamt || laeuft}
          >
            Weiter
          </button>
        </p>
      )}
    </section>
  )
}
