/**
 * Die Läufe, die ein Knopf der Automatik antreibt (Nachtrag f2m) – ohne
 * React, damit ein Test erreicht, was nach einem Fehler dasteht.
 *
 * Ein Aufruf des Workers schafft nur eine Portion, deshalb ruft die
 * Oberfläche nach, bis nichts mehr offen ist. **Endet ein Lauf mit einem
 * Fehler, verschwindet der Fortschrittstext:** „Abruf: 200 von 431 Titeln …"
 * neben einer Fehlermeldung liest sich, als liefe es weiter.
 *
 * Nicht über `anfrage` (api.ts): `/api/sync` und `/api/sync/besitz` antworten
 * bei einem Fehler mit 502 und dem Grund in `meldung`, den `anfrage` nicht
 * kennt – aus ihm würde „HTTP 502".
 */

import { holen } from './netz'

export type Laufstand = { fortschritt: string | null; meldung: string | null }
type Zeigen = (stand: Laufstand) => void

type SyncAntwort = {
  status: 'erfolg' | 'laufend' | 'fehler'
  phase: 'abruf' | 'normalisierung'
  offset: number
  seitenGeholt: number
  titlesSeen: number | null
  offeneSeiten?: number
  vorbelegt?: number
  eingereiht?: number
  eingereihtNachGrund?: { erstimport: number; neueTrophaeen: number; dlcErweitert: number }
  weiter: boolean
  meldung?: string
  /** Fehlversuche an derselben Seite, wenn dieser Aufruf einen hatte (Stufe 18e). */
  fehlversuche?: number
}

/** Was POST /api/sync/besitz zurückgibt (Stufe 18e). */
type BesitzAntwort = {
  status: 'erfolg' | 'fehler'
  geholt: number
  kauf: number
  plus: number
  entfallen: number
  erledigt?: number
  weiter: boolean
  meldung?: string
  fehler?: string
}

/** Ein POST ohne Körper. Wirft mit deutschem Satz, wenn keine Antwort oder die Anmeldeseite kommt. */
async function post<T>(pfad: string): Promise<{ ok: boolean; daten: T }> {
  const antwort = await holen(pfad, { method: 'POST' })
  if (!(antwort.headers.get('content-type') ?? '').includes('json')) {
    throw new Error(antwort.ok ? 'Anmeldung abgelaufen – bitte die Seite neu laden.' : `Der Server antwortet mit einem Fehler (HTTP ${antwort.status}).`)
  }
  return { ok: antwort.ok, daten: (await antwort.json()) as T }
}

const satz = (f: unknown, ersatz: string) => (f instanceof Error ? f.message : ersatz)

/** "3 neu in der Prüfliste (1 zum ersten Mal, 1 weitergespielt, 1 DLC)" - nur, was nicht null ist. */
function eingereihtText(d: SyncAntwort): string {
  if (!d.eingereiht) return ''
  const teile = d.eingereihtNachGrund
    ? [
        [d.eingereihtNachGrund.erstimport, 'zum ersten Mal'],
        [d.eingereihtNachGrund.neueTrophaeen, 'weitergespielt'],
        [d.eingereihtNachGrund.dlcErweitert, 'DLC'],
      ].filter(([n]) => n)
    : []
  const klammer = teile.length > 1 ? ` (${teile.map(([n, t]) => `${n} ${t}`).join(', ')})` : ''
  return ` ${d.eingereiht} neu in der Prüfliste${klammer}.`
}

