import type { ReactNode } from 'react'
import type { Plattform } from '../api'
import { Zeichen } from '../Symbole'
import { hauptText, type HuellenWahl } from '../scanner'

// --- Bausteine der Karte -----------------------------------------------------------------

/** Das Gerüst jeder Entscheidungskarte: Kennung, Kreuz, Inhalt, unten der Hauptknopf. */
export function KartenRahmen({
  kennung,
  ean,
  onAbbrechen,
  haupt,
  leise,
  children,
}: {
  kennung: string
  ean: string | null
  onAbbrechen?: () => void
  haupt?: ReactNode
  leise?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="scan-karte" aria-label={kennung}>
      <div className="scan-kennung">
        <span>{kennung}</span>
        {ean && <span className="scan-ean">{ean}</span>}
        {onAbbrechen && (
          <button type="button" className="scan-x" aria-label="Abbrechen, nichts speichern" title="Abbrechen" onClick={onAbbrechen}>
            <Zeichen name="kreuz" groesse={16} />
          </button>
        )}
      </div>
      <div className="scan-inhalt">{children}</div>
      {/* Die leise Zeile steht immer da, auch leer – sonst rückte der Hauptknopf nach unten. */}
      <div className="scan-unten">
        {haupt}
        <div className="scan-leise">{leise}</div>
      </div>
    </section>
  )
}

/** Das Kennzeichen im hellen Hauptknopf – ohne Plattformfarbe, die verschwände dort. */
export function HauptPlattform({ p }: { p: Plattform }) {
  return <span className="plattform">{p === 'PSVITA' ? 'VITA' : p}</span>
}

export function Cover({ bild, klein }: { bild: string | null; klein?: boolean }) {
  return <span className={klein ? 'scan-mini' : 'scan-cover'}>{bild ? <img src={bild} alt="" /> : null}</span>
}

/** Ein leiser Knopf unten auf der Karte – sieht aus wie ein Link, ist eine Aktion. */
export function Leise({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="scan-link" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}

/** „Andere Plattform": ein Auswahlfeld, das wie ein leiser Link aussieht – Wahl ist Aktion. */
export function PlattformAuswahl({
  text,
  optionen,
  disabled,
  onWahl,
}: {
  text: string
  optionen: Array<{ wert: string; text: string }>
  disabled?: boolean
  onWahl: (wert: string) => void
}) {
  if (optionen.length === 0) return null
  return (
    <select
      className="scan-link"
      value=""
      disabled={disabled}
      aria-label={text}
      onChange={(e) => e.target.value && onWahl(e.target.value)}
    >
      <option value="">{text}</option>
      {optionen.map((o) => (
        <option key={o.wert} value={o.wert}>{o.text}</option>
      ))}
    </select>
  )
}

/** Der Hauptknopf für eine Wahl: „Disc erfassen · PS4" oder „Disc für 2 Spiele erfassen · PS3". */
export function HauptWahl({ wahl, laeuft, onClick }: { wahl: readonly HuellenWahl[]; laeuft: boolean; onClick: () => void }) {
  const h = hauptText(wahl)
  return (
    <button type="button" className="scan-haupt" disabled={laeuft || wahl.length === 0} onClick={onClick}>
      {h.text}
      {h.plattform && (
        <>
          {' · '}
          <HauptPlattform p={h.plattform} />
        </>
      )}
    </button>
  )
}

/** Der leise Weg zu einem weiteren Spiel derselben Hülle (Nachtrag f1h). */
export function WeiteresSpiel({ laeuft, onClick }: { laeuft: boolean; onClick: () => void }) {
  return (
    <button type="button" className="scan-link scan-weitere" disabled={laeuft} onClick={onClick}>
      + weiteres Spiel dieser Hülle
    </button>
  )
}
