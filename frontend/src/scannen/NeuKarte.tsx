import { useEffect, useRef, useState } from 'react'
import { PLATTFORMEN, anfrage, type IgdbKandidat, type Plattform } from '../api'
import { Dubletten, useAnlegen, type Angelegt } from '../SpielAnlegen'
import { PlattformChip } from '../SpielTeile'
import { Zeichen } from '../Symbole'
import { bundleHinweis, bundlesZuerst, bundleVorwahl, huellenPlattform, istBundle, reihenName } from '../scanner'
import { KartenRahmen, Cover, Leise, PlattformAuswahl } from './Kartenteile'
import { meldungAus } from './lage'
import type { Treffer, OnlineStand, BundleInhalt, OnModus } from './typen'

/** Fall 3: Spiel nicht in der Sammlung – IGDB-Treffer wählen, anlegen und die Disc erfassen in einem Zug. */
export function NeuKarte({
  t,
  online,
  vorgabe,
  kennung,
  laeuft,
  onModus,
  onAbbrechen,
  onAngelegt,
}: {
  t: Treffer
  online: OnlineStand | null
  /** Ein Suchbegriff ohne eBay-Titel – von „+ weiteres Spiel" aus (Nachtrag f1j). */
  vorgabe: string | null
  kennung: string
  laeuft: boolean
  onModus: OnModus
  onAbbrechen: () => void
  /** `bild`: das Cover des gewählten Treffers – für den Erfasst-Block und „Letzte Scans". */
  onAngelegt: (a: Angelegt, bild: string | null) => void
}) {
  const titel = online?.art === 'da' ? online.o.titel : (t.angebot?.titel ?? vorgabe)
  const [begriff, setBegriff] = useState(titel ?? '')
  const [treffer, setTreffer] = useState<IgdbKandidat[] | null>(null)
  const [sucht, setSucht] = useState(false)
  const [suchfehler, setSuchfehler] = useState<string | null>(null)
  const [gewaehlt, setGewaehlt] = useState<number | null>(null)
  const [plattformWahl, setPlattformWahl] = useState<Record<number, Plattform>>({})

  /** Die Wahl von Hand vor der Plattform der Hülle (`huellenPlattform`, Nachtrag f1x). */
  const plattformVon = (k: IgdbKandidat): Plattform => plattformWahl[k.igdbId] ?? huellenPlattform(t.release, t.angebot, k.plattformen)
  const wahl = treffer?.find((k) => k.igdbId === gewaehlt) ?? null
  const a = useAnlegen((x) => onAngelegt(x, x.spielNeu && wahl ? wahl.cover : null), wahl ? plattformVon(wahl) : 'PS4')

  async function suchen(text: string) {
    if (text.trim() === '') return
    setSucht(true)
    setSuchfehler(null)
    try {
      const roh = await anfrage<{ treffer: IgdbKandidat[] }>(`/api/igdb/search?q=${encodeURIComponent(text.trim())}&plattformen=`)
      const liste = vorgabe ? bundlesZuerst(roh.treffer) : roh.treffer
      setTreffer(liste)
      setGewaehlt(liste[0]?.igdbId ?? null)
    } catch (f) {
      setSuchfehler(meldungAus(f, 'Suche fehlgeschlagen.'))
      setTreffer([])
    } finally {
      setSucht(false)
    }
  }

  // Mit einem Titel von eBay sucht die Karte sofort – das ist der Sinn der Live-Auflösung.
  const erstesMal = useRef(false)
  useEffect(() => {
    if (erstesMal.current) return
    erstesMal.current = true
    if (titel) void suchen(titel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * „Spiele der Hülle wählen" (Nachtrag f1i): den Inhalt der Collection holen
   * und zur Mehrfachwahl wechseln – vorab gewählt auf der Plattform des
   * Treffers. Trifft nichts oder scheitert die Route, steht die Suche mit dem
   * Reihennamen da, mit einem Satz, warum.
   */
  const [laedtHuelle, setLaedtHuelle] = useState(false)
  async function huelleWaehlen(k: IgdbKandidat) {
    const plattform = plattformVon(k)
    setLaedtHuelle(true)
    try {
      const b = await anfrage<BundleInhalt>(`/api/igdb/bundle/${k.igdbId}/inhalt`)
      const spiele = b.spiele.map((x) => ({ spielId: x.spielId, titel: x.titel, bild: x.bild, releases: x.releases }))
      const fehlend = b.fehlend ?? []
      // Vorgewählt nur die Spiele der Sammlung – die fehlenden nie (`fehlendWahl`).
      const vorwahl = bundleVorwahl(spiele, plattform)
      onModus('huelle', vorwahl, {
        fehlend,
        plattform,
        bild: k.cover,
        spiele: b.spiele.map((x) => ({
          id: x.spielId,
          titel: x.titel,
          bild: x.bild,
          releases: x.releases.map((r) => ({ id: r.releaseId, plattform: r.plattform, exemplare: r.exemplare, ohneCode: r.ohneCode, digital: [] })),
        })),
        hinweis: bundleHinweis({ art: 'inhalt', imBundle: b.imBundle, spiele: spiele.length, gewaehlt: vorwahl.length, plattform, fehlend: fehlend.length }),
        vorgabe: spiele.length > 0 ? '' : reihenName(k.name),
      })
    } catch {
      onModus('huelle', [], { bild: k.cover, spiele: [], fehlend: [], plattform, hinweis: bundleHinweis({ art: 'fehler' }), vorgabe: reihenName(k.name) })
    } finally {
      setLaedtHuelle(false)
    }
  }

  const beschaeftigt = laeuft || a.laeuft || sucht || laedtHuelle
  const bundle = wahl !== null && istBundle(wahl.typ)

  return (
    <KartenRahmen
      kennung={kennung}
      ean={t.ean}
      onAbbrechen={onAbbrechen}
      haupt={
        bundle ? (
          <button type="button" className="scan-haupt" disabled={beschaeftigt} onClick={() => void huelleWaehlen(wahl)}>
            {laedtHuelle ? 'Inhalt wird geladen …' : 'Spiele der Hülle wählen'}
          </button>
        ) : (
          <button
            type="button"
            className="scan-haupt"
            disabled={beschaeftigt || !wahl}
            onClick={() => wahl && a.anlegen({ igdbId: wahl.igdbId }, false, plattformVon(wahl))}
          >
            Anlegen + Disc erfassen
          </button>
        )
      }
      leise={
        <>
          <PlattformAuswahl
            text="Ohne IGDB"
            disabled={beschaeftigt || treffer === null || begriff.trim() === ''}
            optionen={PLATTFORMEN.map((p) => ({ wert: p, text: `„${begriff.trim()}" als ${p} anlegen` }))}
            onWahl={(p) => a.anlegen({ titel: begriff.trim() }, false, p)}
          />
          {/* Beim Anhängen zurück in die Mehrfachwahl, sonst in die Suche, die umhängt (Nachtrag f1j). */}
          <Leise onClick={() => onModus(vorgabe ? 'weitere' : 'suche')}>In Sammlung suchen</Leise>
        </>
      }
    >
      <p className="scan-zeile">
        {online?.art === 'laeuft'
          ? 'Frage eBay nach dem Titel …'
          : online?.art === 'aus'
            ? `Kein Titel von eBay: ${online.grund}`
            : online?.art === 'da' && online.o.titel === null
              ? 'eBay kennt diesen Code nicht.'
              : online === null && !t.angebot && vorgabe
                ? 'Weiteres Spiel oder die Collection bei IGDB suchen.'
                : titel
                  ? <>{t.angebot && online === null ? 'Händler' : 'eBay'}: <b>„{titel}"</b> – nicht in deiner Sammlung.</>
                  : 'Titel bei IGDB suchen.'}
      </p>
      <form
        className="scan-suchzeile"
        onSubmit={(e) => {
          e.preventDefault()
          void suchen(begriff)
        }}
      >
        <input type="search" value={begriff} onChange={(e) => setBegriff(e.target.value)} placeholder="Titel bei IGDB suchen" aria-label="Suchbegriff für IGDB" />
        <button type="submit" className="knopf" disabled={sucht || begriff.trim() === ''}>{sucht ? 'sucht …' : 'Suchen'}</button>
      </form>
      {suchfehler && <p className="scan-aussage fehler" role="alert">{suchfehler}</p>}
      {treffer && treffer.length === 0 && !suchfehler && <p className="scan-still">Nichts gefunden – anderen Begriff versuchen.</p>}
      {treffer && treffer.length > 0 && (
        <ul className="scan-wahlliste">
          {treffer.map((k) => {
            const an = k.igdbId === gewaehlt
            return (
              <li key={k.igdbId} className={an ? 'scan-wahlzeile gewaehlt' : 'scan-wahlzeile'}>
                <button type="button" className="scan-wahl" aria-pressed={an} onClick={() => setGewaehlt(k.igdbId)}>
                  <Cover bild={k.cover} klein />
                  <span className="scan-wahl-titel">
                    {k.name}
                    <span className="scan-still">
                      {' '}
                      {k.erscheinungsdatum ? k.erscheinungsdatum.slice(0, 4) : 'Datum unbekannt'}
                      {k.typ && ` · ${k.typ}`}
                    </span>
                  </span>
                  {an ? <Zeichen name="haken" groesse={16} className="scan-haken" /> : <PlattformChip plattform={plattformVon(k)} />}
                </button>
                {an && (
                  <select
                    value={plattformVon(k)}
                    disabled={beschaeftigt}
                    aria-label={`Plattform für ${k.name}`}
                    onChange={(e) => setPlattformWahl({ ...plattformWahl, [k.igdbId]: e.target.value as Plattform })}
                  >
                    {PLATTFORMEN.map((p) => (
                      <option key={p} value={p}>
                        {p}
                        {k.plattformen.includes(p) ? '' : ' (nicht bei IGDB)'}
                      </option>
                    ))}
                  </select>
                )}
                {an && istBundle(k.typ) && (
                  // Der Weg vor f1i: die Collection als eigenes Spiel. Hier am
                  // Treffer, nicht in der leisen Zeile – dort passt er bei 360 px
                  // nicht neben „Ohne IGDB" und „In Sammlung suchen" (gemessen).
                  <button
                    type="button"
                    className="scan-link scan-weitere"
                    disabled={beschaeftigt}
                    onClick={() => a.anlegen({ igdbId: k.igdbId }, false, plattformVon(k))}
                  >
                    Als eigenes Spiel anlegen
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Dubletten a={a} vorhandenesVerwenden plattform={wahl ? plattformVon(wahl) : 'PS4'} />
      {a.meldung && <p className="scan-zeile" role="status">{a.meldung}</p>}
    </KartenRahmen>
  )
}
