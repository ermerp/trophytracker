/**
 * Die höhere Store-Fassung im Spieldetail (Nachtrag 20j-d) – Texte ohne React,
 * damit ein Test sie erreicht.
 *
 * Der Store-Lauf nimmt für den Preis eine Fassung mit höherem Normalpreis, wenn
 * sie gerade gleich viel oder weniger kostet als die eigene. Im Spieldetail
 * steht dann (am Prototyp entschieden, Variante D):
 *
 *   Digital: Digital Deluxe Edition 59,39 € statt 89,99 €
 *            günstiger als Grundversion 79,99 €
 *
 * Die Listen zeigen weiter nur den Preis.
 */
import { euro } from '../geld'

/** Ein Wort aus Buchstaben oder Ziffern – alles andere ist Trenner (™, ®, „:", „-", „–", Leerzeichen). */
const WORT = /[\p{L}\p{N}]+/gu

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Sonys Fassungsname ohne den Spieltitel davor: „DEATH STRANDING 2: ON THE
 * BEACH Digital Deluxe Edition" → „Digital Deluxe Edition". Verglichen wird
 * Wort für Wort ohne Groß/Klein, Trenner dazwischen dürfen fehlen oder andere
 * sein („FARCRY 6" gegen „Far Cry 6", „Borderlands®4"). Beginnt der Name nicht
 * mit dem Titel, bleibt er ganz. Heißt die Fassung genau wie das Spiel, ist
 * der Kurzname leer.
 */
export function fassungKurzname(name: string, titel: string): string {
  const woerter = titel.match(WORT) ?? []
  if (woerter.length === 0) return name.trim()
  const muster = new RegExp(
    `^[^\\p{L}\\p{N}]*${woerter.map(escape).join('[^\\p{L}\\p{N}]*')}(?![\\p{L}\\p{N}])`,
    'iu',
  )
  const treffer = muster.exec(name)
  if (!treffer) return name.trim()
  return name
    .slice(treffer[0].length)
    .replace(/^[^\p{L}\p{N}(]+/u, '')
    .trim()
}

/** Was die Release-Karte zu einer höheren Fassung braucht – aus `store.hoeher`. */
export type HoehereFassung = {
  produktId: string
  name: string | null
  eigenCents: number
  eigenGrundspiel: boolean | null
}

/**
 * Die zweite Zeile: „günstiger als Grundversion 79,99 €" oder „günstiger als
 * deine Fassung Infernal Edition 25,99 €". `vergleich` ist der Teil, der nicht
 * umbrechen darf (`white-space: nowrap`).
 *
 * „Grundversion" nur, wenn die eigene Fassung das automatische Grundspiel ist;
 * unbekannt (`null`) gilt als „deine Fassung" – das stimmt immer.
 */
export function vergleichsZeile(
  h: HoehereFassung,
  eigenerName: string | null,
  titel: string,
): { vorn: string; vergleich: string } {
  const kurz = eigenerName === null ? '' : fassungKurzname(eigenerName, titel)
  const preis = euro(h.eigenCents)
  if (h.eigenGrundspiel === true) {
    return { vorn: 'günstiger als ', vergleich: kurz === '' ? `Grundversion ${preis}` : `Grundversion ${kurz} ${preis}` }
  }
  return kurz === ''
    ? { vorn: 'günstiger als ', vergleich: `deine Fassung ${preis}` }
    : { vorn: `günstiger als deine Fassung `, vergleich: `${kurz} ${preis}` }
}

/** Der Name vor dem Preis in der ersten Zeile – leer, wenn er nichts über den Titel hinaus sagt. */
export function hoehererName(h: HoehereFassung, titel: string): string {
  return h.name === null ? '' : fassungKurzname(h.name, titel)
}
