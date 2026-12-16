import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { gesetzteQuelle, leererSatz } from './aenderungsfilter'
import { EREIGNIS_QUELLEN, QUELLETEXT, alsDatum, anfrage, type Ereignis, type EreignisSeite } from './api'
import { Chips, type ChipGruppe } from './Chips'
import { FeedZeile } from './FeedZeile'
import { Kopfzeile } from './Kopfzeile'
import { tagUndUhrzeit } from './ortszeit'

/** Einfachauswahl: `/api/events` nimmt genau eine Quelle (`source = ?`). */
const CHIPS: readonly ChipGruppe[] = [{ param: 'quelle', titel: 'Quelle', werte: EREIGNIS_QUELLEN.map((q) => [q, QUELLETEXT[q]] as const) }]

/**
 * Änderungen (Abschnitt 8.5, Stufe 16): alles, was geschrieben wurde,
 * neueste zuerst, nach Quelle filterbar. Nur lesen – korrigiert wird dort,
 * wo die Änderung entstand. Seitenweise über `vor` (Keyset), nicht über
 * OFFSET: Die Tabelle wächst unbegrenzt.
 *
 * Seit Stufe 22 lädt sie kurz vor dem Ende von selbst nach, wie die Sammlung
 * (16-2-endlos-scrollen.md); bis dahin über den Knopf „ältere laden".
 *
 * Seit Nachtrag f2i die Zeilen des Feeds „Neu" (`FeedZeile.tsx`) und die
 * Quelle als Chip hinter „Filter". Sie steht damit in der URL.
 */
export function Aenderungen() {
  const [params] = useSearchParams()
  const quelle = gesetzteQuelle(params.get('quelle'), EREIGNIS_QUELLEN)
  // `null`, solange noch keine Seite da war – sonst blitzte der leere Satz auf.
  const [ereignisse, setEreignisse] = useState<Ereignis[] | null>(null)
  const [weiter, setWeiter] = useState(false)
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)
  // Nur die Antwort des jüngsten Abrufs zählt: Beim Schließen der Filtertafel
  // wechselt die Quelle kurz zurück und wieder vor (`nachTafel`).
  const abruf = useRef(0)

  const laden = useCallback(
    async (vor: number | null) => {
      const meiner = ++abruf.current
      setLaeuft(true)
      try {
        const q = new URLSearchParams({ limit: '50' })
        if (quelle) q.set('quelle', quelle)
        if (vor !== null) q.set('vor', String(vor))
        const seite = await anfrage<EreignisSeite>(`/api/events?${q}`)
        if (meiner !== abruf.current) return
        setEreignisse((alt) => (vor === null ? seite.ereignisse : [...(alt ?? []), ...seite.ereignisse]))
        setWeiter(seite.weiter)
        setMeldung(null)
      } catch (f) {
        if (meiner === abruf.current) setMeldung(f instanceof Error ? f.message : 'Laden fehlgeschlagen.')
      } finally {
        if (meiner === abruf.current) setLaeuft(false)
      }
    },
    [quelle],
  )

  useEffect(() => {
    void laden(null)
  }, [laden])

  // Kurz vor dem Ende nachladen - ein Marker unter der Liste, eine Bildschirmhöhe Vorlauf.
  const marker = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = marker.current
    if (!el || !weiter || laeuft) return
    const beobachter = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) void laden(ereignisse?.at(-1)?.id ?? null)
      },
      { rootMargin: '0px 0px 100% 0px' },
    )
    beobachter.observe(el)
    return () => beobachter.disconnect()
  }, [ereignisse, laden, laeuft, weiter])

  return (
    <>
      <Kopfzeile titel="Änderungen" zurueck />
      <Chips gruppen={CHIPS} />

      <div className="seite aenderungenseite">
        <p className="ruhig klein">
          Wer wann was geschrieben hat – du, der PSN-Sync, IGDB oder der Import. Fremddaten und eigene Bewertung bleiben getrennt: Ein Status vom Sync ist eine Vorbelegung, einer von dir eine Entscheidung.
        </p>
        {meldung && <p role="alert" className="auffaellig">{meldung}</p>}
        {ereignisse === null ? (
          !meldung && <p className="ruhig">wird geladen …</p>
        ) : ereignisse.length === 0 ? (
          <p className="ruhig">{laeuft ? 'wird geladen …' : leererSatz(quelle !== null)}</p>
        ) : (
          <div className="feed">
            {ereignisse.map((e) => {
              const { tag, uhrzeit } = tagUndUhrzeit(alsDatum(e.zeitpunkt))
              return <FeedZeile key={e.id} zeile={e} wann={<>{tag}<br />{uhrzeit}</>} />
            })}
          </div>
        )}
        <div ref={marker} aria-hidden="true" />
        {ereignisse !== null && ereignisse.length > 0 && (
          <p className="ruhig" role="status">
            {laeuft ? 'lädt …' : weiter ? '' : 'Das sind alle.'}
          </p>
        )}
      </div>
    </>
  )
}
