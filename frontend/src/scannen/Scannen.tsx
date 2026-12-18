import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiFehler, anfrage, type Plattform } from '../api'
import { Kopfzeile } from '../Kopfzeile'
import { useKamera } from '../kamera'
import {
  erfassungAus,
  rahmenFuer,
  scanZurueck,
  zugErgebnis,
  signalFuer,
  type Ergebnis,
  type Schritt,
  type Signal,
  type Ziel,
} from '../scanner'
import { listeOffen, neueId, stateZurListe, vorne, zuruecknehmen } from '../scanverlauf'
import { signalGeben, tonBereit } from '../ton'
import { CodeKarte } from './CodeKarte'
import { ErfasstBlock } from './ErfasstBlock'
import { KartenRahmen } from './Kartenteile'
import { LetzteScans, ScanListe } from './LetzteScans'
import { kartenLage, discsAus, titelDerHuelle, meldungAus, wiederholbar } from './lage'
import type {
  HuellenSpiel,
  Treffer,
  Zuordnung,
  Online,
  OnlineStand,
  Zusammenhang,
  Wiederholung,
  ErfasstKarte,
  Karte,
} from './typen'
import { useScanVerlauf } from './useScanVerlauf'

/**
 * Scannen (Abschnitt 9, Stufe 17, überarbeitet in Nachtrag f1g):
 * Serienerfassung des Regals, gebaut für das Handy.
 *
 * Drei feste Zonen übereinander: das Kamerabild mit Zielrahmen und **einer**
 * Statuszeile, darunter **eine Karte je Fall** und darunter „Letzte Scans".
 * Jede Entscheidungskarte hat dieselbe Höhe und **einen** Hauptknopf, immer
 * an derselben Stelle unten; das Kreuz oben rechts bricht ab, ohne etwas zu
 * speichern (Entscheidungen des Nutzers vom 28.11.2026, am Prototyp):
 *
 * 1. **Code bekannt** (Mapping, Stufe 1 der Kette 9.2): „Steht schon im
 *    Regal" – Weiter. Je Release genau eine Disc (Entscheidung vom
 *    27.09.2026); die zweimal gezogene Hülle ist beim Scannen das häufigste
 *    Versehen.
 * 2. **Code unbekannt, Spiel in der Sammlung** (eBay-Vorschlag, 17c):
 *    „Disc erfassen · PS4".
 * 3. **Spiel nicht in der Sammlung**: IGDB-Suche mit dem eBay-Titel und
 *    „Anlegen + Disc erfassen" in einem Zug. Rückgängig nimmt dann auch das
 *    neue Spiel wieder weg (`scanZurueck`).
 * 4. **Erfasst**: ein knapper Block mit Rückgängig; die Kamera läuft sofort
 *    weiter, der Block bleibt bis zum nächsten Code.
 * 5. **Fehler**: Meldung und „Nochmal versuchen".
 *
 * **Eine Hülle, mehrere Spiele** (Nachtrag f1h): Eine Collection-Disc trägt
 * an jedem ihrer Spiele eine eigene Disc mit demselben Code. In Fall 2 und in
 * der Suche lassen sich deshalb mehrere Spiele wählen („Disc für n Spiele
 * erfassen"), Fall 1 zeigt alle Spiele der Hülle, und „+ weiteres Spiel
 * dieser Hülle" hängt eines an einen schon erfassten Code an. Rückgängig
 * nimmt den ganzen Zug zurück.
 *
 * **Collection aus IGDB** (Nachtrag f1i): Ist der gewählte IGDB-Treffer in
 * Fall 3 ein Bundle, heißt der Hauptknopf „Spiele der Hülle wählen" und führt
 * zu den Spielen der Sammlung, die darin stecken (`GET /api/igdb/bundle/:id/
 * inhalt`) – vorab gewählt auf der Plattform des Treffers. Trifft nichts oder
 * scheitert die Route, steht die Suche mit dem Reihennamen da (`reihenName`).
 * „Als eigenes Spiel anlegen" behält den Weg davor.
 *
 * **Collections vollständig** (Nachtrag f1j): Unter den Spielen der Sammlung
 * stehen die Spiele des Bundles, die sie noch nicht hat – ankreuzbar, nie
 * vorgewählt; angekreuzt entstehen sie beim Erfassen aus IGDB, in demselben
 * Zug. Und auch ein schon erfasster Code (Fall 1) bekommt „+ weiteres Spiel
 * dieser Hülle": Weitere Spiele hängen sich an, das Mapping bleibt, wo es
 * war (`anhaengen`); von dort führt „Bei IGDB suchen" auch zur Collection.
 *
 * **Plattform der Hülle** (Nachtrag f1x): Ein IGDB-Treffer wird auf der
 * Plattform der Hülle angelegt, nicht auf der neuesten, die IGDB nennt –
 * zuerst die des Release, an dem der Code hängt, dann die des
 * Händlerangebots (`huellenPlattform`). Das Auswahlfeld bleibt änderbar.
 *
 * Jeder Fall gibt ein Signal – Rahmenfarbe, Ton und Vibration (`scanner.ts`,
 * `ton.ts`) –, damit man beim Abscannen nicht auf den Bildschirm sehen muss.
 * Das Textfeld für die EAN bleibt als Notnagel hinter „Code eintippen".
 * Ein Code, der nicht zugeordnet wird, hinterlässt in der Datenbank keine
 * Spur (9.3); „Letzte Scans" ist nur ein Gedächtnis des Geräts.
 */

