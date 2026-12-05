import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { alsDatum } from './api'
import type { Einstellungsdaten, Lauf } from './einstellungsdaten'
import {
  ANKER,
  STORE_NACHTRAGEN_PFAD,
  einzeltrophaeenStand,
  kaeufeOhneSpiel,
  kauflisteStand,
  marktStand,
  storeOhneEintrag,
  storeStand,
  trophaeenStand,
  type Zutun,
} from './einstellungstexte'
import { KAEUFE_PFAD } from './kaeufeansicht'
import { ortsstunde, ortszeit } from './ortszeit'

/**
 * Die Automatik in den Einstellungen (Stufe f1l, Prototyp vom 04.12.2026):
 * eine Zeile je Lauf mit Stand und, wo etwas wartet, einer Zu-tun-Zeile;
 * Einzelheiten und der Knopf von Hand sind aufklappbar.
 *
 * Die Abläufe hinter den Knöpfen (Sync, Kaufliste, Einzeltrophäen, neu
 * auswerten) sind dieselben wie bis Stufe f1l in `Einstellungen.tsx` – nur
 * umgezogen, keine Route und kein Schreibpfad hat sich geändert.
 */

// --- Bausteine ---------------------------------------------------------------------

/**
 * Ein aufklappbarer Bereich. Die Zu-tun-Zeile steht in der `summary`, damit
 * sie auch zugeklappt zu sehen ist; ein Knopf oder Link darin klappt nicht
 * mit auf, weil nur das innerste aktivierbare Element den Klick bekommt.
 */
export function Bereich({
  id,
  name,
  stand,
  zustand,
  zutun,
  children,
}: {
  id: string
  name: string
  stand: ReactNode
  /** `weg`: steht still (rot); `ruht`: absichtlich aus (grau); sonst läuft (grün). */
  zustand?: 'weg' | 'ruht' | null
  zutun?: ReactNode
  children: ReactNode
}) {
  return (
    <details className={zustand ? `bereich ${zustand}` : 'bereich'} id={id}>
      <summary>
        <span className="punkt" />
        <span className="name">{name}</span>
        <span className="stand">{stand}</span>
        {zutun}
      </summary>
      <div>{children}</div>
    </details>
  )
}

/** „n … warten" mit genau dem Knopf, der dafür gilt – oder nichts. */
export function ZutunZeile({ zutun, children }: { zutun: Zutun; children: ReactNode }) {
  if (!zutun) return null
  return (
    <div className="zutun">
      <span>
        <b>{zutun.zahl}</b> {zutun.text}
      </span>
      {children}
    </div>
  )
}

// --- Abläufe der PlayStation-Seite ------------------------------------------------

type SyncAntwort = {
  status: 'erfolg' | 'laufend' | 'fehler'
  phase: 'abruf' | 'normalisierung'
  offset: number
  seitenGeholt: number
  titlesSeen: number | null
  offeneSeiten?: number
  vorbelegt?: number
  eingereiht?: number
  eingereihtNachGrund?: { erstimport: number; neueTrophaeen: number; dlcErweitert: number }
  weiter: boolean
  meldung?: string
  /** Fehlversuche an derselben Seite, wenn dieser Aufruf einen hatte (Stufe 18e). */
  fehlversuche?: number
}

/** Was POST /api/sync/besitz zurückgibt (Stufe 18e). */
type BesitzAntwort = {
  status: 'erfolg' | 'fehler'
  geholt: number
  kauf: number
  plus: number
  entfallen: number
  erledigt?: number
  weiter: boolean
  meldung?: string
  fehler?: string
}

/** Was eine Portion zurueckgibt (`POST /api/sync/trophaeen`). */
type TrophaeenAntwort = {
  listen: number
  trophaeen: number
  offen: number
  gesamt: number
  meldung?: string
}

