import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { anfrage, euro, type VerworfenesAngebot } from './api'
import { angebotEintraege, angebotZuruecknehmen, mitMarktmeldung, type AngebotAntwort } from './preisliste'
import { useEscape } from './spieldetail/useEscape'
import { Zeichen } from './Symbole'
import { useDanebenSchliesst, useMenueInsBild } from './verankertesMenue'

/**
 * Ein Gebrauchtpreis, bei vorhandenem Angebot als Link (Stufe 20e) – und
 * seit Stufe 20h mit dem Menü, in dem ein untaugliches Angebot verworfen und
 * ein Verwerfen zurückgenommen wird.
 *
 * Eine eigene Datei, weil ihn drei Listen und das Spieldetail brauchen und
 * die Beschriftung an einer Stelle stehen soll: Die Zahl ist eine **Forderung
 * bei einem Anbieter**, kein Wert – verkaufte Preise gibt eBay nicht heraus
 * (7.3). Ohne Angebot steht „unbekannt", nie „0" oder „–" (Abschnitt 3).
 *
 * Der Link kann ins Leere führen: Ein eBay-Angebot verschwindet, wenn es
 * verkauft ist, und wir fragen einmal am Tag nach. Das `title` sagt es, damit
 * niemand einen Fehler vermutet, wo keiner ist.
 *
 * **Dasselbe Menü wie in den Listen** (Nachtrag f2j): gleiche Wörter aus
 * `angebotEintraege`, gleiches Verhalten. In Wunschliste, Kaufliste und
 * Lücken stehen die Einträge im Menü „⋯" der Zeile, und der Preis selbst
 * trägt keines – zwei Punktmenüs in einer Zeile wären eines zu viel. Hier
 * sitzt der Knopf mitten in einer Textzeile; dass die Tafel dabei nicht
 * links aus dem Bild läuft (gesehen bei 360 px am 11.10.2026), besorgt
 * `useMenueInsBild`.
 */
export function Preis({
  text,
  url,
  releaseId,
  itemId = null,
  verworfen = 0,
  laeuft = false,
  onVerwerfen,
  onGeaendert,
  titel,
}: {
  text: string
  url: string | null
  /** Ohne Release gibt es nichts zu verwerfen – ein Wunsch ohne Release etwa. */
  releaseId?: number
  /** Kennung des gezeigten Angebots; null heißt: gültig, aber nicht verwerfbar. */
  itemId?: string | null
  /** Wie viele Angebote hier schon verworfen sind. */
  verworfen?: number
  laeuft?: boolean
  /** Das gezeigte Angebot verwerfen; Meldung und „Rückgängig" zeigt die Ansicht. */
  onVerwerfen?: (itemId: string) => void
  /** Nach einer Rücknahme neu laden; fehlt er, bleibt es beim Preis. */
  onGeaendert?: () => void
  /**
   * Der Hinweis am Link (Nachtrag f2e). Die Preisliste zeigt nur die Zahl und
   * legt „ab … bei eBay" hierher; ohne ihn bleibt der bisherige Satz.
   */
  titel?: string
}) {
  const [offen, setOffen] = useState<'menue' | 'verworfene' | null>(null)
  const anker = useRef<HTMLSpanElement>(null)
  const schliessen = useCallback(() => setOffen(null), [])
  useDanebenSchliesst(offen !== null, anker, schliessen)

  const zahl = url === null ? <>{text}</> : (
    <a href={url} target="_blank" rel="noreferrer noopener" title={titel ?? 'Angebot bei eBay – kann inzwischen verkauft sein'}>
      {text}
    </a>
  )

  // Nichts zu entscheiden: kein Release, kein Weg zum Neuladen, oder weder
  // ein verwerfbares Angebot noch etwas Verworfenes. Dann bleibt es beim
  // Preis – ein Menü, das nur „nichts zu tun" sagen kann, ist Lärm.
  const eintraege = angebotEintraege(itemId, verworfen)
  if (releaseId === undefined || onVerwerfen === undefined || onGeaendert === undefined) return zahl
  // Die offene Liste bleibt stehen, auch wenn das letzte eben zurückgenommen
  // wurde – sie trägt die Meldung dazu.
  if (eintraege.length === 0 && offen === null) return zahl

  return (
    <>
      {zahl}{' '}
      <span className="menueanker" ref={anker}>
        <button
          type="button"
          className="ikone klein"
          aria-label="Mehr zum Gebrauchtangebot"
          aria-haspopup="menu"
          aria-expanded={offen !== null}
          onClick={() => setOffen(offen === null ? 'menue' : null)}
        >
          <Zeichen name="mehr" groesse={18} />
        </button>
        {offen === 'menue' && (
          <PreisMenue anker={anker} schliessen={schliessen}>
            {eintraege.map((m) => (
              <button
                key={m.aktion}
                type="button"
                role="menuitem"
                className="menuepunkt"
                disabled={laeuft}
                onClick={() => {
                  if (m.aktion === 'angeboteVerworfen') {
                    setOffen('verworfene')
                    return
                  }
                  schliessen()
                  if (itemId !== null) onVerwerfen(itemId)
                }}
              >
                <Zeichen name={m.zeichen} groesse={18} />
                {m.text}
              </button>
            ))}
          </PreisMenue>
        )}
        {offen === 'verworfene' && (
          <VerworfeneAngebote releaseId={releaseId} anker={anker} schliessen={schliessen} onGeaendert={onGeaendert} />
        )}
      </span>
    </>
  )
}

