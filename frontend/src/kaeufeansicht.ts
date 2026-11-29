import { erledigteListe, type Schritt } from './preisliste'

/**
 * Die Ansicht „Käufe ohne Spiel" (Stufe 18t-b, 7.7) – was dort entschieden
 * wird, ohne React und deshalb testbar (`test/kaeufeansicht.spec.ts`):
 * Schlüssel, Gruppen, Platzhalter an der Stelle einer Zeile, Auswahl,
 * Hauptknopf der Übernahme-Tafel, die Bestätigung und ihr Rückweg.
 *
 * Das Bild steht in `Kaeufe.tsx`, die Ordnung kommt vom Worker
 * (`ordneKaeufe`, „Spiel schon da" zuerst, dann nach Titelschlüssel).
 */

/** Der Ort der Ansicht – Glocke, Einstellungen und Werkzeugliste verweisen dorthin. */
export const KAEUFE_PFAD = '/kaeufe-ohne-spiel'

/** Was die Ansicht von einem Kauf braucht – eine Teilmenge von `KaufOhneSpiel` (`Offenes.tsx`). */
export type KaufFelder = { entitlementId: string; plattform: string; spielDa: ReadonlyArray<unknown> }

/** Ein Kauf heißt bei Sony Berechtigung **und** Plattform – derselbe Schlüssel wie im Worker. */
export const kaufKey = (k: { entitlementId: string; plattform: string }): string => `${k.plattform}|${k.entitlementId}`

/** Höchstens so viele Käufe je Aufruf von Aus- und Einblenden (`KAEUFE_JE_AUFRUF` im Worker). */
export const JE_AUFRUF = 100

/** Eine Liste in Portionen für die Routen, die höchstens `JE_AUFRUF` Käufe nehmen. */
export function inPortionen<T>(liste: readonly T[], groesse = JE_AUFRUF): T[][] {
  const raus: T[][] = []
  for (let i = 0; i < liste.length; i += groesse) raus.push(liste.slice(i, i + groesse))
  return raus
}

// --- Platzhalter: die Zeile bleibt an ihrer Stelle ---------------------------------

/**
 * Was an der Stelle einer Zeile steht, nachdem sie einzeln ausgeblendet oder
 * übernommen wurde – mit Rückgängig, bis die Ansicht verlassen wird. Der
 * Worker nennt die Zeile danach nicht mehr; die Stelle merkt sich deshalb
 * der Platzhalter selbst: hinter welcher Zeile er stand (`nach`, `null` =
 * ganz oben) und, falls die inzwischen fehlt, an welchem Index.
 */
export type Platz<E> = {
  eintrag: E
  nach: string | null
  index: number
} & (
  | { art: 'aus' }
  | {
      art: 'gut'
      text: string
      spielId: number
      /** Der Rückweg; nach einem gescheiterten Schritt nur noch der Rest. */
      schritte: Schritt[]
    }
)

/** Eine Zeile der Liste: ein Kauf, wie der Worker ihn nennt, oder ein Platzhalter. */
export type Zeile<E> = { key: string; eintrag: E; platz: Platz<E> | null }

/**
 * Die Liste mit den Platzhaltern an ihrer Stelle. Nennt der Worker einen
 * Kauf noch, für den ein Platzhalter steht (ein Neuladen kam dem Schreiben
 * zuvor), gilt der Platzhalter – er trägt das Rückgängig.
 */
export function mitPlatzhaltern<E extends KaufFelder>(eintraege: readonly E[], platz: ReadonlyMap<string, Platz<E>>): Zeile<E>[] {
  const zeilen: Zeile<E>[] = eintraege.filter((e) => !platz.has(kaufKey(e))).map((e) => ({ key: kaufKey(e), eintrag: e, platz: null }))
  // In der Reihenfolge ihrer alten Stelle: Wer hinter einem anderen
  // Platzhalter stand, findet ihn dann schon vor.
  const offen = [...platz.entries()].sort(([, a], [, b]) => a.index - b.index)
  for (const [key, p] of offen) {
    const neu: Zeile<E> = { key, eintrag: p.eintrag, platz: p }
    if (p.nach === null) {
      zeilen.splice(0, 0, neu)
      continue
    }
    const vor = zeilen.findIndex((z) => z.key === p.nach)
    zeilen.splice(vor >= 0 ? vor + 1 : Math.min(p.index, zeilen.length), 0, neu)
  }
  return zeilen
}

