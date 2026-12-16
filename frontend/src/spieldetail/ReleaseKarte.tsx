import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  PLAN_ARTTEXT,
  QUELLENTEXT,
  STATUSTEXT,
  anfrage,
  datum,
  datumMitJahr,
  type ErfasstAntwort,
} from '../api'
import { PlattformChip, SchnittMarke, TrophaeenStufen, zustandsFarbe } from '../SpielTeile'
import { Trophaeenliste } from '../Trophaeenliste'
import { Zeichen } from '../Symbole'
import { PreisBlock } from './PreisBlock'
import { spielzeitText } from '../spielzeit'
import { useDanebenSchliesst, useMenueInsBild } from '../verankertesMenue'
import { BesitzKnopf } from './BesitzKnopf'
import { FassungTafel } from './FassungTafel'
import type { Lage } from './lage'
import { QuellenTafel } from './QuellenTafel'
import { ReleaseMenue } from './ReleaseMenue'
import { ZustandTafel } from './ZustandTafel'
import type { UmzugZiel } from '../plattformumzug'
import type { Digital, Release, Spiel, Stufen } from './typen'

/**
 * Eine Release-Karte. Was in welcher Folge darauf steht, entscheidet die Lage
 * (`lage.ts`, Entscheidung des Nutzers vom 16.12.2026): Gespieltes beginnt mit
 * den Trophäen, ein reiner Wunsch mit dem Preis.
 */
