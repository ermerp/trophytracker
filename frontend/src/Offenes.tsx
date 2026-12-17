import { useEffect, useState, type RefObject } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { anfrage, type IgdbStatus, type ImportLauf, type Preisalarm, type ReviewFortschritt } from './api'
import { ANKER, STORE_NACHTRAGEN_PFAD, einstellungenZiel, warnungsZiel } from './einstellungstexte'
import { KAEUFE_PFAD } from './kaeufeansicht'
import { preisalarmText } from './preisalarm'
import { PlattformChip } from './SpielTeile'
import { Zeichen } from './Symbole'

/**
 * Offene Posten des Dashboards (Stufe 19a, Abschnitt 13) und die
 * Betriebswarnungen (Stufe 18m, Abschnitt 16.2).
 *
 * Vier Stufen, in dieser Rangfolge (Entscheidungen des Nutzers vom 27.09.,
 * 18.10., 20.10. und 30.10.2026):
 *
 * - **Rot – handeln**: Etwas steht still oder steht kurz davor. Roter Block
 *   auf der Seite, immer sichtbar, und oben in der Tafel.
 * - **Türkis – Preis** (Stufe 20g): Ein Preis passt zu einer offenen Absicht.
 *   Eine gute Nachricht, keine Arbeit; nur hinter der Glocke, quittiert über
 *   den Haken.
 * - **Gelb – Posten**: Arbeit wartet. Prüfliste, `unentschieden`, Zuordnung,
 *   IGDB, Import, Freitext, Backlog-Kandidaten.
 * - **Grau – zur Kenntnis**: In der Nacht ging etwas schief, es steht aber
 *   nichts still, und es ist nichts zu tun. Still, nur hinter der Glocke.
 *
 * Rot und „zur Kenntnis" urteilt der Server (`GET /api/betrieb/warnungen`) –
 * bis 18m setzte diese Datei drei Warnungen selbst aus drei Antworten
 * zusammen. Die Käufe ohne Spiel in der Sammlung (Stufe 18t) standen bis
 * 18t-b zur Kenntnis; seitdem sind sie ein gelber Posten, weil es etwas zu
 * tun gibt. Die Glocke zählt die höchste Stufe, die da ist; ein Punkt in der
 * Farbe der nächsten sagt, dass darunter noch etwas wartet. Die Kopfzeile
 * klebt oben, das Alarmzeichen bleibt deshalb über die ganze Seite sichtbar,
 * während der Block wegscrollt.
 *
 * Die Unentschieden-Zeile steht auch dann, wenn die Prüfliste leer ist: Sonst
 * verschwindet die zweite Runde aus dem Blick.
 */

export type Posten = { key: string; inhalt: React.ReactNode }

export type OffeneDaten = {
	rot: Posten[]
	kenntnis: Posten[]
	posten: Posten[]
	/** Die offenen Meldungen – nur sie zählen an der Glocke. */
	preise: Preisalarm[]
	/** Wie geladen: Eine quittierte Zeile behält ihren Platz, bis die Seite neu lädt. */
	alarmzeilen: Preisalarm[]
	/** Quittieren über den Haken (Stufe 20g); die Zeile wird kleiner, bleibt aber stehen. */
	quittieren: (id: number) => void
	/** Eben Quittiertes je Id, mit dem Grund, falls die Rücknahme scheiterte. */
	gesehen: Map<number, string | null>
	zuruecknehmen: (id: number) => void
}

/** Eine Betriebswarnung, wie der Server sie urteilt (src/domain/betrieb.ts). */
export type Betriebswarnung = {
	art: string
	stufe: 'rot' | 'kenntnis'
	text: string
	ziel?: 'einstellungen'
	zielText?: string
}

/** Was `/api/betrieb/warnungen` liefert. */
export type BetriebAntwort = {
	warnungen: Betriebswarnung[]
}

/** Ein Spiel der Sammlung mit dem Titelschlüssel eines Kaufs, dem die Plattform des Kaufs fehlt (Stufe 18t-b). */
export type KaufSpielDa = { spielId: number; titel: string; plattformen: string[]; igdbId: number | null }

/** Ein Kauf ohne Spiel, offen oder ausgeblendet (Stufe 18t-b). */
export type KaufOhneSpiel = {
	entitlementId: string
	plattform: string
	titel: string
	/** null bei einem ausgeblendeten Kauf, den Sony nicht mehr nennt. */
	seit: string | null
	konzept: boolean
	ausgeblendet: boolean
	ausgeblendetAm: string | null
	spielDa: KaufSpielDa[]
}

