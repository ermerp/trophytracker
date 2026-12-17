/**
 * Den PlayStation-Zugang eintragen, von Hand oder aus der Zwischenablage
 * (Nachtrag f2m) – ohne React, damit ein Test erreicht, welcher Satz wann
 * dasteht.
 *
 * **Das NPSSO steht in keiner Rückmeldung und in keinem Log:** Die Sätze
 * stammen aus dieser Datei, aus `netz.ts` oder vom Worker, der es auch nicht
 * nennt (`test/keine-lecks.spec.ts`).
 */

import { anfrage, datumMitJahr, fehlersatz } from './api'

export type Rueckmeldung = { art: 'laeuft' | 'gut' | 'schlecht'; text: string }

export async function zugangSenden(text: string): Promise<Rueckmeldung> {
  try {
    const a = await anfrage<{ npssoLaeuftAbUm?: string | null }>('/api/settings/npsso', { methode: 'POST', koerper: { npsso: text } })
    return {
      art: 'gut',
      text: a.npssoLaeuftAbUm
        ? `Zugang geprüft und gespeichert. Gültig bis ${datumMitJahr(a.npssoLaeuftAbUm)}.`
        : 'Zugang geprüft und gespeichert.',
    }
  } catch (f) {
    return { art: 'schlecht', text: fehlersatz(f, 'Der Zugang konnte nicht gespeichert werden.') }
  }
}

/**
 * Was in der Zwischenablage steht, oder warum es kein Zugang ist.
 *
 * Nur das Lesen liegt im `try`: Umschlösse es auch das Senden, hieße ein
 * Netzausfall „Die Zwischenablage ließ sich nicht lesen".
 *
 * Die lose Prüfung entscheidet nur, ob es sich lohnt zu fragen – die
 * verbindliche macht der Worker (`npssoAusText`).
 */
export async function ausZwischenablage(lesen: () => Promise<string>): Promise<{ text: string } | { rueck: Rueckmeldung }> {
  let text: string
  try {
    text = await lesen()
  } catch {
    return { rueck: { art: 'schlecht', text: 'Die Zwischenablage ließ sich nicht lesen. Füge den Text unten von Hand ein.' } }
  }
  if (!/(^|[^A-Za-z0-9])[A-Za-z0-9]{64}([^A-Za-z0-9]|$)/.test(text)) {
    return { rueck: { art: 'schlecht', text: 'In der Zwischenablage stand kein Zugang. Bist du bei PlayStation angemeldet?' } }
  }
  return { text }
}
