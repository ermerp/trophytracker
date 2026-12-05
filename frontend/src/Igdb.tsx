import { useState } from 'react'
import { Link } from 'react-router-dom'
import { anfrage, datumMitJahr, type IgdbStatus } from './api'
import { ZutunZeile } from './Automatik'
import { ANKER, igdbUngesucht, igdbZurPruefung } from './einstellungstexte'

/**
 * IGDB in den Einstellungen (Abschnitt 7.6): Karte unter „Verbindungen" mit
 * Stand und dem, was wartet; die seltenen Handgriffe (auffrischen, erneut
 * suchen, Disc prüfen) stehen seit Stufe f1l unter „Diagnose".
 *
 * Der Abgleich sucht je Aufruf für acht Spiele (10-ms-CPU-Grenze, vier
 * IGDB-Anfragen je Sekunde). Solange `weiter` zurückkommt, ruft diese
 * Ansicht erneut auf – wie beim Trophäen-Sync.
 */

type AbgleichAntwort = {
  status: 'erfolg' | 'laufend' | 'fehler'
  geprueft: number
  verknuepft: number
  vorgeschlagen: number
  ohneTreffer: number
  nochOffen: number
  weiter: boolean
  meldung?: string
}

type AuffrischAntwort = {
  status: 'erfolg' | 'fehler'
  angefragt: number
  aktualisiert: number
  ohneAntwort?: number
  meldung?: string
  seit: string
  nochOffen: number
}
type PhysischAntwort = { status: 'erfolg' | 'fehler'; angefragt: number; gesetzt: number; nochOffen: number; weiter: boolean; meldung?: string }

/** Wo die Rückmeldung steht: an der Karte (Abgleich) oder bei den Handgriffen. */
type Wo = 'karte' | 'handgriffe'

export type IgdbAktionen = {
  laeuft: boolean
  wo: Wo | null
  fortschritt: string | null
  meldung: string | null
  abgleichen: () => Promise<void>
  erneutSuchen: () => Promise<void>
  auffrischen: () => Promise<void>
  discPruefen: () => Promise<void>
}

