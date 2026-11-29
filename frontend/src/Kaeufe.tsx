import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { anfrage, datumMitJahr, type IgdbKandidat } from './api'
import { stateNachFilter } from './filterverlauf'
import {
  alleGewaehlt,
  alleOderKeiner,
  gesehenText,
  gewaehlteKaeufe,
  gewaehlterTreffer,
  gruppen,
  hauptwahl,
  inPortionen,
  kaufKey,
  mitPlatzhaltern,
  offeneZahl,
  stelleVon,
  uebernahmeZurueck,
  uebernommenText,
  umschalten,
  type Platz,
  type UebernahmeAntwort,
  type Zeile,
} from './kaeufeansicht'
import { Kopfzeile } from './Kopfzeile'
import type { KaufOhneSpiel, KaufSpielDa, OffeneKaeufe } from './Offenes'
import { useDanebenSchliesst, useZeilenmenue } from './PreisZeile'
import { useEscape } from './spieldetail/useEscape'
import { PlattformChip } from './SpielTeile'
import { Zeichen } from './Symbole'

/**
 * Käufe ohne Spiel (Stufe 18t-b, Abschnitt 7.7): was Sony als gekauft nennt,
 * ohne Release in der Sammlung. Eine eigene Werkzeug-Ansicht mit den Reitern
 * „Offen" und „Ausgeblendet" (Entscheidung des Nutzers am Prototyp vom
 * 29.11.2026, Variante B) – die Einstellungen zeigen nur noch die Zahl.
 *
 * - **Übernommen wird nur per Tipp**, nie automatisch: Der Titel klappt die
 *   Tafel auf, ein eindeutiger IGDB-Treffer ist vorgewählt, aber erst der
 *   Hauptknopf schreibt. Danach steht an der Stelle der Zeile die
 *   Bestätigung mit „Zum Spiel" und Rückgängig.
 * - **Ausblenden** einzeln über das Zeilenmenü (am Desktop als Pille), mit
 *   Rückgängig an der Stelle der Zeile; mehrere über „Auswählen" und die
 *   Auswahlleiste, deren Rückgängig alle zurückholt.
 * - Fehler bleiben stehen, bis sie weggeklickt werden – eine Meldung, die nur
 *   kurz da war, sagt nach dem Wegsehen nichts mehr.
 *
 * Was entschieden wird (Gruppen, Platzhalter, Auswahl, Hauptknopf,
 * Rückweg), steht in `kaeufeansicht.ts`.
 */

type Reiter = 'offen' | 'ausgeblendet'

const plattformText = (p: string) => (p === 'PSVITA' ? 'Vita' : p)
const fehlerText = (f: unknown, sonst: string) => (f instanceof Error ? f.message : sonst)

