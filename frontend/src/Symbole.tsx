/**
 * Der eigene Zeichensatz (Stufe 19).
 *
 * Keine Icon-Bibliothek: Bei einer fremden müsste jedes Zeichen einzeln gegen
 * die Markenregel geprüft werden (Abschnitt 13), und der Satz ist klein genug,
 * um ihn zu zeichnen. Alle Zeichen liegen auf 24 × 24, tragen `currentColor`
 * und eine Strichstärke – so nehmen sie die Farbe ihres Elternteils an.
 *
 * Gefüllt wird nur, wo die Füllung eine Aussage ist: ein erspieltes Platin,
 * ein gesetzter Favorit. Alles andere bleibt Umriss.
 */

export const ZEICHEN = {
	haus: '<path d="M3.5 10.6 12 3.5l8.5 7.1"/><path d="M6 9.9V20h12V9.9"/>',
	raster:
		'<rect x="3.6" y="3.6" width="7" height="7" rx="1.6"/><rect x="13.4" y="3.6" width="7" height="7" rx="1.6"/>' +
		'<rect x="3.6" y="13.4" width="7" height="7" rx="1.6"/><rect x="13.4" y="13.4" width="7" height="7" rx="1.6"/>',
	zeile:
		'<path d="M8.5 6h11M8.5 12h11M8.5 18h11"/>' +
		'<path d="M4.4 6h.01M4.4 12h.01M4.4 18h.01" stroke-width="2.6"/>',
	stern: '<path d="M12 3.8l2.55 5.2 5.75.84-4.16 4.05 1 5.73L12 16.9l-5.14 2.72 1-5.73-4.16-4.05 5.75-.84z"/>',
	haken: '<path d="M4.8 12.6l4.9 4.9 9.5-10.6"/>',
	lupe: '<circle cx="10.6" cy="10.6" r="6.6"/><path d="M15.4 15.4 21 21"/>',
	// Ein echtes Zahnrad mit acht Zaehnen. Die erste Fassung hatte Speichen um
	// einen Kreis und sah aus wie eine Sonne (Nutzer, 23.09.2026).
	zahnrad:
		'<path d="M19.03 10.05L21.55 10.32L21.55 13.68L19.03 13.95L18.35 15.59L19.95 17.56L17.56 19.95L15.59 18.35' +
		'L13.95 19.03L13.68 21.55L10.32 21.55L10.05 19.03L8.41 18.35L6.44 19.95L4.05 17.56L5.65 15.59L4.97 13.95' +
		'L2.45 13.68L2.45 10.32L4.97 10.05L5.65 8.41L4.05 6.44L6.44 4.05L8.41 5.65L10.05 4.97L10.32 2.45L13.68 2.45' +
		'L13.95 4.97L15.59 5.65L17.56 4.05L19.95 6.44L18.35 8.41Z"/><circle cx="12" cy="12" r="3.1"/>',
	disc: '<circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="2.5"/>',
	// Die Disc mit gestricheltem Ring: eine Recherche, die keine Tendenz hat
	// (Nachtrag f1r, Prototyp vom 09.12.2026).
	discOffen: '<circle cx="12" cy="12" r="8.4" pathLength="40" stroke-dasharray="3 2.2"/><circle cx="12" cy="12" r="2.5"/>',
	wolke:
		'<path d="M7.4 17.2a3.9 3.9 0 0 1 .3-7.7 5.1 5.1 0 0 1 9.8 1.1 3.4 3.4 0 0 1 .2 6.6"/>' +
		'<path d="M12 10.8v7.4m0 0-2.5-2.5M12 18.2l2.5-2.5"/>',
	// PS Plus: dieselbe Wolke wie der Kauf, aber mit einem Kreuz statt des
	// Pfeils – digital, und zwar ueber das Abo. Bis zum 27.09.2026 stand hier
	// ein fettes Kreuz allein; in der Release-Karte des Spieldetails sitzt es
	// seit Stufe 19c in einem Knopf neben „Disc erfassen" und las sich dort wie
	// ein Plus zum Hinzufuegen (Entscheidung des Nutzers, aus sechs Varianten).
	// Kauf und Abo sind damit verwandte Zeichen statt zweier fremder Bilder.
	psplus:
		'<path d="M7.4 17.2a3.9 3.9 0 0 1 .3-7.7 5.1 5.1 0 0 1 9.8 1.1 3.4 3.4 0 0 1 .2 6.6"/>' +
		'<path d="M12 11.2v7M8.5 14.7h7"/>',
	pokal:
		'<path d="M8 4.2h8v4.4a4 4 0 0 1-8 0z"/><path d="M8 5.4H5.4v1.7a3.6 3.6 0 0 0 2.9 3.5"/>' +
		'<path d="M16 5.4h2.6v1.7a3.6 3.6 0 0 1-2.9 3.5"/><path d="M12 12.6v3.3"/>' +
		'<path d="M8.4 19.8h7.2l-.9-3.1H9.3z"/>',
	hoch: '<path d="M12 19.2V5.4m0 0-5.6 5.6M12 5.4l5.6 5.6"/>',
	zurueck: '<path d="M19 12H5.4m0 0 5.6-5.6M5.4 12l5.6 5.6"/>',
	barcode: '<path d="M4 5.5v13M7.4 5.5v13M10.8 5.5v9M14.2 5.5v13M17.6 5.5v9M20.4 5.5v13"/>',
	muell: '<path d="M4.6 6.6h14.8M9.2 6.6V4.4h5.6v2.2M6.6 6.6l1 12.9h8.8l1-12.9"/>',
	kreuz: '<path d="M6.4 6.4 17.6 17.6M17.6 6.4 6.4 17.6"/>',
	// Drei Punkte: alles Seltene eines Ortes an einer Stelle (Stufe 19c).
	mehr: '<circle cx="5.4" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.6" cy="12" r="1.3"/>',
	stift: '<path d="M4 20h4L18.6 9.4l-4-4L4 16z"/><path d="M13.9 6.1l4 4"/>',
	plus: '<path d="M12 5.4v13.2M5.4 12h13.2"/>',
	durchgespielt: '<circle cx="12" cy="12" r="8.4"/><path d="M8.2 12.3l2.9 2.9 5.1-5.9"/>',
	abgebrochen: '<circle cx="12" cy="12" r="8.4"/><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6"/>',
	umhaengen: '<path d="M12 4.2v9.8m0 0-3.4-3.4M12 14l3.4-3.4"/><path d="M5.2 16.4v3.4h13.6v-3.4"/>',
	oeffnen: '<path d="M4.4 12h9.4m0 0-3.4-3.4M13.8 12l-3.4 3.4"/><path d="M15.6 4.6h4v14.8h-4"/>',
	winkel: '<path d="M9 5.4 15.6 12 9 18.6"/>',
	filter: '<path d="M4 7.2h9M19.4 7.2h.6M4 12h3.4M11.8 12h8.2M4 16.8h8.2M17 16.8h3"/>' +
		'<circle cx="16" cy="7.2" r="2.1"/><circle cx="9.6" cy="12" r="2.1"/><circle cx="14.8" cy="16.8" r="2.1"/>',
	// Stufe 24: die Sammlung als Regal – Huellenruecken unterschiedlicher Hoehe,
	// der letzte lehnt. Aus vier Ideen gewaehlt (Nutzer, 07.11.2026); das
	// Raster bleibt fuer den Umschalter "Kacheln", dort heisst es genau das.
	regal:
		'<path d="M3 20.4h18"/><rect x="4.2" y="6" width="3" height="14.4" rx=".6"/>' +
		'<rect x="7.8" y="4.2" width="3" height="16.2" rx=".6"/><rect x="11.4" y="7.2" width="3" height="13.2" rx=".6"/>' +
		'<rect x="15.36" y="5.4" width="3" height="15" rx=".6" transform="rotate(14 16.8 20.4)"/>' +
		'<path d="M5.7 8.4v2.4M9.3 6.6v2.4M12.9 9.6v2.4"/>',
	// Stufe 19a: die offenen Posten des Dashboards. Eigene Zeichnung wie alle
	// anderen; eine Glocke ist kein geschuetztes Zeichen.
	glocke:
		'<path d="M12 3.6a5.6 5.6 0 0 0-5.6 5.6c0 4.2-1.3 5.6-1.9 6.3-.3.3-.1.9.4.9h14.2' +
		'c.5 0 .7-.6.4-.9-.6-.7-1.9-2.1-1.9-6.3A5.6 5.6 0 0 0 12 3.6z"/>' +
		'<path d="M10.1 19.1a2 2 0 0 0 3.8 0"/>',
	// Stufe f2c: die Reiter Kaufliste, Luecken und Backlog tragen am Desktop
	// ein Zeichen wie ihre Hauptseiten (Wunschliste: Stern, To-Do: Klemmbrett).
	// Alle vier dieses Blocks gewaehlt vom Nutzer am 15.11.2026 aus einem
	// Vorschlagsblatt.
	// Kaufliste: ein Einkaufswagen (K1).
	wagen: '<path d="M2.8 4.6h2.4l2.3 10.4h10.4l2.3-7.6H5.8"/><circle cx="9" cy="18.8" r="1.5"/><circle cx="16.6" cy="18.8" r="1.5"/>',
	// Luecken: eine einzelne gestrichelte Huelle – die Disc, die fehlt (L2).
	luecke: '<rect x="5.2" y="3.4" width="13.6" height="17.2" rx="1.6" pathLength="54" stroke-dasharray="2 3.4"/>',
	// Backlog: eine Sanduhr – was wartet (B2).
	sanduhr:
		'<path d="M6 4.4h12M6 19.6h12"/><path d="M7.6 4.4v1.8c0 2.6 4.4 4.6 4.4 5.8s-4.4 3.2-4.4 5.8v1.8M16.4 4.4v1.8c0 2.6-4.4 4.6-4.4 5.8s4.4 3.2 4.4 5.8v1.8"/><path d="M10.2 17.6h3.6"/>',
	// To-Do: ein Klemmbrett mit Haken (Nachtrag f2k, gewaehlt vom Nutzer am
	// 16.12.2026 aus vier Vorschlaegen) – in Leiste, Reiter und am Knopf
	// „auf To-Do". Der einfache Haken heisst „erledigt", „gewaehlt", „gesehen".
	klemmbrett: '<path d="M8.6 5H5.8v15.2h12.4V5h-2.8"/><path d="M8.6 3.4h6.8v3.4H8.6z"/><path d="M8.8 13.2l2.4 2.4 4.2-4.8"/>',
	// Spiel anlegen: eine Huelle mit Ruecken, ein Plus darin (A1) – in der
	// Kopfzeile der Sammlung neben dem Barcode.
	anlegen: '<rect x="5" y="3.4" width="14" height="17.2" rx="1.6"/><path d="M8 3.4v17.2"/><path d="M13.5 8.8v6.4M10.3 12h6.4"/>',
} as const

