/**
 * Die Logik der Preisliste (Nachtrag f2e) – ohne React und ohne `api.ts`,
 * damit ein Test sie erreicht. Dasselbe Muster wie `vergleich.ts`.
 *
 * Wunschliste, Kaufliste und Lücken zeigen seit dem 27.11.2026 nur noch
 * Zeilen (Entscheidung des Nutzers, am Prototyp abgenommen): Cover, Titel,
 * eine Meta-Zeile, rechts die Preise, dahinter ein Menü „⋯". Was in der
 * Zeile steht und was das Menü anbietet, entscheidet sich hier:
 *
 * - **Sortierwert:** Die Meta-Zeile nennt den Wert, nach dem gerade sortiert
 *   wird – sonst sieht man der Reihenfolge nicht an, warum sie so ist.
 * - **Menü je Art und Status:** „erledigt" gibt es für Wunsch und Kauf nicht
 *   mehr als Handgriff (Entscheidung des Nutzers vom 27.11.2026) – ein Wunsch
 *   oder Kauf erledigt sich durch das Erfassen einer Disc oder Berechtigung.
 * - **Rückgängig nach dem Erfassen:** stellt den Stand davor vollständig her,
 *   auch was der Worker nebenbei geändert hat (Regel in CLAUDE.md).
 */

import type { LueckenSortierung, Sortierung } from './vergleich'

// --- Sortierwert -------------------------------------------------------------

/** „Wertung 94", „erscheint 12.3.2027", „2019" – `vor` ist die leise Beschriftung, `wert` der betonte Teil.
 * `fehlt` nimmt einem „unbekannt" die Betonung (Sammlung, Nachtrag f2n); die Preislisten setzen es nicht. */
export type Sortierwert = { vor: string | null; wert: string; fehlt?: boolean }

export type SortierwertFelder = {
  spieler: number | null
  kritik: number | null
  erscheinungsdatum: string | null
  /** Angekündigt: Dann zählt der Tag, nicht das Jahr. */
  angekuendigt: boolean
}

/** „2027-03-12" → „12.3.2027", ohne Gebietsschema – das Datum ist ein Tag, keine Uhrzeit. */
export function tagDatum(iso: string): string {
  const [j, m, t] = iso.slice(0, 10).split('-')
  return `${Number(t)}.${Number(m)}.${j}`
}

export function releaseWert(f: Pick<SortierwertFelder, 'erscheinungsdatum' | 'angekuendigt'>): Sortierwert {
  if (f.angekuendigt) return { vor: 'erscheint', wert: f.erscheinungsdatum ? tagDatum(f.erscheinungsdatum) : 'unbekannt' }
  // Ohne Datum steht „unbekannt" ausgeschrieben, nie ein Strich (Abschnitt 3) –
  // und mit Beschriftung, sonst wüsste niemand, WAS unbekannt ist.
  return f.erscheinungsdatum ? { vor: null, wert: f.erscheinungsdatum.slice(0, 4) } : { vor: 'erschienen', wert: 'unbekannt' }
}

export const wertungsWert = (f: Pick<SortierwertFelder, 'spieler'>): Sortierwert => ({ vor: 'Wertung', wert: f.spieler === null ? 'unbekannt' : String(f.spieler) })

export const kritikWert = (f: Pick<SortierwertFelder, 'kritik'>): Sortierwert => ({ vor: 'Kritik', wert: f.kritik === null ? 'unbekannt' : String(f.kritik) })

/**
 * Was die Meta-Zeile einer Wunsch- oder Kaufzeile nennt. Bei Titel, Favorit,
 * „zuletzt angelegt" und Gebrauchtpreis ist das die Spielerwertung – den
 * Preis zeigt die Zeile ohnehin rechts, und ein Titel ist kein Wert.
 */
export function sortierwert(sortierung: Sortierung, f: SortierwertFelder): Sortierwert {
  if (sortierung === 'kritik') return kritikWert(f)
  if (sortierung === 'release') return releaseWert(f)
  return wertungsWert(f)
}

/**
 * Dasselbe für eine Lücke. Bei Titel, Preis und Fortschritt steht **nichts**
 * zusätzlich da: Fortschritt und Preis stehen schon in der Zeile, und so
 * bleibt sie wie im abgenommenen Prototyp (Plattform · Prozent · Zustand).
 */