export function Kaeufe() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const reiter: Reiter = params.get('reiter') === 'ausgeblendet' ? 'ausgeblendet' : 'offen'
  const [daten, setDaten] = useState<OffeneKaeufe | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [platz, setPlatz] = useState<Map<string, Platz<KaufOhneSpiel>>>(new Map())
  const [aufgeklappt, setAufgeklappt] = useState<string | null>(null)
  /** `null`: kein Auswahlmodus. */
  const [auswahl, setAuswahl] = useState<Set<string> | null>(null)
  /** Nach dem Ausblenden mehrerer: die Leiste trägt das Rückgängig. */
  const [leiste, setLeiste] = useState<Array<{ entitlementId: string; plattform: string }> | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  const laden = useCallback(async () => {
    try {
      setDaten(await anfrage<OffeneKaeufe>('/api/psn/kaeufe-offen'))
    } catch (f) {
      setMeldung(fehlerText(f, 'Die Käufe ließen sich nicht laden.'))
    }
  }, [])

  useEffect(() => {
    void laden()
  }, [laden])

  const zeilen = daten ? mitPlatzhaltern(daten.eintraege, platz) : []
  const offenZahl = offeneZahl(zeilen)

  function reiterWechseln(neu: Reiter) {
    if (neu === reiter) return
    const p = new URLSearchParams(params)
    if (neu === 'ausgeblendet') p.set('reiter', 'ausgeblendet')
    else p.delete('reiter')
    setParams(p, { replace: true, state: stateNachFilter(location.state) })
    setAuswahl(null)
    setAufgeklappt(null)
  }

  /** Eine Aktion mit Schreibsperre; ein Fehler bleibt als Meldung stehen. */
  async function tue(aktion: () => Promise<void>, sonst: string) {
    setLaeuft(true)
    setMeldung(null)
    try {
      await aktion()
    } catch (f) {
      setMeldung(fehlerText(f, sonst))
    } finally {
      setLaeuft(false)
    }
  }

  const schluessel = (e: KaufOhneSpiel) => ({ entitlementId: e.entitlementId, plattform: e.plattform })

  /** Einzeln ausblenden: Die Zeile wird zum Platzhalter mit Rückgängig, an ihrer Stelle. */
  const ausblenden = (z: Zeile<KaufOhneSpiel>) =>
    tue(async () => {
      await anfrage('/api/psn/kaeufe/ausblenden', { methode: 'POST', koerper: { kaeufe: [schluessel(z.eintrag)] } })
      const stelle = stelleVon(zeilen, z.key)
      setPlatz((m) => new Map(m).set(z.key, { art: 'aus', eintrag: z.eintrag, ...stelle }))
      if (aufgeklappt === z.key) setAufgeklappt(null)
      setLeiste(null)
      await laden()
    }, 'Ausblenden fehlgeschlagen.')

  /** Rückgängig des Ausblendens ist das Zurückholen. */
  const einblenden = (kaeufe: Array<{ entitlementId: string; plattform: string }>) =>
    Promise.all(inPortionen(kaeufe).map((teil) => anfrage('/api/psn/kaeufe/einblenden', { methode: 'POST', koerper: { kaeufe: teil } })))

  const platzWeg = (key: string) =>
    setPlatz((m) => {
      const neu = new Map(m)
      neu.delete(key)
      return neu
    })

  const ausblendenZurueck = (key: string, e: KaufOhneSpiel) =>
    tue(async () => {
      await einblenden([schluessel(e)])
      await laden()
      platzWeg(key)
    }, 'Rückgängig fehlgeschlagen.')

  async function mehrereAusblenden() {
    if (!auswahl) return
    const kaeufe = gewaehlteKaeufe(zeilen, auswahl)
    if (kaeufe.length === 0) return
    await tue(async () => {
      for (const teil of inPortionen(kaeufe)) await anfrage('/api/psn/kaeufe/ausblenden', { methode: 'POST', koerper: { kaeufe: teil } })
      setAuswahl(null)
      setLeiste(kaeufe)
      await laden()
    }, 'Ausblenden fehlgeschlagen.')
  }

  async function mehrereZurueck() {
    if (!leiste) return
    const kaeufe = leiste
    await tue(async () => {
      await einblenden(kaeufe)
      setLeiste(null)
      await laden()
    }, 'Rückgängig fehlgeschlagen – die Käufe stehen im Reiter „Ausgeblendet".')
  }

  /** Übernehmen: Die Bestätigung steht an der Stelle der Zeile, mit dem Rückweg aus der Antwort. */
  const uebernehmen = (z: Zeile<KaufOhneSpiel>, ziel: Record<string, unknown>) =>
    tue(async () => {
      const a = await anfrage<UebernahmeAntwort>('/api/psn/kaeufe/uebernehmen', {
        methode: 'POST',
        koerper: { ...schluessel(z.eintrag), ziel },
      })
      const stelle = stelleVon(zeilen, z.key)
      setPlatz((m) =>
        new Map(m).set(z.key, { art: 'gut', eintrag: z.eintrag, ...stelle, text: uebernommenText(a, z.eintrag.titel), spielId: a.spielId, schritte: uebernahmeZurueck(a) }),
      )
      setAufgeklappt(null)
      setLeiste(null)
      await laden()
    }, 'Übernehmen fehlgeschlagen.')

  /**
   * Rückgängig des Übernehmens, Schritt für Schritt wie im Scanner. Scheitert
   * einer, bleibt der Rest am Platzhalter, und „Rückgängig" setzt dort an –
   * die erledigten Schritte noch einmal zu schicken, liefe auf 404.
   */
  async function uebernahmeZurueckGehen(key: string, p: Platz<KaufOhneSpiel> & { art: 'gut' }) {
    setLaeuft(true)
    setMeldung(null)
    let i = 0
    try {
      for (; i < p.schritte.length; i++) {
        const s = p.schritte[i]
        await anfrage(s.pfad, { methode: s.methode, koerper: s.koerper })
      }
      await laden()
      platzWeg(key)
    } catch (f) {
      setPlatz((m) => new Map(m).set(key, { ...p, schritte: p.schritte.slice(i) }))
      setMeldung(`Rückgängig nur zum Teil: ${fehlerText(f, 'fehlgeschlagen')} – „Rückgängig" an der Zeile versucht den Rest noch einmal.`)
    } finally {
      setLaeuft(false)
    }
  }

  const zurueckholen = (e: KaufOhneSpiel) =>
    tue(async () => {
      await einblenden([schluessel(e)])
      await laden()
    }, 'Zurückholen fehlgeschlagen.')

  const auswahlStarten = (key?: string) => {
    setAufgeklappt(null)
    setLeiste(null)
    setAuswahl(new Set(key ? [key] : []))
  }

  const ausgeblendetZahl = daten?.ausgeblendetAnzahl ?? 0
  const waehlbar = zeilen.filter((z) => z.platz === null).map((z) => z.key)
  const { da, rest } = gruppen(zeilen)

  function zeile(z: Zeile<KaufOhneSpiel>) {
    if (z.platz) {
      const p = z.platz
      return (
        <li key={z.key} className="kaufzeile">
          {p.art === 'aus' ? (
            <div className="rueck laeuft" role="status">
              <span>„{z.eintrag.titel}" ausgeblendet.</span>
              <span className="fueller" />
              <button type="button" className="klein" disabled={laeuft} onClick={() => void ausblendenZurueck(z.key, z.eintrag)}>
                Rückgängig
              </button>
            </div>
          ) : (
            <div className="rueck gut" role="status">
              <span>
                ✓ „{z.eintrag.titel}" {p.text}
              </span>
              <span className="fueller" />
              <Link to={`/spiel/${p.spielId}`} className="klein">
                Zum Spiel
              </Link>
              <button type="button" className="klein" disabled={laeuft} onClick={() => void uebernahmeZurueckGehen(z.key, p)}>
                Rückgängig
              </button>
            </div>
          )}
        </li>
      )
    }
    if (auswahl) {
      const an = auswahl.has(z.key)
      const schalten = () => setAuswahl((a) => (a ? umschalten(a, z.key) : a))
      return (
        <li
          key={z.key}
          className={an ? 'kaufzeile waehlbar gewaehlt' : 'kaufzeile waehlbar'}
          role="checkbox"
          aria-checked={an}
          tabIndex={0}
          onClick={schalten}
          onKeyDown={(ev) => {
            if (ev.key === ' ' || ev.key === 'Enter') {
              ev.preventDefault()
              schalten()
            }
          }}
        >
          <span className="waehlkasten" aria-hidden="true">
            {an && <Zeichen name="haken" groesse={16} strich={2.2} />}
          </span>
          <span className="kauftext">
            <KaufText e={z.eintrag} />
          </span>
        </li>
      )
    }
    return (
      <KaufZeile
        key={z.key}
        z={z}
        offen={aufgeklappt === z.key}
        laeuft={laeuft}
        umschalten={() => setAufgeklappt((a) => (a === z.key ? null : z.key))}
        ausblenden={() => void ausblenden(z)}
        mehrere={() => auswahlStarten(z.key)}
        uebernehmen={(ziel) => void uebernehmen(z, ziel)}
      />
    )
  }

  return (
    <>
      <Kopfzeile titel="Käufe ohne Spiel" zurueck />
      <div className="seite kaeufe">
        <p className="hinweiszeile">
          Sony nennt diese Käufe, in der Sammlung fehlt dazu ein Release.{' '}
          {daten && gesehenText(daten.eintraege.map((e) => e.seit), datumMitJahr)} Übernommen wird nur, was du antippst.
        </p>
        {meldung && (
          <div className="rueck schlecht" role="alert">
            <span>{meldung}</span>
            <span className="fueller" />
            <button type="button" className="klein" onClick={() => setMeldung(null)}>
              Schließen
            </button>
          </div>
        )}
        <div className="segmente" role="group" aria-label="Käufe ohne Spiel">
          <button type="button" aria-pressed={reiter === 'offen'} onClick={() => reiterWechseln('offen')}>
            Offen{daten && <span className="zahl">{offenZahl}</span>}
          </button>
          <button type="button" aria-pressed={reiter === 'ausgeblendet'} onClick={() => reiterWechseln('ausgeblendet')}>
            Ausgeblendet{daten && <span className="zahl">{ausgeblendetZahl}</span>}
          </button>
        </div>

        {!daten ? (
          <p className="ruhig">wird geladen …</p>
        ) : reiter === 'ausgeblendet' ? (
          <Ausgeblendet eintraege={daten.ausgeblendet} laeuft={laeuft} zurueckholen={(e) => void zurueckholen(e)} />
        ) : zeilen.length === 0 ? (
          <p className="hinweiszeile">
            {ausgeblendetZahl > 0
              ? `Keine offenen Käufe ohne Spiel – ${ausgeblendetZahl} ${ausgeblendetZahl === 1 ? 'ist' : 'sind'} ausgeblendet.`
              : 'Keine Käufe ohne Spiel. Alles, was Sony als gekauft nennt, steht in der Sammlung.'}
          </p>
        ) : (
          <>
            <div className="listenkopf">
              <span>
                <span className="zahl leise">{offenZahl}</span> {offenZahl === 1 ? 'Kauf' : 'Käufe'}
              </span>
              <span className="fueller" />
              {auswahl ? (
                <button type="button" className="knopf leiser" disabled={waehlbar.length === 0} onClick={() => setAuswahl((a) => alleOderKeiner(a ?? new Set(), waehlbar))}>
                  {alleGewaehlt(auswahl, waehlbar) ? 'Keinen wählen' : 'Alle wählen'}
                </button>
              ) : (
                <button type="button" className="knopf leiser" disabled={laeuft || waehlbar.length === 0} onClick={() => auswahlStarten()}>
                  Auswählen
                </button>
              )}
            </div>
            {da.length > 0 && (
              <>
                <h2 className="kaufgruppe">
                  Spiel schon da <span className="zahl">{da.filter((z) => z.platz === null).length}</span>
                </h2>
                <ul className="preisliste">{da.map(zeile)}</ul>
                {rest.length > 0 && <h2 className="kaufgruppe">Weitere Käufe</h2>}
              </>
            )}
            {rest.length > 0 && <ul className="preisliste">{rest.map(zeile)}</ul>}
          </>
        )}

        {reiter === 'offen' && auswahl && (
          <div className="auswahlleiste">
            <span>
              <span className="zahl">{auswahl.size}</span> ausgewählt
            </span>
            <span className="fueller" />
            <button type="button" className="knopf leiser" onClick={() => setAuswahl(null)}>
              Abbrechen
            </button>
            <button type="button" className="knopf betont" disabled={laeuft || auswahl.size === 0} onClick={() => void mehrereAusblenden()}>
              Ausblenden
            </button>
          </div>
        )}
        {reiter === 'offen' && !auswahl && leiste && (
          <div className="auswahlleiste" role="status">
            <span>
              <span className="zahl">{leiste.length}</span> ausgeblendet
            </span>
            <span className="fueller" />
            <button type="button" className="knopf leiser" onClick={() => setLeiste(null)}>
              OK
            </button>
            <button type="button" className="knopf" disabled={laeuft} onClick={() => void mehrereZurueck()}>
              Rückgängig
            </button>
          </div>
        )}
      </div>
    </>
  )
}