/** Die Tafel des Menüs am Preis – dieselbe Gestalt wie das Zeilenmenü. */
function PreisMenue({
  anker,
  schliessen,
  children,
}: {
  anker: RefObject<HTMLElement | null>
  schliessen: () => void
  children: ReactNode
}) {
  useEscape(schliessen)
  useMenueInsBild(anker, true)
  return (
    <div className="tafel menuetafel zeilenmenue" role="menu">
      {children}
    </div>
  )
}

/**
 * „Verworfene Angebote (n)": was zu diesem Release verworfen ist, mit Titel
 * und Preis zum Zurücknehmen (Stufe 20h, eigene Liste seit Nachtrag f2j –
 * verworfen wird direkt im Menü). Sie hängt am selben Knopf wie das Menü
 * „⋯" und schließt wie dieses, also auch mit einem Tipp daneben.
 *
 * Die Titel werden erst **beim Aufklappen** geholt. In den Listen steht nur
 * ihre Anzahl (`v_luecken`, `v_kaufkandidaten`, `PLAN_AUSWAHL`); die Titel in
 * jede Zeile von vier Ansichten zu legen wären Lesekosten für etwas, das
 * fast nie zu sehen ist.
 */
export function VerworfeneAngebote({
  releaseId,
  anker,
  schliessen,
  onGeaendert,
}: {
  releaseId: number
  anker: RefObject<HTMLElement | null>
  schliessen: () => void
  onGeaendert: () => void
}) {
  useEscape(schliessen)
  const [verworfene, setVerworfene] = useState<VerworfenesAngebot[] | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [geladen, setGeladen] = useState(false)
  // Nach dem Laden noch einmal: Erst dann steht die Höhe fest.
  useMenueInsBild(anker, geladen ? 'geladen' : 'laedt')

  useEffect(() => {
    let abgelegt = false
    void anfrage<{ verworfene: VerworfenesAngebot[] }>(`/api/sync/markt/verwerfen/${releaseId}`)
      .then((a) => {
        if (!abgelegt) setVerworfene(a.verworfene)
      })
      .catch((f: unknown) => {
        if (!abgelegt) setMeldung(f instanceof Error ? f.message : 'Die verworfenen Angebote ließen sich nicht laden.')
      })
      .finally(() => {
        if (!abgelegt) setGeladen(true)
      })
    return () => {
      abgelegt = true
    }
  }, [releaseId])

  async function zuruecknehmen(itemId: string) {
    setLaeuft(true)
    setMeldung(null)
    try {
      // Antwortet eBay nicht, fehlt der neue Preis und `meldung` sagt, was
      // war. Neu geladen wird trotzdem: Die Entscheidung selbst steht fest.
      const s = angebotZuruecknehmen(releaseId, itemId)
      const a = await anfrage<AngebotAntwort & { verworfene: VerworfenesAngebot[] }>(s.pfad, { methode: s.methode, koerper: s.koerper })
      setVerworfene(a.verworfene)
      if (a.meldung) setMeldung(mitMarktmeldung('Zurückgenommen.', a))
      onGeaendert()
    } catch (f) {
      setMeldung(f instanceof Error ? f.message : 'Fehlgeschlagen.')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <div className="tafel menuetafel" role="group" aria-label="Verworfene Angebote">
      <div className="tafelname">Verworfene Angebote</div>
      {!geladen && (
        <p className="menuezeile">
          <span className="still">wird geladen …</span>
        </p>
      )}
      {verworfene?.length === 0 && (
        <p className="menuezeile">
          <span className="still">Keine mehr.</span>
        </p>
      )}
      {verworfene?.map((v) => (
        <p className="menuezeile" key={v.itemId}>
          <span className="still">
            „{v.titel}" {euro(v.preisCents)}
          </span>
          <button type="button" className="knopf" disabled={laeuft} onClick={() => void zuruecknehmen(v.itemId)}>
            zurücknehmen
          </button>
        </p>
      ))}
      {meldung && (
        <p className="menuezeile" role="alert">
          <span className="still">{meldung}</span>
        </p>
      )}
    </div>
  )
}
