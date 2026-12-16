import { Fragment, useEffect, useState, type ReactNode } from 'react'
import {
  anfrage,
  gebrauchtpreisText,
  marktBefund,
  produktNameAbweichend,
  storeBefundText,
  storeUrlAndereRegion,
} from '../api'
import { Preis } from '../Preis'
import { Zeichen } from '../Symbole'
import { NICHT_IM_STORE_KARTE, digitalOhnePreis } from './fassungen'
import type { Lage } from './lage'
import { PreisGrenze } from './PreisGrenze'
import { Preisdiagramm } from './Preisdiagramm'
import { kopfpreise, type Preisantwort } from './preisreihen'
import { StoreZeile } from './StoreZeile'
import type { Release } from './typen'

/**
 * Alles über den Preis eines Release an einer Stelle (f2l): die aktuellen
 * Preise, der Verlauf der drei Reihen und der Preisalarm.
 *
 * Bei einem reinen Wunsch (`oben`) steht der Block zuoberst und offen; sonst
 * ist er eine Zeile mit dem aktuellen Preis, die aufklappt. Geladen wird der
 * Verlauf erst, wenn er zu sehen ist.
 */
export function PreisBlock({
  release: r,
  titel,
  lage,
  laeuft,
  tue,
  onGeaendert,
  onAngebotVerwerfen,
  children,
}: {
  release: Release
  titel: string
  lage: Lage['preise']
  laeuft: boolean
  tue: (aktion: () => Promise<unknown>, erfolg?: string) => Promise<void>
  onGeaendert: () => void
  onAngebotVerwerfen: (itemId: string) => void
  /** Die Fassungstafel (20j-c): unter dem Store-Preis, auch bei zugeklapptem Block. */
  children?: ReactNode
}) {
  // null: noch nicht angefasst – dann gilt die Lage, auch wenn sie sich ändert.
  const [wahl, setWahl] = useState<boolean | null>(null)
  const oben = lage === 'oben'
  const offen = oben || (wahl ?? lage === 'offen')

  const [daten, setDaten] = useState<Preisantwort | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  // Ändert sich etwas an den Preisen (Angebot verworfen, Fassung gewählt),
  // ist der geladene Verlauf alt – und mit ihm der automatische Alarmwert.
  const stand = [r.psnProductId, r.markt?.geprueftAm, r.markt?.itemId, r.markt?.verworfen, r.store?.geprueftAm, r.store?.preisCents].join('|')
  useEffect(() => {
    if (!offen) return
    let aktuell = true
    anfrage<Preisantwort>(`/api/releases/${r.id}/preise`)
      .then((a) => {
        if (!aktuell) return
        setDaten(a)
        setFehler(null)
      })
      .catch((f: unknown) => {
        if (aktuell) setFehler(f instanceof Error ? f.message : 'Der Preisverlauf ließ sich nicht laden.')
      })
    return () => {
      aktuell = false
    }
  }, [offen, r.id, stand])

  return (
    <div className={oben ? 'preisblock oben' : 'preisblock'}>
      {!oben && (
        <button type="button" className="knopfname blockname preiskopf" aria-expanded={offen} onClick={() => setWahl(!offen)}>
          Preise
          <span className="rechts">
            {kopfpreise(r).map((p, i) => (
              // Der Trenner steht außerhalb: Zwischen zwei Preisen darf die
              // Zeile umbrechen, in einem nicht.
              <Fragment key={p.name}>
                {i > 0 && ' · '}
                <span>
                  {p.name} <b>{p.preis}</b>
                </span>
              </Fragment>
            ))}
          </span>
          <span className={offen ? 'pfeil auf' : 'pfeil'}>
            <Zeichen name="winkel" groesse={14} strich={2.1} />
          </span>
        </button>
      )}

      {offen && (
        <>
          <Gebrauchtzeile release={r} gross={oben} laeuft={laeuft} onVerwerfen={onAngebotVerwerfen} onGeaendert={onGeaendert} />
          <Digitalzeile release={r} titel={titel} />
        </>
      )}

      {children}

      {offen && (
        <>
          {daten === null && <p className="still">{fehler ?? 'Preisverlauf wird geladen …'}</p>}
          {daten !== null && daten.punkte.length === 0 && <p className="still">Noch keine Preispunkte.</p>}
          {daten !== null && daten.punkte.length > 0 && <Preisdiagramm daten={daten} release={r} titel={titel} />}
          <PreisGrenze release={r} verlauf={daten} verlaufFehlt={fehler !== null} laeuft={laeuft} tue={tue} />
        </>
      )}
    </div>
  )
}