/** Titel und Meta-Zeile: Plattform von Sony, bei „Spiel schon da" die Plattformen des Spiels. */
function KaufText({ e, nachsatz }: { e: KaufOhneSpiel; nachsatz?: ReactNode }) {
  const s = e.spielDa[0]
  return (
    <>
      <span className="preistitel">{e.titel}</span>
      <span className="preismeta">
        <span>
          <PlattformChip plattform={e.plattform} />
        </span>
        {s && (
          <span>
            {s.plattformen.map((p) => (
              <PlattformChip key={p} plattform={p} />
            ))}{' '}
            in der Sammlung
          </span>
        )}
        {nachsatz}
      </span>
    </>
  )
}

/** Die Zeile eines offenen Kaufs: Text zum Aufklappen, am Desktop die Pillen, „⋯" mit dem Menü. */
function KaufZeile({
  z,
  offen,
  laeuft,
  umschalten,
  ausblenden,
  mehrere,
  uebernehmen,
}: {
  z: Zeile<KaufOhneSpiel>
  offen: boolean
  laeuft: boolean
  umschalten: () => void
  ausblenden: () => void
  mehrere: () => void
  uebernehmen: (ziel: Record<string, unknown>) => void
}) {
  const zm = useZeilenmenue()
  const menueOffen = zm.offen === z.key
  const anker = useRef<HTMLSpanElement>(null)
  useDanebenSchliesst(menueOffen, anker, zm.schliessen)
  const e = z.eintrag

  /** Erst zu, dann die Aktion – wie in der Preisliste. */
  const waehle = (aktion: () => void) => () => {
    zm.schliessen()
    aktion()
  }

  return (
    <li className={offen ? 'kaufzeile offen' : 'kaufzeile'}>
      <button type="button" className="kauftext" aria-expanded={offen} onClick={umschalten}>
        <KaufText e={e} />
      </button>
      <div className="hauptaktion">
        <button type="button" disabled={laeuft} onClick={umschalten}>
          <Zeichen name="umhaengen" groesse={15} />
          Übernehmen …
        </button>
        <button type="button" className="ruhend" disabled={laeuft} onClick={ausblenden}>
          Ausblenden
        </button>
      </div>
      <span className="menueanker" ref={anker}>
        <button
          type="button"
          className="ikone"
          aria-label={`Mehr zu „${e.titel}"`}
          aria-haspopup="menu"
          aria-expanded={menueOffen}
          onClick={() => (menueOffen ? zm.schliessen() : zm.oeffnen(z.key))}
        >
          <Zeichen name="mehr" groesse={20} />
        </button>
        {menueOffen && <KaufMenue schliessen={zm.schliessen} laeuft={laeuft} waehle={waehle} umschalten={umschalten} ausblenden={ausblenden} mehrere={mehrere} />}
      </span>
      {offen && <UebernahmeTafel e={e} laeuft={laeuft} uebernehmen={uebernehmen} ausblenden={ausblenden} schliessen={umschalten} />}
    </li>
  )
}