export function useIgdbAktionen(status: IgdbStatus | null, statusLaden: () => Promise<void>): IgdbAktionen {
  const [laeuft, setLaeuft] = useState(false)
  const [wo, setWo] = useState<Wo | null>(null)
  const [fortschritt, setFortschritt] = useState<string | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)

  async function abgleichen(ort: Wo = 'karte') {
    setWo(ort)
    setLaeuft(true)
    setMeldung(null)
    const summe = { verknuepft: 0, vorgeschlagen: 0, ohneTreffer: 0 }
    try {
      for (let runde = 0; runde < 200; runde++) {
        const a = await anfrage<AbgleichAntwort>('/api/igdb/abgleich', { methode: 'POST' })
        summe.verknuepft += a.verknuepft
        summe.vorgeschlagen += a.vorgeschlagen
        summe.ohneTreffer += a.ohneTreffer
        setFortschritt(`Noch ${a.nochOffen} Spiele … (${summe.verknuepft} verknüpft, ${summe.vorgeschlagen} zur Prüfung)`)
        if (a.status === 'fehler') {
          setMeldung(a.meldung ?? 'Der Abgleich ist fehlgeschlagen.')
          break
        }
        if (!a.weiter) {
          setFortschritt(
            `Fertig: ${summe.verknuepft} verknüpft, ${summe.vorgeschlagen} zur Prüfung, ${summe.ohneTreffer} ohne Treffer.`,
          )
          break
        }
        // Beim Ratenlimit einen Moment Luft lassen.
        if (a.meldung) await new Promise((r) => setTimeout(r, 1500))
      }
    } catch (f) {
      setMeldung(f instanceof Error ? f.message : 'Der Abgleich ist fehlgeschlagen.')
    } finally {
      setLaeuft(false)
      await statusLaden()
    }
  }

  /** Offene Spiele zurueck in die Suche - etwa nach einer verbesserten Regel. */
  async function erneutSuchen() {
    if (!status || !confirm(`${status.zurPruefung} Spiele zur Prüfung erneut bei IGDB suchen? Verknüpfungen und Ablehnungen bleiben.`)) return
    setWo('handgriffe')
    setLaeuft(true)
    setMeldung(null)
    try {
      const a = await anfrage<{ zurueckgesetzt: number }>('/api/igdb/erneut-suchen', { methode: 'POST' })
      setFortschritt(`${a.zurueckgesetzt} Spiele zurückgesetzt.`)
      await statusLaden()
    } catch (f) {
      setMeldung(f instanceof Error ? f.message : 'Zurücksetzen fehlgeschlagen.')
      setLaeuft(false)
      return
    }
    setLaeuft(false)
    await abgleichen('handgriffe')
  }

  /**
   * Ein Durchgang über alle verknüpften Spiele (Nachtrag 18n-b): 50 je
   * Aufruf, bis keines mehr älter ist als der Beginn. Bis dahin holte jeder
   * Klick 50 und sagte jedes Mal dasselbe – für 478 Spiele zehn Klicks ohne
   * sichtbaren Fortschritt.
   */
  async function auffrischen() {
    setWo('handgriffe')
    setLaeuft(true)
    setMeldung(null)
    setFortschritt('Auffrischen …')
    let seit: string | undefined
    let aufgefrischt = 0
    let ohneAntwort = 0
    try {
      for (let runde = 0; runde < 100; runde++) {
        const a = await anfrage<AuffrischAntwort>('/api/igdb/auffrischen', {
          methode: 'POST',
          koerper: seit === undefined ? {} : { seit },
        })
        seit = a.seit
        aufgefrischt += a.aktualisiert
        ohneAntwort += a.ohneAntwort ?? 0
        if (a.nochOffen === 0 || a.angefragt === 0) {
          setFortschritt(
            `Fertig: ${aufgefrischt} ${aufgefrischt === 1 ? 'Spiel' : 'Spiele'} aufgefrischt` +
              (ohneAntwort > 0 ? `, ${ohneAntwort} ohne Antwort von IGDB.` : '.'),
          )
          break
        }
        setFortschritt(`Noch ${a.nochOffen} Spiele … (${aufgefrischt} aufgefrischt)`)
      }
    } catch (f) {
      setMeldung(f instanceof Error ? f.message : 'Auffrischen fehlgeschlagen.')
    } finally {
      setLaeuft(false)
      await statusLaden()
    }
  }

  /**
   * Disc-Fassung aus IGDB (7.6, Stufe 14): 50 Spiele je Aufruf, solange
   * `weiter` gilt. Setzt nur `unbekannt` → `ja`; ein `nein` bleibt.
   */
  async function discPruefen() {
    setWo('handgriffe')
    setLaeuft(true)
    setMeldung(null)
    let gesetzt = 0
    try {
      for (let runde = 0; runde < 100; runde++) {
        const a = await anfrage<PhysischAntwort>('/api/igdb/physisch', { methode: 'POST' })
        gesetzt += a.gesetzt
        setFortschritt(`Noch ${a.nochOffen} Spiele … (${gesetzt} Disc-Fassungen belegt)`)
        if (a.status === 'fehler') {
          setMeldung(a.meldung ?? 'Die Prüfung ist fehlgeschlagen.')
          break
        }
        if (!a.weiter) {
          setFortschritt(`Disc-Fassungen geprüft: ${gesetzt} Releases neu als „ja" belegt.`)
          break
        }
      }
    } catch (f) {
      setMeldung(f instanceof Error ? f.message : 'Prüfung fehlgeschlagen.')
    } finally {
      setLaeuft(false)
      await statusLaden()
    }
  }

  return { laeuft, wo, fortschritt, meldung, abgleichen: () => abgleichen('karte'), erneutSuchen, auffrischen, discPruefen }
}

function IgdbRueckmeldung({ a, fuer }: { a: IgdbAktionen; fuer: Wo }) {
  if (a.wo !== fuer) return null
  // Direkt unter den Knöpfen (Nachtrag 18n-b): Unter dem Erklärtext lag
  // die Rückmeldung bei 360 px hinter der unteren Leiste.
  return (
    <>
      {a.fortschritt && <p role="status">{a.fortschritt}</p>}
      {a.meldung && <p role="alert">{a.meldung}</p>}
    </>
  )
}