/** "3 neu in der Prüfliste (1 zum ersten Mal, 1 weitergespielt, 1 DLC)" - nur, was nicht null ist. */
function eingereihtText(d: SyncAntwort): string {
  if (!d.eingereiht) return ''
  const teile = d.eingereihtNachGrund
    ? [
        [d.eingereihtNachGrund.erstimport, 'zum ersten Mal'],
        [d.eingereihtNachGrund.neueTrophaeen, 'weitergespielt'],
        [d.eingereihtNachGrund.dlcErweitert, 'DLC'],
      ].filter(([n]) => n)
    : []
  const klammer = teile.length > 1 ? ` (${teile.map(([n, t]) => `${n} ${t}`).join(', ')})` : ''
  return ` ${d.eingereiht} neu in der Prüfliste${klammer}.`
}

const datum = (wert: string | null) => (wert ? alsDatum(wert).toLocaleString('de-DE') : 'unbekannt')

const AUSLOESERTEXT: Record<string, string> = { nutzer: 'von Hand', cron: 'automatisch' }

/** Eine Zeile zu einem Lauf: Status, Ausloeser, Start, Titel, Meldung. */
function laufText(lauf: NonNullable<Lauf>): string {
  return (
    `${lauf.status}, ${AUSLOESERTEXT[lauf.ausloeser] ?? lauf.ausloeser}, gestartet ${datum(lauf.gestartetAm)}` +
    (lauf.titlesSeen !== null ? ` – ${lauf.titlesSeen} Titel` : '') +
    (lauf.meldung ? ` – ${lauf.meldung}` : '')
  )
}

/** Wo eine Rückmeldung steht: unter dem Knopf, der sie ausgelöst hat. */
type Wo = 'abruf' | 'auswerten' | 'kaufliste'

export type PsnAktionen = {
  laeuft: boolean
  wo: Wo | null
  fortschritt: string | null
  meldung: string | null
  trophText: string | null
  synchronisieren: () => Promise<void>
  neuNormalisieren: () => Promise<void>
  kauflisteHolen: () => Promise<void>
  trophaeenHolen: () => Promise<void>
}

