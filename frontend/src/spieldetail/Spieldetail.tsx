import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  PLAN_ARTTEXT,
  PLATTFORMEN,
  anfrage,
  igdbLink,
  zeitpunkt,
  type Ereignis,
  type EreignisSeite,
  type ErfasstAntwort,
  type IgdbKandidat,
  type PlanArt,
  type Umgehaengt,
  umhaengenZuruecknehmen,
} from '../api'
import { ANKER, einstellungenZiel } from '../einstellungstexte'
import { IgdbSuche } from '../IgdbSuche'
import { Kopfzeile } from '../Kopfzeile'
import { Cover } from '../SpielTeile'
import { Zeichen } from '../Symbole'
import { Verlauf } from '../Verlauf'
import { ListenTafel } from './ListenTafel'
import { Hintergrundbild, HintergrundTafel } from './Hintergrund'
import { sollSuchen, ungesucht, type Bildwunsch } from './bildwahl'
import { releasesNachLage } from './lage'
import { ReleaseKarte } from './ReleaseKarte'
import { ReleaseZeile } from './ReleaseZeile'
import { SpielMenue } from './SpielMenue'
import { TitelFeld } from './TitelFeld'
import { useMedienabfrage } from '../useMedienabfrage'
import { angebotVerwerfen, angebotZuruecknehmen, mitMarktmeldung, type AngebotAntwort, type Schritt } from '../preisliste'
import { plattformName, umzugFrage, type UmzugZiel } from '../plattformumzug'
import type { Digital, Hintergrund, Release, Spiel, VermerkStand } from './typen'

/**
 * Spieldetail (Use Cases 1, 2, 7), neu gebaut in Stufe 19c.
 *
 * **Warum der Umbau:** Stufe 19 hat die Listen auf die Linie „Vitrine"
 * gebracht, das Spieldetail blieb liegen – es trug als einzige oft besuchte
 * Ansicht keine Kopfzeile, kein Zeichen aus `SpielTeile.tsx` und ein
 * Titelfeld, das über den rechten Rand lief. Vor allem aber gab es den
 * meisten Platz an Felder, die **in keinem einzigen Fall** je ausgefüllt
 * waren: Note, Notiz, Begonnen, Beendet (0 von 431), Zustand, Kaufdatum,
 * Kaufpreis (0 von 53), Edition, Region, PSN-Produkt-Id (0 von 489).
 * Gemessen gegen die Produktion am 27.09.2026; die Spalten bleiben, der
 * Export bleibt, nur die Oberfläche zeigt sie nicht mehr.
 *
 * Damit stehen je Release nur noch Dinge, die eine Quelle füllt oder die der
 * Nutzer wirklich entscheidet:
 *
 * - **Besitz** als zwei grosse Knöpfe (Disc, digital). Was fehlt, steht
 *   gestrichelt da und lädt zum Erfassen ein; was von PSN erkannt wurde, ist
 *   Anzeige und kein Knopf (7.7 – was Sony sagt, korrigiert man bei Sony).
 * - **Trophäen** von Sony: Prozent in der Zustandsfarbe, Balken, die vier
 *   Stufen absteigend in ihren Metalltönen.
 * - **Der eigene Zustand** dazwischen, als Punkt und Wort – er schliesst den
 *   Prozentwert ab, statt darunter als Formular zu stehen (Wunsch des
 *   Nutzers vom 27.09.2026).
 *
 * Trophäenfortschritt und eigene Bewertung stehen weiter nebeneinander und
 * werden nie verrechnet (Abschnitt 1). Alles Seltene – Disc-Fassung von Hand,
 * PSN-Produkt-Id, Löschen, die IGDB-Aktionen – liegt hinter einem
 * Punktmenü: Ein Extraklick ist dort ein Gewinn, kein Verlust (Entscheidung
 * des Nutzers vom 27.09.2026).
 */

export function Spieldetail() {
  const { id } = useParams()
  // Je Spiel eine eigene Ansicht: Ein Link auf ein anderes („gleiche Hülle")
  // beginnt von vorn, und eine späte Antwort zum alten – Bild wie Daten –
  // trifft auf nichts mehr.
  return <Ansicht key={id} id={id} />
}

