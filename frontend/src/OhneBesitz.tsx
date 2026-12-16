import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { DISCTEXT, PLAN_ARTTEXT, STATUSTEXT, anfrage, datumMitJahr, type PlayStatus } from './api'
import { stateNachFilter } from './filterverlauf'
import { Kopfzeile } from './Kopfzeile'
import {
  absichtText,
  gruppen,
  leerOffen,
  monatJahr,
  nichtsZuEntscheiden,
  reiterZahl,
  zeilenFuer,
  type OhneBesitzEintrag,
  type Platz,
  type Reiter,
  type Zeile,
} from './ohnebesitzansicht'
import { useZeilenmenue } from './PreisZeile'
import { useEscape } from './spieldetail/useEscape'
import { spielzeitText } from './spielzeit'
import { Cover, PlattformChip, zustandsFarbe } from './SpielTeile'
import { Zeichen } from './Symbole'
import { useDanebenSchliesst, useMenueInsBild } from './verankertesMenue'

/**
 * Gespielt ohne Besitz (Nachtrag f1u, Abschnitt 13.1): Releases auf PS4 und
 * PS5 mit Trophäenliste oder Spielzeit, aber weder Disc noch digital in der
 * Sammlung. Eine Werkzeug-Ansicht (Prototyp vom 10.12.2026, Vorbild
 * `Kaeufe.tsx`) mit drei Reitern (Nachtrag f1y): „Offen" (zu entscheiden),
 * „Auf der Liste" (offener Wunsch oder Kauf, nichts zu entscheiden) und
 * „Vermerkt" – ein Vermerk geht vor.
 *
 * - **„Gespielt ohne Besitz"** vermerkt das Release; an der Stelle der Zeile
 *   steht danach die Meldung mit Rückgängig, in dem Reiter, aus dem sie kam.
 * - **„Auf die Wunschliste"** steht nur im Menü (Entscheidung des Nutzers) und
 *   nur in „Offen": Der Worker nennt die Zeile danach unter „Auf der Liste";
 *   in „Offen" steht an ihrer Stelle die Bestätigung mit Rückgängig, bis die
 *   Ansicht verlassen wird. Angelegt über den bestehenden Weg
 *   `POST /api/plans` am Release, Rückgängig löscht den Eintrag wieder.
 * - **„Besitz erfassen …"** führt ins Spieldetail.
 * - Keine Mehrfachauswahl (Entscheidung des Nutzers vom 10.12.2026).
 *
 * Was entschieden wird (Ordnung, Zahlen, Platzhalter), steht in
 * `ohnebesitzansicht.ts`.
 */

const fehlerText = (f: unknown, sonst: string) => (f instanceof Error ? f.message : sonst)

