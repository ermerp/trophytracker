import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { stateNachFilter } from './filterverlauf'
import { STATUSTEXT, anfrage, marktBefund, type DiscFassung, type PlayStatus } from './api'
import { Sortierleiste, type Richtung } from './Sortierung'
import { LUECKEN_NATUERLICH, LUECKEN_SORTIERUNG, lueckenVergleich, type LueckenSortierung } from './vergleich'
import { PREIS_FILTER_TEXT, discFassungZurueck, erledigteListe, lueckeMenue, lueckenSortierwert, nachBefund, preisFilterAusParam, type MenueAktion } from './preisliste'
import { Ladefehler, Reiter } from './Absichten'
import { Chips, type ChipGruppe } from './Chips'
import { Kopfzeile } from './Kopfzeile'
import { Zeichen } from './Symbole'
import { Cover, PlattformChip, zustandsFarbe } from './SpielTeile'
import { Gebraucht, MeldeLeiste, PreisZeile, SortierwertText, Spaltenkopf, Wagenzeichen, besitzErfassen, gebrauchtangebotVerwerfen, useRueckweg, type RueckwegZustand } from './PreisZeile'
import { WUNSCH_REITER } from './Wunschliste'
import { hinweisdateiTeilen } from './hinweisdatei'

/**
 * Lücken (Use Case 3, Stufe 14): digital gespielt, Disc-Fassung belegt,
 * nicht im Regal. „physisch nicht gewünscht" ist ein verworfener Kaufeintrag
 * (5.3) – die Lücke bleibt als Tatsache in der View, die Ansicht blendet sie
 * nur aus; „Rückgängig" und „wieder zeigen" löschen den Eintrag (wie
 * „nicht vorgesehen" im Backlog).
 *
 * Daneben „Disc unklar": digital gespielt, nicht im Regal, aber ohne Beleg
 * für eine Disc (Entscheidung des Nutzers vom 16.09.2026, Block B). Dort
 * entsteht das „nein" von Hand – oder ein „ja", wenn er es besser weiß als
 * IGDB. **„physisch nicht gewünscht" gibt es dort nicht** (Entscheidung des
 * Nutzers vom 02.10.2026): eine einzige Frage – gibt es die Disc? Die Absicht
 * entscheidet sich danach unter „Disc belegt".
 *
 * Seit Nachtrag f2e (Entscheidung des Nutzers vom 27.11.2026):
 *
 * - **Ein Umschalter statt zweier Blöcke.** „Disc belegt | Disc unklar" steht
 *   oben; vorher lag der zweite Block erst nach allen Lücken und war
 *   zugeklappt kaum zu finden (Rückmeldung vom 02.10.2026). Der Zustand
 *   bleibt im URL-Parameter `unbekannte=1` und übersteht ein Neuladen.
 * - **Zeilen wie Wunsch- und Kaufliste**, mit „auf die Kaufliste" als
 *   Hauptaktion. Bis hierher übernahm erst die Kaufliste die Lücken aus
 *   ihrem Kandidatenblock; jetzt geschieht es dort, wo die Lücke steht.
 * - **Was schon auf der Kaufliste steht, trägt den Wagen** (Nachtrag f2m,
 *   `aufKaufliste`), in beiden Umschaltern; „auf die Kaufliste" und „physisch
 *   nicht gewünscht" entfallen dort (`lueckeMenue`).
 *
 * Der Gebrauchtpreis ist eine Forderung eines Anbieters, kein Wert. Die eBay-
 * Zahl bei „Disc unklar" sagt, wie viele Fälle eBay in der Plattform-
 * Kategorie gar nicht kennt – bei bekannten Discs trifft das nur auf 3 % zu.
 */

