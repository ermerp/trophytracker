import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { alsDatum, datumMitJahr } from './api'
import { Automatik, usePsnAktionen } from './Automatik'
import { Diagnose } from './Diagnose'
import { useEinstellungsdaten, type MarktStand, type Zugang, type ZugangVerlauf } from './einstellungsdaten'
import { ABSCHNITTE, ANKER } from './einstellungstexte'
import { IgdbKarte, useIgdbAktionen } from './Igdb'
import { ANKER_KAEUFE } from './Offenes'
import { KAEUFE_PFAD } from './kaeufeansicht'
import { Sicherung } from './Sicherung'
import { Werkzeuge } from './Werkzeuge'
import { zugangHaeltWeiter } from './zugangsatz'

/**
 * Die Einstellungen (Stufe f1l, Prototyp vom 04.12.2026, entschieden am
 * selben Tag): eine Sprungleiste und fünf Abschnitte – Verbindungen,
 * Automatik, Sicherung, Werkzeuge, Diagnose. Bis dahin standen Zugang,
 * Abruf, Automatik, IGDB, Sicherung, Abweichungen, Anzeige und Werkzeuge
 * untereinander, und wer von der Glocke kam, suchte.
 *
 * Jeder Bereich hat einen Anker (`ANKER` in `einstellungstexte.ts`); die
 * Glocke verlinkt dorthin, und ein Sprung auf einen zugeklappten Bereich
 * klappt ihn auf (`useSprung`). Keine Route und kein Schreibpfad hat sich
 * geändert.
 */

/**
 * Der Zugangsblock (Stufe 19e).
 *
 * Der alte Ablauf war sechs Schritte lang, und der unangenehmste davon war
 * das Markieren von 64 Zeichen zwischen zwei Anführungszeichen auf einem
 * Handydisplay. Er lässt sich nicht abschaffen – das NPSSO ist ein Cookie auf
 * Sonys Domain, und keine Seite fremder Herkunft darf es lesen (gemessen am
 * 29.09.2026: CORS steht offen, `SameSite` nicht). Was bleibt, ist ihn kurz
 * zu machen:
 *
 *   Knopf → Tab geht auf → alles kopieren → zurück → fertig.
 *
 * Den letzten Schritt macht die Anwendung selbst: Sie merkt am
 * `visibilitychange`, dass du zurück bist, liest die Zwischenablage und
 * prüft, was darin steht. Klappt das nicht – keine Berechtigung, nichts
 * Brauchbares drin –, bleibt der Weg von Hand darunter stehen.
 */

const SONY_URL = 'https://ca.account.sony.com/api/v1/ssocookie'

/** Grob genug: ganze Tage seit einem Zeitpunkt aus D1 oder ISO. */
function tageSeit(wert: string | null): number | null {
  if (!wert) return null
  const t = alsDatum(wert)
  if (!t) return null
  return Math.floor((Date.now() - t.getTime()) / 86_400_000)
}

function tageText(tage: number | null): string {
  if (tage === null) return 'unbekannt'
  if (tage === 0) return 'heute'
  if (tage === 1) return 'gestern'
  return `vor ${tage} Tagen`
}

type Zustand = 'ok' | 'weg'
const ZUSTANDSWORT: Record<Zustand, string> = {
  ok: 'Verbunden',
  weg: 'Abgelaufen',
}

/**
 * Zwei Zustände, nicht drei: Ein „läuft bald ab" gibt es seit Nachtrag 18m-c
 * nicht mehr (Entscheidung des Nutzers vom 04.12.2026). Beide Grundlagen der
 * Vorhersage sind widerlegt – die kürzeste gemessene Lebensdauer und Sonys
 * NPSSO-Datum; die Kette läuft über den Refresh-Token weiter. Abgelaufen ist
 * der Zugang erst, wenn PSN ihn ablehnt (`status = 'abgelaufen'`), und das
 * meldet die Betriebswarnung `zugang_abgelaufen` sofort rot. Was nach Sonys
 * Datum geschieht, sagt ein stiller Satz (`zugangHaeltWeiter`).
 */
function zustandAus(zugang: Zugang): Zustand {
  if (!zugang.eingerichtet || zugang.status === 'abgelaufen') return 'weg'
  return 'ok'
}

type Rueckmeldung = { art: 'laeuft' | 'gut' | 'schlecht'; text: string } | null

