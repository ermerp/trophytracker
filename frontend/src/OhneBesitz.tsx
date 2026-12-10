import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { DISCTEXT, PLAN_ARTTEXT, STATUSTEXT, anfrage, datumMitJahr, type PlayStatus } from './api'
import { stateNachFilter } from './filterverlauf'
import { Kopfzeile } from './Kopfzeile'
import {
  absichtText,
  gruppen,
  monatJahr,
  nichtsZuEntscheiden,
  nichtsZuEntscheidenZahl,
  vermerkteZahl,
  zeilenFuer,
  zuEntscheiden,
  type OhneBesitzEintrag,
  type Platz,
  type Zeile,
} from './ohnebesitzansicht'
import { useDanebenSchliesst, useZeilenmenue } from './PreisZeile'
import { useEscape } from './spieldetail/useEscape'
import { spielzeitText } from './spielzeit'
import { Cover, PlattformChip, zustandsFarbe } from './SpielTeile'
import { Zeichen } from './Symbole'

/**
 * Gespielt ohne Besitz (Nachtrag f1u, Abschnitt 13.1): Releases auf PS4 und
 * PS5 mit Trophäenliste oder Spielzeit, aber weder Disc noch digital in der
 * Sammlung. Eine Werkzeug-Ansicht mit den Reitern „Offen" und „Vermerkt"
 * (Prototyp vom 10.12.2026, Vorbild `Kaeufe.tsx`).
 *
 * - **„Gespielt ohne Besitz"** vermerkt das Release; an der Stelle der Zeile
 *   steht danach die Meldung mit Rückgängig.
 * - **„Auf die Wunschliste"** steht nur im Menü (Entscheidung des Nutzers):
 *   Die Zeile bleibt stehen, wird ruhig („nichts zu entscheiden") und trägt
 *   die Bestätigung mit Rückgängig. Angelegt über den bestehenden Weg
 *   `POST /api/plans` am Release.
 * - **„Besitz erfassen …"** führt ins Spieldetail.
 * - Keine Mehrfachauswahl (Entscheidung des Nutzers vom 10.12.2026).
 *
 * Was entschieden wird (Ordnung, Zahlen, Platzhalter), steht in
 * `ohnebesitzansicht.ts`.
 */

type Reiter = 'offen' | 'vermerkt'

const fehlerText = (f: unknown, sonst: string) => (f instanceof Error ? f.message : sonst)