type Luecke = {
  releaseId: number
  spielId: number
  titel: string
  bild: string | null
  plattform: string
  discFassung: DiscFassung
  discQuelle: string | null
  fortschritt: number
  platin: boolean
  /** Kritikerwertung des Spiels; null heisst unbekannt (seit 20e-b, zum Sortieren). */
  kritik: number | null
  /** Spielerwertung des Spiels (seit 20k, zum Sortieren). */
  spieler: number | null
  /** Erscheinungsdatum des Spiels als ISO-Datum; null heisst unbekannt (seit 20e-b). */
  erscheinungsdatum: string | null
  eigenerStatus: PlayStatus | null
  besterGebrauchtpreisCents: number | null
  gebrauchtpreisAnbieter: string | null
  gebrauchtpreisUrl: string | null
  gebrauchtpreisItemId: string | null
  gebrauchtpreisVerworfen: number
  marktGeprueftAm: string | null
  marktRohangebote: number | null
  verworfen: boolean
  planId: number | null
  /** Offener Kaufeintrag (Nachtrag f2m); fehlt in einer Antwort, die noch aus dem Offline-Cache davor stammt. */
  aufKaufliste?: number | null
  /** Der jüngste Recherche-Hinweis (f1r), nur bei unbekannter Disc-Fassung; null heißt: keiner eingelesen. */
  hinweis: Hinweis | null
}

/**
 * Ein Recherche-Hinweis des Assistenten (Nachtrag f1r, Block B). Er ist kein
 * Wert: Die Disc-Fassung bleibt „unbekannt", bis der Nutzer antwortet, und
 * danach steht er nicht mehr da (Abschnitt 3).
 */
type Hinweis = {
  tendenz: 'disc' | 'keine_disc' | 'unklar'
  grund: string
  quelle: string
  sonderfall: 'code_in_box' | null
}

const TENDENZTEXT: Record<Hinweis['tendenz'], string> = { disc: 'Disc', keine_disc: 'keine Disc', unklar: 'unklar' }
const SONDERFALLTEXT: Record<NonNullable<Hinweis['sonderfall']>, string> = { code_in_box: 'Code in der Box' }

type EinleseAntwort = { einlesung: string; eingelesen: number; uebersprungen: number }

/** Nur noch „auch verworfene" – „Disc unklar" ist seit f2e der Umschalter oben. */
const LUECKEN_CHIPS: readonly ChipGruppe[] = [{ param: 'verworfene', titel: 'Verworfene', werte: [['1', 'auch verworfene']] }]

/**
 * Unter „Disc belegt" dazu der Gebrauchtpreis (Nachtrag f2e-c), mit demselben
 * Parameter wie auf Wunsch- und Kaufliste. Digitalpreis und Angebot fehlen:
 * Eine Lücke ist digital schon gespielt, die Zeile trägt keinen Store-Preis.
 * Unter „Disc unklar" fehlt auch er, weil die Frage-Zeile keinen Preis zeigt –
 * ein gesetzter Filter bleibt in der URL und wirkt beim Zurückschalten wieder.
 */
const LUECKEN_CHIPS_BELEGT: readonly ChipGruppe[] = [
  ...LUECKEN_CHIPS,
  { param: 'preis', titel: 'Auswahl', mehrfach: true, werte: [['gebraucht', PREIS_FILTER_TEXT.gebraucht]] },
]

/** Ob die Lücke auf der Kaufliste steht; ein fehlendes Feld heißt „nicht bekannt" und zeigt nichts. */
const aufListe = (l: Luecke) => (l.aufKaufliste ?? null) !== null

type Antwort = { anzahl: number; verworfen: number; unbekannt: number; mitHinweis: number; luecken: Luecke[]; moeglich: Luecke[] }

