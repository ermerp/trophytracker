import { useCallback, useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { PLATTFORMEN, anfrage, datumMitJahr } from './api'
import { holen } from './netz'
import type { StoreOffen, StoreVermerkt } from './einstellungsdaten'
import { storeSuchUrl } from './einstellungstexte'
import { stateNachFilter } from './filterverlauf'
import { Kopfzeile } from './Kopfzeile'
import {
  REITER_PARAM,
  REITER_VERMERKT,
  mitPlatzhaltern,
  offeneZahl,
  reiterAus,
  stelleVon,
  vermerktZahl,
  type NachpflegeReiter,
  type Platz,
} from './storenachtragen'

/**
 * Store-Einträge nachtragen (Stufe 21d, seit Stufe f1l eine eigene Ansicht
 * unter `STORE_NACHTRAGEN_PFAD`; bis dahin eine Liste in den Einstellungen).
 *
 * Warum es diese Liste gibt: Die Store-Id kommt von IGDB, und für manche
 * Spiele hat dort niemand den PlayStation-Store-Eintrag hinterlegt – gemessen
 * am 03.10.2026 für 9 von 79 Releases. Verhindern lässt sich das nicht, die
 * Lücke sitzt in fremden Daten. Was sich bauen lässt, ist, dass sie nicht
 * still bleibt: Der Zähler steht an der Glocke, und hier steht die Arbeit.
 *
 * Eingefügt wird die aus dem Browser kopierte Adresse. Eine **Produkt**-Adresse
 * gilt für dieses Release, eine **Concept**-Adresse für das ganze Spiel – bei
 * einem Cross-Gen-Titel also für beide Fassungen auf einmal. Den Weg zur
 * Adresse kürzt seit f1l je Zeile „Im Store suchen" (`storeSuchUrl`).
 *
 * Gespeichert wird und der Preis kommt im selben Aufruf: Ohne das stünde die
 * Zeile bis zum nächsten Preislauf stumm da, weil die Tagesfrist greift.
 *
 * **„Nicht im Store"** (Nachtrag 20j-c-b): Manches gibt es im Store nicht
 * (Disc-Bündel wie Dark Souls Trilogy). Der Vermerk nimmt die Zeile aus
 * „Offen", Glocke und Einstellungen; an ihrer Stelle steht bis zum Verlassen
 * der Ansicht ein Platzhalter mit Rückgängig, wie bei „Käufe ohne Spiel".
 * Der zweite Reiter „Nicht im Store" führt die vermerkten mit „zurücknehmen".
 * Der Reiter steht in der Adresse. Was entschieden wird, steht in
 * `storenachtragen.ts`.
 */

/** Was der Einzelabruf zurueckgibt (`POST /api/sync/store/:releaseId`, Stufe 21d). */
type StoreAntwort = {
  status: 'erfolg' | 'fehler'
  geprueft: number
  mitPreis: number
  imAngebot: number
  imPlusKatalog: number
  zugeordnet: number
  ohneTreffer: number
  nochOffen: number
  anfragen: number
  weiter: boolean
  meldung?: string
  fehler?: string
}

export function StoreNachtragen() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const reiter: NachpflegeReiter = reiterAus(params.get(REITER_PARAM))
  const [daten, setDaten] = useState<{ eintraege: StoreOffen[]; vermerkt: StoreVermerkt[] } | null>(null)
  const [ladefehler, setLadefehler] = useState<string | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [werte, setWerte] = useState<Record<number, string>>({})
  const [aktiv, setAktiv] = useState<number | null>(null)
  const [meldungen, setMeldungen] = useState<Record<number, string>>({})
  const [platz, setPlatz] = useState<Map<number, Platz<StoreOffen>>>(new Map())

  const laden = useCallback(async () => {
    try {
      const a = await anfrage<{ eintraege: StoreOffen[]; vermerkt?: StoreVermerkt[] }>('/api/sync/store/offen')
      setDaten({ eintraege: a.eintraege, vermerkt: a.vermerkt ?? [] })
    } catch (f) {
      setLadefehler(f instanceof Error ? f.message : 'Laden fehlgeschlagen.')
    }
  }, [])

  useEffect(() => {
    void laden()
  }, [laden])

  const zeilen = daten ? mitPlatzhaltern(daten.eintraege, platz) : []
  const offen = offeneZahl(zeilen)
  const vermerktAnzahl = daten ? vermerktZahl(daten.vermerkt, platz) : 0

  function reiterWechseln(neu: NachpflegeReiter) {
    if (neu === reiter) return
    const p = new URLSearchParams(params)
    if (neu === 'vermerkt') p.set(REITER_PARAM, REITER_VERMERKT)
    else p.delete(REITER_PARAM)
    setParams(p, { replace: true, state: stateNachFilter(location.state) })
  }

  /** Eine Aktion mit Schreibsperre; ein Fehler bleibt stehen, bis die nächste beginnt. */
  async function tue(releaseId: number, aktion: () => Promise<void>, sonst: string) {
    setAktiv(releaseId)
    setFehler(null)
    try {
      await aktion()
    } catch (f) {
      setFehler(f instanceof Error ? f.message : sonst)
    } finally {
      setAktiv(null)
    }
  }

  async function eintragen(e: StoreOffen) {
    const adresse = (werte[e.releaseId] ?? '').trim()
    if (adresse === '') return
    setAktiv(e.releaseId)
    try {
      const antwort = await holen(`/api/sync/store/${e.releaseId}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ adresse }),
        signal: AbortSignal.timeout(30_000),
      })
      const daten = (await antwort.json()) as StoreAntwort & { fehler?: string }
      if (!antwort.ok) throw new Error(daten.fehler ?? 'Das hat nicht geklappt.')
      setMeldungen((m) => ({
        ...m,
        [e.releaseId]: daten.mitPreis > 0 ? 'Preis geholt.' : 'Gespeichert, aber der Store nennt dazu keinen Kaufpreis.',
      }))
      if (daten.mitPreis > 0) await laden()
    } catch (fehler) {
      setMeldungen((m) => ({ ...m, [e.releaseId]: fehler instanceof Error ? fehler.message : 'Unbekannter Fehler' }))
    } finally {
      setAktiv(null)
    }
  }

  const pfad = (releaseId: number) => `/api/sync/store/${releaseId}/nicht-im-store`

  /** Vermerken: Die Zeile wird zum Platzhalter mit Rückgängig, an ihrer Stelle. */
  const vermerken = (e: StoreOffen) =>
    tue(
      e.releaseId,
      async () => {
        await anfrage(pfad(e.releaseId), { methode: 'POST' })
        const stelle = stelleVon(zeilen, e.releaseId)
        setPlatz((m) => new Map(m).set(e.releaseId, { eintrag: e, ...stelle }))
        await laden()
      },
      'Vermerken fehlgeschlagen.',
    )

  const platzWeg = (releaseId: number) =>
    setPlatz((m) => {
      const neu = new Map(m)
      neu.delete(releaseId)
      return neu
    })

  /** Rückgängig am Platzhalter und „zurücknehmen" im zweiten Reiter sind derselbe Weg. */
  const zuruecknehmen = (releaseId: number) =>
    tue(
      releaseId,
      async () => {
        await anfrage(pfad(releaseId), { methode: 'DELETE' })
        await laden()
        platzWeg(releaseId)
      },
      'Zurücknehmen fehlgeschlagen.',
    )

  const jePlattform = PLATTFORMEN.map(
    (p) => [p, zeilen.filter((z) => z.platz === null && z.eintrag.plattform === p).length] as const,
  ).filter(([, n]) => n > 0)

  return (
    <>
      <Kopfzeile titel="Store-Einträge nachtragen" zurueck />
      <div className="seite nachpflegeseite">
        <p className="hinweiszeile">
          {reiter === 'offen'
            ? 'Für diese Releases kennt IGDB keinen Eintrag im PlayStation Store, deshalb fehlt ihr Digitalpreis. Öffne das Spiel im Store, kopiere die Adresse und füge sie ein – eine Produktseite gilt für dieses Release, eine Concept-Seite für beide Plattformen. Gibt es das Spiel im Store nicht, vermerke es.'
            : 'Diese Releases hast du als „nicht im Store" vermerkt. Glocke und Einstellungen zählen sie nicht mit; eine eingetragene Adresse hebt den Vermerk auf.'}
        </p>
        {ladefehler && <p role="alert">{ladefehler}</p>}
        {fehler && <p role="alert">{fehler}</p>}
        <div className="segmente" role="group" aria-label="Store-Einträge">
          <button type="button" aria-pressed={reiter === 'offen'} onClick={() => reiterWechseln('offen')}>
            Offen{daten && <span className="zahl">{offen}</span>}
          </button>
          <button type="button" aria-pressed={reiter === 'vermerkt'} onClick={() => reiterWechseln('vermerkt')}>
            Nicht im Store{daten && <span className="zahl">{vermerktAnzahl}</span>}
          </button>
        </div>
        {daten === null ? (
          !ladefehler && <p className="ruhig">wird geladen …</p>
        ) : reiter === 'vermerkt' ? (
          <Vermerkt eintraege={daten.vermerkt} aktiv={aktiv} zuruecknehmen={(id) => void zuruecknehmen(id)} />
        ) : zeilen.length === 0 ? (
          <p className="ruhig">
            {vermerktAnzahl > 0
              ? `Nichts nachzutragen – ${vermerktAnzahl} ${vermerktAnzahl === 1 ? 'Release ist' : 'Releases sind'} als „nicht im Store" vermerkt.`
              : 'Nichts nachzutragen – jedes gefragte Release hat einen Store-Eintrag.'}
          </p>
        ) : (
          <>
            <div className="nachpflegekopf">
              <span className="pille">Alle {offen}</span>
              {jePlattform.map(([p, n]) => (
                <span key={p} className="pille">
                  {p} {n}
                </span>
              ))}
            </div>
            <div className="nachpflege">
              {zeilen.map(({ eintrag: e, platz: p }) =>
                p ? (
                  <div key={e.releaseId} className="rueck laeuft" role="status">
                    <span>
                      „{e.titel}" · {e.plattform} als nicht im Store vermerkt.
                    </span>
                    <span className="fueller" />
                    <button
                      type="button"
                      className="klein"
                      disabled={aktiv !== null}
                      onClick={() => void zuruecknehmen(e.releaseId)}
                    >
                      Rückgängig
                    </button>
                  </div>
                ) : (
                  <div key={e.releaseId} className="nachpflegezeile">
                    <span className="nachpflegetitel">
                      <span>
                        {e.titel} <span className="still">· {e.plattform}</span>
                      </span>
                      <span className="nachpflegewege">
                        <a href={storeSuchUrl(e.titel)} target="_blank" rel="noopener">
                          Im Store suchen
                        </a>
                        <button
                          type="button"
                          className="knopf leiser"
                          disabled={aktiv !== null}
                          onClick={() => void vermerken(e)}
                        >
                          Nicht im Store
                        </button>
                      </span>
                    </span>
                    <input
                      type="url"
                      inputMode="url"
                      placeholder="Store-Adresse einfügen"
                      value={werte[e.releaseId] ?? ''}
                      onChange={(ev) => setWerte((w) => ({ ...w, [e.releaseId]: ev.target.value }))}
                      disabled={aktiv !== null}
                      aria-label={`Store-Adresse für ${e.titel}`}
                    />
                    <button
                      type="button"
                      onClick={() => void eintragen(e)}
                      disabled={aktiv !== null || (werte[e.releaseId] ?? '').trim() === ''}
                    >
                      {aktiv === e.releaseId ? 'läuft …' : 'eintragen'}
                    </button>
                    {meldungen[e.releaseId] && (
                      <span className="still" role="status">
                        {meldungen[e.releaseId]}
                      </span>
                    )}
                  </div>
                ),
              )}
            </div>
          </>
        )}
      </div>
    </>
  )
}