/**
 * Was `GET /api/psn/kaeufe-offen` liefert (Stufe 18t, 7.7) – auch die
 * Einstellungen lesen es. `anzahl` und `eintraege` sind die offenen,
 * nicht ausgeblendeten Käufe (seit 18t-b: „Spiel schon da“ zuerst, dann
 * alphabetisch); `ausgeblendet` die zurückholbaren.
 */
export type OffeneKaeufe = {
	anzahl: number
	ausgeblendetAnzahl: number
	eintraege: KaufOhneSpiel[]
	ausgeblendet: KaufOhneSpiel[]
}

/**
 * Der Anker der früheren Liste in den Einstellungen (Stufe 18t). Seit 18t-b
 * hat die Liste eine eigene Ansicht; die Einstellungen leiten einen alten
 * Link mit diesem Anker dorthin um.
 */
export const ANKER_KAEUFE = 'kaeufe-offen'

function alsPosten(w: Betriebswarnung, i: number): Posten {
	return {
		key: `${w.art}-${i}`,
		inhalt: (
			<>
				{w.text}
				{w.ziel && (
					<>
						{' '}
						<Link to={warnungsZiel(w.art)}>{w.zielText ?? 'Einstellungen'}</Link>
					</>
				)}
			</>
		),
	}
}