export function OhneBesitz() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const reiter: Reiter = params.get('reiter') === 'vermerkt' ? 'vermerkt' : 'offen'
  const [daten, setDaten] = useState<OhneBesitzEintrag[] | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [platz, setPlatz] = useState<Map<number, Platz>>(new Map())
  /** Nach „Auf die Wunschliste": je Release der neue Eintrag, für „Rückgängig". */
  const [wunsch, setWunsch] = useState<Map<number, number>>(new Map())
  const [laeuft, setLaeuft] = useState(false)

  const laden = useCallback(async () => {
    try {
      setDaten((await anfrage<{ eintraege: OhneBesitzEintrag[] }>('/api/ohne-besitz')).eintraege)
    } catch (f) {
      setMeldung(fehlerText(f, 'Die Liste ließ sich nicht laden.'))
    }
  }, [])

  useEffect(() => {
    void laden()
  }, [laden])

  const offen = daten ? zeilenFuer('offen', daten, platz) : []
  const vermerkt = daten ? zeilenFuer('vermerkt', daten, platz) : []
  const offenZahl = zuEntscheiden(offen)
  const ruhigZahl = nichtsZuEntscheidenZahl(offen)
  const vermerktZahl = vermerkteZahl(vermerkt)

  function reiterWechseln(neu: Reiter) {
    if (neu === reiter) return
    const p = new URLSearchParams(params)
    if (neu === 'vermerkt') p.set('reiter', 'vermerkt')
    else p.delete('reiter')
    setParams(p, { replace: true, state: stateNachFilter(location.state) })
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

  const ohne = <T,>(m: Map<number, T>, key: number) => {
    const neu = new Map(m)
    neu.delete(key)
    return neu
  }

  const pfad = (e: OhneBesitzEintrag) => `/api/releases/${e.releaseId}/ohne-besitz`

  const vermerken = (e: OhneBesitzEintrag) =>
    tue(async () => {
      await anfrage(pfad(e), { methode: 'POST' })
      setPlatz((m) => new Map(m).set(e.releaseId, { art: 'vermerkt', eintrag: e, vermerktAm: null }))
      setWunsch((m) => ohne(m, e.releaseId))
      await laden()
    }, 'Vermerken fehlgeschlagen.')

  const entfernen = (e: OhneBesitzEintrag) =>
    tue(async () => {
      const a = await anfrage<{ vermerktAm: string | null }>(pfad(e), { methode: 'DELETE' })
      setPlatz((m) => new Map(m).set(e.releaseId, { art: 'entfernt', eintrag: e, vermerktAm: a.vermerktAm ?? e.vermerktAm }))
      await laden()
    }, 'Entfernen fehlgeschlagen.')

  /** Rückgängig: das Vermerken nimmt der DELETE zurück, das Entfernen der POST mit dem alten Zeitpunkt. */
  const zurueck = (p: Platz) =>
    tue(async () => {
      if (p.art === 'vermerkt') await anfrage(pfad(p.eintrag), { methode: 'DELETE' })
      else await anfrage(pfad(p.eintrag), { methode: 'POST', koerper: p.vermerktAm === null ? {} : { vermerktAm: p.vermerktAm } })
      await laden()
      setPlatz((m) => ohne(m, p.eintrag.releaseId))
    }, 'Rückgängig fehlgeschlagen.')

  const aufWunschliste = (e: OhneBesitzEintrag) =>
    tue(async () => {
      const a = await anfrage<{ id: number }>('/api/plans', { methode: 'POST', koerper: { art: 'wunsch', releaseId: e.releaseId } })
      setWunsch((m) => new Map(m).set(e.releaseId, a.id))
      await laden()
    }, 'Auf die Wunschliste setzen fehlgeschlagen.')

  const wunschZurueck = (e: OhneBesitzEintrag, planId: number) =>
    tue(async () => {
      await anfrage(`/api/plans/${planId}`, { methode: 'DELETE' })
      await laden()
      setWunsch((m) => ohne(m, e.releaseId))
    }, 'Rückgängig fehlgeschlagen.')

  function offeneZeile(z: Zeile) {
    const e = z.eintrag
    if (z.platz) {
      const p = z.platz
      return (
        <li key={e.releaseId} className="preiszeile ohnebesitz">
          <div className="rueck laeuft" role="status">
            <span>„{e.titel}" als gespielt ohne Besitz vermerkt.</span>
            <span className="fueller" />
            <button type="button" className="klein" disabled={laeuft} onClick={() => void zurueck(p)}>
              Rückgängig
            </button>
          </div>
        </li>
      )
    }
    const planId = wunsch.get(e.releaseId)
    return (
      <OffeneZeile
        key={e.releaseId}
        e={e}
        laeuft={laeuft}
        vermerken={() => void vermerken(e)}
        aufWunschliste={() => void aufWunschliste(e)}
        wunschRueck={planId === undefined ? null : () => void wunschZurueck(e, planId)}
      />
    )
  }

  function vermerkteZeile(z: Zeile) {
    const e = z.eintrag
    if (z.platz) {
      const p = z.platz
      return (
        <li key={e.releaseId} className="preiszeile ohnebesitz vermerkt">
          <div className="rueck laeuft" role="status">
            <span>Vermerk für „{e.titel}" entfernt.</span>
            <span className="fueller" />
            <button type="button" className="klein" disabled={laeuft} onClick={() => void zurueck(p)}>
              Rückgängig
            </button>
          </div>
        </li>
      )
    }
    return (
      <li key={e.releaseId} className="preiszeile ohnebesitz vermerkt">
        <ZeilenKopf e={e} />
        <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => void entfernen(e)}>
          Vermerk entfernen
        </button>
      </li>
    )
  }

  return (
    <>
      <Kopfzeile titel="Gespielt ohne Besitz" zurueck />
      <div className="seite ohnebesitzseite">
        <p className="hinweiszeile">
          Gespielt – mit Trophäen oder Spielzeit –, aber weder Disc noch digital in der Sammlung. Ausgeliehen, über PS Plus, über ein
          anderes Konto oder als zweiter Spieler: Ein Vermerk sagt, dass das so stimmt. Wunschliste und Kaufliste bleiben davon unberührt.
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
        <div className="segmente" role="group" aria-label="Gespielt ohne Besitz">
          <button type="button" aria-pressed={reiter === 'offen'} onClick={() => reiterWechseln('offen')}>
            Offen{daten && <span className="zahl">{offenZahl}</span>}
          </button>
          <button type="button" aria-pressed={reiter === 'vermerkt'} onClick={() => reiterWechseln('vermerkt')}>
            Vermerkt{daten && <span className="zahl">{vermerktZahl}</span>}
          </button>
        </div>

        {!daten ? (
          <p className="ruhig">wird geladen …</p>
        ) : reiter === 'vermerkt' ? (
          vermerkt.length === 0 ? (
            <p className="hinweiszeile">Nichts vermerkt.</p>
          ) : (
            <>
              <div className="listenkopf">
                <span>
                  <span className="zahl leise">{vermerktZahl}</span> vermerkt – die Einstellungen zählen sie nicht mit
                </span>
              </div>
              <ul className="preisliste">{vermerkt.map(vermerkteZeile)}</ul>
            </>
          )
        ) : offen.length === 0 ? (
          <p className="hinweiszeile">
            {vermerktZahl > 0
              ? `Nichts offen – ${vermerktZahl} ${vermerktZahl === 1 ? 'ist' : 'sind'} vermerkt.`
              : 'Nichts offen. Alles, was du auf PS4 oder PS5 gespielt hast, steht mit Besitz in der Sammlung.'}
          </p>
        ) : (
          <>
            <div className="listenkopf">
              <span>
                <span className="zahl leise">{offenZahl}</span> zu entscheiden
                {ruhigZahl > 0 && ` · ${ruhigZahl} schon auf Wunsch- oder Kaufliste`}
              </span>
            </div>
            {gruppen(offen).map((g) => (
              <Fragment key={g.plattform}>
                <h2 className="ohnebesitz-gruppe">
                  {g.plattform} <span className="zahl">{zuEntscheiden(g.zeilen)}</span>
                </h2>
                <ul className="preisliste">{g.zeilen.map(offeneZeile)}</ul>
              </Fragment>
            ))}
          </>
        )}
      </div>
    </>
  )
}