export function OhneBesitz() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const reiterParam = params.get('reiter')
  const reiter: Reiter = reiterParam === 'vermerkt' || reiterParam === 'liste' ? reiterParam : 'offen'
  const [daten, setDaten] = useState<OhneBesitzEintrag[] | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [platz, setPlatz] = useState<Map<number, Platz>>(new Map())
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
  const liste = daten ? zeilenFuer('liste', daten, platz) : []
  const vermerkt = daten ? zeilenFuer('vermerkt', daten, platz) : []
  const offenZahl = reiterZahl(offen)
  const listeZahl = reiterZahl(liste)
  const vermerktZahl = reiterZahl(vermerkt)

  function reiterWechseln(neu: Reiter) {
    if (neu === reiter) return
    const p = new URLSearchParams(params)
    if (neu === 'offen') p.delete('reiter')
    else p.set('reiter', neu)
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
      setPlatz((m) => new Map(m).set(e.releaseId, { art: 'vermerkt', eintrag: e }))
      await laden()
    }, 'Vermerken fehlgeschlagen.')

  const entfernen = (e: OhneBesitzEintrag) =>
    tue(async () => {
      const a = await anfrage<{ vermerktAm: string | null }>(pfad(e), { methode: 'DELETE' })
      setPlatz((m) => new Map(m).set(e.releaseId, { art: 'entfernt', eintrag: e, vermerktAm: a.vermerktAm ?? e.vermerktAm }))
      await laden()
    }, 'Entfernen fehlgeschlagen.')

  /**
   * Rückgängig: das Vermerken nimmt der DELETE zurück, das Entfernen der POST
   * mit dem alten Zeitpunkt, den Wunsch das Löschen des Eintrags.
   */
  const zurueck = (p: Platz) =>
    tue(async () => {
      if (p.art === 'vermerkt') await anfrage(pfad(p.eintrag), { methode: 'DELETE' })
      else if (p.art === 'entfernt')
        await anfrage(pfad(p.eintrag), { methode: 'POST', koerper: p.vermerktAm === null ? {} : { vermerktAm: p.vermerktAm } })
      else await anfrage(`/api/plans/${p.planId}`, { methode: 'DELETE' })
      await laden()
      setPlatz((m) => ohne(m, p.eintrag.releaseId))
    }, 'Rückgängig fehlgeschlagen.')

  const aufWunschliste = (e: OhneBesitzEintrag) =>
    tue(async () => {
      const a = await anfrage<{ id: number }>('/api/plans', { methode: 'POST', koerper: { art: 'wunsch', releaseId: e.releaseId } })
      setPlatz((m) => new Map(m).set(e.releaseId, { art: 'wunsch', eintrag: e, planId: a.id }))
      await laden()
    }, 'Auf die Wunschliste setzen fehlgeschlagen.')

  /** Ein Platzhalter mit Rückgängig an der Stelle der Zeile – in jedem Reiter gleich gebaut. */
  function platzZeile(p: Platz, klasse: string) {
    const e = p.eintrag
    return (
      <li key={e.releaseId} className={klasse}>
        <div className={p.art === 'wunsch' ? 'rueck gut' : 'rueck laeuft'} role="status">
          <span>
            {p.art === 'vermerkt'
              ? `„${e.titel}" als gespielt ohne Besitz vermerkt.`
              : p.art === 'entfernt'
                ? `Vermerk für „${e.titel}" entfernt.`
                : `✓ „${e.titel}" auf die Wunschliste gesetzt (${e.plattform}).`}
          </span>
          <span className="fueller" />
          <button type="button" className="klein" disabled={laeuft} onClick={() => void zurueck(p)}>
            Rückgängig
          </button>
        </div>
      </li>
    )
  }

  /** Eine Zeile in „Offen" oder „Auf der Liste" – die Zeile selbst weiß, ob sie ruhig ist. */
  function offeneZeile(z: Zeile) {
    if (z.platz) return platzZeile(z.platz, 'preiszeile ohnebesitz')
    const e = z.eintrag
    return (
      <OffeneZeile
        key={e.releaseId}
        e={e}
        laeuft={laeuft}
        vermerken={() => void vermerken(e)}
        aufWunschliste={() => void aufWunschliste(e)}
      />
    )
  }

  function vermerkteZeile(z: Zeile) {
    if (z.platz) return platzZeile(z.platz, 'preiszeile ohnebesitz vermerkt')
    const e = z.eintrag
    return (
      <li key={e.releaseId} className="preiszeile ohnebesitz vermerkt">
        <ZeilenKopf e={e} />
        <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => void entfernen(e)}>
          Vermerk entfernen
        </button>
      </li>
    )
  }

  /** Die Gruppen PS5 und PS4 von „Offen" und „Auf der Liste", je mit ihrer Zahl. */
  const gruppiert = (zeilen: readonly Zeile[]) =>
    gruppen(zeilen).map((g) => (
      <Fragment key={g.plattform}>
        <h2 className="ohnebesitz-gruppe">
          {g.plattform} <span className="zahl">{reiterZahl(g.zeilen)}</span>
        </h2>
        <ul className="preisliste">{g.zeilen.map(offeneZeile)}</ul>
      </Fragment>
    ))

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
          <button type="button" aria-pressed={reiter === 'liste'} onClick={() => reiterWechseln('liste')}>
            Auf der Liste{daten && <span className="zahl">{listeZahl}</span>}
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
        ) : reiter === 'liste' ? (
          liste.length === 0 ? (
            <p className="hinweiszeile">Nichts auf Wunsch- oder Kaufliste.</p>
          ) : (
            <>
              <div className="listenkopf">
                <span>
                  <span className="zahl leise">{listeZahl}</span> auf Wunsch- oder Kaufliste
                </span>
              </div>
              {gruppiert(liste)}
            </>
          )
        ) : offen.length === 0 ? (
          <p className="hinweiszeile">{leerOffen(listeZahl, vermerktZahl)}</p>
        ) : (
          <>
            <div className="listenkopf">
              <span>
                <span className="zahl leise">{offenZahl}</span> zu entscheiden
              </span>
            </div>
            {gruppiert(offen)}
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
        {/* Dass nichts zu entscheiden ist, sagt der Reiter „Auf der Liste" (Nachtrag f1y). */}
        {absicht && <span className="preisbefund">{absicht}</span>}
      </div>
    </>
  )
}

/**
 * Eine Zeile in „Offen" oder „Auf der Liste". In „Offen" am Desktop
 * „Gespielt ohne Besitz" und „Besitz erfassen …" als Pillen, „Auf die
 * Wunschliste" nur im Menü; am Handy alles im Menü „⋯". In „Auf der Liste"
 * (offener Wunsch oder Kauf) ist nichts zu entscheiden: keine Pillen, die
 * Zeile ruhig, das Menü trägt den Rest.
 */
function OffeneZeile({
  e,
  laeuft,
  vermerken,
  aufWunschliste,
}: {
  e: OhneBesitzEintrag
  laeuft: boolean
  vermerken: () => void
  aufWunschliste: () => void
}) {
  const zm = useZeilenmenue()
  const schluessel = `ob${e.releaseId}`
  const menueOffen = zm.offen === schluessel
  const anker = useRef<HTMLSpanElement>(null)
  const navigate = useNavigate()
  useDanebenSchliesst(menueOffen, anker, zm.schliessen)
  useMenueInsBild(anker, menueOffen)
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