export function useOffenePosten(): OffeneDaten {
	const [params] = useSearchParams()
	const [review, setReview] = useState<ReviewFortschritt | null>(null)
	const [listenOffen, setListenOffen] = useState(0)
	const [igdb, setIgdb] = useState<IgdbStatus | null>(null)
	const [importOffen, setImportOffen] = useState<{ id: number; offen: number } | null>(null)
	const [freitext, setFreitext] = useState(0)
	const [kandidaten, setKandidaten] = useState(0)
	const [kaeufe, setKaeufe] = useState(0)
	const [storeOffen, setStoreOffen] = useState(0)
	const [betrieb, setBetrieb] = useState<Betriebswarnung[]>([])
	const [alarmzeilen, setAlarmzeilen] = useState<Preisalarm[]>([])
	const [gesehen, setGesehen] = useState<Map<number, string | null>>(new Map())

	useEffect(() => {
		// Fehler bleiben hier still: Ein Posten, der sich nicht laden lässt,
		// darf das Dashboard nicht leeren. Was fehlt, fehlt – die Zahlen
		// daneben kommen aus einer eigenen Anfrage und stehen trotzdem.
		anfrage<ReviewFortschritt>('/api/review/progress').then(setReview).catch(() => {})
		anfrage<BetriebAntwort>('/api/betrieb/warnungen')
			.then((a) => setBetrieb(a.warnungen))
			.catch(() => {})
		anfrage<{ listenOffen: number }>('/api/zuordnung/offen?limit=1')
			.then((a) => setListenOffen(a.listenOffen))
			.catch(() => {})
		anfrage<IgdbStatus>('/api/igdb/status').then(setIgdb).catch(() => {})
		anfrage<{ alarme: Preisalarm[] }>('/api/preisalarme')
			.then((a) => setAlarmzeilen(a.alarme))
			.catch(() => {})
		anfrage<{ eintraege: unknown[] }>('/api/sync/store/offen')
			.then((a) => setStoreOffen(a.eintraege.length))
			.catch(() => {})
		anfrage<{ laeufe: ImportLauf[] }>('/api/imports/wishlist')
			.then((a) => {
				const offen = a.laeufe
					.map((l) => ({
						id: l.id,
						offen: l.zaehler.ungeprueft + l.zaehler.klar + l.zaehler.mehrdeutig + l.zaehler.ohneTreffer,
					}))
					.find((l) => l.offen > 0)
				setImportOffen(offen ?? null)
			})
			.catch(() => {})
		anfrage<{ eintraege: Array<{ zustand: string }> }>('/api/unmatched')
			.then((a) => setFreitext(a.eintraege.filter((e) => e.zustand === 'freitext').length))
			.catch(() => {})
		anfrage<{ anzahl: number }>('/api/backlog-candidates')
			.then((a) => setKandidaten(a.anzahl))
			.catch(() => {})
		anfrage<OffeneKaeufe>('/api/psn/kaeufe-offen')
			.then((a) => setKaeufe(a.anzahl))
			.catch(() => {})
	}, [])

	// --- Betriebswarnungen: geurteilt vom Server (Stufe 18m) ----------------
	const rot = betrieb.filter((w) => w.stufe === 'rot').map(alsPosten)
	const kenntnis = betrieb.filter((w) => w.stufe === 'kenntnis').map(alsPosten)
	const posten: Posten[] = []

	// --- Information: etwas wartet ------------------------------------------

	if (review && review.offen > 0) {
		posten.push({
			key: 'pruefen',
			inhalt: (
				<>
					<strong>{review.offen}</strong> {review.offen === 1 ? 'Spiel wartet' : 'Spiele warten'} auf deine erste Durchsicht.{' '}
					<Link to="/pruefliste">Prüfliste</Link>
				</>
			),
		})
	}
	// Store-Zuordnung (Stufe 21d): Information, keine Warnung - es steht
	// nichts still, es wartet Arbeit. Die Luecke sitzt bei IGDB und laesst
	// sich nicht verhindern; was geht, ist sie nicht still zu lassen. Sie
	// verschwindet von selbst, sobald IGDB den Eintrag nachliefert (30-Tage-
	// Nachfrage) oder du die Adresse einfuegst.
	if (storeOffen > 0) {
		posten.push({
			key: 'store',
			inhalt: (
				<>
					<strong>{storeOffen}</strong> {storeOffen === 1 ? 'Eintrag hat' : 'Einträge haben'} keinen Store-Eintrag.{' '}
					<Link to={STORE_NACHTRAGEN_PFAD}>Nachtragen</Link>
				</>
			),
		})
	}
	if (review && review.unentschieden > 0 && params.get('playStatus') !== 'unentschieden') {
		posten.push({
			key: 'unentschieden',
			inhalt: (
				<>
					<strong>{review.unentschieden}</strong> {review.unentschieden === 1 ? 'Spiel steht' : 'Spiele stehen'} auf „unentschieden".{' '}
					<Link to="/sammlung?playStatus=unentschieden">Ansehen</Link>
				</>
			),
		})
	}
	if (listenOffen > 0) {
		posten.push({
			key: 'zuordnung',
			inhalt: (
				<>
					<strong>{listenOffen}</strong> {listenOffen === 1 ? 'Trophäenliste ist' : 'Trophäenlisten sind'} noch nicht zugeordnet.{' '}
					<Link to="/zuordnung">Zuordnung</Link>
				</>
			),
		})
	}
	// Käufe ohne Spiel in der Sammlung (Stufe 18t, seit 18t-b ein Posten): Es
	// gibt etwas zu tun – übernehmen oder ausblenden (Entscheidung des
	// Nutzers vom 29.11.2026). Gezählt werden nur die nicht ausgeblendeten.
	if (kaeufe > 0) {
		posten.push({
			key: 'kaeufe-offen',
			inhalt: (
				<>
					<strong>{kaeufe}</strong> {kaeufe === 1 ? 'Kauf hat' : 'Käufe haben'} kein Spiel in der Sammlung.{' '}
					<Link to={KAEUFE_PFAD}>Ansehen</Link>
				</>
			),
		})
	}
	if (igdb && igdb.zugangsdaten && igdb.ungeprueft > 0) {
		posten.push({
			key: 'igdb-abgleich',
			inhalt: (
				<>
					<strong>{igdb.ungeprueft}</strong> {igdb.ungeprueft === 1 ? 'Spiel wurde' : 'Spiele wurden'} noch nicht bei IGDB gesucht.{' '}
					<Link to={einstellungenZiel(ANKER.igdb)}>Abgleich starten</Link>
				</>
			),
		})
	}
	if (igdb && igdb.zurPruefung > 0) {
		posten.push({
			key: 'igdb-pruefung',
			inhalt: (
				<>
					<strong>{igdb.zurPruefung}</strong> {igdb.zurPruefung === 1 ? 'Spiel wartet' : 'Spiele warten'} auf die IGDB-Zuordnung.{' '}
					<Link to="/igdb">IGDB-Zuordnung</Link>
				</>
			),
		})
	}
	if (importOffen) {
		posten.push({
			key: 'import',
			inhalt: (
				<>
					Ein Wunschlisten-Import hat <strong>{importOffen.offen}</strong> {importOffen.offen === 1 ? 'offene Zeile' : 'offene Zeilen'}.{' '}
					<Link to={`/import/${importOffen.id}`}>Weiter</Link>
				</>
			),
		})
	}
	if (freitext > 0) {
		posten.push({
			key: 'freitext',
			inhalt: (
				<>
					<strong>{freitext}</strong> {freitext === 1 ? 'Eintrag hat' : 'Einträge haben'} keinen IGDB-Eintrag.{' '}
					<Link to="/ohne-zuordnung">Ohne Zuordnung</Link>
				</>
			),
		})
	}
	if (kandidaten > 0) {
		posten.push({
			key: 'kandidaten',
			inhalt: (
				<>
					<strong>{kandidaten}</strong> {kandidaten === 1 ? 'Spiel im Besitz steht' : 'Spiele im Besitz stehen'} auf keiner Liste.{' '}
					<Link to="/backlog">Backlog-Kandidaten</Link>
				</>
			),
		})
	}

	// Die Zeile wechselt sofort; scheitert die Anfrage, kommt sie mit dem
	// nächsten Laden zurück - es geht nichts verloren, was der Server hält.
	const quittieren = (id: number) => {
		setGesehen((g) => new Map(g).set(id, null))
		anfrage(`/api/preisalarme/${id}/quittieren`, { methode: 'POST' }).catch(() => {})
	}

	const zuruecknehmen = (id: number) => {
		anfrage(`/api/preisalarme/${id}/zuruecknehmen`, { methode: 'POST' })
			.then(() =>
				setGesehen((g) => {
					const neu = new Map(g)
					neu.delete(id)
					return neu
				}),
			)
			.catch((f: unknown) => {
				const fehler = f instanceof Error ? f.message : 'Rückgängig fehlgeschlagen.'
				setGesehen((g) => new Map(g).set(id, fehler))
			})
	}

	const preise = alarmzeilen.filter((a) => !gesehen.has(a.id))
	return { rot, kenntnis, posten, preise, alarmzeilen, quittieren, gesehen, zuruecknehmen }
}

