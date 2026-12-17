import { useCallback, useEffect, useState } from 'react'
import { anfrage, fehlersatz } from './api'
import { alleUebernehmen } from './zuordnunglauf'

/**
 * Zuordnung: aus Trophäenlisten werden Spiele und Releases.
 *
 * Nichts wird ohne Bestätigung geschrieben (Abschnitt 7.2). Die Vorschläge
 * gruppieren nach normalisiertem Titel – GTA V erscheint als *ein* Spiel mit
 * drei Releases, nicht als drei Spiele.
 */

const SEITE = 20

type ReleaseVorschlag = {
  npCommunicationId: string
  rohTitel: string
  plattformRoh: string
  vorschlag: string | null
  alternativen: string[]
  geteilt: boolean
  fortschritt: number
  hatPlatin: boolean
  symbol: string | null
  struktur: string
  titelVorschlag: string
}

type Gruppe = {
  schluessel: string
  titel: string
  releases: ReleaseVorschlag[]
  hinweis?: string
}

type Antwort = { gesamt: number; listenOffen: number; gruppen: Gruppe[] }

/** Lokale Änderungen an einer Gruppe, bis sie bestätigt wird. */
type Entwurf = { titel: string; plattformen: Record<string, string> }

/**
 * Übersprungene Gruppen überdauern das Neuladen.
 *
 * Ohne das würde eine bewusst übersprungene Gruppe nach dem nächsten
 * „Alle übernehmen" unmarkiert wieder auftauchen und beim übernächsten Klick
 * doch übernommen – die Entscheidung wäre still überfahren. Bei 415 Gruppen
 * über mehrere Sitzungen ist das kein Randfall.
 */
const SPEICHER = 'trophytracker.zuordnung.uebersprungen'

function ladeUebersprungen(): Set<string> {
  try {
    const roh = localStorage.getItem(SPEICHER)
    return new Set(roh ? (JSON.parse(roh) as string[]) : [])
  } catch {
    return new Set()
  }
}

function merkeUebersprungen(werte: Set<string>) {
  try {
    localStorage.setItem(SPEICHER, JSON.stringify([...werte]))
  } catch {
    // Privater Modus oder gesperrter Speicher: dann eben nur für diese Sitzung.
  }
}