export function ZugangBlock({
  zugang,
  zugaenge,
  trophaeen,
  neuLaden,
}: {
  zugang: Zugang | undefined
  zugaenge: ZugangVerlauf[]
  trophaeen: number | undefined
  neuLaden: () => Promise<void>
}) {
  const [wartet, setWartet] = useState(false)
  const [rueck, setRueck] = useState<Rueckmeldung>(null)
  const [handfeld, setHandfeld] = useState('')
  const [laeuft, setLaeuft] = useState(false)

  const eintragen = useCallback(
    async (text: string) => {
      setLaeuft(true)
      setRueck({ art: 'laeuft', text: 'Zugang erkannt – wird bei PlayStation geprüft …' })
      try {
        const antwort = await fetch('/api/settings/npsso', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ npsso: text }),
        })
        const daten = (await antwort.json()) as { fehler?: string; npssoLaeuftAbUm?: string | null }
        if (!antwort.ok) {
          setRueck({ art: 'schlecht', text: daten.fehler ?? 'Der Zugang konnte nicht gespeichert werden.' })
          return false
        }
        setHandfeld('')
        setRueck({
          art: 'gut',
          text: daten.npssoLaeuftAbUm
            ? `Zugang geprüft und gespeichert. Gültig bis ${datumMitJahr(daten.npssoLaeuftAbUm)}.`
            : 'Zugang geprüft und gespeichert.',
        })
        await neuLaden()
        return true
      } finally {
        setLaeuft(false)
      }
    },
    [neuLaden],
  )

  /**
   * Zurück in der Anwendung: nachsehen, ob in der Zwischenablage etwas liegt,
   * das wie ein Zugang aussieht.
   *
   * Die lose Prüfung hier entscheidet nur, ob es sich lohnt zu fragen – die
   * verbindliche macht der Worker (`npssoAusText`). Jeder Fehler ist
   * harmlos: keine Berechtigung, kein Fokus, nichts Passendes drin – dann
   * bleibt der Weg von Hand.
   */
  useEffect(() => {
    if (!wartet) return
    const zurueck = () => {
      if (document.visibilityState !== 'visible') return
      setWartet(false)
      void (async () => {
        try {
          const text = await navigator.clipboard.readText()
          if (!/(^|[^A-Za-z0-9])[A-Za-z0-9]{64}([^A-Za-z0-9]|$)/.test(text)) {
            setRueck({
              art: 'schlecht',
              text: 'In der Zwischenablage stand kein Zugang. Bist du bei PlayStation angemeldet?',
            })
            return
          }
          await eintragen(text)
        } catch {
          setRueck({
            art: 'schlecht',
            text: 'Die Zwischenablage ließ sich nicht lesen. Füge den Text unten von Hand ein.',
          })
        }
      })()
    }
    document.addEventListener('visibilitychange', zurueck)
    return () => document.removeEventListener('visibilitychange', zurueck)
  }, [wartet, eintragen])

  if (!zugang) return null
  const zustand = zustandAus(zugang)
  const haelt = zugangHaeltWeiter(zugang)
  const tage = tageSeit(zugang.npssoHinterlegtAm)
  const gemessen = zugaenge.filter((z) => z.ausgang === 'gestorben' && z.endeAm)

  return (
    <section className={`karte zugang ${zustand}`} id={ANKER.playstation}>
      <h2>PlayStation</h2>

      <div className="zugangkopf">
        <span className="punkt" />
        <span className="zugangwort">{zugang.eingerichtet ? ZUSTANDSWORT[zustand] : 'Nicht eingerichtet'}</span>
      </div>

      {haelt && (
        <p className="still zugangsatz">
          Sony nannte den {datumMitJahr(haelt.sonyAm)} – der Zugang hält darüber hinaus, solange die nächtliche
          Erneuerung gelingt (zuletzt bis {datumMitJahr(haelt.refreshAm)}).
        </p>
      )}
      {zustand === 'weg' && zugang.eingerichtet && (
        <p className="still zugangsatz">
          Der nächtliche Abruf steht still, bis ein neuer Zugang eingetragen ist. Vorhandene Daten bleiben
          unverändert.
        </p>
      )}

      {zugang.eingerichtet && (
        <div className="fakten">
          <span>Zugang eingetragen</span>
          <b>{tageText(tage)}</b>
          <span>Letzter Abruf</span>
          <b>{zugang.letzterErfolgAm ? datumMitJahr(zugang.letzterErfolgAm) : 'noch keiner'}</b>
          {/* Steht der Satz oben (Sonys Datum vorbei), nennt er das Datum schon (18m-c). */}
          {zugang.npssoLaeuftAbUm && !haelt && (
            <>
              <span>Sony nennt als Frist</span>
              <b>{datumMitJahr(zugang.npssoLaeuftAbUm)}</b>
            </>
          )}
          {trophaeen !== undefined && (
            <>
              <span>Trophäenlisten</span>
              <b className="zahl">{trophaeen}</b>
            </>
          )}
        </div>
      )}

      {rueck && (
        <div className={`rueck ${rueck.art}`} role="status">
          <span className="zeichen">{rueck.art === 'gut' ? '✓' : rueck.art === 'schlecht' ? '✕' : '◌'}</span>
          <span>{rueck.text}</span>
        </div>
      )}

      {wartet ? (
        <div className="schritte">
          <div className="schritt fertig">
            <span className="nr">1</span>
            <span>Sonys Seite ist in einem neuen Tab offen.</span>
          </div>
          <div className="schritt jetzt">
            <span className="nr">2</span>
            <span>
              Dort <b>lange auf die lange Zeichenfolge tippen</b> – sie wird am Stück markiert – und kopieren.
              Genauso gut: „Alles auswählen". Der Text ist klein, aber du musst ihn nicht lesen.
            </span>
          </div>
          <div className="schritt">
            <span className="nr">3</span>
            <span>Zurück zu Trophytracker – den Rest mache ich.</span>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        className={`knopf gross${zustand === 'ok' ? '' : ' betont'}`}
        disabled={laeuft}
        onClick={() => {
          setRueck(null)
          setWartet(true)
          window.open(SONY_URL, '_blank', 'noopener')
        }}
      >
        {wartet ? 'Tab noch einmal öffnen' : 'Zugang erneuern'}
      </button>

      <details>
        <summary>Von Hand eintragen</summary>
        <form
          className="handfeld"
          onSubmit={(e) => {
            e.preventDefault()
            void eintragen(handfeld)
          }}
        >
          <input
            type="password"
            autoComplete="off"
            value={handfeld}
            placeholder="Wert oder ganzen Text einfügen"
            onChange={(e) => setHandfeld(e.target.value)}
          />
          <button type="submit" className="knopf" disabled={laeuft || handfeld.trim() === ''}>
            Speichern
          </button>
        </form>
        <p className="still zugangsatz">
          Beides wird angenommen: der ganze Text von Sonys Seite oder nur der Wert.
        </p>
      </details>

      {gemessen.length > 0 && (
        <details>
          <summary>Wie lange Zugänge halten</summary>
          <ul className="zugangsliste">
            {gemessen.map((z) => (
              <li key={z.eingetragenAm}>
                <span className="zahl">{tageZwischen(z.eingetragenAm, z.endeAm)}</span> Tage – eingetragen{' '}
                {datumMitJahr(z.eingetragenAm)}
                {z.angekuendigtBis ? `, angekündigt bis ${datumMitJahr(z.angekuendigtBis)}` : ''}
              </li>
            ))}
          </ul>
          <p className="still zugangsatz">
            Gezählt werden nur abgelehnte Zugänge. Wer früher erneuert, erfährt nie, wie lange seiner
            gehalten hätte.
          </p>
        </details>
      )}
    </section>
  )
}

/** Ganze Tage zwischen zwei Zeitpunkten, für die Liste oben. */
function tageZwischen(von: string, bis: string | null): number | string {
  const a = alsDatum(von)
  const b = bis ? alsDatum(bis) : null
  if (!a || !b) return 'unbekannt'
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86_400_000))
}