export function ReleaseKarte({
  release: r,
  lage,
  onZuklappen,
  spiel,
  laeuft,
  tue,
  erfassen,
  onLoeschen,
  onGeaendert,
  onAngebotVerwerfen,
  onVermerkAblehnen,
  onOhneBesitz,
  onUmstellen,
  onGeschnitten,
}: {
  release: Release
  lage: Lage
  /** Nur, wenn die Karte aus einer Zeile aufgeklappt ist (`ReleaseZeile`). */
  onZuklappen?: () => void
  spiel: Spiel
  laeuft: boolean
  tue: (aktion: () => Promise<unknown>, erfolg?: string) => Promise<void>
  erfassen: (aktion: () => Promise<ErfasstAntwort>, erfolg: string) => Promise<void>
  onLoeschen: () => void
  /** Neu laden, nachdem ein verworfenes Angebot zurueckgenommen wurde (Stufe 20h). */
  onGeaendert: () => void
  /** Das gezeigte Gebrauchtangebot verwerfen, direkt und mit „Rückgängig" an der Meldung (Nachtrag f2j). */
  onAngebotVerwerfen: (itemId: string) => void
  /** „gilt nicht für …" am Cross-Gen-Vermerk eines Kaufs (Nachtrag f1o). */
  onVermerkAblehnen: (kauf: Digital) => void
  /** „Gespielt ohne Besitz" vermerken (true) oder entfernen (false) – Nachtrag f1u. */
  onOhneBesitz: (vermerken: boolean) => void
  /** Plattform umstellen per Umzug (Nachtrag f1z). */
  onUmstellen: (ziel: UmzugZiel) => void
  /** Vermerk „geschnitten" setzen (true) oder zurücknehmen (false) – Nachtrag f2f. */
  onGeschnitten: (setzen: boolean) => void
}) {
  const [menue, setMenue] = useState(false)
  const anker = useRef<HTMLSpanElement>(null)
  useMenueInsBild(anker, menue)
  useDanebenSchliesst(menue, anker, () => setMenue(false))
  const [zustand, setZustand] = useState(false)
  const [quellenwahl, setQuellenwahl] = useState(false)
  const [fassungswahl, setFassungswahl] = useState(false)
  // Das Grundspiel aus der zuletzt geholten Fassungsliste (20j-c): Erst
  // danach kann die Zeile im Punktmenü „Grundspiel" sagen – das Menü selbst
  // lädt nichts.
  const [grundspielId, setGrundspielId] = useState<string | null | undefined>(undefined)

  const disc = r.exemplare.length > 0
  const huelle = r.exemplare.flatMap((e) => e.gleicheHuelle ?? []).filter((h, i, alle) => alle.findIndex((x) => x.spielId === h.spielId) === i)
  const gekauft = r.digital.find((d) => d.quelle !== 'plus')
  const plus = r.digital.find((d) => d.quelle === 'plus')
  const digital = gekauft ?? plus ?? null
  const kauf = r.digital.find((d) => d.quelle === 'kauf') ?? null
  const status = r.bewertung?.status ?? null
  const listenEintrag = spiel.plaene.find((p) => p.releaseId === r.id && (p.art === 'todo' || p.art === 'backlog'))

  // Spielzeit gibt es nur für PS4 und PS5 (7.7). Bei PS3 und Vita steht
  // deshalb gar nichts statt „unbekannt": Sie ist dort nicht unbekannt,
  // sondern nicht vorgesehen – dieselbe Dreiwertigkeit wie beim
  // Platin-Zeichen (Entscheidung des Nutzers vom 27.09.2026).
  const spielzeitVorgesehen = r.plattform === 'PS4' || r.plattform === 'PS5'

  const erspielt = r.trophaeen ? summe(r.trophaeen.erspielt) : 0
  const definiert = r.trophaeen ? summe(r.trophaeen.definiert) : 0

  const zustandTafel = zustand && (
    <ZustandTafel
      aktuell={status}
      laeuft={laeuft}
      schliessen={() => setZustand(false)}
      onWaehlen={(s) => {
        setZustand(false)
        void tue(
          () => anfrage(`/api/releases/${r.id}/play-status`, { methode: 'PUT', koerper: { status: s } }),
          `Zustand: ${STATUSTEXT[s]}.`,
        )
      }}
    />
  )

  const preise = (
    <PreisBlock
      release={r}
      titel={spiel.titel}
      lage={lage.preise}
      laeuft={laeuft}
      tue={tue}
      onGeaendert={onGeaendert}
      onAngebotVerwerfen={onAngebotVerwerfen}
    >
      {fassungswahl && (
        <FassungTafel
          release={r}
          titel={spiel.titel}
          laeuft={laeuft}
          schliessen={() => setFassungswahl(false)}
          tue={tue}
          onGrundspiel={setGrundspielId}
        />
      )}
    </PreisBlock>
  )

  return (
    <section className="karte release">
      {/* Plattform, Besitz und das Punktmenü stehen in **einer** Zeile
          (Wunsch des Nutzers vom 27.09.2026). Der Besitz stand vorher als
          eigener Block darunter und schob die Trophäen nach unten, obwohl er
          zusammen mit dem Kennzeichen dieselbe Frage beantwortet: Was habe
          ich hier, und auf welcher Plattform. */}
      <div className="releasekopf">
        <PlattformChip plattform={r.plattform} gross />

        <div className="besitzknoepfe">
        <BesitzKnopf
          name="disc"
          wort="Disc"
          gesetzt={disc}
          satz={disc ? 'im Regal' : 'erfassen'}
          laeuft={laeuft}
          onErfassen={() => {
            if (!confirm(`Disc für ${r.plattform} erfassen?`)) return
            void erfassen(() => anfrage<ErfasstAntwort>('/api/physical-copies', { methode: 'POST', koerper: { releaseId: r.id } }), 'Disc erfasst.')
          }}
        />
        <BesitzKnopf
          name={digital && !gekauft ? 'psplus' : 'wolke'}
          wort={digital ? QUELLENTEXT[digital.quelle] : 'Digital'}
          // Von PSN erkannt heisst: kein Knopf. Der nächste Lauf legte die
          // Zeile ohnehin wieder an (7.7).
          gesetzt={digital !== null}
          satz={digital ? (digital.herkunft === 'psn' ? 'von PSN erkannt' : datum(digital.erworbenAm)) : 'wählen'}
          laeuft={laeuft}
          // Kein stiller Standardwert: Die erste Fassung von 19c legte ohne
          // Rückfrage „Kauf" an – genau der vorbelegte Wert, der in der
          // Produktion acht falsche Einträge erzeugt hat, alle am Anfang des
          // Alphabets (Befund vom 27.09.2026). Ein freiwilliges Feld bleibt
          // leer, statt mit einem plausiblen Wert vorbelegt zu werden
          // (Abschnitt 3).
          onErfassen={() => setQuellenwahl(!quellenwahl)}
        />
        </div>

        <span className="menueanker" ref={anker}>
          <button
            type="button"
            className="ikone klein"
            aria-label={`Mehr zum ${r.plattform}-Release`}
            aria-expanded={menue}
            onClick={() => setMenue(!menue)}
          >
            <Zeichen name="mehr" groesse={20} />
          </button>
          {menue && (
            <ReleaseMenue
              release={r}
              titel={spiel.titel}
              laeuft={laeuft}
              schliessen={() => setMenue(false)}
              tue={tue}
              onLoeschen={onLoeschen}
              grundspielId={grundspielId}
              onFassungAendern={() => setFassungswahl(true)}
              onOhneBesitz={() => onOhneBesitz(true)}
              spiel={spiel}
              onUmstellen={onUmstellen}
              onGeschnitten={onGeschnitten}
              onZustand={lage.status ? undefined : () => setZustand(true)}
            />
          )}
        </span>
      </div>

      {/* Vermerk „geschnitten" (Nachtrag f2f): eine Marke unter dem Kopf, nicht
          in ihm – die Kopfzeile ist bei 360 px mit Kennzeichen, zwei
          Besitzknöpfen und Menü schon voll. Ohne Vermerk steht nichts da.
          Gesetzt und zurückgenommen wird im Punktmenü. */}
      {r.geschnitten && (
        <p className="still">
          <SchnittMarke />
        </p>
      )}

      {/* Gespielt ohne Besitz (Nachtrag f1u): ein Vermerk des Nutzers, nach
          dem Muster der Cross-Gen-Zeile darunter. Der Worker liefert ihn nur
          ohne Besitz – erfasst der Nutzer später eine Disc, verschwindet die
          Zeile, ohne dass jemand den Vermerk löscht. */}
      {r.ohneBesitzAm && (
        <p className="still">
          Gespielt ohne Besitz · vermerkt am {datumMitJahr(r.ohneBesitzAm)}{' '}
          <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => onOhneBesitz(false)}>
            entfernen
          </button>
        </p>
      )}

      {/* Eine Collection-Disc trägt an jedem ihrer Spiele ein Exemplar mit
          demselben Code (Nachtrag f1h) – hier steht, welche Spiele noch auf
          dieser Hülle sind. Nur lesend. */}
      {huelle.length > 0 && (
        <p className="still">
          gleiche Hülle wie:{' '}
          {huelle.map((h, i) => (
            <span key={h.spielId}>
              {i > 0 && ', '}
              <Link to={`/spiel/${h.spielId}`}>{h.titel}</Link>
            </span>
          ))}
        </p>
      )}

      {/* Cross-Gen-Kauf (Nachtrag f1o): Sony meldet ihn je Plattform, der
          Wochenlauf vermerkt die zweite am Kauf dieses Release, statt ein
          eigenes Release anzulegen. Nur lesend, wie die Hülle darüber. */}
      {/* Zurücknehmbar (CLAUDE.md, „Zuordnungen müssen korrigierbar sein"):
          „gilt nicht für …" merkt sich die Ablehnung, der Lauf setzt den
          Vermerk danach nicht wieder; „Rückgängig" steht an der Meldung. */}
      {kauf?.auchPlattform && (
        <p className="still">
          Der Kauf schließt {kauf.auchPlattform} ein – von PSN erkannt.{' '}
          <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => onVermerkAblehnen(kauf)}>
            gilt nicht für {kauf.auchPlattform}
          </button>
        </p>
      )}

      {quellenwahl && (
        <QuellenTafel
          belegt={r.digital.map((d) => d.quelle)}
          laeuft={laeuft}
          schliessen={() => setQuellenwahl(false)}
          onWaehlen={(q) => {
            setQuellenwahl(false)
            void erfassen(
              () => anfrage<ErfasstAntwort>('/api/digital-entitlements', { methode: 'POST', koerper: { releaseId: r.id, quelle: q } }),
              `„${QUELLENTEXT[q]}" erfasst.`,
            )
          }}
        />
      )}

      {!lage.status && zustandTafel}

      {lage.preise === 'oben' && preise}

      {r.trophaeen ? (
        <>
          <p className="trophzeile">
            <span className="prozent" style={{ color: zustandsFarbe(status) }}>
              {r.trophaeen.fortschritt}&thinsp;%
            </span>
            <span className="still">
              <span className="zahl">{erspielt}</span> von <span className="zahl">{definiert}</span> Trophäen
            </span>
          </p>
          <div className="balken">
            <div style={{ width: `${r.trophaeen.fortschritt}%`, background: zustandsFarbe(status) }} />
          </div>
          {/* Überschrift mit Zahl und Pfeil, darunter die Zeichen, darunter –
              beim Aufklappen – die einzelnen Trophäen (Stufe 19b, Rückmeldung
              des Nutzers vom 01.10.2026). Geladen wird erst beim Öffnen: Eine
              Liste sind rund 91 gelesene Zeilen, und ein Spiel mit drei
              Releases soll sie nicht alle mitbringen. */}
          <Trophaeenliste releaseId={r.id} erspielt={erspielt} definiert={definiert}>
            <TrophaeenStufen erspielt={r.trophaeen.erspielt} definiert={r.trophaeen.definiert} />
          </Trophaeenliste>
        </>
      ) : (
        // Nur bei einem gespielten Release ist eine fehlende Liste eine Auskunft.
        lage.gespielt && <p className="still">Keine Trophäenliste – dieses Release ist keiner Liste von Sony zugeordnet.</p>
      )}

      {lage.status && (
        <>
          <div className="zustandzeile">
            <span className="zustand">
              <span className="punkt" style={{ background: zustandsFarbe(status) }} />
              {STATUSTEXT[status ?? 'nicht_gespielt']}
            </span>
            {listenEintrag && <span className="still">· auf {PLAN_ARTTEXT[listenEintrag.art]}</span>}
            <button type="button" className="knopf leiser" disabled={laeuft} onClick={() => setZustand(!zustand)}>
              ändern
            </button>
          </div>
          {zustandTafel}
        </>
      )}

      {/* Zwei feste Zeilen statt eines Flusses mit „·": Auf dem Handy brach
          der Text ohnehin um, und der Umbruch lag je nach Datumslänge
          woanders (Wunsch des Nutzers vom 27.09.2026). */}
      {lage.gespielt && (r.trophaeen || spielzeitVorgesehen) && (
        <p className="still fusszeile">
          {r.trophaeen && <span className="reihe">zuletzt gespielt {datum(r.trophaeen.zuletztGespielt)}</span>}
          {spielzeitVorgesehen && (
            <span className="reihe">
              Spielzeit <span className="zahl">{spielzeitText(r.spielzeit?.sekunden ?? null)}</span>
              {r.spielzeit?.anzahl ? <> in <span className="zahl">{r.spielzeit.anzahl}</span> Sitzungen</> : null}
            </span>
          )}
        </p>
      )}

      {lage.preise !== 'oben' && preise}

      {onZuklappen && (
        <button type="button" className="knopf leiser zuklappen" onClick={onZuklappen}>
          zuklappen
        </button>
      )}
    </section>
  )
}

const summe = (s: Stufen) => s.bronze + s.silber + s.gold + s.platin
