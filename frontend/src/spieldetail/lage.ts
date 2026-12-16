import type { Plan, Release } from './typen'

/**
 * Die Lage eines Release im Spieldetail (f2l, am Prototyp entschieden am
 * 16.12.2026): Sie bestimmt, was auf der Karte steht und in welcher Folge.
 *
 * | Lage                          | Karte                                        |
 * |-------------------------------|----------------------------------------------|
 * | gespielt                      | Trophäen, Status, Spielzeit, Preise zu       |
 * | gespielt und gewollt          | Trophäen, Status, Spielzeit, Preise offen    |
 * | nur gewollt                   | Preise offen und zuoberst, ohne Status       |
 * | im Besitz, nie gestartet      | Status, Preise zu (gewollt: offen)           |
 * | nichts davon                  | wie im Besitz                                |
 *
 * Ohne React, damit ein Test sie erreicht.
 */

type LageRelease = Pick<Release, 'id' | 'trophaeen' | 'spielzeit' | 'bewertung' | 'ohneBesitzAm' | 'exemplare' | 'digital'>
type LagePlan = Pick<Plan, 'releaseId' | 'art'>

export type Lage = {
  gespielt: boolean
  /** Offener Wunsch oder Kauf an genau diesem Release. */
  gewollt: boolean
  /** Offen auf To-Do oder Backlog. */
  gelistet: boolean
  besitz: boolean
  /** `oben`: zuoberst und immer offen; `offen` und `zu`: unten, aufklappbar. */
  preise: 'oben' | 'offen' | 'zu'
  /** Ob die Statuszeile auf der Karte steht; sonst liegt sie im Punktmenü. */
  status: boolean
}

/**
 * Gespielt ist, was eine Quelle belegt (Trophäenliste, Spielzeit) ODER was der
 * Nutzer sagt: ein Status, den nur ein begonnenes Spiel trägt, oder der Vermerk
 * „Gespielt ohne Besitz". Die eigene Aussage gehört dazu, weil die Karte sie
 * sonst verschwiege – etwa „durchgespielt" auf einer geliehenen Disc.
 * `unentschieden` sagt nichts über das Spielen.
 */
const BEGONNEN: ReadonlySet<string> = new Set(['am_spielen', 'pausiert', 'durchgespielt', 'komplettiert', 'abgebrochen'])

export function releaseLage(r: LageRelease, plaene: readonly LagePlan[]): Lage {
  const auf = (...arten: LagePlan['art'][]) => plaene.some((p) => p.releaseId === r.id && arten.includes(p.art))
  const status = r.bewertung?.status ?? 'nicht_gespielt'
  const gespielt =
    r.trophaeen !== null || (r.spielzeit?.sekunden ?? 0) > 0 || Boolean(r.ohneBesitzAm) || BEGONNEN.has(status)
  const gewollt = auf('wunsch', 'kauf')
  const gelistet = auf('todo', 'backlog')
  const besitz = r.exemplare.length > 0 || r.digital.length > 0
  const nurGewollt = gewollt && !gespielt && !besitz
  return {
    gespielt,
    gewollt,
    gelistet,
    besitz,
    preise: nurGewollt ? 'oben' : gewollt ? 'offen' : 'zu',
    // Beim reinen Wunsch steht der Status nur, wenn er etwas sagt: ein nie
    // gestartetes Spiel im Backlog oder ein „unentschieden".
    status: !nurGewollt || gelistet || status !== 'nicht_gespielt',
  }
}

/** Wie wichtig ein Release neben den anderen ist: Gespieltes, dann Gewolltes, dann Gelistetes, dann Besitz. */
const rang = (l: Lage) => (l.gespielt ? 4 : l.gewollt ? 3 : l.gelistet ? 2 : l.besitz ? 1 : 0)

/**
 * Die Releases in der Reihenfolge der Ansicht. `zeile` heißt: Dieses steht als
 * eine Zeile zum Aufklappen da, weil daneben eines mit mehr Gewicht steht –
 * weder gespielt noch gewollt noch auf einer Liste. Stehen nur solche da,
 * bleibt das gewichtigste offen; eine Seite aus lauter Zeilen zeigte nichts.
 */
export function releasesNachLage<R extends LageRelease>(
  releases: readonly R[],
  plaene: readonly LagePlan[],
): Array<{ release: R; lage: Lage; zeile: boolean }> {
  const mit = releases.map((release) => ({ release, lage: releaseLage(release, plaene) }))
  const hoechster = Math.max(...mit.map((m) => rang(m.lage)))
  return mit
    .sort((a, b) => rang(b.lage) - rang(a.lage))
    .map((m) => ({ ...m, zeile: rang(m.lage) < 2 && rang(m.lage) < hoechster }))
}
