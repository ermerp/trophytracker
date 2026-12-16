import { useLayoutEffect, useRef, useState } from 'react'
import { datumMitJahr, euro, kurzesDatum } from '../api'
import { fassungKurzname } from './hoeherefassung'
import {
  PREISREIHEN,
  RAND,
  REIHENNAME,
  achsentext,
  masse,
  naechsterPunkt,
  punkteDer,
  quellenname,
  reihenstaende,
  stufe,
  treppe,
  zeit,
  type Preisantwort,
  type Preispunkt,
  type Preisreihe,
} from './preisreihen'
import type { Release } from './typen'

/**
 * Händler, Markt und Store in einem Diagramm (f2l, am Prototyp entschieden am
 * 16.12.2026; die Rechnung steht in `preisreihen.ts`).
 *
 * - **Die Legende ist der Schalter:** Eine Zeile antippen blendet ihre Kurve
 *   aus, die Preisachse folgt dem, was zu sehen ist.
 * - **Antippen statt Hover:** Der gewählte Punkt steht in einer festen Zeile
 *   unter dem Diagramm – eine schwebende Tafel hätte bei 360 px keinen Platz.
 * - **Gold bleibt frei** (Entscheidung vom 11.10.2026): Der Akzent gehört
 *   Favoritenstern, 100 % und Platin, nicht einer Preisreihe.
 */
