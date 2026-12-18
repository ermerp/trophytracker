import { Link } from 'react-router-dom'
import { PlattformChip } from '../SpielTeile'
import { igdbVorgabe, zieleOrdnen, type Erfassung, type HuellenWahl, type Ziel } from '../scanner'
import { KartenRahmen, HauptPlattform, Cover, Leise, WeiteresSpiel } from './Kartenteile'
import { NeuKarte } from './NeuKarte'
import { SammlungsKarte } from './SammlungsKarte'
import { SuchKarte } from './SuchKarte'
import type { Treffer, OnlineStand, Zusammenhang, Modus, Huelle, OnModus } from './typen'

const KEIN_ZUSAMMENHANG: Zusammenhang = { angelegt: null, bild: null, vorherMapping: null, anhaengen: false }

/** Die gewählten Spiele als Ziele des Zuordnens, das alte Mapping-Release vorn (`zieleOrdnen`). */
const zieleAus = (wahl: readonly HuellenWahl[], vorher: Erfassung['vorherMapping']): Ziel[] =>
  zieleOrdnen(wahl, vorher?.releaseId ?? null).map((w) => w.ziel)

/** Fall 1–3 für einen Code: Vorschlag, Suche in der Sammlung oder Anlegen. */
export function CodeKarte({
  t,
  modus,
  vorwahl,
  huelle,
  anhaengen,
  online,
  laeuft,
  onModus,
  onAbbrechen,
  onWeiter,
  onZuordnen,
}: {
  t: Treffer
  modus: Modus
  vorwahl: HuellenWahl[]
  huelle: Huelle | null
  anhaengen: boolean
  online: OnlineStand | null
  laeuft: boolean
  onModus: OnModus
  onAbbrechen: () => void
  onWeiter: () => void
  onZuordnen: (ziele: Ziel[], z: Zusammenhang) => void
}) {
  const r = t.release
  /** Worauf der Code vorher zeigte – Rückgängig bringt es zurück. */
  const vorherMapping: Erfassung['vorherMapping'] = r ? { releaseId: r.releaseId, mitDisc: r.exemplare > 0 } : null
  const basis: Zusammenhang = { ...KEIN_ZUSAMMENHANG, vorherMapping, anhaengen: anhaengen && vorherMapping !== null }

  if (modus === 'suche' || modus === 'weitere' || modus === 'huelle') {
    const h = modus === 'huelle' ? huelle : null
    return (
      <SuchKarte
        t={t}
        modus={modus}
        vorwahl={vorwahl}
        huelle={h}
        vorgabe={h ? h.vorgabe : (t.angebot?.titel ?? (online?.art === 'da' ? (online.o.titel ?? '') : ''))}
        laeuft={laeuft}
        onModus={onModus}
        onAbbrechen={onAbbrechen}
        onZuordnen={(wahl) => onZuordnen(zieleAus(wahl, vorherMapping), { ...basis, bild: h?.bild ?? null })}
      />
    )
  }

  // Fall 1: Der Code ist zugeordnet – mit allen Spielen der Hülle (Nachtrag f1h).
  if (t.treffer === 'mapping' && r && modus === 'vorschlag') {
    const imRegal = r.exemplare > 0
    const huelle = t.huelle && t.huelle.length > 0 ? t.huelle : [r]
    /**
     * „+ weiteres Spiel dieser Hülle" (Nachtrag f1j): dieselbe Mehrfachwahl
     * wie nach dem Erfassen. Steht die Disc des Mapping-Spiels noch aus, ist
     * es vorgewählt – sonst erfasste der Zug nur die anderen.
     */
    const weitere = () =>
      onModus('weitere', imRegal ? [] : [{ spielId: r.spielId, titel: r.titel, plattform: r.plattform, ziel: { releaseId: r.releaseId }, releaseNeu: false }])
    return (
      <KartenRahmen
        kennung={imRegal ? 'Schon erfasst' : 'Code bekannt'}
        ean={t.ean}
        onAbbrechen={imRegal ? undefined : onAbbrechen}
        haupt={
          imRegal ? (
            <button type="button" className="scan-haupt" onClick={onWeiter} autoFocus>Weiter</button>
          ) : (
            <button
              type="button"
              className="scan-haupt"
              disabled={laeuft}
              onClick={() => onZuordnen([{ releaseId: r.releaseId }], { ...basis, bild: r.bild })}
            >
              Disc erfassen · <HauptPlattform p={r.plattform} />
            </button>
          )
        }
        leise={
          <>
            <Leise onClick={() => onModus('suche')}>Ist ein anderes Spiel</Leise>
            <Link className="scan-link" to={`/spiel/${r.spielId}`}>Zum Spiel</Link>
          </>
        }
      >
        {huelle.length === 1 ? (
          <div className="scan-spiel">
            <Cover bild={r.bild} />
            <div>
              <p className="scan-titel">{r.titel}</p>
              <p className="scan-meta">
                <PlattformChip plattform={r.plattform} />
                <span>{imRegal ? `Disc ×${r.exemplare}` : 'noch keine Disc'}</span>
              </p>
              <p className={imRegal ? 'scan-aussage regal' : 'scan-aussage'}>{imRegal ? 'Steht schon im Regal.' : 'Disc ins Regal aufnehmen?'}</p>
              <WeiteresSpiel laeuft={laeuft} onClick={weitere} />
            </div>
          </div>
        ) : (
          <>
            <p className={imRegal ? 'scan-aussage regal' : 'scan-aussage'}>
              {imRegal ? 'Steht schon im Regal.' : 'Disc ins Regal aufnehmen?'}
            </p>
            <ul className="scan-wahlliste">
              {huelle.map((h) => (
                <li key={h.releaseId}>
                  <Link className="scan-wahl" to={`/spiel/${h.spielId}`}>
                    <Cover bild={h.bild} klein />
                    <span className="scan-wahl-titel">{h.titel}</span>
                    <PlattformChip plattform={h.plattform} />
                    <span className="scan-still">{h.exemplare > 0 ? 'im Regal' : 'keine Disc'}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <WeiteresSpiel laeuft={laeuft} onClick={weitere} />
          </>
        )}
      </KartenRahmen>
    )
  }

  // Fall 2: eBay nennt ein Spiel der Sammlung.
  if (modus === 'vorschlag' && online?.art === 'da' && online.o.kandidaten.length > 0) {
    return (
      <SammlungsKarte
        t={t}
        o={online.o}
        laeuft={laeuft}
        onModus={onModus}
        onAbbrechen={onAbbrechen}
        onWeiter={onWeiter}
        onZuordnen={(wahl, bild) => onZuordnen(zieleAus(wahl, vorherMapping), { ...basis, bild })}
      />
    )
  }

  // Fall 3: nicht in der Sammlung (oder eBay weiß nichts) – anlegen.
  return (
    <NeuKarte
      key={online?.art ?? 'ohne'}
      t={t}
      online={online}
      // Von „+ weiteres Spiel" aus: die Reihe des schon erfassten Spiels, damit
      // die Collection in den Treffern steht (Nachtrag f1j).
      vorgabe={basis.anhaengen && r ? igdbVorgabe(r.titel) : null}
      kennung={basis.anhaengen ? 'Spiele der Hülle' : t.treffer === 'mapping' ? 'Anderes Spiel' : 'Neuer Code'}
      laeuft={laeuft}
      onModus={onModus}
      onAbbrechen={onAbbrechen}
      onAngelegt={(a, bild) =>
        onZuordnen([{ releaseId: a.releaseId }], { ...basis, angelegt: { releaseId: a.releaseId, spielNeu: a.spielNeu, releaseNeu: a.releaseNeu }, bild })
      }
    />
  )
}
