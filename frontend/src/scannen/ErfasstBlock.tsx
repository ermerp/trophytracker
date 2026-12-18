import { Link } from 'react-router-dom'
import { erledigtText } from '../api'
import { PlattformChip } from '../SpielTeile'
import { erfasstText } from '../scanner'
import { Cover, WeiteresSpiel } from './Kartenteile'
import type { ErfasstKarte } from './typen'

/** Fall 4: knapp – die Kamera läuft schon weiter, der Block bleibt bis zum nächsten Code. */
export function ErfasstBlock({
  k,
  laeuft,
  onZurueck,
  onBacklog,
  onWeitere,
}: {
  k: ErfasstKarte
  laeuft: boolean
  onZurueck: () => void
  onBacklog: () => void
  onWeitere: () => void
}) {
  const erledigt = k.discs.flatMap((d) => d.absichtenErledigt)
  const backlog = k.discs.some((d) => d.absichtenErledigt.length > 0 && !d.aufListe)
  return (
    <section className="scan-erfasst" aria-label="Erfasst">
      <Cover bild={k.bild} klein />
      <div className="scan-erfasst-text">
        <p className="scan-erfasst-titel">
          {k.discs.map((d, i) => (
            <span key={d.releaseId}>
              {i > 0 && <span className="scan-still">+ </span>}
              {d.spiel ? <Link to={`/spiel/${d.spiel.spielId}`}>{d.spiel.titel}</Link> : `Release ${d.releaseId}`}
              {d.spiel && (i === k.discs.length - 1 || d.spiel.plattform !== k.discs[i + 1]?.spiel?.plattform) && <PlattformChip plattform={d.spiel.plattform} />}
              {i < k.discs.length - 1 && ' '}
            </span>
          ))}
        </p>
        <p className="scan-aussage erfasst" role="status">
          {erfasstText(k.discs)}
          {erledigt.length > 0 && ` ${erledigtText(erledigt)}`}
        </p>
        {backlog && (
          <button type="button" className="scan-link" disabled={laeuft} onClick={onBacklog}>ins Backlog übernehmen</button>
        )}
        <WeiteresSpiel laeuft={laeuft} onClick={onWeitere} />
      </div>
      <button type="button" className="knopf" disabled={laeuft} onClick={onZurueck}>Rückgängig</button>
    </section>
  )
}
