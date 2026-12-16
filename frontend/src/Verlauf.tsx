import { QUELLETEXT, type Ereignis, zeitpunkt } from './api'

/**
 * Der Verlauf im Spieldetail (Abschnitt 8.5): Zeit und Quelle klein, darunter
 * der Satz vom Server. Das Spiel steht schon in der Überschrift. Die Ansicht
 * „Änderungen" nimmt seit Nachtrag f2i die Zeile des Feeds (`FeedZeile.tsx`).
 */
export function Verlauf({ ereignisse }: { ereignisse: Ereignis[] }) {
  return (
    <ul className="verlauf">
      {ereignisse.map((e) => (
        <li key={e.id}>
          <span className="wann">
            {zeitpunkt(e.zeitpunkt)} · {QUELLETEXT[e.quelle]}
          </span>
          {e.text}
          {e.zusatz && <span className="ruhig"> · {e.zusatz}</span>}
        </li>
      ))}
    </ul>
  )
}