/**
 * Der Gebrauchtpreis steht nur da, wenn die Disc NICHT im Regal liegt: Wer sie
 * hat, braucht kein Angebot. „ab" und der Anbietername sind Pflicht – die Zahl
 * ist eine Forderung, kein Wert (Abschnitt 6). Der Link auf das Angebot und
 * das Menü zum Verwerfen stecken in `Preis`, wie in den Listen (Stufe 20h).
 */
function Gebrauchtzeile({
  release: r,
  gross,
  laeuft,
  onVerwerfen,
  onGeaendert,
}: {
  release: Release
  gross: boolean
  laeuft: boolean
  onVerwerfen: (itemId: string) => void
  onGeaendert: () => void
}) {
  if (r.exemplare.length > 0) return null
  const cents = r.markt?.preisCents ?? null
  const befund = r.markt && cents === null && r.markt.verworfen === 0 ? marktBefund(r.markt.rohangebote, r.markt.geprueftAm) : null
  return (
    <p className={gross && cents !== null ? 'still gebraucht gross' : 'still gebraucht'}>
      {befund ?? (
        <>
          {/* Groß steht der Preis allein in seiner Zeile: Neben „Gebraucht:" brach
              er bei 360 px mitten im Händlernamen um. */}
          {gross && cents !== null ? (
            <span className="preisart">Gebraucht{r.markt?.zustand && ` · ${r.markt.zustand}`}</span>
          ) : (
            'Gebraucht: '
          )}
          <Preis
            text={gebrauchtpreisText(cents, r.markt?.anbieter ?? null)}
            url={cents === null ? null : (r.markt?.url ?? null)}
            releaseId={r.id}
            itemId={cents === null ? null : (r.markt?.itemId ?? null)}
            verworfen={r.markt?.verworfen ?? 0}
            laeuft={laeuft}
            onVerwerfen={onVerwerfen}
            onGeaendert={onGeaendert}
          />
          {r.markt?.zustand && cents !== null && !gross && ` (${r.markt.zustand})`}
        </>
      )}
    </p>
  )
}

/**
 * Der Store-Preis steht unabhängig davon da, ob die Disc im Regal liegt: Wer
 * sie hat, kann die digitale Fassung trotzdem noch kaufen wollen. Ohne Preis
 * steht der Befund oder der Vermerk des Nutzers (20j-c-b), nie beides.
 */
function Digitalzeile({ release: r, titel }: { release: Release; titel: string }) {
  if (r.store && r.store.preisCents !== null) {
    return (
      <StoreZeile
        store={{
          preisCents: r.store.preisCents,
          grundpreisCents: r.store.grundpreisCents,
          imAngebot: r.store.imAngebot,
          imPlusKatalog: r.store.imPlusKatalog,
          produktName: produktNameAbweichend(r.store.produktName, titel),
          produktId: r.store.produktId,
        }}
        hoeher={r.store.hoeher}
        eigenerName={r.store.produktName}
        titel={titel}
      />
    )
  }
  const art = digitalOhnePreis(r.store, r.nichtImStoreAm)
  const text =
    art === 'vermerk'
      ? NICHT_IM_STORE_KARTE
      : art === 'befund' && r.store
        ? storeBefundText(r.store.befund, r.store.geprueftAm, r.store.imPlusKatalog)
        : null
  if (text === null) return null
  const regional = r.store?.befund === 'regional' ? storeUrlAndereRegion(r.store.conceptId) : null
  return (
    <p className="still">
      {text}
      {/* Nur beim regionalen Fall: Der Titel existiert, bloß nicht hier. Der
          Preis dort steht in Pfund und bleibt deshalb weg – gezeigt wird der
          Weg, nicht eine zweite Währung. */}
      {regional !== null && (
        <>
          <br />
          <a href={regional} target="_blank" rel="noreferrer noopener">
            im britischen Store ansehen
          </a>
        </>
      )}
    </p>
  )
}