/** Ruft POST /api/sync, solange etwas offen ist. */
export async function syncLauf(start: string, zeigen: Zeigen): Promise<void> {
  zeigen({ fortschritt: start, meldung: null })
  try {
    for (let runde = 0; runde < 100; runde++) {
      const { daten } = await post<SyncAntwort>('/api/sync')

      if (daten.status === 'fehler') {
        zeigen({ fortschritt: null, meldung: daten.meldung ?? 'Der Abruf ist fehlgeschlagen.' })
        return
      }
      // Ein Fehlversuch beendet den Lauf nicht mehr (Stufe 18e): Er bleibt
      // offen und wird fortgesetzt. Ohne diesen Zweig endete die Schleife
      // stumm, weil `weiter` dann false ist.
      if (daten.meldung) {
        zeigen({
          fortschritt: null,
          meldung: `${daten.meldung} Versuch ${daten.fehlversuche ?? 1} von 3 – der Lauf bleibt offen, „Jetzt abrufen" macht weiter.`,
        })
        return
      }
      zeigen({
        fortschritt:
          daten.phase === 'abruf'
            ? `Abruf: ${daten.offset} von ${daten.titlesSeen ?? '?'} Titeln …`
            : daten.weiter
              ? `Auswertung: noch ${daten.offeneSeiten ?? '?'} Seiten …`
              : `Fertig: ${daten.titlesSeen ?? 0} Titel ausgewertet.` +
                (daten.vorbelegt ? ` ${daten.vorbelegt} Status vorbelegt.` : '') +
                eingereihtText(daten),
        meldung: null,
      })
      if (!daten.weiter) return
    }
  } catch (f) {
    zeigen({ fortschritt: null, meldung: satz(f, 'Der Abruf ist fehlgeschlagen.') })
  }
}

/**
 * Normalisierung erneut ausführen – ohne PSN-Zugriff. Nützlich, wenn die
 * Abbildung korrigiert wurde: Die Rohdaten liegen schon.
 */
export async function auswertungslauf(zeigen: Zeigen): Promise<void> {
  zeigen({ fortschritt: 'Normalisierung wird zurückgesetzt …', meldung: null })
  let seiten: number | undefined
  try {
    const { ok, daten } = await post<{ fehler?: string; zurueckgesetzt?: number }>('/api/sync/normalize')
    if (!ok) throw new Error(daten.fehler ?? 'Zurücksetzen fehlgeschlagen.')
    seiten = daten.zurueckgesetzt
  } catch (f) {
    zeigen({ fortschritt: null, meldung: satz(f, 'Zurücksetzen fehlgeschlagen.') })
    return
  }
  await syncLauf(`${seiten} Seiten werden neu ausgewertet …`, zeigen)
}

/**
 * Die Kaufliste von Hand holen (Stufe 18e, 7.7).
 *
 * Der Schritt lief bisher nur wöchentlich im Cron, und als er am
 * 23.09.2026 stumm scheiterte, war er von hier aus nicht anzustoßen.
 * Fünfzehn Seiten à 50 Einträge – dieselbe Schleife wie beim Sync.
 */
export async function kauflisteLauf(zeigen: Zeigen): Promise<void> {
  zeigen({ fortschritt: 'Kaufliste wird abgerufen …', meldung: null })
  let kauf = 0
  let plus = 0
  try {
    for (let runde = 0; runde < 40; runde++) {
      const { daten } = await post<BesitzAntwort>('/api/sync/besitz')
      if (daten.status !== 'erfolg') {
        throw new Error(daten.meldung ?? daten.fehler ?? 'Der Abruf der Kaufliste ist fehlgeschlagen.')
      }
      kauf += daten.kauf
      plus += daten.plus
      zeigen({
        fortschritt: daten.weiter
          ? `Kaufliste: ${kauf} gekauft, ${plus} über PS Plus erkannt …`
          : `Fertig: ${kauf} gekauft, ${plus} über PS Plus, ${daten.entfallen} nicht mehr im Katalog.` +
            (daten.erledigt ? ` ${daten.erledigt} Einträge erledigt.` : ''),
        meldung: null,
      })
      if (!daten.weiter) return
    }
  } catch (f) {
    zeigen({ fortschritt: null, meldung: satz(f, 'Der Abruf der Kaufliste ist fehlgeschlagen.') })
  }
}