export function Luecken() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const mitVerworfenen = params.get('verworfene') === '1'
  const unklar = params.get('unbekannte') === '1'
  // Nur „mit Gebrauchtpreis" hat hier eine Bedeutung (Nachtrag f2e-c).
  const nurGebraucht = preisFilterAusParam(params.get('preis')).has('gebraucht')
  const sortierung: LueckenSortierung =
    (params.get('sort') as LueckenSortierung) in LUECKEN_SORTIERUNG ? (params.get('sort') as LueckenSortierung) : 'titel'
  const richtung: Richtung = params.get('richtung') === 'ab' || params.get('richtung') === 'auf'
    ? (params.get('richtung') as Richtung)
    : LUECKEN_NATUERLICH[sortierung]
  // Die Suche filtert im Worker Listen und Zähler mit (Nachtrag f1s) – die
  // Umschalter zählen dann nur Treffer, wie Wunsch- und Kaufliste.
  const suche = (params.get('suche') ?? '').trim()
  const [daten, setDaten] = useState<Antwort | null>(null)
  const [ladefehler, setLadefehler] = useState<string | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)

  const laden = useCallback(async () => {
    try {
      const abfrage = new URLSearchParams({ unbekannte: '1' })
      if (mitVerworfenen) abfrage.set('verworfene', '1')
      if (suche) abfrage.set('suche', suche)
      setDaten(await anfrage<Antwort>(`/api/gaps?${abfrage}`))
      setLadefehler(null)
    } catch (f) {
      setLadefehler(f instanceof Error ? f.message : 'Laden fehlgeschlagen.')
    }
  }, [mitVerworfenen, suche])

  useEffect(() => {
    void laden()
  }, [laden])

  const weg = useRueckweg(laden, setMeldung)

  function segment(zuUnklar: boolean) {
    if (zuUnklar === unklar) return
    const neu = new URLSearchParams(params)
    if (zuUnklar) neu.set('unbekannte', '1')
    else neu.delete('unbekannte')
    setParams(neu, { replace: true, state: stateNachFilter(location.state) })
  }

  /** Die Disc-Frage unter „Disc unklar"; Rückgängig setzt sie auf „unbekannt" zurück. */
  const discSetzen = (l: Luecke, fassung: DiscFassung) =>
    weg.tue(async () => {
      const a = await anfrage<{ absichtenErledigt?: Array<{ id: number; art: string }> }>(`/api/releases/${l.releaseId}`, {
        methode: 'PATCH',
        koerper: { discFassung: fassung },
      })
      const erledigt = a.absichtenErledigt ?? []
      return {
        text: `„${l.titel}": Disc-Fassung auf „${fassung}" gesetzt${
          erledigt.length > 0 ? `, von der ${erledigteListe(erledigt.map((x) => x.art))} erledigt` : ''
        }.`,
        schritte: discFassungZurueck(l.releaseId, erledigt),
      }
    })

  /**
   * „Hinweise einlesen" (f1r): die Datei in Portionen an den Worker, alle mit
   * derselben Einlesung – die erste Antwort nennt sie. „Rückgängig" löscht
   * genau diese Einlesung; bricht das Einlesen nach der ersten Portion ab,
   * bleibt der Rückweg für das bis dahin Eingelesene.
   */
  const dateiwahl = useRef<HTMLInputElement>(null)
  const hinweiseEinlesen = (datei: File) =>
    weg.tue(async () => {
      const teilung = hinweisdateiTeilen(await datei.text())
      if ('fehler' in teilung) throw new Error(teilung.fehler)
      let einlesung: string | null = null
      let eingelesen = 0
      let uebersprungen = teilung.doppelt
      const satz = () => `${eingelesen} ${eingelesen === 1 ? 'Hinweis' : 'Hinweise'} eingelesen, ${uebersprungen} übersprungen.`
      const zurueck = (e: string) => [{ methode: 'DELETE' as const, pfad: `/api/gaps/hinweise/${encodeURIComponent(e)}` }]
      try {
        for (const portion of teilung.portionen) {
          const a: EinleseAntwort = await anfrage<EinleseAntwort>('/api/gaps/hinweise', {
            methode: 'POST',
            koerper: einlesung === null ? portion : { ...portion, einlesung },
          })
          einlesung = a.einlesung
          eingelesen += a.eingelesen
          uebersprungen += a.uebersprungen
        }
      } catch (f) {
        if (einlesung === null) throw f
        return { text: `Einlesen abgebrochen (${f instanceof Error ? f.message : 'Fehler'}). Bis dahin ${satz()}`, schritte: zurueck(einlesung) }
      }
      return einlesung === null ? null : { text: satz(), schritte: zurueck(einlesung) }
    })

  const wiederZeigen = (l: Luecke) => {
    const planId = l.planId
    if (planId === null) return
    void weg.tue(async () => {
      await anfrage(`/api/plans/${planId}`, { methode: 'DELETE' })
      return null
    })
  }

  const belegt = daten?.luecken.filter((l) => !nurGebraucht || l.besterGebrauchtpreisCents !== null)

  const ebayUnbekannt = daten ? daten.moeglich.filter((l) => !l.verworfen && l.marktRohangebote === 0).length : 0

  return (
    <>
      <Kopfzeile titel="Lücken" sucheParam="suche" />
      <Reiter eintraege={WUNSCH_REITER} />
      <Chips
        gruppen={unklar ? LUECKEN_CHIPS : LUECKEN_CHIPS_BELEGT}
        rechts={
          // Unter „Disc unklar" ordnet der Befund (`nachBefund`), nicht die Sortierung.
          !unklar && (
            <Sortierleiste
              texte={LUECKEN_SORTIERUNG}
              natuerlich={LUECKEN_NATUERLICH}
              wert={sortierung}
              richtung={richtung}
              waehlen={(w, r) => {
                const neu = new URLSearchParams(params)
                if (w === 'titel') neu.delete('sort')
                else neu.set('sort', w)
                // Nur eine Abweichung von der natürlichen Richtung in die URL.
                if (r === LUECKEN_NATUERLICH[w]) neu.delete('richtung')
                else neu.set('richtung', r)
                // Eine offene Filtertafel bleibt offen (Stufe f2b, `filterverlauf.ts`).
                setParams(neu, { replace: true, state: stateNachFilter(location.state) })
              }}
            />
          )
        }
      />

      <div className="seite">
        <div className="segmente" role="group" aria-label="Disc-Fassung">
          <button type="button" aria-pressed={!unklar} onClick={() => segment(false)}>
            Disc belegt{daten && <span className="zahl">{daten.anzahl}</span>}
          </button>
          <button type="button" aria-pressed={unklar} onClick={() => segment(true)}>
            Disc unklar{daten && <span className="zahl">{daten.unbekannt}</span>}
          </button>
        </div>
        <p className="ruhig klein">
          {unklar
            ? `Digital gespielt, nicht im Regal – gibt es eine Disc? Deine Antwort überschreibt IGDB nicht mehr.${
                ebayUnbekannt > 0 ? ` ${ebayUnbekannt} davon kennt eBay gar nicht.` : ''
              }`
            : 'Digital gespielt, als Disc erschienen, nicht im Regal.'}
        </p>
        {unklar && (
          <div className="hinweise-einstieg">
            <button type="button" className="knopf" disabled={weg.laeuft} onClick={() => dateiwahl.current?.click()}>
              Hinweise einlesen
            </button>
            <span className="klein">
              {daten && daten.mitHinweis > 0
                ? `${daten.mitHinweis} von ${daten.unbekannt} mit Hinweis`
                : 'Recherche des Assistenten, als Datei'}
            </span>
            <input
              ref={dateiwahl}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const datei = e.target.files?.[0]
                // Leeren, damit dieselbe Datei ein zweites Mal gewählt werden kann.
                e.target.value = ''
                if (datei) void hinweiseEinlesen(datei)
              }}
            />
          </div>
        )}

        <Ladefehler text={ladefehler} />

        {!daten ? (
          <p className="ruhig">wird geladen …</p>
        ) : unklar ? (
          daten.moeglich.length === 0 ? (
            <p className="ruhig">{suche ? 'Nichts passt zum Filter.' : 'Nichts offen.'}</p>
          ) : (
            <ul className="preisliste">
              {nachBefund(daten.moeglich).map((l) => (
                <FrageZeile key={l.releaseId} l={l}>
                  {l.verworfen ? (
                    <button type="button" disabled={weg.laeuft} onClick={() => wiederZeigen(l)}>wieder zeigen</button>
                  ) : (
                    <>
                      <button type="button" disabled={weg.laeuft} onClick={() => void discSetzen(l, 'ja')}>Disc gibt es</button>
                      <button type="button" disabled={weg.laeuft} onClick={() => void discSetzen(l, 'nein')}>gibt es nicht</button>
                    </>
                  )}
                </FrageZeile>
              ))}
            </ul>
          )
        ) : belegt && belegt.length === 0 ? (
          <p className="ruhig">
            {(nurGebraucht && daten.luecken.length > 0) || (suche && daten.anzahl === 0 && daten.verworfen === 0)
              ? 'Nichts passt zum Filter.'
              : daten.anzahl === 0 && daten.verworfen === 0
              ? 'Keine Lücken. Lücke ist ein digital gespieltes Release, dessen Disc-Fassung belegt ist und das nicht im Regal steht.'
              : suche
              ? 'Alle Treffer sind verworfen – „auch verworfene" holt sie zurück.'
              : 'Alle Lücken sind verworfen – „auch verworfene" holt sie zurück.'}
          </p>
        ) : (
          <>
            <Spaltenkopf digital={false} />
            <ul className="preisliste">
              {[...(belegt ?? [])].sort(lueckenVergleich<Luecke>(sortierung, richtung)).map((l) => (
                <LueckeZeile key={l.releaseId} l={l} sortierung={sortierung} weg={weg} laden={laden} wiederZeigen={wiederZeigen} />
              ))}
            </ul>
          </>
        )}

        <MeldeLeiste weg={weg} fehler={meldung} setFehler={setMeldung} />
      </div>
    </>
  )
}