export function Zuordnung() {
  const [daten, setDaten] = useState<Antwort | null>(null)
  const [entwuerfe, setEntwuerfe] = useState<Record<string, Entwurf>>({})
  const [uebersprungen, setUebersprungenRoh] = useState<Set<string>>(ladeUebersprungen)
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [ladefehler, setLadefehler] = useState<string | null>(null)
  /** Titel je Liste, wenn sie einzeln angelegt wird. */
  const [eigenTitel, setEigenTitel] = useState<Record<string, string>>({})

  const setUebersprungen = useCallback((werte: Set<string>) => {
    setUebersprungenRoh(werte)
    merkeUebersprungen(werte)
  }, [])

  const laden = useCallback(async () => {
    let a: Antwort
    try {
      a = await anfrage<Antwort>(`/api/zuordnung/offen?limit=${SEITE}`)
      setLadefehler(null)
    } catch (f) {
      setLadefehler(fehlersatz(f, 'Laden fehlgeschlagen.'))
      return
    }
    setDaten(a)
    setEntwuerfe(
      Object.fromEntries(
        a.gruppen.map((g) => [
          g.schluessel,
          {
            titel: g.titel,
            plattformen: Object.fromEntries(
              g.releases.map((r) => [r.npCommunicationId, r.vorschlag ?? '']),
            ),
          },
        ]),
      ),
    )
  }, [])

  useEffect(() => {
    void laden()
  }, [laden])

  /** Legt die Gruppe an; `false`, wenn keine Plattform gewählt ist. Ein Fehler wird geworfen. */
  async function uebernehmen(gruppe: Gruppe): Promise<boolean> {
    const entwurf = entwuerfe[gruppe.schluessel]
    const releases = gruppe.releases
      .map((r) => ({
        npCommunicationId: r.npCommunicationId,
        plattform: entwurf.plattformen[r.npCommunicationId],
      }))
      .filter((r) => r.plattform !== '')

    if (releases.length === 0) return false

    await anfrage('/api/zuordnung/gruppe', { methode: 'POST', koerper: { titel: entwurf.titel, releases } })
    return true
  }

  /**
   * Nach einem Abbruch die schon übernommenen Gruppen selbst aus der Liste
   * nehmen statt neu zu laden: Ohne Verbindung käme der gespeicherte Stand
   * von vorher, und sie stünden wieder da.
   */
  function entferne(weg: readonly Gruppe[]) {
    const schluessel = new Set(weg.map((g) => g.schluessel))
    setDaten(
      (d) =>
        d && {
          gesamt: d.gesamt - weg.length,
          listenOffen: d.listenOffen - weg.reduce((n, g) => n + g.releases.length, 0),
          gruppen: d.gruppen.filter((g) => !schluessel.has(g.schluessel)),
        },
    )
  }

  /**
   * Eine einzelne Liste als eigenes Spiel anlegen.
   *
   * Nötig, wenn eine Gruppe doch verschiedene Spiele enthält – „Game of
   * Thrones" ist auf PS3 das Cyanide-Rollenspiel und auf PS4 die
   * Telltale-Serie. Die Trophäenstrukturen verraten es, entscheiden kann es
   * nur der Nutzer.
   */
  async function alsEigenesSpiel(gruppe: Gruppe, release: ReleaseVorschlag) {
    const titel = eigenTitel[release.npCommunicationId] ?? release.titelVorschlag
    const plattform = entwuerfe[gruppe.schluessel]?.plattformen[release.npCommunicationId]
    if (!titel.trim() || !plattform) return

    setLaeuft(true)
    setMeldung(null)
    try {
      await anfrage('/api/zuordnung/gruppe', {
        methode: 'POST',
        koerper: { titel: titel.trim(), releases: [{ npCommunicationId: release.npCommunicationId, plattform }] },
      })
      setMeldung(`Angelegt: ${titel.trim()}`)
      await laden()
    } catch (f) {
      setMeldung(fehlersatz(f, 'Anlegen fehlgeschlagen.'))
    } finally {
      setLaeuft(false)
    }
  }

  async function einzeln(gruppe: Gruppe) {
    setLaeuft(true)
    setMeldung(null)
    try {
      if (await uebernehmen(gruppe)) await laden()
    } catch (f) {
      setMeldung(`${entwuerfe[gruppe.schluessel].titel}: ${fehlersatz(f, 'Übernahme fehlgeschlagen.')}`)
    } finally {
      setLaeuft(false)
    }
  }

  async function alle() {
    if (!daten) return
    setLaeuft(true)
    setMeldung(null)
    // Mit dem Titel aus dem Feld: Ihn sieht der Nutzer, nicht den Vorschlag.
    const offen = daten.gruppen
      .filter((g) => !uebersprungen.has(g.schluessel))
      .map((gruppe) => ({ gruppe, titel: entwuerfe[gruppe.schluessel].titel }))
    const ergebnis = await alleUebernehmen(offen, ({ gruppe }) => uebernehmen(gruppe))
    setMeldung(ergebnis.meldung)
    // Markierungen bleiben bewusst stehen: Sie sind eine Entscheidung,
    // keine Ansicht.
    if (ergebnis.abgebrochen) entferne(ergebnis.uebernommen.map((u) => u.gruppe))
    else await laden()
    setLaeuft(false)
  }

  function setzeTitel(schluessel: string, titel: string) {
    setEntwuerfe((v) => ({ ...v, [schluessel]: { ...v[schluessel], titel } }))
  }

  function setzePlattform(schluessel: string, np: string, plattform: string) {
    setEntwuerfe((v) => ({
      ...v,
      [schluessel]: {
        ...v[schluessel],
        plattformen: { ...v[schluessel].plattformen, [np]: plattform },
      },
    }))
  }

  const fehlerzeile = ladefehler && <p role="alert" className="auffaellig">{ladefehler}</p>

  if (!daten) return <section><h2>Zuordnung</h2>{fehlerzeile || <p>wird geladen …</p>}</section>

  if (daten.gesamt === 0) {
    return (
      <section>
        <h2>Zuordnung</h2>
        <p className="ruhig">Alle Trophäenlisten sind zugeordnet.</p>
      </section>
    )
  }

  return (
    <section>
      <h2>Zuordnung</h2>
      <p>
        Noch <strong>{daten.gesamt}</strong> Gruppen aus {daten.listenOffen} Trophäenlisten.
        Eine Gruppe wird ein Spiel mit je einem Release pro Liste.
      </p>
      <p>
        <button type="button" onClick={() => void alle()} disabled={laeuft}>
          Alle auf dieser Seite übernehmen
        </button>{' '}
        {uebersprungen.size > 0 && (
          <>
            <button type="button" onClick={() => setUebersprungen(new Set())} disabled={laeuft}>
              {uebersprungen.size} Markierungen zurücksetzen
            </button>
          </>
        )}
      </p>
      <p className="zeile">
        Enthält eine Gruppe verschiedene Spiele, lege die Listen mit „Einzeln anlegen"
        getrennt an – der Titel je Zeile ist änderbar.
      </p>
      <p className="zeile">
        Übersprungene Gruppen bleiben unzugeordnet und werden von „Alle übernehmen"
        ausgelassen – auch nach dem Neuladen.
      </p>
      {fehlerzeile}
      {meldung && <p role="status">{meldung}</p>}

      <ul className="gruppen">
        {daten.gruppen.map((g) => {
          const entwurf = entwuerfe[g.schluessel]
          if (!entwurf) return null
          const weg = uebersprungen.has(g.schluessel)

          return (
            <li key={g.schluessel} className={weg ? 'uebersprungen' : undefined}>
              <input
                type="text"
                value={entwurf.titel}
                onChange={(e) => setzeTitel(g.schluessel, e.target.value)}
                aria-label="Spieltitel"
              />
              {g.hinweis && <p className="hinweis">{g.hinweis}</p>}

              <table>
                <tbody>
                  {g.releases.map((r) => (
                    <tr key={r.npCommunicationId}>
                      <td>{r.rohTitel}</td>
                      <td>{r.fortschritt} %{r.hatPlatin && ' · Platin'}</td>
                      <td>{r.struktur}</td>
                      <td>
                        {r.alternativen.length > 1 ? (
                          <select
                            value={entwurf.plattformen[r.npCommunicationId]}
                            onChange={(e) =>
                              setzePlattform(g.schluessel, r.npCommunicationId, e.target.value)
                            }
                            aria-label={`Plattform für ${r.rohTitel}`}
                          >
                            {r.alternativen.map((p) => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                        ) : (
                          (r.vorschlag ?? '—')
                        )}
                        {r.geteilt && (
                          <span className="zeile"> geteilte Liste: {r.plattformRoh}</span>
                        )}
                      </td>
                      <td>
                        {g.releases.length > 1 && (
                          <>
                            <input
                              type="text"
                              value={eigenTitel[r.npCommunicationId] ?? r.titelVorschlag}
                              onChange={(e) =>
                                setEigenTitel((v) => ({
                                  ...v,
                                  [r.npCommunicationId]: e.target.value,
                                }))
                              }
                              aria-label={`Eigener Titel für ${r.rohTitel}`}
                            />{' '}
                            <button
                              type="button"
                              onClick={() => alsEigenesSpiel(g, r)}
                              disabled={laeuft || weg}
                            >
                              Einzeln anlegen
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <button type="button" onClick={() => einzeln(g)} disabled={laeuft || weg}>
                Übernehmen
              </button>{' '}
              <button
                type="button"
                onClick={() => {
                  const neu = new Set(uebersprungen)
                  if (weg) neu.delete(g.schluessel)
                  else neu.add(g.schluessel)
                  setUebersprungen(neu)
                }}
                disabled={laeuft}
              >
                {weg ? 'Doch übernehmen' : 'Überspringen'}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