export function lueckenSortierwert(sortierung: LueckenSortierung, f: SortierwertFelder): Sortierwert | null {
  if (sortierung === 'wertung') return wertungsWert(f)
  if (sortierung === 'kritik') return kritikWert(f)
  if (sortierung === 'release') return releaseWert(f)
  return null
}

// --- Preise ------------------------------------------------------------------

/**
 * Ob die Zeile einen Digitalpreis trägt. Für PS3 und Vita fragt der Store
 * gar nicht (`OHNE_WEBSTORE` im Worker, 7.4) – dort ist der Preis nicht
 * unbekannt, sondern nicht vorgesehen, und es steht **nichts** da (Regel
 * „was eine Quelle nicht erhebt, steht gar nicht da", Abschnitt 3). Ein
 * Freitext ohne Plattform hat kein Release und damit auch keinen.
 */
export function digitalVorgesehen(plattform: string | null): boolean {
  return plattform === 'PS4' || plattform === 'PS5'
}

/** Der Rabatt in ganzen Prozent („−65 %"), nur im Angebot und nur gegen einen höheren Grundpreis. */
export function rabattProzent(preisCents: number, grundpreisCents: number | null, imAngebot: boolean): number | null {
  if (!imAngebot || grundpreisCents === null || grundpreisCents <= preisCents) return null
  return Math.round((100 * (grundpreisCents - preisCents)) / grundpreisCents)
}

// --- Menü ----------------------------------------------------------------------

export type MenueAktion =
  | 'aufKaufliste'
  | 'kauflisteAnsehen'
  | 'disc'
  | 'digital'
  | 'favorit'
  | 'plattform'
  | 'angebot'
  | 'angeboteVerworfen'
  | 'verworfen'
  | 'oeffnen'
  | 'entfernen'
  | 'nichtGewuenscht'
  | 'wiederZeigen'

/** Die Zeichen des Menüs – eine Teilmenge von `ZEICHEN` in `Symbole.tsx`. */
export type MenueZeichen = 'wagen' | 'disc' | 'wolke' | 'stern' | 'stift' | 'kreuz' | 'oeffnen' | 'muell' | 'luecke'

export type MenueEintrag = {
  aktion: MenueAktion
  /** Der Text im Menü. */
  text: string
  zeichen: MenueZeichen
  /**
   * Die Hauptaktion: am Desktop als Pillen-Knopf in der Zeile (`knopf` ist
   * dann ihr Text), am Handy der oberste Menüeintrag.
   */
  haupt?: { knopf: string; ruhend?: boolean }
  /** Nur am Handy im Menü – am Desktop steht der Eintrag als Knopf in der Zeile. */
  nurHandy?: boolean
  /** Rot und unten – das, was nicht zurückkommt. */
  gefahr?: boolean
  /** Eine Trennlinie davor. */
  trenner?: boolean
  /** Die Trennlinie nur am Handy: Am Desktop stünde sie sonst ganz oben, über nichts. */
  trennerNurHandy?: boolean
}

/** Aus Gruppen eine Liste: Die erste Zeile jeder weiteren Gruppe trägt die Trennlinie. */
function gruppiert(gruppen: ReadonlyArray<ReadonlyArray<MenueEintrag | null | false>>): MenueEintrag[] {
  const voll = gruppen.map((g) => g.filter((e): e is MenueEintrag => Boolean(e))).filter((g) => g.length > 0)
  return hauptNurAmHandy(voll.flatMap((g, i) => g.map((e, j) => (i > 0 && j === 0 ? { ...e, trenner: true } : e))))
}

/**
 * Die Hauptaktion steht am Desktop als Knopf in der Zeile, im Menü stünde sie
 * doppelt (Entscheidung des Nutzers vom 27.11.2026) – dort also nur am Handy.
 * Beginnt danach eine neue Gruppe, gilt ihre Trennlinie ebenso nur am Handy.
 * Ist sie der einzige Eintrag, fällt am Desktop das ganze Menü weg
 * (`menueNurHandy`).
 */
function hauptNurAmHandy(liste: MenueEintrag[]): MenueEintrag[] {
  if (liste.length === 0 || !liste[0].haupt) return liste
  const [haupt, naechster, ...rest] = liste
  if (!naechster) return [{ ...haupt, nurHandy: true }]
  return [{ ...haupt, nurHandy: true }, naechster.trenner ? { ...naechster, trennerNurHandy: true } : naechster, ...rest]
}