/** Die eBay-Karte (Stufe f1l): Zugangsdaten liegen als Secret, hier ist nichts einzutragen. */
function EbayKarte({ markt }: { markt: MarktStand | null }) {
  const zustand = markt === null ? '' : markt.zugangsdaten ? 'ok' : 'weg'
  return (
    <section className={`karte zugang ${zustand}`.trim()} id={ANKER.ebay}>
      <h2>eBay</h2>
      {markt === null ? (
        <p className="still zugangsatz">wird geladen …</p>
      ) : (
        <>
          <div className="zugangkopf">
            <span className="punkt" />
            <span className="zugangwort">{markt.zugangsdaten ? 'Verbunden' : 'Nicht eingerichtet'}</span>
          </div>
          <p className="still zugangsatz">
            {markt.zugangsdaten
              ? 'Für die Gebrauchtpreise. Zugangsdaten liegen als Secret beim Worker und bei GitHub, hier ist nichts einzutragen.'
              : 'Für die Gebrauchtpreise. Ohne die eBay-Secrets bei GitHub bleiben sie „unbekannt"; die übrige Anwendung läuft.'}
          </p>
        </>
      )}
    </section>
  )
}

/**
 * Der Sprung auf einen Bereich – von der Glocke (`/einstellungen#igdb`) und
 * aus der Sprungleiste.
 *
 * Ein zugeklappter Bereich wird aufgeklappt, sonst landete man auf einer
 * Zeile, deren Inhalt man erst suchen muss. Gescrollt wird zweimal: sofort,
 * und noch einmal, wenn alle ersten Anfragen beantwortet sind – bis dahin
 * wachsen die Abschnitte darüber noch, und das Ziel rutschte nach unten.
 * `NeuerOrtBeginntOben` (App.tsx) lässt eine Adresse mit Anker deshalb in
 * Ruhe.
 */
