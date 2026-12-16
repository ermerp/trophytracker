import { QUELLENTEXT, STATUSTEXT } from '../api'
import { PlattformChip, SchnittMarke } from '../SpielTeile'
import { Zeichen } from '../Symbole'
import type { Release } from './typen'

/**
 * Ein Release, das neben einem gespielten oder gewollten steht und selbst
 * keins von beidem ist (f2l): eine Zeile mit dem Nötigsten, ein Tipp klappt
 * die ganze Karte auf.
 */
export function ReleaseZeile({ release: r, onAufklappen }: { release: Release; onAufklappen: () => void }) {
  const besitz = [r.exemplare.length > 0 ? 'Disc' : null, ...new Set(r.digital.map((d) => QUELLENTEXT[d.quelle]))].filter((x) => x !== null)
  return (
    <button type="button" className="karte releasezeile" aria-expanded={false} onClick={onAufklappen}>
      <PlattformChip plattform={r.plattform} gross />
      <span className="still">
        {besitz.length > 0 ? besitz.join(', ') : 'nicht im Besitz'} · {STATUSTEXT[r.bewertung?.status ?? 'nicht_gespielt']}
      </span>
      {r.geschnitten && <SchnittMarke />}
      <span className="pfeil">
        <Zeichen name="winkel" groesse={14} strich={2.1} />
      </span>
    </button>
  )
}