/**
 * Ob das Menü am Desktop leer wäre, weil alles darin schon als Knopf in der
 * Zeile steht (Lücke unter „Nicht gewünscht"). Dann bleibt „⋯" dort unsichtbar – als
 * Platz, damit die Zeilen ausgerichtet bleiben.
 */
export function menueNurHandy(menue: readonly MenueEintrag[]): boolean {
  return menue.length > 0 && menue.every((e) => e.nurHandy)
}

/**
 * Das Gebrauchtangebot, für das Menü der Zeile und das am Preis im
 * Spieldetail (Entscheidung des Nutzers vom 14.12.2026, Nachtrag f2j):
 *
 * - **Verwerfen geschieht direkt**, mit „Rückgängig" an der Meldung. Ansehen
 *   lässt sich das Angebot vorher über den verlinkten Preis. Ohne
 *   eBay-Kennung kein Eintrag – die Sperrliste braucht etwas, worauf sie zeigt.
 * - **„Verworfene Angebote (n)"** öffnet die Liste zum Zurücknehmen, auch
 *   neben dem Verwerfen. Ohne sie stünde „unbekannt" da, WEIL du entschieden
 *   hast, und keine Rücknahme (Stufe 20h).
 */
export function angebotEintraege(itemId: string | null, verworfen: number): MenueEintrag[] {
  const liste: MenueEintrag[] = []
  if (itemId !== null) liste.push({ aktion: 'angebot', text: 'Gebrauchtangebot verwerfen', zeichen: 'disc' })
  if (verworfen > 0) liste.push({ aktion: 'angeboteVerworfen', text: `Verworfene Angebote (${verworfen})`, zeichen: 'oeffnen' })
  return liste
}

export type PlanMenueFelder = {
  art: 'wunsch' | 'kauf'
  status: 'offen' | 'erledigt' | 'verworfen'
  favorit: boolean
  releaseId: number | null
  spielId: number | null
  plattform: string | null
  /** Offener Kaufeintrag am selben Ziel (nur Wunsch). */
  aufKaufliste: number | null
  angebotItemId: string | null
  angebotVerworfen: number
}

/**
 * Das Menü einer Wunsch- oder Kaufzeile.
 *
 * - Wunsch offen: auf die Kaufliste (oder der Verweis, dass er dort steht),
 *   Disc und digital erfassen, Favorit, Plattform, Angebot, verwerfen, entfernen.
 * - Kauf offen: Disc erfassen als Hauptaktion, sonst dasselbe.
 * - Erledigt oder verworfen: wieder öffnen, entfernen.
 *
 * Erfassen braucht ein Release; ein alter Freitext-Eintrag hat keines und
 * bekommt die Einträge nicht. Die Plattform braucht ein Spiel.
 */
export function planMenue(e: PlanMenueFelder): MenueEintrag[] {
  const entfernen: MenueEintrag = { aktion: 'entfernen', text: 'Entfernen', zeichen: 'muell', gefahr: true }
  if (e.status !== 'offen') {
    return gruppiert([[{ aktion: 'oeffnen', text: 'Wieder öffnen', zeichen: 'oeffnen', haupt: { knopf: 'wieder öffnen' } }], [entfernen]])
  }
  const mitRelease = e.releaseId !== null
  const disc: MenueEintrag = { aktion: 'disc', text: 'Disc erfassen', zeichen: 'disc' }
  const digital: MenueEintrag = { aktion: 'digital', text: 'Digital erfassen …', zeichen: 'wolke' }
  const haupt: MenueEintrag | null =
    e.art === 'wunsch'
      ? e.aufKaufliste !== null
        ? { aktion: 'kauflisteAnsehen', text: 'Steht auf der Kaufliste', zeichen: 'wagen', haupt: { knopf: 'auf der Kaufliste', ruhend: true } }
        : { aktion: 'aufKaufliste', text: 'Auf die Kaufliste', zeichen: 'wagen', haupt: { knopf: 'auf die Kaufliste' } }
      : mitRelease
        ? { ...disc, haupt: { knopf: 'Disc erfassen' } }
        : null
  return gruppiert([
    [
      haupt,
      e.art === 'wunsch' && mitRelease && disc,
      mitRelease && digital,
      { aktion: 'favorit', text: e.favorit ? 'Favorit entfernen' : 'Als Favorit markieren', zeichen: 'stern' },
      e.spielId !== null && {
        aktion: 'plattform',
        text: e.plattform ? `Plattform ändern (${e.plattform === 'PSVITA' ? 'Vita' : e.plattform})` : 'Plattform wählen',
        zeichen: 'stift',
      },
    ],
    [
      ...(mitRelease ? angebotEintraege(e.angebotItemId, e.angebotVerworfen) : []),
      { aktion: 'verworfen', text: 'Verwerfen', zeichen: 'kreuz' },
    ],
    [entfernen],
  ])
}