/** Cover, Titel und zwei Meta-Zeilen: was gespielt wurde | was über Besitz und Disc bekannt ist. */
function ZeilenKopf({ e }: { e: OhneBesitzEintrag }) {
  const ziel = `/spiel/${e.spielId}`
  const absicht = absichtText(e)
  // Wunsch und Kauf nennt der Hinweis darunter, die übrigen Listen die Meta-Zeile.
  const listen = absicht === null ? e.listen : e.listen.filter((l) => l !== 'wunsch' && l !== 'kauf')
  const status = e.status as PlayStatus | null
  return (
    <>
      <Cover bild={e.bild} cover={e.bild !== null} titel={e.titel} ziel={ziel} />
      <div className="preiszeile-text">
        <Link to={ziel} className="preistitel">
          {e.titel}
        </Link>
        <span className="preismeta">
          <span>
            <PlattformChip plattform={e.plattform} />
          </span>
          <span>
            {e.prozent === null ? (
              <span className="prozent leer">keine Liste</span>
            ) : (
              <span className="prozent" style={{ color: zustandsFarbe(status) }}>
                {e.prozent}&thinsp;%
              </span>
            )}
          </span>
          {status && <span>{STATUSTEXT[status] ?? status}</span>}
          {listen.map((l) => (
            <span key={l}>auf {PLAN_ARTTEXT[l]}</span>
          ))}
        </span>
        <span className="preismeta">
          <span>
            Spielzeit <span className="zahl">{spielzeitText(e.spielzeitSekunden)}</span>
          </span>
          <span>zuletzt {monatJahr(e.zuletzt)}</span>
          <span>{DISCTEXT[e.discFassung]}</span>
          {e.vermerktAm && <span>vermerkt am {datumMitJahr(e.vermerktAm)}</span>}
        </span>
        {absicht && <span className="preisbefund">{absicht} – nichts zu entscheiden</span>}
      </div>
    </>
  )
}