export function Preisdiagramm({ daten, release, titel }: { daten: Preisantwort; release: Release; titel: string }) {
  const [aus, setAus] = useState<readonly Preisreihe[]>([])
  // Gemerkt wird, welcher Punkt es ist, nicht das Objekt: Nach einem Neuladen sind es andere.
  const [wahl, setWahl] = useState<Pick<Preispunkt, 'reihe' | 'stand'> | null>(null)
  const [breite, setBreite] = useState(0)
  const flaeche = useRef<HTMLDivElement>(null)

  // In echten Pixeln zeichnen statt ein viewBox zu skalieren: Sonst wüchsen
  // Strichstärke und Schrift am Desktop mit.
  useLayoutEffect(() => {
    const el = flaeche.current
    if (!el) return
    const messen = () => setBreite(Math.round(el.clientWidth))
    messen()
    const beobachter = new ResizeObserver(messen)
    beobachter.observe(el)
    return () => beobachter.disconnect()
  }, [])

  const sichtbar = daten.punkte.filter((p) => !aus.includes(p.reihe))
  const gewaehlt = sichtbar.find((p) => p.reihe === wahl?.reihe && p.stand === wahl.stand) ?? null
  const fassung = gewaehlt?.fassung ? fassungKurzname(gewaehlt.fassung, titel) : ''

  return (
    <>
      <ul className="preisreihen">
        {reihenstaende(daten.punkte, release).map(({ reihe, letzter, aktuell }) => {
          const an = !aus.includes(reihe)
          return (
            <li key={reihe}>
              <button
                type="button"
                className={an ? 'preisreihe' : 'preisreihe aus'}
                aria-pressed={an}
                title={an ? 'Kurve ausblenden' : 'Kurve einblenden'}
                onClick={() => setAus(an ? [...aus, reihe] : aus.filter((x) => x !== reihe))}
              >
                <i className={`r-${reihe}`} />
                <span>{REIHENNAME[reihe]}</span>
                <b className={aktuell ? undefined : 'ohne'}>{euro(aktuell ? letzter.preisCents : null)}</b>
                <span>
                  {aktuell
                    ? reihe !== 'store' && quellenname(letzter.quelle)
                    : `zuletzt ${euro(letzter.preisCents)} am ${kurzesDatum(letzter.stand)}`}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="preisflaeche" ref={flaeche}>
        {sichtbar.length === 0 ? (
          <p className="still">Alle Kurven ausgeblendet.</p>
        ) : (
          breite > 0 && <Zeichnung daten={daten} sichtbar={sichtbar} breite={breite} gewaehlt={gewaehlt} onWaehlen={setWahl} />
        )}
      </div>
      <p className="preiswert" role="status">
        {gewaehlt ? (
          <>
            <b className={`r-${gewaehlt.reihe}`}>{euro(gewaehlt.preisCents)}</b> {REIHENNAME[gewaehlt.reihe]} ·{' '}
            {quellenname(gewaehlt.quelle)} · {datumMitJahr(gewaehlt.stand)}
            {fassung !== '' && ` · ${fassung}`}
          </>
        ) : (
          'Kurve antippen für einen Preis, Zeile antippen zum Ausblenden.'
        )}
      </p>
    </>
  )
}

function Zeichnung({
  daten,
  sichtbar,
  breite,
  gewaehlt,
  onWaehlen,
}: {
  daten: Preisantwort
  sichtbar: Preispunkt[]
  breite: number
  gewaehlt: Preispunkt | null
  onWaehlen: (p: Preispunkt) => void
}) {
  const erster = daten.punkte.reduce((a, b) => (zeit(a.stand) <= zeit(b.stand) ? a : b)).stand
  // Die letzte Stufe läuft bis zum Stand des SERVERS, nicht bis zu dem des
  // Geräts – eine falsch gestellte Uhr zöge sie sonst in die Zukunft.
  const x1 = zeit(daten.bis)
  const m = masse(sichtbar, breite, zeit(erster), x1)
  const rechts = breite - RAND.rechts

  return (
    <svg viewBox={`0 0 ${m.breite} ${m.hoehe}`} width={m.breite} height={m.hoehe} className="preissvg">
      {m.netz.map((c) => (
        <g key={c}>
          <line className="netz" x1={RAND.links} y1={m.y(c)} x2={rechts} y2={m.y(c)} />
          <text className="achse" x={RAND.links - 6} y={m.y(c) + 3} textAnchor="end">
            {achsentext(c)}
          </text>
        </g>
      ))}
      <text className="achse" x={RAND.links} y={m.hoehe - 6}>
        {kurzesDatum(erster)}
      </text>
      <text className="achse" x={rechts} y={m.hoehe - 6} textAnchor="end">
        heute
      </text>
      {PREISREIHEN.map((reihe) => {
        const eigene = punkteDer(sichtbar, reihe)
        if (eigene.length === 0) return null
        return (
          <g key={reihe} className={`r-${reihe}`}>
            <path className="treppe" d={treppe(eigene, m, x1)} />
            {eigene.map((p, i) => (
              <g key={p.stand}>
                <circle
                  className={gewaehlt === p ? 'punkt gewaehlt' : 'punkt'}
                  cx={m.x(zeit(p.stand))}
                  cy={m.y(p.preisCents)}
                  r={eigene.length > 25 ? 2.5 : 3.5}
                />
                {/* Das Tastaturziel; das Zeigen übernimmt die Fläche darüber. */}
                <path
                  className="ziel"
                  d={stufe(eigene, i, m, x1)}
                  role="button"
                  tabIndex={0}
                  aria-label={`${REIHENNAME[reihe]} ${datumMitJahr(p.stand)}: ${euro(p.preisCents)}`}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    onWaehlen(p)
                  }}
                />
              </g>
            ))}
          </g>
        )
      })}
      {/* Zuletzt und über allem: die Fläche, die das Tippen aufnimmt. */}
      <rect
        className="waehlflaeche"
        x={RAND.links}
        y={0}
        width={Math.max(0, rechts - RAND.links)}
        height={m.hoehe}
        onClick={(e) => {
          const kasten = e.currentTarget.ownerSVGElement?.getBoundingClientRect()
          if (!kasten || kasten.width === 0) return
          const faktor = breite / kasten.width
          const p = naechsterPunkt(sichtbar, m, (e.clientX - kasten.left) * faktor, (e.clientY - kasten.top) * faktor)
          if (p) onWaehlen(p)
        }}
      />
    </svg>
  )
}
