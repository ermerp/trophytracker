import { useState } from 'react'
import { PlattformChip } from '../SpielTeile'
import { Zeichen } from '../Symbole'
import {
  PLATTFORM_FOLGE,
  anderePlattformen,
  gemeinsamePlattform,
  hauptRelease,
  kandidatenOrdnen,
  discOhneCode,
  wahlUmschalten,
  zielAufPlattform,
  type HuellenWahl,
} from '../scanner'
import { KartenRahmen, Cover, Leise, PlattformAuswahl, HauptWahl, WeiteresSpiel } from './Kartenteile'
import type { Treffer, Kandidat, Online, OnModus } from './typen'

/** Fall 2: Der Code ist unbekannt, eBay nennt ein Spiel (oder mehrere) aus der Sammlung. */
export function SammlungsKarte({
  t,
  o,
  laeuft,
  onModus,
  onAbbrechen,
  onWeiter,
  onZuordnen,
}: {
  t: Treffer
  o: Online
  laeuft: boolean
  onModus: OnModus
  onAbbrechen: () => void
  onWeiter: () => void
  onZuordnen: (wahl: HuellenWahl[], bild: string | null) => void
}) {
  const kandidaten = kandidatenOrdnen(o.kandidaten, o.zielSpielId)
  /** Die Wahl eines Kandidaten: sein Release ohne Disc auf der neuesten Plattform (`hauptRelease`). */
  const wahlVon = (k: Kandidat): HuellenWahl | null => {
    const h = hauptRelease(k.releases)
    if (!h) return null
    const w: HuellenWahl = { spielId: k.spielId, titel: k.titel, plattform: h.plattform, ziel: { releaseId: h.releaseId }, releaseNeu: false }
    return discOhneCode(h) ? { ...w, codeAnDisc: true } : w
  }
  const [wahl, setWahl] = useState<HuellenWahl[]>(() => {
    const erste = kandidaten.map(wahlVon).find((w) => w !== null)
    return erste ? [erste] : []
  })
  const bildVon = (spielId: number | undefined) => kandidaten.find((k) => k.spielId === spielId)?.bild ?? null
  const bild = bildVon(wahl[0]?.spielId)
  const einer = kandidaten.length === 1
  const k = kandidaten[0]

  /**
   * „Andere Plattform": für alle gewählten Spiele auf einmal – eine Hülle hat
   * eine Plattform. Nur Plattformen, auf denen keines schon eine Disc hat;
   * gewählt ist Aktion, wie vor f1h.
   */
  const basis = einer ? [k] : kandidaten.filter((x) => wahl.some((w) => w.spielId === x.spielId))
  const jetzt = gemeinsamePlattform(wahl)
  const plattformen = basis.length === 0 ? [] : PLATTFORM_FOLGE.filter((p) => p !== jetzt && basis.every((x) => zielAufPlattform(x.spielId, x.releases, p) !== null))
  const auf = (p: (typeof PLATTFORM_FOLGE)[number]): HuellenWahl[] =>
    basis.map((x) => {
      const z = zielAufPlattform(x.spielId, x.releases, p)!
      return { spielId: x.spielId, titel: x.titel, plattform: p, ...z }
    })
  const andere = einer ? anderePlattformen(k.releases, hauptRelease(k.releases)) : null

  return (
    <KartenRahmen
      kennung="Neuer Code"
      ean={t.ean}
      onAbbrechen={onAbbrechen}
      haupt={
        wahl.length > 0 || !kandidaten.every((x) => hauptRelease(x.releases) === null) ? (
          <HauptWahl wahl={wahl} laeuft={laeuft} onClick={() => onZuordnen(wahl, bild)} />
        ) : (
          <button type="button" className="scan-haupt" onClick={onWeiter}>Weiter</button>
        )
      }
      leise={
        <>
          <PlattformAuswahl
            text="Andere Plattform"
            disabled={laeuft}
            optionen={plattformen.map((p) => ({
              wert: p,
              text: andere ? (andere.find((a) => a.plattform === p)?.art === 'neu' ? `${p} anlegen` : p) : basis.every((x) => x.releases.some((r) => r.plattform === p)) ? p : `${p} anlegen`,
            }))}
            onWahl={(w) => {
              const p = PLATTFORM_FOLGE.find((x) => x === w)
              if (p) onZuordnen(auf(p), bild)
            }}
          />
          <Leise onClick={() => onModus('suche')}>Anderes Spiel</Leise>
        </>
      }
    >
      {einer ? (
        <div className="scan-spiel">
          <Cover bild={k.bild} />
          <div>
            <p className="scan-titel">{k.titel}</p>
            <p className="scan-meta">
              <span>in deiner Sammlung</span>
              {k.releases.map((r) => (
                <span key={r.releaseId} className="scan-release">
                  <PlattformChip plattform={r.plattform} />
                  {r.exemplare > 0 ? (discOhneCode(r) ? ' im Regal, ohne Code' : ' im Regal') : ''}
                </span>
              ))}
            </p>
            {wahl.length === 0 && <p className="scan-aussage regal">Steht schon im Regal.</p>}
            {o.titel && <p className="scan-zeile">eBay: {o.titel}</p>}
            <WeiteresSpiel laeuft={laeuft} onClick={() => onModus('suche', wahl)} />
          </div>
        </div>
      ) : (
        <>
          {o.titel && <p className="scan-zeile">eBay: {o.titel}</p>}
          <ul className="scan-wahlliste">
            {kandidaten.map((x) => {
              const w = wahlVon(x)
              const an = wahl.some((y) => y.spielId === x.spielId)
              return (
                <li key={x.spielId}>
                  <button
                    type="button"
                    className={an ? 'scan-wahl gewaehlt' : 'scan-wahl'}
                    aria-pressed={an}
                    disabled={laeuft || w === null}
                    onClick={() => {
                      // Abwählen nimmt den Eintrag, wie er gewählt ist (auch nach „Andere Plattform").
                      const da = wahl.find((y) => y.spielId === x.spielId)
                      if (da || w) setWahl((alt) => wahlUmschalten(alt, da ?? w!))
                    }}
                  >
                    <Cover bild={x.bild} klein />
                    <span className="scan-wahl-titel">{x.titel}</span>
                    {w ? <PlattformChip plattform={an ? (wahl.find((y) => y.spielId === x.spielId)?.plattform ?? w.plattform) : w.plattform} /> : <span className="scan-still">im Regal</span>}
                    {an && <Zeichen name="haken" groesse={16} className="scan-haken" />}
                  </button>
                </li>
              )
            })}
          </ul>
          <WeiteresSpiel laeuft={laeuft} onClick={() => onModus('suche', wahl)} />
        </>
      )}
    </KartenRahmen>
  )
}