/** Wo eine Zeile steht – für ihren Platzhalter. */
export function stelleVon<E>(zeilen: readonly Zeile<E>[], key: string): { nach: string | null; index: number } {
  const index = zeilen.findIndex((z) => z.key === key)
  return { nach: index > 0 ? zeilen[index - 1].key : null, index: Math.max(0, index) }
}

/**
 * Die zwei Gruppen (Entscheidung des Nutzers vom 29.11.2026): „Spiel schon
 * da" oben, danach alle anderen. Die Reihenfolge in der Gruppe bleibt die des
 * Workers. Ein Platzhalter bleibt in der Gruppe, in der seine Zeile stand.
 */
export function gruppen<E extends KaufFelder>(zeilen: readonly Zeile<E>[]): { da: Zeile<E>[]; rest: Zeile<E>[] } {
  return {
    da: zeilen.filter((z) => z.eintrag.spielDa.length > 0),
    rest: zeilen.filter((z) => z.eintrag.spielDa.length === 0),
  }
}

/** Was „Offen n" zählt: die Zeilen ohne Platzhalter – ein übernommener oder ausgeblendeter Kauf ist nicht mehr offen. */
export const offeneZahl = (zeilen: readonly Zeile<unknown>[]): number => zeilen.filter((z) => z.platz === null).length

// --- Auswahl -------------------------------------------------------------------------

/** Einen Kauf in die Auswahl nehmen oder herausnehmen. */
export function umschalten(auswahl: ReadonlySet<string>, key: string): Set<string> {
  const neu = new Set(auswahl)
  if (neu.has(key)) neu.delete(key)
  else neu.add(key)
  return neu
}

/** „Alle wählen" – oder „Keinen", wenn schon alle gewählt sind. Nur Zeilen ohne Platzhalter sind wählbar. */
export function alleOderKeiner(auswahl: ReadonlySet<string>, waehlbar: readonly string[]): Set<string> {
  return alleGewaehlt(auswahl, waehlbar) ? new Set() : new Set(waehlbar)
}

export const alleGewaehlt = (auswahl: ReadonlySet<string>, waehlbar: readonly string[]): boolean =>
  waehlbar.length > 0 && waehlbar.every((k) => auswahl.has(k))

/** Die gewählten Käufe als Körper der Routen – in der Reihenfolge der Liste, ohne Platzhalter. */
export function gewaehlteKaeufe<E extends KaufFelder>(zeilen: readonly Zeile<E>[], auswahl: ReadonlySet<string>): Array<{ entitlementId: string; plattform: string }> {
  return zeilen
    .filter((z) => z.platz === null && auswahl.has(z.key))
    .map((z) => ({ entitlementId: z.eintrag.entitlementId, plattform: z.eintrag.plattform }))
}

// --- Kopf der Ansicht ----------------------------------------------------------------

/**
 * „Alle zuerst gesehen am 29.11.2026." – oder die Spanne. `tag` macht aus
 * dem Zeitstempel (UTC) den Tag in der Ortszeit des Geräts – in der Ansicht
 * `datumMitJahr`; hier hereingereicht, damit diese Datei ohne `api.ts`
 * auskommt. Ein Kauf ohne Datum (nur bei ausgeblendeten, die Sony nicht
 * mehr nennt) zählt nicht mit.
 */