export type ZeichenName = keyof typeof ZEICHEN

type Props = {
	name: ZeichenName
	/** Kantenlänge in Pixeln; 22 passt in einen 44-px-Knopf. */
	groesse?: number
	/** Füllt die Form in derselben Farbe – nur für „das ist erreicht". */
	gefuellt?: boolean
	strich?: number
	className?: string
}

/**
 * Ein Zeichen. `aria-hidden`, weil die Bedeutung immer am Elternteil steht –
 * als sichtbarer Text oder als `aria-label` des Knopfes.
 */
export function Zeichen({ name, groesse = 22, gefuellt = false, strich = 1.7, className }: Props) {
	return (
		<svg
			className={className}
			width={groesse}
			height={groesse}
			viewBox="0 0 24 24"
			fill={gefuellt ? 'currentColor' : 'none'}
			stroke="currentColor"
			strokeWidth={strich}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
			dangerouslySetInnerHTML={{ __html: ZEICHEN[name] }}
		/>
	)
}

/**
 * Die vier Trophäenstufen als Gruppe (Stufe 24, Kachel „Trophäen" auf dem
 * Dashboard): Platin groß im Hintergrund, Silber links und Bronze rechts
 * leicht dahinter, Gold vorn in der Mitte (Wunsch des Nutzers vom
 * 07.11.2026, Variante 4 von zweien). Es ist unser eigener Pokal, nie Sonys
 * Formen (Abschnitt 13).
 *
 * Jeder Pokal trägt eine Füllung in der Farbe seines Grundes und verdeckt so,
 * was hinter ihm steht – ohne sie liefen die Linien ineinander. Der Grund ist
 * deshalb ein Parameter: Wer die Gruppe auf eine andere Fläche stellt, gibt
 * deren Token mit.
 */
