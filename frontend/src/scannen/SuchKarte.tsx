import { useState } from 'react'
import type { Plattform } from '../api'
import { ScanAuswahl } from '../ScanAuswahl'
import { PlattformChip } from '../SpielTeile'
import { Zeichen } from '../Symbole'
import { fehlendWahl, neuesSpielId, wahlUmschalten, type FehlendesSpiel, type HuellenWahl } from '../scanner'
import { KartenRahmen, Cover, Leise, HauptWahl } from './Kartenteile'
import type { Treffer, Huelle, OnModus } from './typen'

/**
 * Die Suche in der Sammlung (Stufe 3 der Kette) – seit Nachtrag f1h mit
 * Mehrfachwahl: Ein Tipp wählt, der Hauptknopf erfasst. Das ist auch der Weg,
 * eine schon falsch erfasste Collection zu ergänzen (Fall 1 → „Ist ein
 * anderes Spiel") und am Erfasst-Block ein weiteres Spiel an die Hülle zu
 * hängen (`weitere`).
 */
export function SuchKarte({
  t,
  modus,
  vorwahl,
  huelle,
  vorgabe,
  laeuft,
  onModus,
  onAbbrechen,
  onZuordnen,
}: {
  t: Treffer
  modus: 'suche' | 'weitere' | 'huelle'
  vorwahl: HuellenWahl[]
  /** Die Collection aus IGDB (Nachtrag f1i) – ihre Spiele stehen vorgegeben da. */
  huelle: Huelle | null
  vorgabe: string
  laeuft: boolean
  onModus: OnModus
  onAbbrechen: () => void
  onZuordnen: (wahl: HuellenWahl[]) => void
}) {
  const [wahl, setWahl] = useState<HuellenWahl[]>(vorwahl)
  return (
    <KartenRahmen
      kennung={modus === 'weitere' || modus === 'huelle' || vorwahl.length > 0 ? 'Spiele der Hülle' : t.treffer === 'mapping' ? 'Anderes Spiel' : 'In der Sammlung suchen'}
      ean={t.ean}
      onAbbrechen={onAbbrechen}
      haupt={<HauptWahl wahl={wahl} laeuft={laeuft} onClick={() => onZuordnen(wahl)} />}
      leise={
        modus === 'weitere' ? (
          // Ein Spiel, das die Sammlung nicht hat, oder die Collection selbst (Nachtrag f1j).
          <Leise onClick={() => onModus('anlegen')}>Bei IGDB suchen</Leise>
        ) : (
          <>
            <Leise onClick={() => onModus('vorschlag')}>Zurück</Leise>
            <Leise onClick={() => onModus('anlegen')}>Spiel anlegen</Leise>
          </>
        )
      }
    >
      {huelle ? (
        <p className="scan-zeile" role="status">{huelle.hinweis}</p>
      ) : (
        t.angebot && (
          <p className="scan-zeile">
            Händler: „{t.angebot.titel}"{t.angebot.plattform ? ` (${t.angebot.plattform})` : ''}
          </p>
        )
      )}
      <ScanAuswahl
        ean={t.ean}
        vorgabe={vorgabe}
        laeuft={laeuft}
        wahl={wahl}
        vorgegeben={huelle && huelle.spiele.length > 0 ? huelle.spiele : undefined}
        anderswo={huelle ? huelle.fehlend.map((f) => f.gleichnamig?.spielId ?? neuesSpielId(f.igdbId)) : undefined}
        onUmschalten={(w) => setWahl((alt) => wahlUmschalten(alt, w))}
      />
      {huelle && huelle.fehlend.length > 0 && (
        <FehlendeListe fehlend={huelle.fehlend} plattform={huelle.plattform} wahl={wahl} laeuft={laeuft} onUmschalten={(w) => setWahl((alt) => wahlUmschalten(alt, w))} />
      )}
    </KartenRahmen>
  )
}

/**
 * Die Spiele der Collection, die die Sammlung nicht hat (Nachtrag f1j):
 * ankreuzbar, nie vorgewählt – IGDB zählt auch Beigaben als Download-Code
 * dazu (Entscheidung des Nutzers vom 29.11.2026). Angekreuzt entstehen sie
 * beim Erfassen aus IGDB auf der Plattform der Hülle; ein gleichnamiges Spiel
 * der Sammlung bekommt die Disc statt eines zweiten (`fehlendWahl`).
 */
function FehlendeListe({
  fehlend,
  plattform,
  wahl,
  laeuft,
  onUmschalten,
}: {
  fehlend: readonly FehlendesSpiel[]
  plattform: Plattform
  wahl: readonly HuellenWahl[]
  laeuft: boolean
  onUmschalten: (w: HuellenWahl) => void
}) {
  return (
    <div className="scan-fehlend">
      <p className="scan-zeile">Nicht in deiner Sammlung – angekreuzt wird es angelegt:</p>
      <ul className="scan-wahlliste">
        {fehlend.map((f) => {
          const w = fehlendWahl(f, plattform)
          const an = w !== null && wahl.some((x) => x.spielId === w.spielId)
          const ohne = !f.gleichnamig && !f.plattformen.includes(plattform)
          return (
            <li key={f.igdbId}>
              <button
                type="button"
                className={an ? 'scan-wahl gewaehlt' : 'scan-wahl'}
                aria-pressed={an}
                disabled={laeuft || w === null}
                onClick={() => w && onUmschalten(an ? (wahl.find((x) => x.spielId === w.spielId) ?? w) : w)}
              >
                <Cover bild={f.gleichnamig?.bild ?? f.bild} klein />
                <span className="scan-wahl-titel">
                  {f.gleichnamig ? f.gleichnamig.titel : f.titel}
                  <span className="scan-still">
                    {' '}
                    {f.gleichnamig ? 'gleichnamig in deiner Sammlung' : (f.jahr ?? 'Jahr unbekannt')}
                    {!f.gleichnamig && f.typ && ` · ${f.typ}`}
                    {ohne && ` · ${plattform === 'PSVITA' ? 'Vita' : plattform} nicht bei IGDB`}
                  </span>
                </span>
                {w ? <PlattformChip plattform={plattform} /> : <span className="scan-still">im Regal</span>}
                {an && <Zeichen name="haken" groesse={16} className="scan-haken" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