/**
 * Eine belegte Lücke: Plattform · Fortschritt in der Zustandsfarbe · Platin ·
 * Zustand · Sortierwert, rechts nur der Gebrauchtpreis.
 */
function LueckeZeile({
  l,
  sortierung,
  weg,
  laden,
  wiederZeigen,
}: {
  l: Luecke
  sortierung: LueckenSortierung
  weg: RueckwegZustand
  laden: () => Promise<void>
  wiederZeigen: (l: Luecke) => void
}) {
  const w = lueckenSortierwert(sortierung, {
    spieler: l.spieler,
    kritik: l.kritik,
    erscheinungsdatum: l.erscheinungsdatum,
    angekuendigt: false,
  })
  const meta: ReactNode[] = [
    <PlattformChip plattform={l.plattform} />,
    <>
      <span className="prozent" style={{ color: zustandsFarbe(l.eigenerStatus) }}>
        {l.fortschritt}&thinsp;%
      </span>
      {l.platin && (
        <span className="platinzeichen" title="Platin" aria-label="Platin">
          <Zeichen name="pokal" groesse={13} />
        </span>
      )}
    </>,
  ]
  if (l.eigenerStatus) meta.push(STATUSTEXT[l.eigenerStatus])
  if (w) meta.push(<SortierwertText w={w} />)
  if (aufListe(l)) meta.push(<Wagenzeichen />)
  if (l.verworfen) meta.push('verworfen')

  function aktion(a: MenueAktion) {
    switch (a) {
      case 'aufKaufliste':
        // Wie bis f2e der Kandidatenblock der Kaufliste: Herkunft „luecke".
        void weg.tue(async () => {
          const e = await anfrage<{ id: number }>('/api/plans', {
            methode: 'POST',
            koerper: { art: 'kauf', herkunft: 'luecke', releaseId: l.releaseId },
          })
          return { text: `„${l.titel}" auf die Kaufliste gesetzt.`, schritte: [{ methode: 'DELETE', pfad: `/api/plans/${e.id}` }] }
        })
        return
      case 'disc':
        if (!confirm(`Disc für ${l.plattform} erfassen?`)) return
        void weg.tue(() => besitzErfassen(l.releaseId, l.titel, { art: 'disc' }))
        return
      case 'angebot': {
        const itemId = l.gebrauchtpreisItemId
        if (itemId === null) return
        void weg.tue(() => gebrauchtangebotVerwerfen(l.releaseId, itemId, l.titel))
        return
      }
      case 'nichtGewuenscht':
        // „physisch nicht gewünscht" (5.3): kauf/luecke/verworfen; Rückgängig löscht den Eintrag.
        void weg.tue(async () => {
          const a = await anfrage<{ id: number }>(`/api/gaps/${l.releaseId}/verwerfen`, { methode: 'POST' })
          return { text: `„${l.titel}" als physisch nicht gewünscht verworfen.`, schritte: [{ methode: 'DELETE', pfad: `/api/plans/${a.id}` }] }
        })
        return
      case 'wiederZeigen':
        wiederZeigen(l)
        return
    }
  }

  return (
    <PreisZeile
      schluessel={`l${l.releaseId}`}
      klasse={l.verworfen ? 'luecke erledigt' : 'luecke'}
      spielId={l.spielId}
      titel={l.titel}
      bild={l.bild}
      meta={meta}
      preise={<Gebraucht cents={l.besterGebrauchtpreisCents} anbieter={l.gebrauchtpreisAnbieter} url={l.gebrauchtpreisUrl} />}
      menue={lueckeMenue({
        verworfen: l.verworfen,
        aufKaufliste: l.aufKaufliste,
        angebotItemId: l.besterGebrauchtpreisCents === null ? null : l.gebrauchtpreisItemId,
        angebotVerworfen: l.gebrauchtpreisVerworfen,
      })}
      laeuft={weg.laeuft}
      onAktion={aktion}
      verworfene={{ releaseId: l.releaseId, onGeaendert: () => void laden() }}
    />
  )
}