export function Scannen() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [karte, setKarte] = useState<Karte>({ art: 'leer', hinweis: null })
  const [eingabe, setEingabe] = useState('')
  const [eintippen, setEintippen] = useState(false)
  const [online, setOnline] = useState<OnlineStand | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  /** Discs dieser Sitzung – der Zähler in der Kopfzeile. */
  const [sitzung, setSitzung] = useState(0)
  const verlauf = useScanVerlauf()
  const listeAuf = listeOffen(location.state)

  // --- Signal: Rahmen, Zeichen, Ton, Vibration ---------------------------------------
  const [blitz, setBlitz] = useState<Signal | null>(null)
  const blitzZeit = useRef<ReturnType<typeof setTimeout> | null>(null)
  const signal = useCallback((e: Ergebnis) => {
    const s = signalFuer(e)
    signalGeben(s)
    setBlitz(s)
    if (blitzZeit.current) clearTimeout(blitzZeit.current)
    blitzZeit.current = setTimeout(() => setBlitz(null), 900)
  }, [])
  useEffect(() => () => { if (blitzZeit.current) clearTimeout(blitzZeit.current) }, [])

  // Android lässt Ton erst nach einer Berührung zu; die Kamera startet ohne.
  useEffect(() => {
    const wecken = () => tonBereit()
    document.addEventListener('pointerdown', wecken, { once: true })
    return () => document.removeEventListener('pointerdown', wecken)
  }, [])

  // --- Letzte Scans: der offene Code -----------------------------------------------------
  /**
   * Der Code, dessen Karte noch auf eine Entscheidung wartet. Kommt ein neuer
   * Code, schließt das Kreuz die Karte oder verlässt man die Ansicht, wird
   * er als „abgebrochen" notiert – nur auf dem Gerät.
   */
  const offen = useRef<{ id: string; ean: string } | null>(null)
  const abbrechenNotieren = useCallback(() => {
    const o = offen.current
    if (!o) return
    offen.current = null
    verlauf.aendern((l) =>
      vorne(l, { id: o.id, ean: o.ean, zeit: new Date().toISOString(), ergebnis: 'abgebrochen', spielId: null, titel: null, plattform: null, bild: null }),
    )
  }, [verlauf])
  const abbrechenRef = useRef(abbrechenNotieren)
  abbrechenRef.current = abbrechenNotieren
  useEffect(() => () => abbrechenRef.current(), [])

  const aktuellerCode = useRef<string | null>(null)
  /**
   * Die Erkennung pausiert, solange eine Karte auf eine Entscheidung wartet –
   * auch bei einem eingetippten Code. `useKamera` kommt erst nach `aufloesen`,
   * deshalb über einen Ref.
   */
  const pausieren = useRef<(wert: boolean) => void>(() => {})

  /** Titelvorschlag von eBay nachladen – nur für den Code, der gerade auf der Karte steht. */
  const onlineHolen = useCallback(async (ean: string) => {
    setOnline({ ean, art: 'laeuft' })
    try {
      const o = await anfrage<Online>(`/api/scan/${ean}/online`)
      if (aktuellerCode.current === ean) setOnline({ ean, art: 'da', o })
    } catch (f) {
      if (aktuellerCode.current === ean) setOnline({ ean, art: 'aus', grund: meldungAus(f, 'Die Abfrage ist fehlgeschlagen.') })
    }
  }, [])

  /** `zaehlen: false` beim Öffnen über `?ean=` – kein neuer Scan. */
  const aufloesen = useCallback(
    async (roh: string, zaehlen = true) => {
      setLaeuft(true)
      try {
        const t = await anfrage<Treffer>('/api/scan', { methode: 'POST', koerper: { ean: roh, zaehlen } })
        abbrechenNotieren()
        aktuellerCode.current = t.ean
        setEingabe('')
        const exemplare = t.release?.exemplare ?? null
        signal({ art: 'aufgeloest', treffer: t.treffer, exemplare })
        const id = neueId(t.ean, Date.now(), Math.random())
        if (t.treffer === 'mapping' && t.release && t.release.exemplare > 0) {
          // Fall 1 ist schon das Ergebnis: Die Disc steht im Regal.
          const r = t.release
          verlauf.aendern((l) =>
            vorne(l, { id, ean: t.ean, zeit: new Date().toISOString(), ergebnis: 'regal', spielId: r.spielId, titel: r.titel, plattform: r.plattform, bild: r.bild }),
          )
          offen.current = null
        } else {
          offen.current = { id, ean: t.ean }
        }
        setKarte({ art: 'code', t, modus: t.treffer === 'angebot' ? 'suche' : 'vorschlag' })
        pausieren.current(true)
        // Lokal nichts gefunden: jetzt erst eBay fragen (Kette 9.2). Bewusst
        // nach dem Anzeigen der Karte – ein langsames eBay darf das Scannen
        // nicht aufhalten, und ohne Zugangsdaten läuft alles wie bisher weiter.
        setOnline(null)
        if (t.treffer === 'keiner') void onlineHolen(t.ean)
        return true
      } catch (f) {
        signal({ art: 'fehler' })
        setKarte({ art: 'fehler', ean: null, meldung: meldungAus(f, 'Auflösen fehlgeschlagen.'), nochmal: wiederholbar(f) ? { art: 'aufloesen', roh, zaehlen } : null })
        return false
      } finally {
        setLaeuft(false)
      }
    },
    [abbrechenNotieren, onlineHolen, signal, verlauf],
  )

  // Der zuletzt angenommene Code löst erst wieder aus, wenn er zwischendurch
  // aus dem Bild war (`wiederholsperre.ts`, Nachtrag f1h).
  const { videoRef, status: kameraStatus, fehler: kameraFehler, nativ, geraete, starten, stoppen, wechseln, pausiert, setPausiert, kandidat, gespiegelt } =
    useKamera(aufloesen)
  pausieren.current = setPausiert

  // ?ean= (alte Links aus den Einstellungen): sofort auflösen, Kamera bleibt aus, bis sie gestartet wird.
  const eanAusUrl = params.get('ean')
  const gestartet = useRef(false)
  useEffect(() => {
    if (gestartet.current) return
    gestartet.current = true
    if (eanAusUrl) {
      void aufloesen(eanAusUrl, false)
      setParams({}, { replace: true })
    } else {
      void starten()
    }
  }, [eanAusUrl, aufloesen, setParams, starten])

  // Die volle Liste steht über dem Scanner: solange sie offen ist, ruht die Erkennung.
  const pausiertVorListe = useRef(false)
  const listeGesehen = useRef(false)
  useEffect(() => {
    if (!listeGesehen.current) {
      listeGesehen.current = true
      if (!listeAuf) return
    }
    if (listeAuf) {
      pausiertVorListe.current = pausiert
      setPausiert(true)
    } else {
      setPausiert(pausiertVorListe.current)
    }
    // Nur beim Öffnen und Schließen der Liste.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listeAuf])

  /** Karte schließen und weiterscannen. */
  function weiter(neu: Karte = { art: 'leer', hinweis: null }) {
    setKarte(neu)
    setPausiert(false)
  }

  /** Das Kreuz: nichts speichern, als „abgebrochen" notieren, weiter. */
  function abbrechen() {
    abbrechenNotieren()
    weiter()
  }

  async function zuordnen(ean: string, ziele: Ziel[], z: Zusammenhang) {
    setLaeuft(true)
    const eintragId = offen.current?.ean === ean ? offen.current.id : neueId(ean, Date.now(), Math.random())
    try {
      const antwort = await anfrage<Zuordnung>(`/api/scan/${ean}/assign`, { methode: 'POST', koerper: z.anhaengen ? { ziele, anhaengen: true } : { ziele } })
      const discs = discsAus(antwort)
      const e = erfassungAus(ean, discs, z.angelegt, z.vorherMapping, z.anhaengen)
      offen.current = null
      const erste = discs[0]?.spiel ?? null
      verlauf.aendern((l) =>
        vorne(l, {
          id: eintragId,
          ean,
          zeit: new Date().toISOString(),
          ergebnis: zugErgebnis(discs),
          spielId: erste?.spielId ?? null,
          titel: erste ? titelDerHuelle(discs) : null,
          plattform: erste?.plattform ?? null,
          bild: z.bild,
        }),
      )
      setSitzung((n) => n + 1)
      signal({ art: 'erfasst' })
      weiter({ art: 'erfasst', e, z: { ...antwort, ean }, discs, bild: z.bild, eintragId })
    } catch (f) {
      if (f instanceof ApiFehler && f.status === 409 && typeof f.antwort.releaseId === 'number' && ziele.length === 1 && !z.anhaengen) {
        // Je Release genau eine Disc: Das Mapping hat der Worker trotzdem
        // gesetzt (9.2) – die Karte sagt jetzt, was beim nächsten Scan kommt.
        const a = f.antwort as { releaseId: number; game_id?: number; title?: string; platform?: Plattform }
        const r: HuellenSpiel = { releaseId: a.releaseId, spielId: a.game_id ?? 0, titel: a.title ?? '', plattform: a.platform ?? 'PS4', bild: z.bild, exemplare: 1 }
        const t: Treffer = { ean, treffer: 'mapping', scans: 0, release: r, huelle: [r] }
        offen.current = null
        verlauf.aendern((l) =>
          vorne(l, { id: eintragId, ean, zeit: new Date().toISOString(), ergebnis: 'regal', spielId: a.game_id ?? null, titel: a.title ?? null, plattform: a.platform ?? null, bild: z.bild }),
        )
        signal({ art: 'schon_da' })
        setKarte({ art: 'code', t, modus: 'vorschlag' })
      } else {
        // Bei mehreren Zielen schreibt ein 409 nichts (Nachtrag f1h); die
        // Meldung des Workers nennt das Spiel, dessen Disc schon steht.
        signal({ art: 'fehler' })
        setKarte({ art: 'fehler', ean, meldung: meldungAus(f, 'Zuordnen fehlgeschlagen.'), nochmal: wiederholbar(f) ? { art: 'zuordnen', ean, ziele, z } : null })
      }
    } finally {
      setLaeuft(false)
    }
  }

  /**
   * Rückgängig: Schritt für Schritt aus `scanZurueck` – für alle Discs des
   * Zugs. Scheitert einer, steht die Fehlerkarte da, und „Nochmal versuchen"
   * setzt beim gescheiterten an – die erledigten Schritte noch einmal zu
   * schicken, liefe auf 404.
   */
  async function zurueck(erfasst: ErfasstKarte, schritte: Schritt[] = scanZurueck(erfasst.e)) {
    setLaeuft(true)
    let i = 0
    try {
      for (; i < schritte.length; i++) {
        const s = schritte[i]
        try {
          await anfrage(s.pfad, { methode: s.methode, koerper: s.koerper })
        } catch (f) {
          if (!(s.erwartet !== undefined && f instanceof ApiFehler && f.status === s.erwartet)) throw f
        }
      }
      verlauf.aendern((l) => zuruecknehmen(l, erfasst.eintragId, erfasst.e.discs[0]?.spielNeu === true))
      setSitzung((n) => Math.max(0, n - 1))
      setKarte({ art: 'leer', hinweis: 'Zurückgenommen.' })
    } catch (f) {
      signal({ art: 'fehler' })
      setKarte({ art: 'fehler', ean: erfasst.e.ean, meldung: meldungAus(f, 'Rückgängig fehlgeschlagen.'), nochmal: { art: 'zurueck', rest: schritte.slice(i), erfasst } })
    } finally {
      setLaeuft(false)
    }
  }

  /** „ins Backlog übernehmen": jedes Release des Zugs, dessen Kauf oder Wunsch erledigt wurde und das auf keiner Liste steht. */
  async function insBacklog(k: ErfasstKarte) {
    setLaeuft(true)
    try {
      for (const d of k.discs.filter((x) => x.absichtenErledigt.length > 0 && !x.aufListe)) {
        await anfrage('/api/plans', { methode: 'POST', koerper: { art: 'backlog', releaseId: d.releaseId } })
      }
      setKarte({ ...k, z: { ...k.z, aufListe: true }, discs: k.discs.map((d) => ({ ...d, aufListe: true })) })
    } catch (f) {
      setKarte({ art: 'fehler', ean: k.e.ean, meldung: meldungAus(f, 'Anlegen fehlgeschlagen.'), nochmal: null })
    } finally {
      setLaeuft(false)
    }
  }

  /**
   * „+ weiteres Spiel dieser Hülle" am Erfasst-Block (Nachtrag f1h): Der
   * Code ist jetzt bekannt; die Suche hängt ein weiteres Spiel an ihn an –
   * seit f1j, ohne das Mapping zu verschieben (`anhaengen`). Das Rückgängig
   * des ersten Zugs ist damit vorbei – wie bei jedem neuen Code.
   */
  async function weiteresSpiel(k: ErfasstKarte) {
    setLaeuft(true)
    try {
      const t = await anfrage<Treffer>('/api/scan', { methode: 'POST', koerper: { ean: k.e.ean, zaehlen: false } })
      offen.current = { id: neueId(t.ean, Date.now(), Math.random()), ean: t.ean }
      aktuellerCode.current = t.ean
      setKarte({ art: 'code', t, modus: 'weitere', anhaengen: true })
      setPausiert(true)
    } catch (f) {
      setKarte({ art: 'fehler', ean: k.e.ean, meldung: meldungAus(f, 'Der Code ließ sich nicht laden.'), nochmal: null })
    } finally {
      setLaeuft(false)
    }
  }

  function nochmal(w: Wiederholung) {
    if (w.art === 'aufloesen') void aufloesen(w.roh, w.zaehlen)
    else if (w.art === 'zuordnen') void zuordnen(w.ean, w.ziele, w.z)
    else void zurueck(w.erfasst, w.rest)
  }

  function listeOeffnen() {
    navigate({ pathname: location.pathname, search: location.search }, { state: stateZurListe(location.state) })
  }

  function listeSchliessen() {
    if (listeOffen(location.state)) navigate(-1)
  }

  /**
   * Braucht die Karte Platz für eine Liste (Suche, Anlegen), wird die Kamera
   * flacher und die Karte um genau so viel höher – sie ist dann ohnehin
   * pausiert, und der Hauptknopf bleibt, wo er ist.
   */
  const eng =
    karte.art === 'code' &&
    (karte.modus !== 'vorschlag' ||
      (karte.t.treffer !== 'mapping' &&
        online?.ean === karte.t.ean &&
        online.art !== 'laeuft' &&
        !(online.art === 'da' && online.o.kandidaten.length > 0)) ||
      (karte.t.treffer === 'angebot'))

  /** Solange eine Karte wartet, steht die Farbe ihres Falls; sonst nur das kurze Aufleuchten nach „erfasst". */
  const rahmen = rahmenFuer(kartenLage(karte), blitz)

  const zustandText =
    kameraStatus === 'startet'
      ? 'Kamera startet …'
      : pausiert
        ? 'pausiert'
        : kandidat
          ? `liest ${kandidat} …`
          : 'Barcode in den Rahmen halten'

  return (
    <>
      <Kopfzeile
        titel={listeAuf ? 'Letzte Scans' : 'Scannen'}
        zurueck
        zusatz={
          !listeAuf && (
            <span className="scan-zaehler" aria-label={`${sitzung} Discs in dieser Sitzung erfasst`}>
              <b>{sitzung}</b> erfasst
            </span>
          )
        }
      />

      {listeAuf && <ScanListe liste={verlauf.liste} onSchliessen={listeSchliessen} />}

      <div className={eng ? 'scanner eng' : 'scanner'} hidden={listeAuf}>
        <div className={`scan-kamera${rahmen ? ` signal-${rahmen}` : ''}`}>
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            aria-label="Kamerabild"
            className={gespiegelt ? 'gespiegelt' : undefined}
            hidden={kameraStatus !== 'laeuft' && kameraStatus !== 'startet'}
          />
          {kameraStatus === 'laeuft' && (
            <div className="scan-ziel" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </div>
          )}
          {(kameraStatus === 'aus' || kameraStatus === 'fehler') && (
            <div className="scan-kamera-mitte">
              {kameraFehler && <p role="alert">{kameraFehler}</p>}
              <button type="button" className="knopf" onClick={() => { tonBereit(); void starten() }}>
                Kamera starten
              </button>
            </div>
          )}
          {(blitz === 'erfasst' || blitz === 'fehler') && (
            <span className="scan-gross" aria-hidden="true">{blitz === 'erfasst' ? '✓' : '!'}</span>
          )}
          {nativ === false && (
            <span className="pille scan-fallback" title="Kein nativer BarcodeDetector – ZXing im Browser">Fallback</span>
          )}
          {(kameraStatus === 'laeuft' || kameraStatus === 'startet') && (
            <span className="scan-zustand" role="status">{zustandText}</span>
          )}
          <button
            type="button"
            className="scan-eintippen"
            aria-expanded={eintippen}
            onClick={() => setEintippen((x) => !x)}
          >
            Code eintippen
          </button>
        </div>

        {eintippen && (
          <form
            className="scan-eintipp"
            onSubmit={(e) => {
              e.preventDefault()
              if (eingabe.trim()) void aufloesen(eingabe)
            }}
          >
            <input
              type="text"
              inputMode="numeric"
              value={eingabe}
              onChange={(e) => setEingabe(e.target.value)}
              placeholder="EAN"
              aria-label="EAN eintippen"
              autoFocus
            />
            <button type="submit" className="knopf" disabled={laeuft || eingabe.trim() === ''}>Auflösen</button>
            {kameraStatus === 'laeuft' && geraete.length > 1 && (
              <button type="button" className="knopf leiser" onClick={wechseln}>Kamera wechseln</button>
            )}
            {kameraStatus === 'laeuft' && (
              <button type="button" className="knopf leiser" onClick={stoppen}>Kamera aus</button>
            )}
          </form>
        )}

        <div aria-live="polite">
          {karte.art === 'leer' && karte.hinweis && <p className="scan-hinweis" role="status">{karte.hinweis}</p>}

          {karte.art === 'code' && (
            <CodeKarte
              key={`${karte.t.ean}-${karte.modus}`}
              t={karte.t}
              modus={karte.modus}
              vorwahl={karte.vorwahl ?? []}
              huelle={karte.huelle ?? null}
              anhaengen={karte.anhaengen === true}
              online={online?.ean === karte.t.ean ? online : null}
              laeuft={laeuft}
              onModus={(modus, vorwahl, huelle) =>
                // Angehängt wird ab „+ weiteres Spiel" bis zum Erfassen – auch über
                // „Bei IGDB suchen" und die Collection; „Zurück" und „Ist ein
                // anderes Spiel" führen in die Zuordnung zurück, die umhängt.
                setKarte({ ...karte, modus, vorwahl, huelle, anhaengen: modus === 'weitere' ? true : modus === 'vorschlag' || modus === 'suche' ? false : karte.anhaengen })
              }
              onAbbrechen={abbrechen}
              onWeiter={() => weiter()}
              onZuordnen={(ziele, z) => zuordnen(karte.t.ean, ziele, z)}
            />
          )}

          {karte.art === 'erfasst' && (
            <ErfasstBlock
              k={karte}
              laeuft={laeuft}
              onZurueck={() => zurueck(karte)}
              onBacklog={() => insBacklog(karte)}
              onWeitere={() => weiteresSpiel(karte)}
            />
          )}

          {karte.art === 'fehler' && (
            <KartenRahmen
              kennung="Fehler"
              ean={karte.ean}
              onAbbrechen={abbrechen}
              haupt={
                karte.nochmal ? (
                  <button type="button" className="scan-haupt" disabled={laeuft} onClick={() => nochmal(karte.nochmal!)}>
                    Nochmal versuchen
                  </button>
                ) : (
                  <button type="button" className="scan-haupt" onClick={abbrechen}>Weiter</button>
                )
              }
            >
              <p className="scan-aussage fehler" role="alert">{karte.meldung}</p>
            </KartenRahmen>
          )}
        </div>

        <LetzteScans liste={verlauf.liste} zeilen={karte.art === 'code' || karte.art === 'fehler' ? 2 : 3} onAlle={listeOeffnen} />
      </div>
    </>
  )
}