export function usePsnAktionen(d: Einstellungsdaten): PsnAktionen {
  const [laeuft, setLaeuft] = useState(false)
  const [wo, setWo] = useState<Wo | null>(null)
  const [fortschritt, setFortschritt] = useState<string | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [trophText, setTrophText] = useState<string | null>(null)

  /**
   * Normalisierung erneut ausführen – ohne PSN-Zugriff.
   * Nützlich, wenn die Abbildung korrigiert wurde: Die Rohdaten liegen schon.
   */
  async function neuNormalisieren() {
    setWo('auswerten')
    setMeldung(null)
    setLaeuft(true)
    setFortschritt('Normalisierung wird zurückgesetzt …')
    try {
      const antwort = await fetch('/api/sync/normalize', { method: 'POST' })
      const daten = (await antwort.json()) as { fehler?: string; zurueckgesetzt?: number }
      if (!antwort.ok) {
        setMeldung(daten.fehler ?? 'Zurücksetzen fehlgeschlagen.')
        setFortschritt(null)
        return
      }
      await weiterlaufen(`${daten.zurueckgesetzt} Seiten werden neu ausgewertet …`)
    } finally {
      setLaeuft(false)
    }
  }

  /** Ruft POST /api/sync, solange etwas offen ist. */
  async function weiterlaufen(start: string) {
    setFortschritt(start)
    for (let runde = 0; runde < 100; runde++) {
      const antwort = await fetch('/api/sync', { method: 'POST' })
      const daten = (await antwort.json()) as SyncAntwort

      if (daten.status === 'fehler') {
        setMeldung(daten.meldung ?? 'Der Abruf ist fehlgeschlagen.')
        break
      }
      // Ein Fehlversuch beendet den Lauf nicht mehr (Stufe 18e): Er bleibt
      // offen und wird fortgesetzt. Ohne diesen Zweig endete die Schleife
      // stumm, weil `weiter` dann false ist.
      if (daten.meldung) {
        setMeldung(
          `${daten.meldung} Versuch ${daten.fehlversuche ?? 1} von 3 – der Lauf bleibt offen, „Jetzt abrufen" macht weiter.`,
        )
        break
      }
      setFortschritt(
        daten.phase === 'abruf'
          ? `Abruf: ${daten.offset} von ${daten.titlesSeen ?? '?'} Titeln …`
          : daten.weiter
            ? `Auswertung: noch ${daten.offeneSeiten ?? '?'} Seiten …`
            : `Fertig: ${daten.titlesSeen ?? 0} Titel ausgewertet.` +
              (daten.vorbelegt ? ` ${daten.vorbelegt} Status vorbelegt.` : '') +
              eingereihtText(daten),
      )
      if (!daten.weiter) break
    }
    await d.statusLaden()
  }

  /**
   * Die Kaufliste von Hand holen (Stufe 18e, 7.7).
   *
   * Der Schritt lief bisher nur wöchentlich im Cron, und als er am
   * 23.09.2026 stumm scheiterte, war er von hier aus nicht anzustoßen.
   * Fünfzehn Seiten à 50 Einträge – dieselbe Schleife wie beim Sync.
   */
  async function kauflisteHolen() {
    setWo('kaufliste')
    setMeldung(null)
    setLaeuft(true)
    setFortschritt('Kaufliste wird abgerufen …')
    let kauf = 0
    let plus = 0
    try {
      for (let runde = 0; runde < 40; runde++) {
        const antwort = await fetch('/api/sync/besitz', { method: 'POST' })
        const daten = (await antwort.json()) as BesitzAntwort
        if (daten.status !== 'erfolg') {
          setMeldung(daten.meldung ?? daten.fehler ?? 'Der Abruf der Kaufliste ist fehlgeschlagen.')
          setFortschritt(null)
          break
        }
        kauf += daten.kauf
        plus += daten.plus
        setFortschritt(
          daten.weiter
            ? `Kaufliste: ${kauf} gekauft, ${plus} über PS Plus erkannt …`
            : `Fertig: ${kauf} gekauft, ${plus} über PS Plus, ${daten.entfallen} nicht mehr im Katalog.` +
              (daten.erledigt ? ` ${daten.erledigt} Einträge erledigt.` : ''),
        )
        if (!daten.weiter) break
      }
      await d.statusLaden()
      await d.kaeufeLaden()
    } finally {
      setLaeuft(false)
    }
  }

  /**
   * Einzeltrophäen holen (Stufe 19b, 7.7).
   *
   * Ruft Portionen nach, bis nichts mehr offen ist – 431 Listen sind rund
   * 31 Aufrufe und zusammen etwa vier Minuten. Dass die Oberfläche das
   * treiben muss, ist keine Umständlichkeit: Ein Worker-Aufruf darf
   * höchstens 50 Fremdanfragen machen, und eine Liste kostet zwei bis drei.
   *
   * Bricht ab, sobald eine Portion eine Meldung zurückgibt – bei `429` ist
   * das Sonys Bitte aufzuhören. Was geschrieben wurde, bleibt stehen; der
   * nächste Druck macht dort weiter.
   */
  async function trophaeenHolen() {
    setTrophText('Trophäen werden geholt …')
    setLaeuft(true)
    // `listen` zaehlt, was DIESER Druck geholt hat; `erledigt` kommt vom
    // Server und ist der Stand des ganzen Bestands. Die beiden sind
    // auseinanderzuhalten: Beim ersten Entwurf stand die eine Zahl neben der
    // Gesamtzahl der anderen – nach einem Abbruch begann die Anzeige damit
    // wieder bei null, obwohl schon 168 Listen geholt waren (Rückmeldung des
    // Nutzers vom 01.10.2026).
    let listen = 0
    let trophaeen = 0

    /*
     * Den Bildschirm wach halten, solange es läuft.
     *
     * Der Durchlauf dauert rund vier Minuten, und auf dem Handy sperrt der
     * Bildschirm vorher. Ein Tab im Hintergrund bekommt seine Zeitgeber
     * gedrosselt und laufende Abrufe abgebrochen – genau daran ist der erste
     * Durchlauf am 01.10.2026 bei 126 von 431 Listen stehengeblieben.
     * `wakeLock` gibt es nicht überall; fehlt es, läuft alles wie bisher,
     * nur eben mit dem Risiko.
     */
    let wach: WakeLockSentinel | null = null
    try {
      wach = (await navigator.wakeLock?.request('screen')) ?? null
    } catch {
      wach = null
    }

    try {
      for (let runde = 0; runde < 150; runde++) {
        /*
         * Jede Portion in ihrem eigenen try.
         *
         * Vorher lag nur ein try um die ganze Schleife, und ein
         * fehlgeschlagener `fetch` sprang heraus: keine Meldung, der
         * Fortschrittstext fror bei der letzten Zahl ein, und der Block
         * darüber zeigte weiter den alten Stand. Von außen sah das aus wie
         * „hängt", obwohl nur die Verbindung weg war (Befund vom 01.10.2026).
         * Jetzt wird ein Netzfehler einmal wiederholt und danach benannt.
         */
        let daten: TrophaeenAntwort
        try {
          daten = await einePortion()
        } catch {
          await new Promise((fertig) => setTimeout(fertig, 1_500))
          try {
            daten = await einePortion()
          } catch {
            setTrophText(
              `Die Verbindung ist abgerissen – ${listen} Listen in diesem Durchlauf geholt. ` +
                'Ein erneuter Druck macht dort weiter.',
            )
            break
          }
        }

        listen += daten.listen
        trophaeen += daten.trophaeen
        // Die Zahl im Block mitziehen, nicht erst am Ende: Sie ist das, was
        // der Nutzer ansieht, und sie stand bisher bis zum Schluss still
        // (Rückmeldung vom 01.10.2026: „geht nur hoch, wenn ich neu lade").
        d.setTrophaeen((alt) =>
          alt ? { ...alt, offen: daten.offen, gespeichert: alt.gespeichert + daten.trophaeen } : alt,
        )
        setTrophText(
          daten.offen > 0
            ? `${daten.gesamt - daten.offen} von ${daten.gesamt} Listen · ${trophaeen} Trophäen in diesem Durchlauf …`
            : `Fertig: alle ${daten.gesamt} Listen. ${trophaeen} Trophäen in diesem Durchlauf geholt.`,
        )
        if (daten.meldung) {
          /*
           * Bei einem Ratenlimit ist „gleich nochmal" der falsche Rat: Sonys
           * Fenster läuft weiter, und der nächste Druck liefe sofort wieder
           * hinein. Vermutet am 01.10.2026, nachdem der Knopf zweimal
           * hintereinander anhielt – beim zweiten Mal schon nach zwei
           * Portionen, also deutlich früher als beim ersten. Das passt zu
           * einem Fenster, das vom ersten Durchlauf noch offen war. Belegt
           * ist es nicht; die aufgezeichnete Meldung sagt es beim nächsten
           * Mal.
           */
          const limit = daten.meldung.includes('429')
          setTrophText(
            `${daten.meldung} Angehalten bei ${daten.gesamt - daten.offen} von ${daten.gesamt} Listen – ` +
              (limit
                ? 'PlayStation drosselt gerade. Warte ein paar Minuten, dann macht ein erneuter Druck dort weiter.'
                : 'ein erneuter Druck macht dort weiter.'),
          )
          break
        }
        if (daten.offen === 0) break
        // Pause zwischen den Portionen: Die Trophäen-API ist inoffiziell, und
        // 940 Anfragen am Stück wären ein Schwall (Entscheidung des Nutzers
        // vom 01.10.2026).
        await new Promise((fertig) => setTimeout(fertig, 250))
      }
    } finally {
      // Beides gehört hierher und nicht ans Ende des Versuchs: Nach einem
      // Abbruch muss der Block erst recht den echten Stand zeigen.
      await d.trophaeenLaden()
      void wach?.release()
      setLaeuft(false)
    }
  }

  /**
   * Eine Portion holen; wirft bei Netzfehler, Zeitüberschreitung und bei
   * einer Fehlerantwort.
   *
   * **Die Zeitgrenze ist der Kern.** `fetch` wartet von sich aus unbegrenzt,
   * und ein Wiederholen bei *Fehler* hilft nicht gegen eine Anfrage, die
   * schlicht nie antwortet. Genau das ist am 01.10.2026 passiert: Die
   * Portion davor lief sauber durch – der Server hat sie aufgezeichnet –,
   * die nächste Anfrage kam nie zurück, und die Oberfläche wartete still
   * weiter. Für den Nutzer sah es aus, als zähle nichts mehr hoch; in
   * Wahrheit hing die Schleife mitten im Abruf.
   */
  async function einePortion(): Promise<TrophaeenAntwort> {
    const antwort = await fetch('/api/sync/trophaeen', {
      method: 'POST',
      signal: AbortSignal.timeout(30_000),
    })
    const daten = (await antwort.json()) as TrophaeenAntwort
    if (!antwort.ok) throw new Error(daten.meldung ?? 'Der Abruf der Trophäen ist fehlgeschlagen.')
    return daten
  }

  async function synchronisieren() {
    setWo('abruf')
    setMeldung(null)
    setLaeuft(true)
    try {
      await weiterlaufen('Abruf läuft …')
    } finally {
      setLaeuft(false)
    }
  }

  return { laeuft, wo, fortschritt, meldung, trophText, synchronisieren, neuNormalisieren, kauflisteHolen, trophaeenHolen }
}