export function gesehenText(seit: ReadonlyArray<string | null>, tag: (zeit: string) => string): string | null {
  const zeiten = seit.filter((s): s is string => s !== null).sort()
  const tage = new Set(zeiten.map(tag))
  if (tage.size === 0) return null
  if (tage.size === 1) return zeiten.length === 1 ? `Zuerst gesehen am ${tag(zeiten[0])}.` : `Alle zuerst gesehen am ${tag(zeiten[0])}.`
  return `Zuerst gesehen zwischen ${tag(zeiten[0])} und ${tag(zeiten[zeiten.length - 1])}.`
}

// --- Übernehmen ----------------------------------------------------------------------

/**
 * Der Hauptknopf der Tafel (Entscheidungen des Nutzers vom 29.11.2026):
 *
 * - `ergaenzen` – ein Spiel mit dem Titelschlüssel steht da: „als
 *   PS4-Release zu … ergänzen", leise daneben „als eigenes Spiel".
 * - `eigen` – dasselbe, aber IGDB führt den Kauf als eigenes Spiel
 *   (`zweifel`): Dann ist „als eigenes Spiel" der Hauptknopf, und er öffnet
 *   die IGDB-Auswahl, statt sofort zu übernehmen.
 * - `igdb` – kein Spiel da, oder der Nutzer hat „als eigenes Spiel" gewählt:
 *   die Auswahl wie in der Zuordnung.
 *
 * `zweifel` kennt erst die Kandidaten-Route; solange sie lädt oder IGDB
 * fehlt, bleibt „ergänzen" vorn – es braucht IGDB nicht.
 */
export function hauptwahl(spielDa: number, zweifel: boolean | null, eigenGewaehlt: boolean): 'ergaenzen' | 'eigen' | 'igdb' {
  if (spielDa === 0 || eigenGewaehlt) return 'igdb'
  return zweifel === true ? 'eigen' : 'ergaenzen'
}

/**
 * Der vorgewählte Treffer: der eindeutige, sonst keiner. Was der Nutzer
 * gewählt hat, gilt – auch `null` nach einem Abwählen ist eine Wahl, nur
 * `undefined` heißt „noch nichts gewählt".
 */
export function gewaehlterTreffer(eindeutig: number | null, gewaehlt: number | null | undefined): number | null {
  return gewaehlt === undefined ? eindeutig : gewaehlt
}

/** Was `POST /api/psn/kaeufe/uebernehmen` mit 201 liefert. */
export type UebernahmeAntwort = {
  spielId: number
  spielNeu: boolean
  releaseId: number
  plattform: string
  titel: string
  igdbVerknuepft: boolean
  berechtigungId: number
  listeAngehaengt: string | null
  listenMehrdeutig: number
  absichtenErledigt: ReadonlyArray<{ id: number; art: string; titel: string }>
  aufListe: boolean
}

const plattformText = (p: string) => (p === 'PSVITA' ? 'Vita' : p)

/**
 * Der Satz in der Bestätigung an der Stelle der Zeile; davor steht Sonys
 * Name des Kaufs. Heißt das Spiel genauso, wird der Name nicht wiederholt.
 */
export function uebernommenText(a: UebernahmeAntwort, kaufTitel: string): string {
  const p = plattformText(a.plattform)
  const name = a.titel === kaufTitel ? null : `„${a.titel}"`
  const was = a.spielNeu
    ? a.igdbVerknuepft
      ? name
        ? `als neues Spiel ${name} mit ${p}-Release übernommen`
        : `als neues Spiel mit ${p}-Release übernommen`
      : `ohne IGDB-Eintrag als neues Spiel übernommen`
    : name
      ? `als ${p}-Release zu ${name} ergänzt`
      : `als ${p}-Release ergänzt`
  const teile = [was]
  if (a.listeAngehaengt) teile.push('die Trophäenliste ist angehängt')
  else if (a.listenMehrdeutig > 1) teile.push(`${a.listenMehrdeutig} Trophäenlisten passen – die Zuordnung entscheidet`)
  if (a.absichtenErledigt.length > 0) teile.push(`von der ${erledigteListe(a.absichtenErledigt.map((x) => x.art))} erledigt`)
  return `${teile.join(', ')}.`
}