function KaufMenue({
  schliessen,
  laeuft,
  waehle,
  umschalten,
  ausblenden,
  mehrere,
}: {
  schliessen: () => void
  laeuft: boolean
  waehle: (aktion: () => void) => () => void
  umschalten: () => void
  ausblenden: () => void
  mehrere: () => void
}) {
  useEscape(schliessen)
  return (
    <div className="tafel menuetafel zeilenmenue" role="menu">
      {/* Übernehmen und Ausblenden stehen am Desktop als Pillen in der Zeile. */}
      <button type="button" role="menuitem" className="menuepunkt nur-handy" disabled={laeuft} onClick={waehle(umschalten)}>
        <Zeichen name="umhaengen" groesse={18} />
        Übernehmen …
      </button>
      <button type="button" role="menuitem" className="menuepunkt nur-handy" disabled={laeuft} onClick={waehle(ausblenden)}>
        <Zeichen name="abgebrochen" groesse={18} />
        Ausblenden
      </button>
      <hr className="nur-handy" />
      <button type="button" role="menuitem" className="menuepunkt" disabled={laeuft} onClick={waehle(mehrere)}>
        <Zeichen name="haken" groesse={18} />
        Mehrere auswählen
      </button>
    </div>
  )
}

/** Was `GET /api/psn/kaeufe/kandidaten` liefert. */
type KandidatenAntwort = {
  titel: string
  plattform: string
  begriff: string
  kandidaten: Array<IgdbKandidat & { spielId: number | null }>
  eindeutig: number | null
  spielDa: KaufSpielDa[]
  zweifel: boolean
}

