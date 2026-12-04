/**
 * Wann die Einstellungen den stillen Satz zu Sonys NPSSO-Datum zeigen
 * (Nachtrag 18m-c) – ohne React und ohne `api.ts`, damit ein Test die
 * Bedingung erreicht.
 *
 * Sony nennt beim Eintragen ein Ablaufdatum des NPSSO. Der Zugang hält
 * darüber hinaus: Die Kette läuft über den Refresh-Token weiter, und Sony
 * verschiebt dessen Frist bei der nächtlichen Erneuerung. Wer nach Sonys
 * Datum noch „Verbunden" liest, soll sehen, warum – ohne Vorhersage, wann es
 * endet (Entscheidung des Nutzers vom 04.12.2026). Den echten Ablauf meldet
 * der Status `abgelaufen`.
 *
 * Nur, wenn alle Angaben da sind: Zugang läuft, Sonys Datum ist vorbei, und
 * die Frist des Refresh-Tokens ist bekannt. Fehlt eine, steht nichts da – nie
 * eine erfundene Angabe. Liegt Sonys Datum noch vorn, sagt das schon die Zeile
 * „Sony nennt als Frist".
 */

export type ZugangStand = {
  eingerichtet: boolean
  status: string | null
  npssoLaeuftAbUm: string | null
  refreshLaeuftAbUm: string | null
}

/** UTC aus D1 („YYYY-MM-DD HH:MM:SS") oder ISO – wie `alsDatum` in api.ts. */
function zeit(wert: string): number {
  return new Date(wert.replace(' ', 'T') + (/Z|[+-]\d\d:\d\d$/.test(wert) ? '' : 'Z')).getTime()
}

/** Die beiden Daten für den Satz, oder null, wenn er nicht dasteht. */
export function zugangHaeltWeiter(
  zugang: ZugangStand,
  jetzt = new Date(),
): { sonyAm: string; refreshAm: string } | null {
  if (!zugang.eingerichtet || zugang.status === 'abgelaufen') return null
  const { npssoLaeuftAbUm: sonyAm, refreshLaeuftAbUm: refreshAm } = zugang
  if (!sonyAm || !refreshAm) return null
  const sony = zeit(sonyAm)
  if (Number.isNaN(sony) || Number.isNaN(zeit(refreshAm))) return null
  return sony < jetzt.getTime() ? { sonyAm, refreshAm } : null
}