function Ansicht({ id }: { id: string | undefined }) {
  const navigate = useNavigate()
  const [spiel, setSpiel] = useState<Spiel | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const [igdbSuche, setIgdbSuche] = useState(false)
  const [menue, setMenue] = useState(false)
  const [listen, setListen] = useState(false)
  // Nach dem Umhängen (f1m): der Eintrag und seine alte Art samt Stelle, für „Rückgängig".
  const [zurueck, setZurueck] = useState<{ planId: number; u: Umgehaengt } | null>(null)
  // Nach „gilt nicht für …" (f1o): der Kauf und beide Werte von vorher, für „Rückgängig".
  const [vermerkZurueck, setVermerkZurueck] = useState<{ id: number; vorher: VermerkStand } | null>(null)
  // Nach „Gespielt ohne Besitz" vermerken oder entfernen (f1u): das Release
  // und der Zeitpunkt von vorher (null: war nicht vermerkt), für „Rückgängig".
  const [ohneBesitzZurueck, setOhneBesitzZurueck] = useState<{ releaseId: number; vorher: string | null } | null>(null)
  // Nach dem Plattform-Umzug (f1z): die Antwort des Worker – sie nennt, was umzog, für „Rückgängig".
  const [umzugZurueck, setUmzugZurueck] = useState<Umzug | null>(null)
  // Nach „geschnitten" vermerken oder zurücknehmen (f2f): das Release und der Wert davor, für „Rückgängig".
  const [schnittZurueck, setSchnittZurueck] = useState<{ releaseId: number; vorher: boolean } | null>(null)
  // Nach „Gebrauchtangebot verwerfen" (f2j): der Schritt, der es zurücknimmt, für „Rückgängig".
  const [angebotZurueck, setAngebotZurueck] = useState<Schritt | null>(null)
  // Nach „Hintergrundbild ändern" (f2l): der ganze Stand von vorher, für „Rückgängig".
  const [bildZurueck, setBildZurueck] = useState<Hintergrund | null>(null)
  const [bildwahl, setBildwahl] = useState(false)
  // Welche als Zeile gezeigten Releases aufgeklappt sind (`lage.ts`).
  const [aufgeklappt, setAufgeklappt] = useState<readonly number[]>([])
  const desktop = useMedienabfrage('(min-width: 48rem)')

  // Verlauf (8.5): die letzten 20 Ereignisse, „ältere" hängt die nächste Seite an.
  const [verlauf, setVerlauf] = useState<EreignisSeite>({ weiter: false, ereignisse: [] })

  const verlaufLaden = useCallback(
    async (vor: number | null) => {
      const seite = await anfrage<EreignisSeite>(`/api/games/${id}/events?limit=20${vor === null ? '' : `&vor=${vor}`}`)
      setVerlauf((alt) => ({ weiter: seite.weiter, ereignisse: vor === null ? seite.ereignisse : [...alt.ereignisse, ...seite.ereignisse] }))
    },
    [id],
  )

  const laden = useCallback(async () => {
    try {
      setSpiel(await anfrage<Spiel>(`/api/games/${id}`))
      setFehler(null)
      await verlaufLaden(null)
    } catch (f) {
      setFehler(f instanceof Error ? f.message : 'Laden fehlgeschlagen.')
    }
  }, [id, verlaufLaden])

  useEffect(() => {
    void laden()
  }, [laden])

  // Der IGDB-Eintrag, für den diese Ansicht schon nach einem Bild gefragt hat,
  // und der laufende Vorgang: Wählt der Nutzer, während die Suche noch läuft,
  // gilt seine Wahl und nicht ihre späte Antwort.
  const bildVersucht = useRef<number | null>(null)
  const bildVorgang = useRef(0)

  const bildSuchen = useCallback(async () => {
    const vorgang = ++bildVorgang.current
    const a = await anfrage<{ hintergrund: Hintergrund }>(`/api/games/${id}/hintergrund/suchen`, { methode: 'POST' })
    if (vorgang === bildVorgang.current) setSpiel((s) => s && { ...s, hintergrund: a.hintergrund })
  }, [id])

  // Einmal je Öffnen und neben dem Laden her. Ein Fehler bleibt still: Es
  // fehlt nur das Bild, und das nächste Öffnen versucht es wieder.
  useEffect(() => {
    if (!spiel || !sollSuchen(spiel, bildVersucht.current)) return
    bildVersucht.current = spiel.igdb.id
    bildSuchen().catch(() => {})
  }, [spiel, bildSuchen])

  /** Schreibt die Wahl und sucht neu, wenn danach nichts gesucht ist. Wirft, wenn das Schreiben scheitert. */
  async function bildSetzen(wunsch: Bildwunsch): Promise<{ vorher: Hintergrund; gesucht: boolean }> {
    bildVorgang.current++
    const a = await anfrage<{ hintergrund: Hintergrund; vorher: Hintergrund }>(`/api/games/${id}/hintergrund`, {
      methode: 'PUT',
      koerper: wunsch,
    })
    // Gesucht wird unten. Wurde das Spiel schon mit Bild geöffnet, hat der
    // Effekt oben noch nicht gesucht und fragte sonst IGDB ein zweites Mal.
    bildVersucht.current = spiel?.igdb.id ?? null
    setSpiel((s) => s && { ...s, hintergrund: a.hintergrund })
    let gesucht = true
    if (ungesucht(a.hintergrund)) await bildSuchen().catch(() => { gesucht = false })
    return { vorher: a.vorher, gesucht }
  }

  /** Aus der Tafel: Ein Fehler geht zurück an sie und steht dort. */
  async function bildWaehlen(wunsch: Bildwunsch, satz: string) {
    const { vorher, gesucht } = await bildSetzen(wunsch)
    setBildwahl(false)
    meldungLeeren()
    setBildZurueck(vorher)
    setMeldung(gesucht ? satz : `${satz} IGDB antwortet gerade nicht – das Bild kommt beim nächsten Öffnen.`)
    // Nur der Verlauf ist neu, der Rest der Ansicht steht schon.
    verlaufLaden(null).catch(() => {})
  }

  function bildRueckgaengig() {
    if (!bildZurueck) return
    const vorher = bildZurueck
    return tue(() => bildSetzen(vorher), 'Hintergrundbild wie vorher.')
  }

  /** Eine neue Meldung löst die alte samt ihrem „Rückgängig" ab. */
  function meldungLeeren() {
    setMeldung(null)
    setZurueck(null)
    setVermerkZurueck(null)
    setOhneBesitzZurueck(null)
    setUmzugZurueck(null)
    setSchnittZurueck(null)
    setAngebotZurueck(null)
    setBildZurueck(null)
  }

  /**
   * Führt einen Schreibzugriff aus und lädt danach neu. Gibt die Aktion
   * `{ meldung }` zurück, steht diese statt `erfolg` da – für eine Meldung,
   * die erst die Antwort kennt (Disc-Fassung, Nachtrag f1p).
   */
  async function tue(aktion: () => Promise<unknown>, erfolg?: string) {
    setLaeuft(true)
    meldungLeeren()
    try {
      const ergebnis = await aktion()
      const eigene =
        typeof ergebnis === 'object' && ergebnis !== null && 'meldung' in ergebnis && typeof ergebnis.meldung === 'string'
          ? ergebnis.meldung
          : null
      const text = eigene ?? erfolg
      if (text) setMeldung(text)
      await laden()
    } catch (f) {
      setMeldung(f instanceof Error ? f.message : 'Fehlgeschlagen.')
    } finally {
      setLaeuft(false)
    }
  }

  /**
   * Besitz erfassen (Stufe 15): Der Worker erledigt dabei offene Kauf- und
   * Wunscheinträge am Release und am Spiel (Abschnitt 5); die Meldung sagt es.
   */
  function erfassen(aktion: () => Promise<ErfasstAntwort>, erfolg: string) {
    return tue(async () => {
      const a = await aktion()
      if (a.absichtenErledigt.length > 0) {
        const arten = new Set(a.absichtenErledigt.map((x) => x.art))
        const liste = arten.has('wunsch') && arten.has('kauf') ? 'Wunsch- und Kaufliste' : arten.has('kauf') ? 'Kaufliste' : 'Wunschliste'
        setMeldung(`${erfolg} Von der ${liste} erledigt.`)
        return
      }
      setMeldung(erfolg)
    })
  }

  /**
   * Eintrag entfernen. Räumt der Worker dabei das Spiel mit ab (Waisen,
   * Abschnitt 5: nichts als dieser Eintrag hing daran), gibt es hier nichts
   * mehr zu zeigen – zurück zur Sammlung statt „Spiel nicht gefunden".
   */
  async function vonListeEntfernen(planId: number) {
    setLaeuft(true)
    setMeldung(null)
    try {
      const r = await anfrage<{ spielGeloescht: boolean }>(`/api/plans/${planId}`, { methode: 'DELETE' })
      if (r.spielGeloescht) {
        navigate('/sammlung')
        return
      }
      setMeldung('Von der Liste entfernt.')
      await laden()
    } catch (f) {
      setMeldung(f instanceof Error ? f.message : 'Fehlgeschlagen.')
    } finally {
      setLaeuft(false)
    }
  }

  /**
   * Auf eine Liste setzen. Hängt an diesem Release schon ein offener
   * Eintrag auf der anderen von To-Do und Backlog, hängt der Worker ihn um
   * (f1m, 5.5) – die Meldung sagt es und bietet „Rückgängig" an: alte Art,
   * auf To-Do auch die alte Stelle.
   */
  function aufListeSetzen(art: PlanArt, releaseId: number) {
    return tue(async () => {
      const e = await anfrage<{ id: number; umgehaengt?: Umgehaengt }>('/api/plans', { methode: 'POST', koerper: { art, releaseId } })
      if (e.umgehaengt) {
        setZurueck({ planId: e.id, u: e.umgehaengt })
        setMeldung(art === 'todo' ? 'Vom Backlog auf To-Do umgehängt.' : 'Von To-Do ins Backlog umgehängt.')
        return
      }
      setMeldung(`Auf ${PLAN_ARTTEXT[art]} gesetzt.`)
    })
  }

  /**
   * Cross-Gen-Vermerk ablehnen (Nachtrag f1o, 7.7): Der Worker merkt sich
   * die Ablehnung, der Wochenlauf setzt den Vermerk nicht wieder. „Rückgängig"
   * schickt beide Werte von vorher zurück – auch eine Ablehnung, die diese
   * Aktion überschrieben hat.
   */
  function vermerkAblehnen(kauf: Digital) {
    if (!kauf.auchPlattform) return
    const plattform = kauf.auchPlattform
    return tue(async () => {
      const a = await anfrage<{ vorher: VermerkStand }>(`/api/digital-entitlements/${kauf.id}/auch-plattform`, {
        methode: 'PUT',
        koerper: { auchPlattform: null, auchPlattformNein: plattform },
      })
      setVermerkZurueck({ id: kauf.id, vorher: a.vorher })
      setMeldung(`Der Kauf gilt nicht für ${plattform}.`)
    })
  }

  function vermerkRueckgaengig() {
    if (!vermerkZurueck) return
    const z = vermerkZurueck
    return tue(
      () => anfrage(`/api/digital-entitlements/${z.id}/auch-plattform`, { methode: 'PUT', koerper: z.vorher }),
      'Vermerk wiederhergestellt.',
    )
  }

  /**
   * „Gespielt ohne Besitz" vermerken oder entfernen (Nachtrag f1u). Der Vermerk
   * ist eine Aussage über den Besitz, getrennt von den Listen: Wunsch, Kauf
   * und Backlog bleiben, wie sie sind. „Rückgängig" nimmt das Vermerken per
   * DELETE zurück und stellt beim Entfernen den alten Zeitpunkt her.
   */
  function ohneBesitz(releaseId: number, vermerken: boolean) {
    return tue(async () => {
      const pfad = `/api/releases/${releaseId}/ohne-besitz`
      if (vermerken) {
        await anfrage(pfad, { methode: 'POST' })
        setOhneBesitzZurueck({ releaseId, vorher: null })
        setMeldung('Als gespielt ohne Besitz vermerkt.')
        return
      }
      const a = await anfrage<{ vermerktAm: string | null }>(pfad, { methode: 'DELETE' })
      setOhneBesitzZurueck({ releaseId, vorher: a.vermerktAm })
      setMeldung('Vermerk „gespielt ohne Besitz" entfernt.')
    })
  }

  /**
   * Vermerk „geschnitten" setzen oder zurücknehmen (Nachtrag f2f) – über
   * `PATCH /api/releases/:id`, das Ereignis schreibt der Worker. „Rückgängig"
   * schickt den Wert von vorher.
   */
  function geschnitten(releaseId: number, setzen: boolean) {
    return tue(async () => {
      await anfrage(`/api/releases/${releaseId}`, { methode: 'PATCH', koerper: { geschnitten: setzen } })
      setSchnittZurueck({ releaseId, vorher: !setzen })
      setMeldung(setzen ? 'Als geschnitten vermerkt.' : 'Vermerk „geschnitten" zurückgenommen.')
    })
  }

  function schnittRueckgaengig() {
    if (!schnittZurueck) return
    const z = schnittZurueck
    return tue(
      () => anfrage(`/api/releases/${z.releaseId}`, { methode: 'PATCH', koerper: { geschnitten: z.vorher } }),
      z.vorher ? 'Vermerk wiederhergestellt.' : 'Vermerk zurückgenommen.',
    )
  }

  /**
   * Das Gebrauchtangebot verwerfen (Nachtrag f2j) – dieselben Schritte wie in
   * den Listen (`preisliste.ts`). Antwortet eBay nicht, steht der Grund mit
   * in der Meldung; die Entscheidung gilt trotzdem.
   */
  function gebrauchtangebotVerwerfen(releaseId: number, itemId: string) {
    return angebotSchritt(angebotVerwerfen(releaseId, itemId), 'Angebot verworfen.', angebotZuruecknehmen(releaseId, itemId))
  }

  function angebotSchritt(s: Schritt, satz: string, rueckweg: Schritt | null) {
    return tue(async () => {
      const a = await anfrage<AngebotAntwort>(s.pfad, { methode: s.methode, koerper: s.koerper })
      setAngebotZurueck(rueckweg)
      setMeldung(mitMarktmeldung(satz, a))
    })
  }

  function ohneBesitzRueckgaengig() {
    if (!ohneBesitzZurueck) return
    const z = ohneBesitzZurueck
    const pfad = `/api/releases/${z.releaseId}/ohne-besitz`
    return tue(
      () => (z.vorher === null ? anfrage(pfad, { methode: 'DELETE' }) : anfrage(pfad, { methode: 'POST', koerper: { vermerktAm: z.vorher } })),
      z.vorher === null ? 'Vermerk zurückgenommen.' : 'Vermerk wiederhergestellt.',
    )
  }

  /**
   * Plattform umstellen per Umzug (Nachtrag f1z, 7.2): Die Bewertung zieht
   * samt Trophäenliste auf das Release der Zielplattform; das alte bleibt mit
   * Wunsch, Kauf, Preisen und Sonys Spielzeit stehen. Vorher die Frage, was
   * mitzieht und was bleibt; danach „Rückgängig" mit der Antwort des Worker.
   */
  function umstellen(r: Release, ziel: UmzugZiel) {
    if (!spiel || !confirm(umzugFrage(spiel.titel, r, ziel, spiel.plaene))) return
    return tue(async () => {
      const a = await anfrage<Umzug>(`/api/releases/${r.id}/plattform`, { methode: 'POST', koerper: { plattform: ziel.plattform } })
      setUmzugZurueck(a)
      setMeldung(`Auf ${plattformName(a.nach)} umgestellt – das ${plattformName(a.von)}-Release bleibt stehen.`)
    })
  }

  function umzugRueckgaengig() {
    if (!umzugZurueck) return
    const z = umzugZurueck
    return tue(
      () =>
        anfrage(`/api/releases/${z.altId}/plattform/rueckgaengig`, {
          methode: 'POST',
          koerper: { zielId: z.zielId, umgezogen: z.umgezogen },
        }),
      `Zurück auf ${plattformName(z.von)}.`,
    )
  }

  function umhaengenRueckgaengig() {
    if (!zurueck) return
    const z = zurueck
    return tue(
      () => anfrage(`/api/plans/${z.planId}`, { methode: 'PATCH', koerper: umhaengenZuruecknehmen(z.u) }),
      z.u.art === 'todo' ? 'Zurück auf To-Do.' : 'Zurück ins Backlog.',
    )
  }

  /** IGDB-Eintrag von Hand wählen – Quelle 'manuell', Metadaten kommen mit. */
  async function igdbWaehlen(k: IgdbKandidat) {
    if (!spiel) return
    setIgdbSuche(false)
    await tue(() => anfrage(`/api/unmatched/spiel/${spiel.id}/link`, { methode: 'POST', koerper: { igdbId: k.igdbId } }), `Mit „${k.name}" verknüpft.`)
  }

  async function igdbLoesen() {
    if (!spiel || !confirm('IGDB-Verknüpfung lösen? Cover, Wertung und Datum von IGDB werden entfernt.')) return
    await tue(() => anfrage(`/api/unmatched/spiel/${spiel.id}/link`, { methode: 'DELETE' }), 'Verknüpfung gelöst.')
  }

  async function igdbAblehnen() {
    if (!spiel) return
    await tue(() => anfrage(`/api/unmatched/spiel/${spiel.id}/ablehnen`, { methode: 'POST' }), 'Als „kein IGDB-Eintrag" gespeichert.')
  }

  async function igdbDochSuchen() {
    if (!spiel) return
    await tue(() => anfrage(`/api/unmatched/spiel/${spiel.id}/suchen`, { methode: 'POST' }))
    setIgdbSuche(true)
  }

  async function umbenennen(titel: string) {
    if (!spiel || titel === spiel.titel) return
    await tue(() => anfrage(`/api/games/${spiel.id}`, { methode: 'PATCH', koerper: { titel } }), `Umbenannt: ${titel}`)
  }

  async function spielLoeschen() {
    if (!spiel) return
    const listen = spiel.releases.filter((r) => r.trophaeen).length
    const exemplare = spiel.releases.reduce((n, r) => n + r.exemplare.length, 0)
    const was = [
      `${spiel.releases.length} Release(s)`,
      exemplare > 0 && `${exemplare} Exemplar(e)`,
      listen > 0 && `${listen} Trophäenliste(n) zurück in die Zuordnung`,
    ].filter(Boolean).join(', ')
    if (!confirm(`„${spiel.titel}" löschen? Das nimmt mit: ${was}.`)) return
    setLaeuft(true)
    try {
      await anfrage(`/api/games/${spiel.id}`, { methode: 'DELETE' })
      navigate('/sammlung')
    } catch (f) {
      setMeldung(f instanceof Error ? f.message : 'Löschen fehlgeschlagen.')
      setLaeuft(false)
    }
  }

  async function releaseLoeschen(r: Release) {
    if (!spiel) return
    const was = [
      r.exemplare.length > 0 && `${r.exemplare.length} Exemplar(e)`,
      r.digital.length > 0 && `${r.digital.length} digitale Berechtigung(en)`,
      r.trophaeen && 'die Trophäenliste geht zurück in die Zuordnung',
      spiel.releases.length === 1 && 'das Spiel selbst, weil kein Release bleibt',
    ].filter(Boolean)
    const text = was.length ? ` Das nimmt mit: ${was.join(', ')}.` : ''
    if (!confirm(`${r.plattform}-Release von „${spiel.titel}" löschen?${text}`)) return

    if (spiel.releases.length === 1) {
      setLaeuft(true)
      try {
        await anfrage(`/api/releases/${r.id}`, { methode: 'DELETE' })
        navigate('/sammlung')
      } catch (f) {
        setMeldung(f instanceof Error ? f.message : 'Löschen fehlgeschlagen.')
        setLaeuft(false)
      }
      return
    }
    await tue(() => anfrage(`/api/releases/${r.id}`, { methode: 'DELETE' }), `${r.plattform}-Release gelöscht.`)
  }

  if (fehler) {
    return (
      <>
        <p role="alert">{fehler}</p>
        <p><Link to="/sammlung">Zur Sammlung</Link></p>
      </>
    )
  }
  if (!spiel) return <p>wird geladen …</p>

  const freiePlattformen = PLATTFORMEN.filter((p) => !spiel.releases.some((r) => r.plattform === p))
  const jahr = spiel.erscheinungsdatum?.slice(0, 4) ?? null

  const bild = spiel.hintergrund?.bild ?? null
  const verlaufInhalt = (
    <>
      {verlauf.ereignisse.length === 0 ? <p className="still">Noch nichts protokolliert.</p> : <Verlauf ereignisse={verlauf.ereignisse} />}
      {verlauf.weiter && (
        <p>
          <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => void verlaufLaden(letztesEreignis(verlauf.ereignisse))}>
            ältere anzeigen
          </button>
        </p>
      )}
    </>
  )

  return (
    <>
      {bild !== null && <Hintergrundbild key={bild} bild={bild} />}

      <Kopfzeile
        titel={spiel.titel}
        zurueck
        stillerTitel
        zusatz={
          <span className="menueanker">
            <button
              type="button"
              className="ikone"
              aria-label="Mehr zum Spiel"
              aria-expanded={menue}
              onClick={() => setMenue(!menue)}
            >
              <Zeichen name="mehr" />
            </button>
          </span>
        }
      />

      {menue && (
        <SpielMenue
          spiel={spiel}
          laeuft={laeuft}
          freiePlattformen={freiePlattformen}
          schliessen={() => setMenue(false)}
          onRelease={(p) =>
            tue(() => anfrage('/api/releases', { methode: 'POST', koerper: { spielId: spiel.id, plattform: p } }), `${p}-Release angelegt.`)
          }
          onSuche={() => setIgdbSuche(!igdbSuche)}
          sucheOffen={igdbSuche}
          onBildAendern={() => setBildwahl(true)}
          onLoesen={igdbLoesen}
          onAblehnen={igdbAblehnen}
          onDochSuchen={igdbDochSuchen}
          onSpielLoeschen={spielLoeschen}
        />
      )}

      <div className="detail">
        <header className="held">
          <Cover bild={spiel.bild} cover={spiel.igdb.id !== null} titel={spiel.titel} />
          <div className="heldtext">
            <TitelFeld titel={spiel.titel} laeuft={laeuft} onSpeichern={umbenennen} />

            {/* Spieler vor Kritiker (Stufe 20k, Entscheidung des Nutzers vom
                22.10.2026); nebeneinander der Unterschied, darum hier beide Namen. */}
            <p className="herkunft wertungen">
              <span>
                Spieler{' '}
                {spiel.spieler ? (
                  <><b className="zahl">{spiel.spieler.wert}</b><span className="still">/100</span></>
                ) : (
                  <span className="still">unbekannt</span>
                )}
              </span>
              <span>
                Kritiker{' '}
                {spiel.kritik ? (
                  <><b className="zahl">{spiel.kritik.wert}</b><span className="still">/100</span></>
                ) : (
                  <span className="still">unbekannt</span>
                )}
              </span>
            </p>
            <p className="herkunft">
              {jahr && <><span className="zahl">{jahr}</span> · </>}
              {spiel.releaseStatus === 'angekuendigt' && <>angekündigt · </>}
              {igdbLink(spiel.igdb.slug) ? (
                <a href={igdbLink(spiel.igdb.slug)!} target="_blank" rel="noreferrer">IGDB</a>
              ) : (
                <span className="still">ohne IGDB-Eintrag</span>
              )}
            </p>

            <div className="pillen">
              {spiel.plaene.map((p) => (
                <span key={p.id} className={p.favorit ? 'pille gold' : 'pille'}>
                  {p.favorit && (
                    <span className="zeichen" style={{ color: 'var(--gold)' }}>
                      <Zeichen name="stern" groesse={12} gefuellt strich={1.5} />
                    </span>
                  )}
                  {PLAN_ARTTEXT[p.art]}
                  {p.plattform && <> · {p.plattform === 'PSVITA' ? 'Vita' : p.plattform}</>}
                  {/* Nur Wunsch und Kauf: Offene Einträge auf To-Do und Backlog
                      gehen über einen Status (Entscheidung vom 16.12.2026, wie in
                      den Listen) – ein × ließe den Status ohne seine Liste stehen. */}
                  {(p.art === 'wunsch' || p.art === 'kauf') && (
                    <button
                      type="button"
                      title="Von der Liste entfernen"
                      aria-label={`${PLAN_ARTTEXT[p.art]} entfernen`}
                      disabled={laeuft}
                      onClick={() => vonListeEntfernen(p.id)}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
              <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => setListen(!listen)}>
                + Auf eine Liste
              </button>
            </div>

            {listen && (
              <ListenTafel
                spiel={spiel}
                laeuft={laeuft}
                schliessen={() => setListen(false)}
                onSetzen={(art, releaseId) => void aufListeSetzen(art, releaseId)}
              />
            )}
          </div>
        </header>

        <div className="detailmitte">
        {meldung && (
          <p role="status" className="meldung">
            {meldung}
            {zurueck && (
              <>
                {' '}
                <button type="button" disabled={laeuft} onClick={() => void umhaengenRueckgaengig()}>Rückgängig</button>
              </>
            )}
            {vermerkZurueck && (
              <>
                {' '}
                <button type="button" disabled={laeuft} onClick={() => void vermerkRueckgaengig()}>Rückgängig</button>
              </>
            )}
            {umzugZurueck && (
              <>
                {' '}
                <button type="button" disabled={laeuft} onClick={() => void umzugRueckgaengig()}>Rückgängig</button>
              </>
            )}
            {ohneBesitzZurueck && (
              <>
                {' '}
                <button type="button" disabled={laeuft} onClick={() => void ohneBesitzRueckgaengig()}>Rückgängig</button>
              </>
            )}
            {schnittZurueck && (
              <>
                {' '}
                <button type="button" disabled={laeuft} onClick={() => void schnittRueckgaengig()}>Rückgängig</button>
              </>
            )}
            {angebotZurueck && (
              <>
                {' '}
                <button type="button" disabled={laeuft} onClick={() => void angebotSchritt(angebotZurueck, 'Angebot wieder aufgenommen.', null)}>Rückgängig</button>
              </>
            )}
            {bildZurueck && (
              <>
                {' '}
                <button type="button" disabled={laeuft} onClick={() => void bildRueckgaengig()}>Rückgängig</button>
              </>
            )}
          </p>
        )}

        {bildwahl && spiel.hintergrund && (
          <HintergrundTafel spielId={spiel.id} aktuell={spiel.hintergrund} schliessen={() => setBildwahl(false)} onWaehlen={bildWaehlen} />
        )}

        {igdbSuche && (
          <section className="karte">
            <h2>IGDB-Eintrag wählen</h2>
            <IgdbSuche fokus vorgabe={spiel.titel} plattformen={spiel.releases.map((r) => r.plattform)} onWahl={igdbWaehlen} laeuft={laeuft} />
          </section>
        )}

        {spiel.igdb.id === null && !igdbSuche && (
          <p className="hinweiszeile">
            {spiel.igdb.abgelehntAm ? (
              <>Als „gibt es bei IGDB nicht" gespeichert ({zeitpunkt(spiel.igdb.abgelehntAm)}).</>
            ) : spiel.igdb.gesuchtAm ? (
              <>Ohne eindeutigen IGDB-Treffer – Kandidaten stehen in der <Link to="/igdb">IGDB-Zuordnung</Link>.</>
            ) : (
              <>Noch nicht bei IGDB gesucht. Der Abgleich läuft in den <Link to={einstellungenZiel(ANKER.igdb)}>Einstellungen</Link>.</>
            )}
          </p>
        )}

        {releasesNachLage(spiel.releases, spiel.plaene).map(({ release: r, lage, zeile }) => {
          const auf = aufgeklappt.includes(r.id)
          if (zeile && !auf) return <ReleaseZeile key={r.id} release={r} onAufklappen={() => setAufgeklappt([...aufgeklappt, r.id])} />
          return (
            <ReleaseKarte
              key={r.id}
              release={r}
              lage={lage}
              onZuklappen={zeile ? () => setAufgeklappt(aufgeklappt.filter((x) => x !== r.id)) : undefined}
              spiel={spiel}
              laeuft={laeuft}
              tue={tue}
              erfassen={erfassen}
              onLoeschen={() => releaseLoeschen(r)}
              onGeaendert={() => void laden()}
              onAngebotVerwerfen={(itemId) => void gebrauchtangebotVerwerfen(r.id, itemId)}
              onVermerkAblehnen={(kauf) => void vermerkAblehnen(kauf)}
              onOhneBesitz={(vermerken) => void ohneBesitz(r.id, vermerken)}
              onUmstellen={(ziel) => void umstellen(r, ziel)}
              onGeschnitten={(setzen) => void geschnitten(r.id, setzen)}
            />
          )
        })}
        </div>

        {/* Am Desktop steht der Verlauf offen in seiner eigenen Spalte, auf
            dem Handy zugeklappt unter den Releases. */}
        <section className="karte detailverlauf">
          {desktop ? (
            <>
              <h2>Verlauf</h2>
              {verlaufInhalt}
            </>
          ) : (
            <details className="block">
              <summary>
                Verlauf{' '}
                <span className="wert">
                  {verlauf.ereignisse.length === 0
                    ? 'nichts'
                    : verlauf.ereignisse.length === 1
                      ? '1 Ereignis'
                      : `${verlauf.ereignisse.length} Ereignisse${verlauf.weiter ? '+' : ''}`}
                </span>
              </summary>
              <div>{verlaufInhalt}</div>
            </details>
          )}
        </section>
      </div>
    </>
  )
}

/** Die Antwort von `POST /api/releases/:id/plattform` (f1z) – unverändert zurück an das Rückgängig. */
type Umzug = {
  altId: number
  zielId: number
  zielAngelegt: boolean
  von: string
  nach: string
  umgezogen: unknown
}

const letztesEreignis = (liste: Ereignis[]): number | null => liste[liste.length - 1]?.id ?? null