export type LueckeMenueFelder = {
  verworfen: boolean
  /** Offener Kaufeintrag am Release (Nachtrag f2m); fehlt das Feld (Offline-Cache von vorher), gilt „keiner bekannt". */
  aufKaufliste?: number | null
  angebotItemId: string | null
  angebotVerworfen: number
}

/**
 * Das Menü einer Lücke: auf die Kaufliste, Disc erfassen, physisch
 * nicht gewünscht, Gebrauchtangebot. Unter „Nicht gewünscht" gibt es nur
 * den Weg zurück. Entfernen gibt es nicht – eine Lücke ist eine Tatsache, keine
 * Absicht (5.3).
 *
 * Steht sie schon auf der Kaufliste (Nachtrag f2m), entfallen „auf die
 * Kaufliste" und „physisch nicht gewünscht": Beides beantwortete der Worker
 * mit 409, und das zweite widerspräche dem offenen Kauf.
 */
export function lueckeMenue(l: LueckeMenueFelder): MenueEintrag[] {
  if (l.verworfen) {
    // Der Knopf ist kürzer als der Menüeintrag: Seine Spalte am Desktop ist
    // 11 rem breit, der volle Text ragte über den Gebrauchtpreis.
    return hauptNurAmHandy([{ aktion: 'wiederZeigen', text: 'Wieder als Lücke zeigen', zeichen: 'luecke', haupt: { knopf: 'als Lücke zeigen' } }])
  }
  const aufListe = (l.aufKaufliste ?? null) !== null
  return gruppiert([
    [
      !aufListe && { aktion: 'aufKaufliste', text: 'Auf die Kaufliste', zeichen: 'wagen', haupt: { knopf: 'auf die Kaufliste' } },
      { aktion: 'disc', text: 'Disc erfassen', zeichen: 'disc' },
    ],
    [!aufListe && { aktion: 'nichtGewuenscht', text: 'Physisch nicht gewünscht', zeichen: 'kreuz' }, ...angebotEintraege(l.angebotItemId, l.angebotVerworfen)],
  ])
}

// --- Erfassen und Rückgängig ------------------------------------------------------

/** Ein Schreibzugriff des Rückwegs, in der Reihenfolge der Liste auszuführen. */
export type Schritt = { methode: 'PATCH' | 'DELETE' | 'POST'; pfad: string; koerper?: Record<string, unknown> }

export type Erfasst = {
  besitz: 'disc' | 'digital'
  /** Id des Exemplars bzw. der Berechtigung. */
  id: number
  releaseId: number
  /** Was der Worker beim Erfassen erledigt hat (`absichtenErledigen`). */
  absichtenErledigt: ReadonlyArray<{ id: number }>
  /** Nur bei der Disc: Der Worker hat die Disc-Fassung von „unbekannt" auf „ja" gesetzt. */
  physischStatusGesetzt?: boolean
}

/**
 * Der Rückweg nach dem Erfassen – der Stand vor der Aktion, auch das, was der
 * Worker nebenbei geändert hat:
 *
 * 1. **Die erledigten Absichten wieder öffnen.** Zuerst, wie im Scanner: Geht
 *    danach etwas schief, steht der Eintrag offen und die Disc noch da – die
 *    Liste zeigt das als „im Besitz". Andersherum wäre der Eintrag still
 *    erledigt, ohne dass etwas im Regal steht.
 * 2. **Disc bzw. Berechtigung löschen.**
 * 3. **Die Disc-Fassung zurück auf „unbekannt"**, wenn das Erfassen sie
 *    gesetzt hat. Das Löschen der Disc fasst sie absichtlich nicht an
 *    (`deletePhysicalCopy`), also muss es hier geschehen – zuletzt, weil ein
 *    gescheiterter Schritt dann nur eine belegte Disc-Fassung zurücklässt.
 *
 * Die Disc-Fassung kommt damit auf „unbekannt" und `physical_source` auf
 * NULL zurück; `physical_checked_at` steht danach aber auf jetzt statt auf
 * dem alten Stempel (`releaseAendern`) – der IGDB-Schritt kommt dadurch erst
 * nach seiner Frist wieder vorbei.
 */