/**
 * Die Glocke in der Kopfzeile.
 *
 * Sie zählt die **höchste Stufe**, die da ist: rot die Warnungen, sonst
 * türkis die Preisalarme (seit 20g), sonst gelb die offenen Posten, sonst
 * grau die Hinweise zur Kenntnis. Ein Punkt in der
 * Farbe der nächsten Stufe sagt, dass darunter noch etwas liegt. Bis zum
 * 20.10.2026 stand Grau vor Gelb – verkehrt, denn „zur Kenntnis" heißt
 * „nichts zu tun", ein Posten „Arbeit wartet" (Entscheidung des Nutzers). Ist nichts da, ist die Glocke kein Knopf,
 * sondern nur ein Zeichen: Es gäbe nichts aufzuklappen.
 */
export function Glocke({
	rot,
	preise,
	kenntnis,
	posten,
	offen,
	umschalten,
	knopf,
}: {
	rot: number
	preise: number
	kenntnis: number
	posten: number
	offen: boolean
	umschalten: () => void
	/** Der Knopf, damit ein Tipp auf ihn nicht als „daneben" gilt (`Start.tsx`). */
	knopf: RefObject<HTMLButtonElement | null>
}) {
	// Die Stufen in ihrer Rangfolge, nur die besetzten.
	const besetzt = (
		[
			['rot', rot],
			['preisalarm', preise],
			['posten', posten],
			['kenntnis', kenntnis],
		] as const
	).filter(([, n]) => n > 0)
	const teile = [
		rot > 0 && `${rot} ${rot === 1 ? 'Warnung' : 'Warnungen'}`,
		preise > 0 && `${preise} ${preise === 1 ? 'Preisalarm' : 'Preisalarme'}`,
		posten > 0 && `${posten} offene Posten`,
		kenntnis > 0 && `${kenntnis} zur Kenntnis`,
	].filter(Boolean)
	const text = teile.length > 0 ? teile.join(', ') : 'Nichts offen'

	if (besetzt.length === 0) {
		return (
			<span className="ikone" title={text}>
				<Zeichen name="glocke" />
				<span className="nur-vorlesen">{text}</span>
			</span>
		)
	}
	const [stufe, zahl] = besetzt[0]!
	// Die nächste Stufe darunter, falls es eine gibt.
	const darunter = besetzt[1]?.[0] ?? null
	const glocke = { rot: 'alarm', preisalarm: 'preisalarm', posten: 'wach', kenntnis: 'kenntnis' }[stufe]
	const marke = { rot: 'rot', preisalarm: 'preisalarm', posten: '', kenntnis: 'kenntnis' }
	return (
		<button
			ref={knopf}
			type="button"
			className={`ikone ${glocke}`}
			aria-label={text}
			aria-expanded={offen}
			title={text}
			onClick={umschalten}
		>
			<Zeichen name="glocke" />
			<span className={`punktzahl ${marke[stufe]}`.trim()}>{zahl}</span>
			{darunter && <span className={`nebenpunkt ${marke[darunter]}`.trim()} />}
		</button>
	)
}