/**
 * Der Rückweg nach dem Übernehmen – das Muster des Scanners (`scanZurueck`,
 * Nachtrag f1g), ohne eigene Route:
 *
 * 1. **Erledigte Kauf- und Wunscheinträge wieder öffnen** – zuerst, damit ein
 *    Abbruch danach nie einen still erledigten Eintrag ohne Besitz
 *    hinterlässt.
 * 2. **Das Neue wieder weg:** ein neues Spiel samt Release, sonst das
 *    ergänzte Release. Das Löschen nimmt die Berechtigung mit (CASCADE),
 *    gibt eine angehängte Trophäenliste an die Zuordnung zurück und öffnet
 *    den Kauf wieder (`psn_purchase_open.release_id` ist `ON DELETE SET
 *    NULL`, Migration 0043).
 */
export function uebernahmeZurueck(a: UebernahmeAntwort): Schritt[] {
  const schritte: Schritt[] = a.absichtenErledigt.map((x) => ({ methode: 'PATCH', pfad: `/api/plans/${x.id}`, koerper: { status: 'offen' } }))
  schritte.push(a.spielNeu ? { methode: 'DELETE', pfad: `/api/games/${a.spielId}` } : { methode: 'DELETE', pfad: `/api/releases/${a.releaseId}` })
  return schritte
}

// --- Release schon da (Nachtrag 18t-c) -------------------------------------------------

/** Was ein Kandidat der IGDB-Auswahl über die Sammlung sagt (`GET /api/psn/kaeufe/kandidaten`). */
export type KandidatFelder = {
  igdbId: number
  name: string
  spielId: number | null
  /** Das Spiel hat auf der Plattform des Kaufs schon ein Release. */
  releaseDa: { releaseId: number; hatKauf: boolean } | null
}

/** Der Hauptknopf unter der IGDB-Auswahl, mit Erklärung und dem Ziel für die Route. */
export type KandidatKnopf = {
  art: 'vermerken' | 'ergaenzen' | 'neu'
  text: string
  erklaerung: string
  ziel: Record<string, unknown>
}

const LISTE_HAENGT = 'Wartet eine Trophäenliste mit gleichem Titel, wird sie angehängt.'

/**
 * Was der gewählte Kandidat anbietet (Nachtrag 18t-c, Anlass: Sony nennt
 * „AutoChess", die Sammlung hat „Auto Chess" mit PS4-Release):
 *
 * - `vermerken` – das Spiel hat auf der Plattform des Kaufs schon ein
 *   Release: Der Kauf kommt dorthin, nichts wird angelegt. Ein zweites
 *   Release wäre ein `409`.
 * - `ergaenzen` – das Spiel steht da, ohne Release der Plattform.
 * - `neu` – IGDB-Eintrag, den die Sammlung nicht kennt.
 *
 * Nur der gewählte Kandidat entscheidet, nie ein anderer der Liste – eine
 * *Open Beta* trifft auch ein Spiel mit Release (gezählt am 29.11.2026).
 */
export function kandidatKnopf(g: KandidatFelder, plattform: string): KandidatKnopf {
  const p = plattformText(plattform)
  if (g.releaseDa) {
    return {
      art: 'vermerken',
      text: `Kauf am ${p}-Release von ${g.name} vermerken`,
      erklaerung: g.releaseDa.hatKauf
        ? `Das ${p}-Release ist schon als Kauf vermerkt – der Eintrag wird nur erledigt.`
        : 'Das Release ist schon da; es bekommt die Berechtigung „Kauf".',
      ziel: { art: 'vermerken', releaseId: g.releaseDa.releaseId },
    }
  }
  if (g.spielId !== null) {
    return {
      art: 'ergaenzen',
      text: `Als ${p}-Release zu ${g.name} ergänzen`,
      erklaerung: `Ergänzt „${g.name}" um ein ${p}-Release, Berechtigung „Kauf". ${LISTE_HAENGT}`,
      ziel: { art: 'neu', igdbId: g.igdbId },
    }
  }
  return {
    art: 'neu',
    text: 'Als neues Spiel übernehmen',
    erklaerung: `Legt „${g.name}" mit ${p}-Release an, Berechtigung „Kauf". ${LISTE_HAENGT}`,
    ziel: { art: 'neu', igdbId: g.igdbId },
  }
}