export function erfassenZurueck(e: Erfasst): Schritt[] {
  const schritte: Schritt[] = e.absichtenErledigt.map((a) => ({ methode: 'PATCH', pfad: `/api/plans/${a.id}`, koerper: { status: 'offen' } }))
  schritte.push({ methode: 'DELETE', pfad: e.besitz === 'disc' ? `/api/physical-copies/${e.id}` : `/api/digital-entitlements/${e.id}` })
  if (e.besitz === 'disc' && e.physischStatusGesetzt === true) {
    schritte.push({ methode: 'PATCH', pfad: `/api/releases/${e.releaseId}`, koerper: { discFassung: 'unbekannt' } })
  }
  return schritte
}

/**
 * Der Rückweg nach „gibt es nicht" unter „Disc unklar": Wird die Disc-Fassung
 * „nein", erledigt der Worker Kauf und Wunsch, die ein Kauf oder gespieltes
 * PS Plus erfüllt (f1p). Wie in `erfassenZurueck` gehen zuerst die Einträge
 * wieder auf, dann die Disc-Fassung zurück.
 */
export function discFassungZurueck(releaseId: number, absichtenErledigt: ReadonlyArray<{ id: number }>): Schritt[] {
  return [
    ...absichtenErledigt.map((a): Schritt => ({ methode: 'PATCH', pfad: `/api/plans/${a.id}`, koerper: { status: 'offen' } })),
    { methode: 'PATCH', pfad: `/api/releases/${releaseId}`, koerper: { discFassung: 'unbekannt' } },
  ]
}

/**
 * Was die Meldeleiste zeigt (Nachtrag f2m) – immer nur eines. Ein Fehler geht
 * vor: Er ist das Ergebnis der letzten Aktion.
 */
export type Leistenmeldung = { art: 'fehler' | 'stand'; text: string; zurueck: 'rueckweg' | 'eben' | null }

export function leistenmeldung(m: {
  fehler: string | null
  rueckweg: { text: string; schritte: readonly unknown[] } | null
  eben: string | null
}): Leistenmeldung | null {
  if (m.fehler) return { art: 'fehler', text: m.fehler, zurueck: null }
  // Ohne Schritte ist es eine Folgemeldung: Es gibt nichts zurückzunehmen.
  if (m.rueckweg) return { art: 'stand', text: m.rueckweg.text, zurueck: m.rueckweg.schritte.length > 0 ? 'rueckweg' : null }
  if (m.eben) return { art: 'stand', text: m.eben, zurueck: 'eben' }
  return null
}

/** Was `POST /api/sync/markt/verwerfen` und die Rücknahme antworten; `meldung` heißt: eBay gab keinen neuen Preis. */
export type AngebotAntwort = { meldung?: string }

/** Ein Angebot verwerfen – als Schritt, damit Liste und Spieldetail denselben Aufruf machen. */
export function angebotVerwerfen(releaseId: number, itemId: string): Schritt {
  return { methode: 'POST', pfad: '/api/sync/markt/verwerfen', koerper: { releaseId, itemId } }
}

/**
 * Der Rückweg dazu: Der Worker nimmt die Kennung von der Sperrliste, bringt
 * eine dabei entfallene Preismeldung zurück und fragt das Release neu ab.
 */
export function angebotZuruecknehmen(releaseId: number, itemId: string): Schritt {
  return { methode: 'POST', pfad: '/api/sync/markt/verwerfen/ruecknahme', koerper: { releaseId, itemId } }
}

/**
 * Die Entscheidung steht fest, auch wenn eBay nicht geantwortet hat – dann
 * nennt der Satz den Grund, warum noch der alte Preis dasteht.
 */
export function mitMarktmeldung(satz: string, antwort: AngebotAntwort | null | undefined): string {
  return antwort?.meldung ? `${satz} Noch kein neuer Preis: ${antwort.meldung}` : satz
}