function springen(id: string) {
  const ziel = document.getElementById(id)
  if (!ziel) return
  // `closest` schließt das Ziel selbst ein: ein Bereich oder ein Block darin.
  const block = ziel.closest('details')
  if (block) block.open = true
  ziel.scrollIntoView({ block: 'start' })
}

function useSprung(bereit: boolean) {
  const { hash } = useLocation()
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1))
    if (id) springen(id)
  }, [hash, bereit])
}

export function Einstellungen() {
  const d = useEinstellungsdaten()
  const psn = usePsnAktionen(d)
  const igdbAktionen = useIgdbAktionen(d.igdb, d.igdbLaden)
  const { hash } = useLocation()
  const navigate = useNavigate()
  useSprung(d.bereit)

  // Bis Stufe 18t-b stand die Liste der Käufe hier, und die Glocke
  // verlinkte auf ihren Anker. Seitdem hat sie eine eigene Ansicht; ein alter
  // Link landet dort statt auf einem Anker, den es nicht mehr gibt.
  useEffect(() => {
    if (hash === `#${ANKER_KAEUFE}`) navigate(KAEUFE_PFAD, { replace: true })
  }, [hash, navigate])

  /** Die Sprungleiste: scrollen und den Anker in die Adresse schreiben, ohne Verlaufseintrag. */
  const sprung = useCallback(
    (e: MouseEvent<HTMLAnchorElement>, id: string) => {
      e.preventDefault()
      springen(id)
      navigate({ hash: id }, { replace: true })
    },
    [navigate],
  )

  return (
    <>
      <header className="kopfzeile">
        <h1>Einstellungen</h1>
      </header>
      <nav className="sprung" aria-label="Abschnitte">
        {ABSCHNITTE.map(([id, name]) => (
          <a key={id} className="chip" href={`#${id}`} onClick={(e) => sprung(e, id)}>
            {name}
          </a>
        ))}
      </nav>

      <section>
        <h2 id="verbindungen">Verbindungen</h2>
        <p className="wozu">Woher die Daten kommen – und was dort gerade auf dich wartet.</p>
        <div className="verbindungen">
          <ZugangBlock
            zugang={d.status?.zugang}
            zugaenge={d.status?.zugaenge ?? []}
            trophaeen={d.status?.trophaeen}
            neuLaden={d.statusLaden}
          />
          <IgdbKarte status={d.igdb} a={igdbAktionen} />
          <EbayKarte markt={d.markt} />
        </div>
      </section>

      <Automatik d={d} a={psn} />
      <Sicherung stand={d.sicherung} />
      <Werkzeuge
        igdbPruefung={d.igdb?.zurPruefung ?? null}
        kaeufe={d.kaeufe?.anzahl ?? null}
        storeOffen={d.storeOffen?.length ?? null}
        ohneBesitz={d.ohneBesitz}
      />
      <Diagnose cronVerlauf={d.status?.cronVerlauf ?? null} igdb={d.igdb} psn={psn} igdbAktionen={igdbAktionen} />
    </>
  )
}
