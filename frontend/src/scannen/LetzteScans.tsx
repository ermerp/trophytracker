import { Link } from 'react-router-dom'
import { PlattformChip } from '../SpielTeile'
import { ERGEBNIS_TEXT, type ScanEintrag } from '../scanverlauf'
import { Cover } from './Kartenteile'

// --- Letzte Scans ------------------------------------------------------------------------

function ZeileInhalt({ e, mitZeit }: { e: ScanEintrag; mitZeit?: boolean }) {
  return (
    <>
      <Cover bild={e.bild} klein />
      <span className="scan-zeile-mitte">
        <span className="scan-zeile-titel">{e.titel ?? e.ean}</span>
        {mitZeit && (
          <span className="scan-still">
            {zeitText(e.zeit)}
            {e.titel && ` · ${e.ean}`}
          </span>
        )}
      </span>
      {e.plattform && <PlattformChip plattform={e.plattform} />}
      <span className={`scan-ergebnis ${e.ergebnis}`}>{ERGEBNIS_TEXT[e.ergebnis]}</span>
    </>
  )
}

function ScanZeile({ e, mitZeit }: { e: ScanEintrag; mitZeit?: boolean }) {
  return e.spielId !== null ? (
    <Link className="scan-eintrag" to={`/spiel/${e.spielId}`}>
      <ZeileInhalt e={e} mitZeit={mitZeit} />
    </Link>
  ) : (
    <div className="scan-eintrag">
      <ZeileInhalt e={e} mitZeit={mitZeit} />
    </div>
  )
}

/** Ortszeit des Geräts; ein anderer Tag bekommt sein Datum davor. */
function zeitText(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const uhr = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? uhr : `${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} ${uhr}`
}

/**
 * Unter einer Entscheidungskarte passen auf dem Handy des Nutzers zwei Zeilen,
 * unter dem knappen Erfasst-Block drei (gemessen bei 360 x 800 mit den
 * sicheren Bereichen 37/17).
 */
export function LetzteScans({ liste, zeilen, onAlle }: { liste: ScanEintrag[]; zeilen: number; onAlle: () => void }) {
  if (liste.length === 0) return null
  return (
    <section className="scan-letzte" aria-label="Letzte Scans">
      <div className="scan-letzte-kopf">
        <span>Letzte Scans</span>
        <button type="button" className="scan-link" onClick={onAlle}>alle ({liste.length})</button>
      </div>
      {liste.slice(0, zeilen).map((e) => (
        <ScanZeile key={e.id} e={e} />
      ))}
    </section>
  )
}

/** „alle": die letzten 50, Zurück schließt (wie eine Tafel, `scanverlauf.ts`). */
export function ScanListe({ liste, onSchliessen }: { liste: ScanEintrag[]; onSchliessen: () => void }) {
  return (
    <section className="scan-liste" aria-label="Alle letzten Scans">
      <div className="scan-letzte-kopf">
        <span>Nur auf diesem Gerät · {liste.length}</span>
        <button type="button" className="scan-link" onClick={onSchliessen}>schließen</button>
      </div>
      {liste.length === 0 && <p className="scan-still">Noch nichts gescannt.</p>}
      {liste.map((e) => (
        <ScanZeile key={e.id} e={e} mitZeit />
      ))}
    </section>
  )
}