/** Welche Liste der Worker erledigt hat – „Wunsch- und Kaufliste", „Kaufliste" oder „Wunschliste". */
export function erledigteListe(arten: Iterable<string>): string {
  const a = new Set(arten)
  return a.has('wunsch') && a.has('kauf') ? 'Wunsch- und Kaufliste' : a.has('kauf') ? 'Kaufliste' : 'Wunschliste'
}

/**
 * Die Meldung nach dem Ändern der Disc-Fassung im Spieldetail (Nachtrag f1p):
 * Wird sie „nein", erledigt der Worker Kauf und Wunsch, die ein Kauf oder
 * gespieltes PS Plus am Release erfüllt – das sagt die Meldung.
 */
export function discFassungMeldung(erledigt: ReadonlyArray<{ art: string }>): string {
  return erledigt.length > 0
    ? `Disc-Fassung gespeichert. Von der ${erledigteListe(erledigt.map((x) => x.art))} erledigt.`
    : 'Disc-Fassung gespeichert.'
}

/** „„Titel": Disc erfasst, von der Kaufliste erledigt." – die Meldung neben „Rückgängig". */
export function erfasstText(titel: string, was: string, erledigt: ReadonlyArray<{ art: string }>): string {
  const rest = erledigt.length > 0 ? `, von der ${erledigteListe(erledigt.map((x) => x.art))} erledigt` : ''
  return `„${titel}": ${was} erfasst${rest}.`
}

// --- Kopfzeilen ------------------------------------------------------------------

export type WunschKopfFelder = { status: string; aufKaufliste: number | null; store: { imAngebot: boolean } | null }

/**
 * „57 Wünsche · 14 im Angebot · 4 auf der Kaufliste" – gezählt über die
 * geladenen Einträge; „im Angebot" und „auf der Kaufliste" nur über die
 * offenen. Teile mit 0 fallen weg.
 */
export function wunschKopf(eintraege: readonly WunschKopfFelder[]): { anzahl: string; teile: string[] } {
  const offen = eintraege.filter((e) => e.status === 'offen')
  const angebot = offen.filter((e) => e.store?.imAngebot === true).length
  const kauf = offen.filter((e) => e.aufKaufliste !== null).length
  const teile: string[] = []
  if (angebot > 0) teile.push(`${angebot} im Angebot`)
  if (kauf > 0) teile.push(`${kauf} auf der Kaufliste`)
  return { anzahl: `${eintraege.length} ${eintraege.length === 1 ? 'Wunsch' : 'Wünsche'}`, teile }
}

/** „7 Einträge" – „1 Eintrag". */
export const eintraegeText = (n: number) => `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}`

// --- Lücken: Kategorien (Nachtrag f2o) --------------------------------------------

/** Die drei Kategorien der Lücken-Ansicht; `verworfen` heißt dort „Nicht gewünscht". */
export type LueckenAnsicht = 'belegt' | 'unklar' | 'verworfen'

/** Die URL-Parameter, die eine Kategorie tragen. Sie sind kein Filter: „zurücksetzen" lässt sie stehen. */
export const LUECKEN_PARAMETER = ['unbekannte', 'verworfene'] as const

/**
 * Die Kategorie aus der URL; ohne Parameter „Disc belegt". Stehen beide da,
 * gilt `unbekannte`: So eine URL stammt von vor f2o, als `verworfene` nur ein
 * Filter innerhalb von „Disc unklar" war – der Link führt weiter dorthin.
 */
export function lueckenAnsicht(params: URLSearchParams): LueckenAnsicht {
  if (params.get('unbekannte') === '1') return 'unklar'
  if (params.get('verworfene') === '1') return 'verworfen'
  return 'belegt'
}

/** Die URL-Parameter nach dem Umschalten: genau eine Kategorie, alles Übrige bleibt. */
export function lueckenParameter(params: URLSearchParams, ziel: LueckenAnsicht): URLSearchParams {
  const neu = new URLSearchParams(params)
  for (const p of LUECKEN_PARAMETER) neu.delete(p)
  if (ziel === 'unklar') neu.set('unbekannte', '1')
  if (ziel === 'verworfen') neu.set('verworfene', '1')
  return neu
}

/**
 * Teilt die Antwort von `/api/gaps?unbekannte=1&verworfene=1` auf: Jede Zeile
 * steht in genau einer Kategorie, Verworfenes nur unter `verworfen` – auch
 * das mit unbekannter Disc-Fassung. Die Länge ist die Zahl am Umschalter.
 */