/** Fortschritt und Meldung unter dem Knopf, der sie ausgelöst hat. */
export function Rueckmeldung({ a, fuer }: { a: PsnAktionen; fuer: Wo }) {
  if (a.wo !== fuer) return null
  return (
    <>
      {a.fortschritt && <p role="status">{a.fortschritt}</p>}
      {a.meldung && <p role="alert">{a.meldung}</p>}
    </>
  )
}

// --- Der Abschnitt ----------------------------------------------------------------

export function Automatik({ d, a }: { d: Einstellungsdaten; a: PsnAktionen }) {
  const { status, trophaeen, markt, store, storeOffen, kaeufe } = d
  const zugang = status?.zugang
  const zugangWeg = zugang !== undefined && (!zugang.eingerichtet || zugang.status === 'abgelaufen')
  const auto = status?.letzterAutomatischerLauf ?? null
  const besitz = status?.besitz
  const kauflisteGescheitert = !!besitz?.fehlerAm && (!besitz.fertigAm || besitz.fehlerAm > besitz.fertigAm)
  const geladen = 'wird geladen …'

  return (
    <section>
      <h2 id="automatik">Automatik</h2>
      <p className="wozu">
        Läuft von selbst – nachts in zwei Fenstern, nachmittags zwei Preisläufe. Hier steht, ob es läuft. Uhrzeiten in
        deiner Ortszeit.
      </p>
      <div className="bereiche">
        <Bereich
          id={ANKER.trophaeen}
          name="Trophäen und Spielzeit"
          zustand={zugangWeg || auto?.status === 'fehler' ? 'weg' : null}
          stand={
            status === null
              ? geladen
              : zugangWeg
                ? zugang?.eingerichtet
                  ? 'ruht – der PlayStation-Zugang ist abgelaufen'
                  : 'ruht – kein PlayStation-Zugang eingetragen'
                : trophaeenStand(auto)
          }
        >
          <p>
            Jede Nacht zwischen {ortsstunde(0)} und {ortsstunde(3)} Uhr (00:00–02:59 UTC), alle fünf Minuten ein
            kleiner Schritt: Trophäen, Spielzeiten und einmal wöchentlich die Kaufliste. Eine gescheiterte Seite wird
            bis zu dreimal erneut geholt; danach ist die nächste Nacht dran. Bei abgelaufenem Zugang ruht der Abruf,
            bis ein neuer eingetragen ist.
          </p>
          <p>
            Der Abruf legt die Antworten zuerst unverändert ab und wertet sie danach aus.
            {status?.trophaeen ? ` Aktuell ${status.trophaeen} Titel ausgewertet.` : ''}
          </p>
          {auto && <p>Letzter automatischer Lauf: {laufText(auto)}</p>}
          {/* Der letzte Lauf überhaupt nur, wenn er nicht der automatische ist – sonst stünde dieselbe Zeile zweimal da. */}
          {status?.letzterLauf && status.letzterLauf.gestartetAm !== auto?.gestartetAm && (
            <p>Letzter Lauf: {laufText(status.letzterLauf)}</p>
          )}
          <button
            type="button"
            className="knopf"
            onClick={() => void a.synchronisieren()}
            disabled={a.laeuft || !zugang?.eingerichtet}
          >
            Jetzt abrufen
          </button>
          <Rueckmeldung a={a} fuer="abruf" />
        </Bereich>

        <Bereich
          id={ANKER.einzeltrophaeen}
          name="Einzeltrophäen"
          stand={trophaeen === null ? geladen : einzeltrophaeenStand(trophaeen)}
        >
          <p>
            Name, Beschreibung, Seltenheit und Erspiel-Datum jeder Trophäe. Die Nacht hält den Bestand selbst aktuell;
            von Hand nur, wenn Level oder „Trophäen je Jahr" sofort neu sein sollen. Ein Durchlauf über alle Listen
            dauert rund vier Minuten und lässt sich jederzeit abbrechen – der nächste Druck macht dort weiter.
          </p>
          <button
            type="button"
            className="knopf"
            onClick={() => void a.trophaeenHolen()}
            disabled={a.laeuft || !zugang?.eingerichtet}
          >
            {trophaeen?.offen === 0 ? 'Level und Jahre auffrischen' : 'Trophäen jetzt holen'}
          </button>
          {/*
            Fortschritt und Grund stehen HIER, direkt unter ihrem Knopf. Am
            01.10.2026 blieb der Durchlauf zweimal stehen, und der Nutzer konnte
            beide Male nicht sehen, warum – die Erklärung stand mehrere
            Bildschirme darunter.
          */}
          {a.trophText && <p role="status">{a.trophText}</p>}
          {!a.trophText && trophaeen?.letzte?.meldung && (
            <p>
              Zuletzt angehalten ({datum(trophaeen.letzte.am)}): {trophaeen.letzte.meldung}
            </p>
          )}
        </Bereich>

        <Bereich
          id={ANKER.kaufliste}
          name="Kaufliste"
          zustand={kauflisteGescheitert ? 'weg' : null}
          stand={status === null ? geladen : kauflisteStand(besitz)}
          zutun={
            <ZutunZeile zutun={kaeufeOhneSpiel(kaeufe?.anzahl)}>
              <Link className="knopf" to={KAEUFE_PFAD}>
                Ansehen
              </Link>
            </ZutunZeile>
          }
        >
          <p>
            Sonys Kaufliste sagt, was gekauft und was über PS Plus im Katalog ist. Läuft wöchentlich und zusätzlich in
            der Nacht, in der eine neue Trophäenliste ohne Spiel in der Sammlung auftaucht; der Knopf holt sie sofort.
          </p>
          {kaeufe !== null && kaeufe.ausgeblendetAnzahl > 0 && (
            <p>
              {kaeufe.ausgeblendetAnzahl} {kaeufe.ausgeblendetAnzahl === 1 ? 'Kauf ist' : 'Käufe sind'} ausgeblendet –{' '}
              <Link to={KAEUFE_PFAD}>Käufe ohne Spiel</Link>.
            </p>
          )}
          <button
            type="button"
            className="knopf"
            onClick={() => void a.kauflisteHolen()}
            disabled={a.laeuft || !zugang?.eingerichtet}
          >
            Kaufliste jetzt abrufen
          </button>
          <Rueckmeldung a={a} fuer="kaufliste" />
        </Bereich>

        <Bereich
          id={ANKER.gebrauchtpreise}
          name="Gebrauchtpreise"
          zustand={markt && !markt.zugangsdaten ? 'ruht' : null}
          stand={markt === null ? geladen : marktStand(markt, ortszeit(13, 17))}
        >
          <p>
            Gesucht wird bei eBay – zuerst bei rebuy und medimops, dann im breiten Gebrauchtmarkt. Die Zahl ist eine
            Forderung bei einem Anbieter, kein Wert. Findet die Suche in der Plattform-Kategorie gar nichts, steht das
            in der Lückenansicht als Hinweis auf eine reine Download-Fassung; ob es die Disc gibt, entscheidest weiter
            nur du.
          </p>
          <p>
            Läuft jeden Nachmittag um {ortszeit(13, 17)} Uhr (13:17 UTC) als GitHub Action, alle fälligen Releases in
            einem Lauf. Von Hand:{' '}
            <a
              href="https://github.com/ermerp/trophytracker/actions/workflows/markt.yml"
              target="_blank"
              rel="noreferrer noopener"
            >
              Gebrauchtpreise in GitHub Actions
            </a>{' '}
            → „Run workflow". Ihr letzter Lauf steht unter Diagnose im Verlauf.
          </p>
        </Bereich>

        <Bereich
          id={ANKER.storepreise}
          name="Store-Preise"
          stand={store === null ? geladen : storeStand(store, ortszeit(13, 47))}
          zutun={
            <ZutunZeile zutun={storeOhneEintrag(storeOffen?.length)}>
              <Link className="knopf" to={STORE_NACHTRAGEN_PFAD}>
                Nachtragen
              </Link>
            </ZutunZeile>
          }
        >
          <p>
            Gefragt werden nur offene Wünsche, die Kaufliste und Titel ohne Disc-Fassung – nicht die ganze Sammlung.
            Genommen wird der Kaufpreis, nie der eines Probespiels oder Abos; liegt ein Titel im PS Plus-Katalog,
            steht das daneben. Zugangsdaten braucht es nicht.
            {store !== null && store.ohneWebstore > 0 && (
              <>
                {' '}
                {store.ohneWebstore} PS3- und Vita-Releases werden gar nicht gefragt – der Web-Store führt für sie
                keine Seiten.
              </>
            )}
          </p>
          <p>
            Läuft jeden Nachmittag um {ortszeit(13, 47)} Uhr (13:47 UTC) als GitHub Action. Von Hand:{' '}
            <a
              href="https://github.com/ermerp/trophytracker/actions/workflows/store.yml"
              target="_blank"
              rel="noreferrer noopener"
            >
              Store-Preise in GitHub Actions
            </a>{' '}
            → „Run workflow". Ihr letzter Lauf steht unter Diagnose im Verlauf.
          </p>
        </Bereich>

        <Bereich
          id={ANKER.wartung}
          name="Wartung"
          stand={`nachts zwischen ${ortsstunde(3)} und ${ortsstunde(5)} Uhr`}
        >
          <p>
            Zwischen {ortsstunde(3)} und {ortsstunde(5)} Uhr (03:00–04:59 UTC): erschienene Titel freigeben,
            IGDB-Metadaten und Disc-Fassungen auffrischen, „Trophäen je Jahr" neu rechnen, alte PlayStation-Rohantworten
            wegräumen. Nichts davon braucht dich; was nachts geschah, steht unter Diagnose im Verlauf.
          </p>
        </Bereich>
      </div>
    </section>
  )
}
