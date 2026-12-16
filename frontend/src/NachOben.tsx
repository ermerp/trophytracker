import { useEffect, useRef, useState } from 'react'
import { AB_TIEFE, platzNoetig } from './nachoben'
import { Zeichen } from './Symbole'
import { scrollVerhalten } from './verankertesMenue'

/**
 * Zurück nach oben (Stufe 19).
 *
 * Wunsch des Nutzers vom 22.09.2026: „bei Mobile soll es immer einen kleinen
 * Pfeil geben, um jederzeit wieder ganz nach oben zu scrollen." Bei 431 Titeln
 * ist die Sammlung lang genug, dass der Rückweg sonst Arbeit ist.
 *
 * Der Knopf steht im App-Rahmen und gilt damit in jeder Ansicht. Er erscheint
 * erst ab einer Tiefe, in der er gebraucht wird – vorher wäre er nur ein
 * Punkt, der etwas verdeckt.
 *
 * **Am Seitenende verdeckt er nichts** (Nachtrag f2j): Wo er erscheinen kann,
 * hält `.nach-oben-platz` unter dem letzten Inhalt Platz für ihn. Deshalb
 * steht die Komponente am Ende von `main`, über dessen Polsterung – die
 * rechnet Leiste und sicheren Bereich schon, der Platz nicht noch einmal.
 */

export function NachOben() {
	const [sichtbar, setSichtbar] = useState(false)
	const [platz, setPlatz] = useState(false)
	const platzhalter = useRef<HTMLDivElement>(null)

	useEffect(() => {
		const pruefen = () => setSichtbar(window.scrollY > AB_TIEFE)
		pruefen()
		window.addEventListener('scroll', pruefen, { passive: true })
		return () => window.removeEventListener('scroll', pruefen)
	}, [])

	// Die Seitenhöhe ändert sich mit jeder Ansicht, jedem Laden und jedem
	// Aufklappen – deshalb beobachtet, nicht einmal gemessen.
	useEffect(() => {
		const messen = () =>
			setPlatz(platzNoetig(document.body.offsetHeight, platzhalter.current?.offsetHeight ?? 0, window.innerHeight))
		const waechter = new ResizeObserver(messen)
		waechter.observe(document.body)
		window.addEventListener('resize', messen)
		return () => {
			waechter.disconnect()
			window.removeEventListener('resize', messen)
		}
	}, [])

	return (
		<>
			{platz && <div className="nach-oben-platz" ref={platzhalter} aria-hidden="true" />}
			{sichtbar && (
				<button
					type="button"
					className="nach-oben"
					aria-label="Nach oben"
					title="Nach oben"
					onClick={() => window.scrollTo({ top: 0, behavior: scrollVerhalten() })}
				>
					<Zeichen name="hoch" groesse={20} strich={1.9} />
				</button>
			)}
		</>
	)
}