export function lueckenAufteilen<L extends { verworfen: boolean }>(antwort: {
  luecken: readonly L[]
  moeglich: readonly L[]
}): Record<LueckenAnsicht, L[]> {
  return {
    belegt: antwort.luecken.filter((l) => !l.verworfen),
    unklar: antwort.moeglich.filter((l) => !l.verworfen),
    verworfen: [...antwort.luecken, ...antwort.moeglich].filter((l) => l.verworfen),
  }
}

/** Der Satz, wenn eine Kategorie nichts zeigt. `gefiltert`: Suche oder Preisfilter grenzen ein. */
export function lueckenLeertext(ansicht: LueckenAnsicht, l: { gefiltert: boolean; verworfene: number }): string {
  if (l.gefiltert) return 'Nichts passt zum Filter.'
  if (ansicht === 'unklar') return 'Nichts offen.'
  if (ansicht === 'verworfen') {
    return 'Noch nichts ausgewählt. „Physisch nicht gewünscht" im Menü „⋯" unter „Disc belegt" legt ein Spiel hierher.'
  }
  return l.verworfene > 0
    ? 'Keine Lücken offen. Was du nicht als Disc willst, steht unter „Nicht gewünscht".'
    : 'Keine Lücken. Lücke ist ein digital gespieltes Release, dessen Disc-Fassung belegt ist und das nicht im Regal steht.'
}

// --- Lücken: Disc unklar ---------------------------------------------------------

export type BefundFelder = { titel: string; marktRohangebote: number | null }

/**
 * Die eindeutigen Fälle zuerst: erst „eBay kennt nichts" (0 Rohangebote),
 * dann das Ungeprüfte, dann das mit Angeboten ohne klare Zuordnung. So steht
 * oben, was sich in einem Klick entscheiden lässt.
 */
export function nachBefund<L extends BefundFelder>(zeilen: readonly L[]): L[] {
  const rang = (l: L) => (l.marktRohangebote === 0 ? 0 : l.marktRohangebote === null ? 1 : 2)
  return [...zeilen].sort((a, b) => rang(a) - rang(b) || a.titel.localeCompare(b.titel, 'de'))
}

// --- Preisfilter (Nachtrag f2e-c) ------------------------------------------------

/**
 * „mit Gebrauchtpreis", „mit Digitalpreis", „im Angebot" – Wunsch des Nutzers
 * vom 27.11.2026. Die Filter grenzen **gemeinsam** ein: Wer zwei setzt, sieht
 * nur Zeilen, auf die beide zutreffen (anders als die Plattformen, die
 * einander ergänzen). „im Angebot" heißt nur der Store, nicht eBay
 * (Entscheidung des Nutzers vom 27.11.2026) – ein Gebrauchtangebot hat keinen
 * Grundpreis, gegen den es ein Angebot wäre.
 *
 * Gefiltert wird im Browser: Die Listen bringen ihre Preise ohnehin mit, so
 * kostet der Filter keine Abfrage und keine gelesene Zeile.
 */
export const PREIS_FILTER = ['gebraucht', 'digital', 'angebot'] as const
export type PreisFilter = (typeof PREIS_FILTER)[number]

export const PREIS_FILTER_TEXT: Record<PreisFilter, string> = {
  gebraucht: 'mit Gebrauchtpreis',
  digital: 'mit Digitalpreis',
  angebot: 'im Angebot',
}

/** Der URL-Parameter `preis` (kommagetrennt); Unbekanntes fällt still weg, wie bei den Plattformen. */
export function preisFilterAusParam(roh: string | null): Set<PreisFilter> {
  const erlaubt = PREIS_FILTER as readonly string[]
  return new Set((roh ?? '').split(',').filter((w): w is PreisFilter => erlaubt.includes(w)))
}

export type PreisFilterFelder = { gebrauchtCents: number | null; store: { imAngebot: boolean } | null }

/** Ob eine Zeile alle gesetzten Preisfilter erfüllt; ohne Filter immer. */
export function passtZuPreis(f: PreisFilterFelder, filter: ReadonlySet<PreisFilter>): boolean {
  if (filter.has('gebraucht') && f.gebrauchtCents === null) return false
  if (filter.has('digital') && f.store === null) return false
  if (filter.has('angebot') && f.store?.imAngebot !== true) return false
  return true
}