/** Die Zeile am Kandidaten, die sagt, wohin der Kauf käme – oder nichts. */
export function kandidatHinweis(g: KandidatFelder, plattform: string): string | null {
  const p = plattformText(plattform)
  if (g.releaseDa) {
    return g.releaseDa.hatKauf
      ? `steht schon in der Sammlung, das ${p}-Release ist als Kauf vermerkt`
      : `steht schon in der Sammlung mit ${p}-Release – der Kauf wird dort vermerkt`
  }
  return g.spielId !== null ? 'steht schon in der Sammlung – das Release kommt dorthin' : null
}

/** Was `POST /api/psn/kaeufe/uebernehmen` mit `ziel.art = 'vermerken'` liefert. */
export type VermerkAntwort = {
  art: 'vermerken'
  spielId: number
  releaseId: number
  plattform: string
  titel: string
  schonKauf: boolean
  /** Nur die NEU angelegte Berechtigung – das Rückgängig entfernt genau diese. */
  berechtigungId: number | null
  markiert: boolean
  absichtenErledigt: ReadonlyArray<{ id: number; art: string; titel: string }>
  aufListe: boolean
}

export const istVermerk = (a: UebernahmeAntwort | VermerkAntwort): a is VermerkAntwort => 'art' in a && a.art === 'vermerken'

/** Der Satz in der Bestätigung nach dem Vermerken; davor steht Sonys Name des Kaufs. */
export function vermerktText(a: VermerkAntwort, kaufTitel: string): string {
  const p = plattformText(a.plattform)
  const von = a.titel === kaufTitel ? '' : ` von „${a.titel}"`
  const teile = [a.schonKauf ? `war am ${p}-Release${von} schon als Kauf vermerkt – erledigt` : `als Kauf am ${p}-Release${von} vermerkt`]
  if (a.absichtenErledigt.length > 0) teile.push(`von der ${erledigteListe(a.absichtenErledigt.map((x) => x.art))} erledigt`)
  return `${teile.join(', ')}.`
}

/**
 * Der Rückweg nach dem Vermerken – das Release bleibt, es stand schon da:
 *
 * 1. erledigte Kauf- und Wunscheinträge wieder öffnen (zuerst, wie beim
 *    Übernehmen: Ein Abbruch danach hinterlässt nie einen still erledigten
 *    Eintrag ohne Besitz);
 * 2. `POST /api/psn/kaeufe/zuruecknehmen` – entfernt die beim Vermerken neu
 *    angelegte Berechtigung (`null`: keine) und öffnet den Kauf wieder.
 */
export function vermerkZurueck(a: VermerkAntwort, kauf: { entitlementId: string; plattform: string }): Schritt[] {
  const schritte: Schritt[] = a.absichtenErledigt.map((x) => ({ methode: 'PATCH', pfad: `/api/plans/${x.id}`, koerper: { status: 'offen' } }))
  schritte.push({
    methode: 'POST',
    pfad: '/api/psn/kaeufe/zuruecknehmen',
    koerper: { entitlementId: kauf.entitlementId, plattform: kauf.plattform, berechtigungId: a.berechtigungId },
  })
  return schritte
}

/** Text und Rückweg der Bestätigung an der Stelle der Zeile – für beide Antworten der Route. */
export function bestaetigung(
  a: UebernahmeAntwort | VermerkAntwort,
  kauf: { entitlementId: string; plattform: string; titel: string },
): { text: string; spielId: number; schritte: Schritt[] } {
  return istVermerk(a)
    ? { text: vermerktText(a, kauf.titel), spielId: a.spielId, schritte: vermerkZurueck(a, kauf) }
    : { text: uebernommenText(a, kauf.titel), spielId: a.spielId, schritte: uebernahmeZurueck(a) }
}
