import { Bereich } from './Automatik'
import type { Sicherungsstand } from './einstellungsdaten'
import { ANKER, sicherungStand, sicherungVeraltet } from './einstellungstexte'

/**
 * Sicherung und Export (Abschnitt 14, Use Case 13).
 *
 * Die eigentliche Arbeit macht die wöchentliche GitHub Action; diese Ansicht
 * beantwortet die Frage, ob sie läuft. „Ein Backup, von dem man nicht weiß,
 * ob es läuft, ist kein Backup" (14.2) – deshalb steht das Datum hier und
 * die Warnung im Hinweisblock der Sammlung.
 *
 * Die Downloadlinks sind gewöhnliche `<a href>`: Der Browser hat die
 * Access-Sitzung bereits, ein `fetch` mit anschließendem Blob-Download wäre
 * nur ein Umweg mit mehr Code.
 */

/** Die sieben Listen aus Abschnitt 14.4, mit ihren Anzeigenamen. */
export const CSV_LISTEN: Array<[datei: string, name: string]> = [
  ['sammlung', 'Sammlung'],
  ['wunsch', 'Wunschliste'],
  ['todo', 'To-Do'],
  ['backlog', 'Backlog'],
  ['kauf', 'Kaufliste'],
  ['luecken', 'Lücken'],
  ['trophaeen', 'Trophäen'],
]

/**
 * Seit Stufe f1l ein Bereich wie die der Automatik: Zugeklappt sagt die
 * Zeile, wann die letzte Sicherung lief; aufgeklappt stehen Erklärung und
 * Export. Der Stand kommt von der Seite (`useEinstellungsdaten`).
 */
export function Sicherung({ stand }: { stand: Sicherungsstand | null }) {
  const ausgeblieben = stand !== null && sicherungVeraltet(stand)

  return (
    <section>
      <h2 id="sicherung">Sicherung</h2>
      <div className="bereiche">
        <Bereich
          id={ANKER.backup}
          name="Wöchentliche Sicherung"
          zustand={ausgeblieben ? 'weg' : null}
          stand={stand === null ? 'wird geladen …' : sicherungStand(stand)}
        >
          {ausgeblieben && (
            <p className="hinweis">
              Bleibt sie aus, lässt sie sich auf GitHub unter Actions → „Sicherung" → „Run workflow" von Hand starten.
            </p>
          )}
          <p>
            Eine GitHub Action legt sonntags eine Kopie im privaten Repository <code>trophytracker-backup</code> ab:{' '}
            <code>backup.sql</code> zum Wiedereinspielen und <code>backup.json</code> als lesbare Zweitform. Bleibt sie
            aus, steht das rot an der Glocke.
            {stand?.letzterCommit && ` Letzter Commit ${stand.letzterCommit}.`}
          </p>
          <p>
            <b>Export</b> – CSV mit Semikolon für Excel im deutschen Gebietsschema. Ein leeres Feld heißt „unbekannt",
            nie „0". CSV ist zum Auswerten gedacht, nicht als Sicherung – die Beziehungen zwischen den Tabellen gehen
            dabei verloren.
          </p>
          <ul className="exportliste">
            {CSV_LISTEN.map(([datei, name]) => (
              <li key={datei}>
                <a href={`/api/export/${datei}.csv`}>{name} (CSV)</a>
              </li>
            ))}
            <li>
              <a href="/api/export/backup.json">Vollsicherung (JSON)</a> – alle Fachtabellen, ohne Rohantworten und
              Zugangsdaten
            </li>
          </ul>
        </Bereich>
      </div>
    </section>
  )
}
