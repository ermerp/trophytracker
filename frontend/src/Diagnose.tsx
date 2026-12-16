import { Abweichungen } from './Abweichungen'
import { Anzeigewerte } from './Anzeigewerte'
import { Rueckmeldung, type PsnAktionen } from './Automatik'
import type { IgdbStatus } from './api'
import { ANKER } from './einstellungstexte'
import { IgdbHandgriffe, type IgdbAktionen } from './Igdb'

/**
 * Diagnose (Stufe f1l): alles für die Fehlersuche und die seltenen
 * Handgriffe, zugeklappt. Im Alltag braucht es nichts davon; wer von der
 * Glocke über „Verlauf" kommt, landet bei den letzten Cron-Aufrufen, und der
 * Block klappt dabei auf.
 */
export function Diagnose({
  cronVerlauf,
  igdb,
  psn,
  igdbAktionen,
}: {
  cronVerlauf: string[] | null
  igdb: IgdbStatus | null
  psn: PsnAktionen
  igdbAktionen: IgdbAktionen
}) {
  return (
    <section className="diagnose">
      <h2 id="diagnose">Diagnose</h2>
      <p className="wozu">Für die Fehlersuche und seltene Handgriffe. Im Alltag braucht es nichts davon.</p>

      <details className="block" id={ANKER.handgriffe}>
        <summary>Seltene Handgriffe</summary>
        <div>
          <p>
            <button type="button" className="knopf" onClick={() => void psn.neuNormalisieren()} disabled={psn.laeuft}>
              Nur neu auswerten
            </button>{' '}
            Wertet die gespeicherten Trophäenseiten erneut aus, ohne PlayStation zu fragen – nach einer Korrektur an
            der Auswertung.
          </p>
          <Rueckmeldung a={psn} fuer="auswerten" />
          <IgdbHandgriffe status={igdb} a={igdbAktionen} />
        </div>
      </details>

      <Abweichungen />

      <details className="block" id={ANKER.verlauf}>
        <summary>Letzte Cron-Aufrufe</summary>
        <div>
          {cronVerlauf === null ? (
            <p>wird geladen …</p>
          ) : cronVerlauf.length === 0 ? (
            <p className="ruhig">Noch keiner vermerkt.</p>
          ) : (
            <ul className="cron-verlauf">
              {cronVerlauf.map((zeile) => (
                <li key={zeile}>{zeile}</li>
              ))}
            </ul>
          )}
          <p>
            Aufeinanderfolgende Aufrufe derselben Arbeit stehen als eine Zeile da („sync ×5 offset=100→400"), damit
            eine ganze Nacht in den Verlauf passt. Bewegt sich die Zahl dabei nicht, ist der Schritt hängengeblieben.
            Zeilen mit einer Meldung werden nie zusammengefasst.
          </p>
        </div>
      </details>

      <Anzeigewerte />
    </section>
  )
}
