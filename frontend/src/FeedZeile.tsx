import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { QUELLETEXT, type EreignisQuelle } from './api'

/** Was eine Zeile zeigt – im Feed wie im Änderungsprotokoll. */
type Zeile = {
	quelle: EreignisQuelle
	titel: string
	/** null, wenn kein Spiel (mehr) dahintersteht – dann ohne Link. */
	spielId: number | null
	text: string
	/** Nachtrag f1c: die übrigen Schritte eines Vorgangs. */
	zusatz?: string | null
}

/**
 * Eine Zeile in einem `.feed` (`dashboard.css`): Quelle als Pille, Titel,
 * Satz, rechts der Zeitpunkt. Geteilt von „Neu" auf Start und der Ansicht
 * „Änderungen" (Nachtrag f2i); `wann` gibt der Aufrufer, weil der Feed nur
 * den Tag nennt und das Protokoll auch die Uhrzeit.
 */
export function FeedZeile({ zeile, wann, ueberzaehlig }: { zeile: Zeile; wann: ReactNode; ueberzaehlig?: boolean }) {
	return (
		<div className={ueberzaehlig ? 'zeile ueberzaehlig' : 'zeile'}>
			<span className={`qpille q-${zeile.quelle}`}>{QUELLETEXT[zeile.quelle]}</span>
			<span className="text">
				{zeile.spielId ? (
					<Link to={`/spiel/${zeile.spielId}`}>
						<b>{zeile.titel}</b>
					</Link>
				) : (
					<b>{zeile.titel}</b>
				)}
				<br />
				{zeile.text}
				{zeile.zusatz && <span className="ruhig"> · {zeile.zusatz}</span>}
			</span>
			<span className="wann">{wann}</span>
		</div>
	)
}