/** Die Karte unter „Verbindungen" (Stufe f1l). */
export function IgdbKarte({ status, a }: { status: IgdbStatus | null; a: IgdbAktionen }) {
  const zustand = status === null ? '' : status.zugangsdaten ? 'ok' : 'weg'
  const ungesucht = status?.zugangsdaten ? igdbUngesucht(status.ungeprueft) : null
  const pruefung = status ? igdbZurPruefung(status.zurPruefung) : null

  return (
    <section className={`karte zugang ${zustand}`.trim()} id={ANKER.igdb}>
      <h2>IGDB</h2>
      {status === null ? (
        <p className="still zugangsatz">wird geladen …</p>
      ) : (
        <>
          <div className="zugangkopf">
            <span className="punkt" />
            <span className="zugangwort">{status.zugangsdaten ? 'Verbunden' : 'Nicht eingerichtet'}</span>
          </div>
          {status.zugangsdaten ? (
            <p className="still zugangsatz">
              Liefert Cover, Wertungen, Erscheinungsdatum und Hinweise auf eine Disc-Fassung. Eindeutige Treffer
              verknüpft die App selbst.
            </p>
          ) : (
            <p className="still zugangsatz">
              Die Secrets <code>IGDB_CLIENT_ID</code> und <code>IGDB_CLIENT_SECRET</code> fehlen – siehe README. Ohne sie
              bleiben Cover und Wertungen „unbekannt"; die übrige Anwendung läuft.
            </p>
          )}
          <div className="fakten">
            <span>Verknüpft</span>
            <b>
              {status.verknuepft} von {status.gesamt}
            </b>
            <span>Kein IGDB-Eintrag</span>
            <b>{status.abgelehnt}</b>
            <span>Zuletzt aufgefrischt</span>
            <b>{status.letzteAktualisierung ? datumMitJahr(status.letzteAktualisierung) : 'noch nie'}</b>
            <span>Disc-Fassung belegt</span>
            <b>{status.discBelegt} Releases</b>
          </div>
          <ZutunZeile zutun={ungesucht}>
            <button type="button" className="knopf betont" onClick={() => void a.abgleichen()} disabled={a.laeuft}>
              Jetzt suchen
            </button>
          </ZutunZeile>
          <ZutunZeile zutun={pruefung}>
            <Link className="knopf" to="/igdb">
              Zuordnen
            </Link>
          </ZutunZeile>
          {!ungesucht && !pruefung && status.zugangsdaten && (
            <p className="still zugangsatz">Nichts offen – jedes Spiel ist gesucht und entschieden.</p>
          )}
          <IgdbRueckmeldung a={a} fuer="karte" />
        </>
      )}
    </section>
  )
}

/**
 * Die seltenen IGDB-Handgriffe unter „Diagnose": ein Knopf, wo es etwas zu
 * tun gibt, sonst ein Satz, wann man ihn braucht – keine gesperrten Knöpfe
 * mehr (Entscheidung des Nutzers vom 04.12.2026).
 */
export function IgdbHandgriffe({ status, a }: { status: IgdbStatus | null; a: IgdbAktionen }) {
  const bereit = !!status?.zugangsdaten
  return (
    <>
      <p>
        {bereit && status.verknuepft > 0 ? (
          <button type="button" className="knopf" onClick={() => void a.auffrischen()} disabled={a.laeuft}>
            Metadaten auffrischen
          </button>
        ) : (
          <b>Metadaten auffrischen</b>
        )}{' '}
        Holt Wertung, Cover und Datum aller {status?.verknuepft ?? 'verknüpften'}
        {status ? ' verknüpften' : ''} Spiele sofort, 50 auf einmal; nachts geschieht das ohnehin wöchentlich.
      </p>
      <p>
        {bereit && status.zurPruefung > 0 ? (
          <button type="button" className="knopf" onClick={() => void a.erneutSuchen()} disabled={a.laeuft}>
            Offene erneut suchen
          </button>
        ) : (
          <b>Offene erneut suchen</b>
        )}{' '}
        Sucht die Spiele zur Prüfung noch einmal – sinnvoll, wenn die Suchregel besser geworden ist.
        {bereit && status.zurPruefung === 0 && ' Gerade keines offen; der Knopf erscheint, sobald es welche gibt.'}
      </p>
      <p>
        {bereit && status.discOffen > 0 ? (
          <button type="button" className="knopf" onClick={() => void a.discPruefen()} disabled={a.laeuft}>
            Disc-Fassungen prüfen
          </button>
        ) : (
          <b>Disc-Fassungen prüfen</b>
        )}{' '}
        Fragt IGDBs Händlereinträge ab und setzt „Disc-Fassung: ja", wo ein physischer Eintrag zur Plattform existiert
        – nie „nein", das bleibt deine Entscheidung. Geprüfte Spiele kommen nach 30 Tagen wieder dran, nachts
        geschieht das von selbst. Ergebnis: <Link to="/luecken">Lücken</Link>.
        {bereit && status.discOffen === 0 && ' Gerade keines fällig; der Knopf erscheint, sobald etwas fällig ist.'}
      </p>
      {!bereit && status !== null && <p>Ohne IGDB-Zugangsdaten ruhen alle drei.</p>}
      <IgdbRueckmeldung a={a} fuer="handgriffe" />
    </>
  )
}