/**
 * Die Tafel unter einer aufgeklappten Zeile. Sie fragt IGDB sofort – auch in
 * Fall (a), wo „ergänzen" ohne IGDB geht: Erst die Kandidaten sagen, ob IGDB
 * den Kauf als eigenes Spiel führt (`zweifel`), und dann wird „als eigenes
 * Spiel" der Hauptknopf.
 */
function UebernahmeTafel({
  e,
  laeuft,
  uebernehmen,
  ausblenden,
  schliessen,
}: {
  e: KaufOhneSpiel
  laeuft: boolean
  uebernehmen: (ziel: Record<string, unknown>) => void
  ausblenden: () => void
  schliessen: () => void
}) {
  const [antwort, setAntwort] = useState<KandidatenAntwort | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [sucht, setSucht] = useState(false)
  const [eigen, setEigen] = useState(false)
  /** `undefined`: noch nichts gewählt, der eindeutige Treffer gilt. */
  const [wahl, setWahl] = useState<number | null | undefined>(undefined)
  const [begriff, setBegriff] = useState(e.titel)
  const [sucheOffen, setSucheOffen] = useState(false)
  const [gesucht, setGesucht] = useState(false)

  const suchen = useCallback(
    async (q: string | null) => {
      setSucht(true)
      setFehler(null)
      try {
        const p = new URLSearchParams({ entitlementId: e.entitlementId, plattform: e.plattform })
        if (q !== null) p.set('q', q)
        setAntwort(await anfrage<KandidatenAntwort>(`/api/psn/kaeufe/kandidaten?${p}`))
        setWahl(undefined)
        if (q !== null) setGesucht(true)
      } catch (f) {
        setFehler(fehlerText(f, 'IGDB ließ sich nicht fragen.'))
      } finally {
        setSucht(false)
      }
    },
    [e.entitlementId, e.plattform],
  )

  useEffect(() => {
    void suchen(null)
  }, [suchen])

  const p = plattformText(e.plattform)
  const art = hauptwahl(e.spielDa.length, antwort?.zweifel ?? null, eigen)
  const sperre = laeuft || sucht

  if (art !== 'igdb') {
    const [s, ...weitere] = e.spielDa
    const eindeutigName = antwort?.kandidaten.find((k) => k.igdbId === antwort.eindeutig)?.name ?? e.titel
    const ergaenzen = (x: KaufSpielDa) => uebernehmen({ art: 'ergaenzen', gameId: x.spielId })
    const ergaenzenText = (x: KaufSpielDa) => `Als ${p}-Release zu ${x.titel} ergänzen`
    return (
      <div className="wahltafel breit">
        <div className="tafelname">Übernehmen</div>
        <p className="still">
          In der Sammlung steht <b className="leise">{s.titel}</b> mit{' '}
          {s.plattformen.map((x) => (
            <PlattformChip key={x} plattform={x} />
          ))}
          . Sony nennt diesen Kauf für <PlattformChip plattform={e.plattform} />.
        </p>
        {art === 'eigen' && <span className="aehnlich-hinweis">IGDB führt „{eindeutigName}" als eigenes Spiel.</span>}
        {art === 'ergaenzen' ? (
          <>
            <button type="button" className="knopf gross betont" disabled={laeuft} onClick={() => ergaenzen(s)}>
              {ergaenzenText(s)}
            </button>
            <p className="still">
              Ein {p}-Release mit Berechtigung „Kauf" kommt dazu;{' '}
              {s.plattformen.length === 1
                ? `die ${plattformText(s.plattformen[0])}-Fassung bleibt, wie sie ist.`
                : `die Fassungen für ${s.plattformen.map(plattformText).join(', ')} bleiben, wie sie sind.`}
            </p>
          </>
        ) : (
          <>
            <button type="button" className="knopf gross betont" disabled={laeuft} onClick={() => setEigen(true)}>
              Als eigenes Spiel …
            </button>
            <p className="still">Danach wählst du den IGDB-Eintrag; vorgewählt ist „{eindeutigName}".</p>
          </>
        )}
        <div className="knopfzeile">
          {art === 'ergaenzen' ? (
            <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => setEigen(true)}>
              Stattdessen als eigenes Spiel …
            </button>
          ) : (
            <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => ergaenzen(s)}>
              Doch {ergaenzenText(s).charAt(0).toLowerCase() + ergaenzenText(s).slice(1)}
            </button>
          )}
          {weitere.map((x) => (
            <button key={x.spielId} type="button" className="knopf leiser" disabled={laeuft} onClick={() => ergaenzen(x)}>
              {ergaenzenText(x)}
            </button>
          ))}
          <button type="button" className="knopf leiser" disabled={laeuft} onClick={ausblenden}>
            Ausblenden
          </button>
          <button type="button" className="knopf leiser" onClick={schliessen}>
            Schließen
          </button>
        </div>
      </div>
    )
  }

  const kandidaten = antwort?.kandidaten ?? []
  const gewaehlt = antwort ? gewaehlterTreffer(antwort.eindeutig, wahl) : null
  const g = kandidaten.find((k) => k.igdbId === gewaehlt) ?? null
  const suchfeld = sucheOffen || gesucht || (antwort !== null && kandidaten.length === 0) || fehler !== null
  // Ohne IGDB nur, wo die Suche nichts fand oder IGDB nicht antwortet – der
  // Tipp ist die ausdrückliche Anweisung (Entscheidung vom 29.11.2026).
  const ohneIgdb = (antwort !== null && kandidaten.length === 0) || fehler !== null

  return (
    <div className="wahltafel breit">
      <div className="tafelname">IGDB-Treffer · Plattform von Sony: {p}</div>
      {fehler && <p className="aehnlich-hinweis" role="alert">{fehler}</p>}
      {sucht && <p className="still">IGDB wird gefragt …</p>}
      {antwort && !sucht && kandidaten.length === 0 && (
        <p className="still">{gesucht ? 'Nichts gefunden – anderen Begriff versuchen.' : 'Die Suche nach dem Titel fand nichts.'}</p>
      )}
      {kandidaten.length > 0 && (
        <ul className="kandidaten">
          {kandidaten.map((k) => {
            const an = k.igdbId === gewaehlt
            return (
              <li key={k.igdbId}>
                <button type="button" className={an ? 'kandidat gewaehlt' : 'kandidat'} aria-pressed={an} disabled={sperre} onClick={() => setWahl(an ? null : k.igdbId)}>
                  <span className="kandidat-bild">{k.cover ? <img src={k.cover} alt="" loading="lazy" /> : <span aria-hidden="true">?</span>}</span>
                  <span className="kandidat-text">
                    <strong>{k.name}</strong>
                    <span className="zeile">
                      {k.erscheinungsdatum ? k.erscheinungsdatum.slice(0, 4) : 'Datum unbekannt'}
                      {k.typ && ` · ${k.typ}`}
                      {k.plattformen.length > 0 && ` · ${k.plattformen.map(plattformText).join(', ')}`}
                    </span>
                    {k.igdbId === antwort?.eindeutig && <span className="zeile">eindeutiger Treffer</span>}
                    {k.spielId !== null && <span className="zeile">steht schon in der Sammlung – das Release kommt dorthin</span>}
                  </span>
                  <span className="scan-haken">{an && <Zeichen name="haken" groesse={20} strich={2} />}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {antwort && kandidaten.length > 0 && antwort.eindeutig === null && !gesucht && (
        <p className="still">Kein eindeutiger Treffer – wähle einen oder suche anders. Ist es gar kein Spiel, blende es aus.</p>
      )}
      {suchfeld && (
        <form
          className="suchzeile"
          onSubmit={(ev) => {
            ev.preventDefault()
            if (begriff.trim() !== '') void suchen(begriff.trim())
          }}
        >
          <input type="search" value={begriff} onChange={(ev) => setBegriff(ev.target.value)} aria-label="Suchbegriff für IGDB" placeholder="Titel bei IGDB suchen" />
          <button type="submit" disabled={sperre || begriff.trim() === ''}>
            {sucht ? 'sucht …' : 'Suchen'}
          </button>
        </form>
      )}
      <button
        type="button"
        className="knopf gross betont"
        disabled={!g || sperre}
        onClick={() => g && uebernehmen({ art: 'neu', igdbId: g.igdbId })}
      >
        {!g ? 'Erst einen Treffer wählen' : g.spielId !== null ? `Als ${p}-Release zu ${g.name} ergänzen` : 'Als neues Spiel übernehmen'}
      </button>
      <p className="still">
        {g
          ? `${g.spielId !== null ? `Ergänzt „${g.name}" um ein` : `Legt „${g.name}" mit`} ${p}-Release${g.spielId !== null ? '' : ' an'}, Berechtigung „Kauf". Wartet eine Trophäenliste mit gleichem Titel, wird sie angehängt.`
          : 'Übernommen wird nur, was du wählst.'}
      </p>
      {ohneIgdb && (
        <p className="still">
          Nicht dabei?{' '}
          <button type="button" className="knopf leiser" disabled={sperre} onClick={() => uebernehmen({ art: 'neu', igdbId: null })}>
            Ohne IGDB-Eintrag übernehmen
          </button>
        </p>
      )}
      <div className="knopfzeile">
        {!suchfeld && (
          <button type="button" className="knopf leiser" disabled={sperre} onClick={() => setSucheOffen(true)}>
            Anders suchen
          </button>
        )}
        {e.spielDa.length > 0 && (
          <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => setEigen(false)}>
            Doch als {p}-Release ergänzen …
          </button>
        )}
        <button type="button" className="knopf leiser" disabled={laeuft} onClick={ausblenden}>
          Ausblenden
        </button>
        <button type="button" className="knopf leiser" onClick={schliessen}>
          Schließen
        </button>
      </div>
    </div>
  )
}

/** Der Reiter „Ausgeblendet": je Zeile „Zurückholen". Die Glocke zählt diese Käufe nicht. */
function Ausgeblendet({ eintraege, laeuft, zurueckholen }: { eintraege: KaufOhneSpiel[]; laeuft: boolean; zurueckholen: (e: KaufOhneSpiel) => void }) {
  if (eintraege.length === 0) return <p className="hinweiszeile">Nichts ausgeblendet.</p>
  return (
    <>
      <div className="listenkopf">
        <span>
          <span className="zahl leise">{eintraege.length}</span> ausgeblendet – die Glocke zählt sie nicht mit
        </span>
      </div>
      <ul className="preisliste">
        {eintraege.map((e) => (
          <li key={kaufKey(e)} className="kaufzeile weg">
            <span className="kauftext">
              <KaufText
                e={e}
                nachsatz={
                  <>
                    <span>ausgeblendet am {datumMitJahr(e.ausgeblendetAm)}</span>
                    {e.seit === null && <span>Sony nennt ihn nicht mehr</span>}
                  </>
                }
              />
            </span>
            <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => zurueckholen(e)}>
              Zurückholen
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