/** Der rote Block: nur, was Handeln braucht. Immer sichtbar, nie nur hinter der Glocke. */
export function Warnblock({ rot }: { rot: Posten[] }) {
	if (rot.length === 0) return null
	return (
		<ul className="warnungen">
			{rot.map((w) => (
				<li key={w.key}>{w.inhalt}</li>
			))}
		</ul>
	)
}

/**
 * Die Tafel hinter der Glocke. Sie zeigt **alles**, in der Rangfolge der
 * Glocke – oben Rot, dann die Posten, dann zur Kenntnis (seit 20.10.2026): Der rote Zähler an der Glocke braucht seine
 * Auflösung auch dann, wenn der rote Block weit oben aus dem Bild gescrollt
 * ist. Der Preisalarm aus 20g steht als eigene Gruppe zwischen Warnungen und
 * Posten, in seinem eigenen Ton (16.2).
 */
export function Tafel({
	rot,
	kenntnis,
	posten,
	alarmzeilen,
	quittieren,
	gesehen,
	zuruecknehmen,
	tafel,
}: OffeneDaten & { tafel: RefObject<HTMLDivElement | null> }) {
	return (
		<div ref={tafel} className="tafel glockentafel" role="region" aria-label="Offene Posten">
			{rot.length > 0 && (
				<>
					<div className="tafelname gefahr">Handeln</div>
					<ul>
						{rot.map((w) => (
							<li key={w.key}>{w.inhalt}</li>
						))}
					</ul>
				</>
			)}
			{alarmzeilen.length > 0 && (
				<>
					<div className="tafelname preisalarm">Preise</div>
					{/* Der Titel führt ins Spieldetail, ohne zu quittieren; quittiert
					    wird nur über den Haken (Entscheidung vom 30.10.2026). Eine
					    quittierte Zeile bleibt an ihrem Platz, kleiner und weiter als
					    Link (06.11.2026). */}
					<ul className="preisalarmliste">
						{alarmzeilen.map((a) =>
							gesehen.has(a.id) ? (
								<li key={a.id}>
									<div className="preisalarmtext klein">
										<Link to={`/spiel/${a.gameId}`}>{a.titel}</Link>{' '}
										<span className="ruhig" role="status">
											{gesehen.get(a.id) ?? 'gesehen'}
										</span>
									</div>
									{!gesehen.get(a.id) && (
										<button type="button" className="klein" onClick={() => zuruecknehmen(a.id)}>
											Rückgängig
										</button>
									)}
								</li>
							) : (
								<li key={a.id}>
									<div className="preisalarmtext">
										<Link to={`/spiel/${a.gameId}`}>{a.titel}</Link> <PlattformChip plattform={a.plattform} />
										<div className="ruhig klein">{preisalarmText(a)}</div>
									</div>
									<button
										type="button"
										className="ikone"
										aria-label={`Preisalarm zu ${a.titel} gesehen`}
										title="Gesehen"
										onClick={() => quittieren(a.id)}
									>
										<Zeichen name="haken" />
									</button>
								</li>
							),
						)}
					</ul>
				</>
			)}
			{posten.length > 0 && (
				<>
					<div className="tafelname">Offene Posten</div>
					<ul>
						{posten.map((p) => (
							<li key={p.key}>{p.inhalt}</li>
						))}
					</ul>
				</>
			)}
			{kenntnis.length > 0 && (
				<>
					<div className="tafelname kenntnis">Zur Kenntnis</div>
					<ul className="kenntnisliste">
						{kenntnis.map((w) => (
							<li key={w.key}>{w.inhalt}</li>
						))}
					</ul>
				</>
			)}
		</div>
	)
}