/** Der Reiter „Nicht im Store": je Zeile „zurücknehmen". Glocke und Einstellungen zählen diese Releases nicht. */
function Vermerkt({
  eintraege,
  aktiv,
  zuruecknehmen,
}: {
  eintraege: StoreVermerkt[]
  aktiv: number | null
  zuruecknehmen: (releaseId: number) => void
}) {
  if (eintraege.length === 0) return <p className="ruhig">Nichts als „nicht im Store" vermerkt.</p>
  return (
    <div className="nachpflege">
      {eintraege.map((e) => (
        <div key={e.releaseId} className="nachpflegezeile">
          <span className="nachpflegetitel">
            <span>
              {e.titel} <span className="still">· {e.plattform}</span>
            </span>
            <span className="nachpflegewege">
              <a href={storeSuchUrl(e.titel)} target="_blank" rel="noopener">
                Im Store suchen
              </a>
            </span>
          </span>
          <span className="still">vermerkt am {datumMitJahr(e.vermerktAm)}</span>
          <button type="button" className="knopf leiser" disabled={aktiv !== null} onClick={() => zuruecknehmen(e.releaseId)}>
            {aktiv === e.releaseId ? 'läuft …' : 'zurücknehmen'}
          </button>
        </div>
      ))}
    </div>
  )
}