/**
 * Eine Zeile unter „Disc unklar": Cover | Titel, Plattform, eBay-Befund |
 * die beiden Antworten. Am Handy stehen die Knöpfe unter dem Text, am
 * Desktop rechts daneben.
 */
function FrageZeile({ l, children }: { l: Luecke; children: ReactNode }) {
  const befund = marktBefund(l.marktRohangebote, l.marktGeprueftAm)
  return (
    <li className={l.verworfen ? 'preisfrage erledigt' : 'preisfrage'}>
      <Cover bild={l.bild} cover={l.bild !== null} titel={l.titel} ziel={`/spiel/${l.spielId}`} />
      <div className="preiszeile-text">
        <Link to={`/spiel/${l.spielId}`} className="preistitel">
          {l.titel}
        </Link>
        <span className="preismeta">
          <span>
            <PlattformChip plattform={l.plattform} />
          </span>
          {aufListe(l) && (
            <span>
              <Wagenzeichen />
            </span>
          )}
          {l.verworfen && <span>verworfen</span>}
        </span>
        {befund && <span className="preisbefund">{befund}</span>}
        {l.hinweis && l.discFassung === 'unbekannt' && <Recherche h={l.hinweis} />}
      </div>
      <div className="entscheid">{children}</div>
    </li>
  )
}