export function PokalGruppe({ hoehe = 40, grund = 'var(--flaeche)' }: { hoehe?: number; grund?: string }) {
	const pokal = (stufe: string, x: number, y: number, s: number) => (
		<g
			transform={`translate(${x} ${y}) scale(${s})`}
			stroke={`var(--troph-${stufe})`}
			strokeWidth={1.5 / s}
			fill="none"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d="M8 4.2h8v4.4a4 4 0 0 1-8 0z M8.4 19.8h7.2l-.9-3.1H9.3z M11 12.4h2v4.4h-2z" fill={grund} stroke="none" />
			<g dangerouslySetInnerHTML={{ __html: ZEICHEN.pokal }} />
		</g>
	)
	return (
		<svg width={hoehe * 1.5} height={hoehe} viewBox="0 0 60 40" aria-hidden="true" focusable="false">
			{pokal('platin', 14.4, -3.5, 1.3)}
			{pokal('silber', 5, 6.5, 1.05)}
			{pokal('bronze', 29.8, 6.5, 1.05)}
			{pokal('gold', 15.6, 10, 1.2)}
		</svg>
	)
}

/**
 * Das App-Symbol als Inline-SVG (Stufe 19a): der eigene Pokal in einem
 * Fortschrittsring, dieselbe Zeichnung wie `frontend/public/icon.svg`.
 *
 * Es steht links vom Schriftzug in der Kopfzeile des Dashboards und nur
 * dort – eine Marke gehört an den Anfang, nicht auf jede Ansicht. Der
 * Kastenhintergrund des Dateisymbols fehlt hier: Die Kopfzeile hat ihre
 * eigene Fläche, ein zweiter Kasten darin wäre ein Aufkleber.
 */
