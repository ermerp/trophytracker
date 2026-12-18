import { ApiFehler, fehlersatz } from '../api'
import { NetzFehler } from '../netz'
import { signalFuer, type KartenLage } from '../scanner'
import type { ZugDisc, Zuordnung, Karte } from './typen'

/** Was der Rahmen des Kamerabilds wissen muss (`rahmenFuer`). */
export function kartenLage(k: Karte): KartenLage {
  if (k.art === 'code') return { art: 'code', signal: signalFuer({ art: 'aufgeloest', treffer: k.t.treffer, exemplare: k.t.release?.exemplare ?? null }) }
  if (k.art === 'fehler') return { art: 'fehler' }
  return { art: k.art }
}

/** Die Discs aus der Antwort – bei einem älteren Worker die eine oben. */
export const discsAus = (a: Zuordnung): ZugDisc[] =>
  a.discs ?? [{ id: a.id, releaseId: a.releaseId, physischStatusGesetzt: a.physischStatusGesetzt, spiel: a.spiel, absichtenErledigt: a.absichtenErledigt, aufListe: a.aufListe }]

export const titelDerHuelle = (discs: readonly ZugDisc[]) => discs.map((d) => d.spiel?.titel ?? `Release ${d.releaseId}`).join(' + ')

/**
 * Ein Netzausfall kommt als `NetzFehler` (netz.ts). Dessen Satz passt zum
 * Speichern und Nachlesen – auf der Karte steht der kurze, und „nochmal" daneben.
 */
export const meldungAus = (f: unknown, ersatz: string) =>
  f instanceof NetzFehler ? 'Keine Verbindung zum Server.' : fehlersatz(f, ersatz)

/** Ein Fehler mit 4xx ist eine Antwort, kein Ausfall – nochmal versuchen ändert nichts. */
export const wiederholbar = (f: unknown) => !(f instanceof ApiFehler && f.status >= 400 && f.status < 500)