/**
 * Eine Zeile im Reiter „Offen". Am Desktop „Gespielt ohne Besitz" und
 * „Besitz erfassen …" als Pillen, „Auf die Wunschliste" nur im Menü; am
 * Handy alles im Menü „⋯". Mit offenem Wunsch oder Kauf ist nichts zu
 * entscheiden: keine Pillen, die Zeile ruhig, das Menü trägt den Rest.
 */
function OffeneZeile({
  e,
  laeuft,
  vermerken,
  aufWunschliste,
  wunschRueck,
}: {
  e: OhneBesitzEintrag
  laeuft: boolean
  vermerken: () => void
  aufWunschliste: () => void
  wunschRueck: (() => void) | null
}) {
  const zm = useZeilenmenue()
  const schluessel = `ob${e.releaseId}`
  const menueOffen = zm.offen === schluessel
  const anker = useRef<HTMLSpanElement>(null)
  const navigate = useNavigate()
  useDanebenSchliesst(menueOffen, anker, zm.schliessen)
  const ruhig = nichtsZuEntscheiden(e)
  const ziel = `/spiel/${e.spielId}`

  /** Erst zu, dann die Aktion – wie in der Preisliste. */
  const waehle = (aktion: () => void) => () => {
    zm.schliessen()
    aktion()
  }

  return (
    <li className={ruhig ? 'preiszeile ohnebesitz vorgemerkt' : 'preiszeile ohnebesitz'}>
      <ZeilenKopf e={e} />
      {!ruhig && (
        <div className="hauptaktion">
          <button type="button" disabled={laeuft} onClick={vermerken}>
            <Zeichen name="haken" groesse={15} />
            Gespielt ohne Besitz
          </button>
          <Link to={ziel} className="ruhend">
            Besitz erfassen …
          </Link>
        </div>
      )}
      <span className="menueanker" ref={anker}>
        <button
          type="button"
          className="ikone"
          aria-label={`Mehr zu „${e.titel}"`}
          aria-haspopup="menu"
          aria-expanded={menueOffen}
          onClick={() => (menueOffen ? zm.schliessen() : zm.oeffnen(schluessel))}
        >
          <Zeichen name="mehr" groesse={20} />
        </button>
        {menueOffen && (
          <ZeilenMenue
            ruhig={ruhig}
            laeuft={laeuft}
            schliessen={zm.schliessen}
            vermerken={waehle(vermerken)}
            aufWunschliste={waehle(aufWunschliste)}
            // Der Verweis ersetzt den Menü-Eintrag im Verlauf: Zurück führt
            // danach auf die Liste, nicht auf ein offenes Menü.
            besitz={() => navigate(ziel, { replace: true })}
          />
        )}
      </span>
      {wunschRueck && (
        <div className="rueck gut" role="status">
          <span>
            ✓ „{e.titel}" auf die Wunschliste gesetzt ({e.plattform}).
          </span>
          <span className="fueller" />
          <button type="button" className="klein" disabled={laeuft} onClick={wunschRueck}>
            Rückgängig
          </button>
        </div>
      )}
    </li>
  )
}

function ZeilenMenue({
  ruhig,
  laeuft,
  schliessen,
  vermerken,
  aufWunschliste,
  besitz,
}: {
  ruhig: boolean
  laeuft: boolean
  schliessen: () => void
  vermerken: () => void
  aufWunschliste: () => void
  besitz: () => void
}) {
  useEscape(schliessen)
  // Was am Desktop als Pille in der Zeile steht, steht im Menü nur am Handy.
  // Eine ruhige Zeile trägt keine Pillen – dort steht alles im Menü.
  const handy = ruhig ? 'menuepunkt' : 'menuepunkt nur-handy'
  return (
    <div className="tafel menuetafel zeilenmenue" role="menu">
      <button type="button" role="menuitem" className={handy} disabled={laeuft} onClick={vermerken}>
        <Zeichen name="haken" groesse={18} />
        Gespielt ohne Besitz
      </button>
      {!ruhig && (
        <button type="button" role="menuitem" className="menuepunkt" disabled={laeuft} onClick={aufWunschliste}>
          <Zeichen name="stern" groesse={18} />
          Auf die Wunschliste
        </button>
      )}
      <button type="button" role="menuitem" className={handy} onClick={besitz}>
        <Zeichen name="oeffnen" groesse={18} />
        Besitz erfassen …
      </button>
    </div>
  )
}