export function AppSymbol({ groesse = 32 }: { groesse?: number }) {
	return (
		<svg
			className="logo"
			width={groesse}
			height={groesse}
			viewBox="0 0 512 512"
			aria-hidden="true"
			focusable="false"
		>
			<circle cx="256" cy="256" r="176" fill="none" stroke="var(--linie)" strokeWidth="34" />
			{/* Zu 87 % geschlossen – eine Sammlung ist nie ganz fertig. */}
			<circle
				cx="256"
				cy="256"
				r="176"
				fill="none"
				stroke="var(--gold)"
				strokeWidth="34"
				strokeLinecap="round"
				strokeDasharray="962 1106"
				transform="rotate(-90 256 256)"
			/>
			<g fill="var(--gold)" transform="translate(256 256) scale(0.62) translate(-256 -256)">
				<path d="M152 112h208v96c0 62-46 112-104 112s-104-50-104-112z" />
				<path d="M152 136h-40c-14 0-24 10-24 24v16c0 44 32 80 74 86l6-32c-26-4-44-26-44-54v-6h28z" />
				<path d="M360 136h40c14 0 24 10 24 24v16c0 44-32 80-74 86l-6-32c26-4 44-26 44-54v-6h-28z" />
				<rect x="236" y="318" width="40" height="52" />
				<path d="M188 370h136c14 0 24 10 24 24v6H164v-6c0-14 10-24 24-24z" />
			</g>
		</svg>
	)
}