/** „Quelle: gamespark.jp" – der Host ohne „www."; eine kaputte Adresse lässt der Worker nicht herein. */
function quellHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * Der Recherche-Hinweis unter dem eBay-Befund (f1r, Variante A des
 * Prototyps vom 09.12.2026): Tendenz mit Disc-Zeichen, Sonderfall, Quelle
 * als Link, der Grund auf zwei Zeilen gekürzt – kein Aufklappen. Die Töne
 * folgen dem Besitzzeichen: Disc hell, keine Disc gedämpft, unklar still
 * mit gestricheltem Ring.
 */
function Recherche({ h }: { h: Hinweis }) {
  return (
    <div className={`recherche ${h.tendenz}`}>
      <span className="recherche-kopf">
        <span>
          <span className="zeichen">
            <Zeichen name={h.tendenz === 'unklar' ? 'discOffen' : 'disc'} groesse={13} strich={1.6} />
          </span>
          Recherche: <span className="tendenz">{TENDENZTEXT[h.tendenz]}</span>
        </span>
        {h.sonderfall && <span className="sonderfall">{SONDERFALLTEXT[h.sonderfall]}</span>}
        <a href={h.quelle} target="_blank" rel="noopener noreferrer">
          Quelle: {quellHost(h.quelle)}
        </a>
      </span>
      <span className="recherche-grund">{h.grund}</span>
    </div>
  )
}
