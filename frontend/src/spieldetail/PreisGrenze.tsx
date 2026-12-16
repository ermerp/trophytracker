import { useState } from 'react'
import { anfrage, datumMitJahr, euro } from '../api'
import { centsAlsEingabe } from '../preisalarm'
import { automatik, beimVerlassen, type Automatik } from './preisautomatik'
import { REIHENNAME, type Preisantwort } from './preisreihen'
import type { Release } from './typen'

/**
 * „Preisalarm unter … €" (Stufe 20g) – die Grenze am Release, nur bei offenem
 * Wunsch oder Kauf (`preisalarm` kommt sonst als null).
 *
 * Ohne eigene Grenze steht im Feld der **automatische Wert**, 10 % unter dem
 * bisherigen Tief (Entscheidung des Nutzers vom 16.12.2026) – leiser gesetzt,
 * bei der Anzeige gerechnet, nie gespeichert (`preisautomatik.ts`). Eine eigene
 * Grenze ersetzt den Alarm bei einem neuen Tief nicht, beide bleiben.
 *
 * Gespeichert wird beim Verlassen des Feldes oder mit Enter, und nur, was der
 * Nutzer wirklich geändert hat; leer heißt wieder automatisch (`null`).
 */
export function PreisGrenze({
  release: r,
  verlauf,
  verlaufFehlt,
  laeuft,
  tue,
}: {
  release: Release
  /** Die Antwort, aus deren `reihen` der automatische Wert entsteht; null: noch nicht da. */
  verlauf: Preisantwort | null
  verlaufFehlt: boolean
  laeuft: boolean
  tue: (aktion: () => Promise<unknown>, erfolg?: string) => Promise<void>
}) {
  // null: unberührt – das Feld zeigt dann, was gilt.
  const [eingabe, setEingabe] = useState<string | null>(null)
  const [falsch, setFalsch] = useState(false)

  const alarm = r.preisalarm
  if (!alarm) return null

  const eigen = alarm.grenzeCents
  // Ohne `reihen` (Antwort aus dem Offline-Cache von vor f2l) lieber kein Wert
  // als einer aus den verdichteten Punkten, der nicht stimmt.
  const auto = verlauf?.reihen ? automatik(verlauf.reihen, alarm.kanal, verlauf.bis) : null
  const gilt = eigen ?? auto?.cents ?? null

  const speichern = (cents: number | null) => {
    setEingabe(null)
    setFalsch(false)
    void tue(
      () => anfrage(`/api/releases/${r.id}`, { methode: 'PATCH', koerper: { preisGrenzeCents: cents } }),
      cents === null ? 'Preisalarm wieder automatisch.' : `Preisalarm unter ${euro(cents)}.`,
    )
  }

  const verlassen = () => {
    const v = beimVerlassen(eingabe, eigen, auto?.cents ?? null)
    if (v.art === 'speichern') return speichern(v.cents)
    setFalsch(v.art === 'falsch')
    if (v.art === 'nichts') setEingabe(null)
  }

  const kanal = alarm.kanal === 'gebraucht' ? 'den Gebrauchtpreis' : 'den Store-Preis'
  const darunter = eigen !== null && alarm.aktuellCents !== null && alarm.aktuellCents < eigen
  const automatisch = auto === null ? (verlaufFehlt || verlauf !== null ? 'Automatischer Wert: unbekannt.' : 'Automatischer Wert wird gerechnet …') : automatikText(auto)

  return (
    <div className="preisgrenze">
      <div className="grenzzeile">
        <label>
          Preisalarm unter{' '}
          <input
            inputMode="decimal"
            autoComplete="off"
            value={eingabe ?? centsAlsEingabe(gilt)}
            disabled={laeuft}
            aria-invalid={falsch}
            className={falsch ? 'auffaellig' : eigen === null && eingabe === null ? 'automatisch' : undefined}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setEingabe(e.target.value)}
            onBlur={verlassen}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />{' '}
          €
        </label>
        {eigen !== null && (
          <button
            type="button"
            className="knopf leiser"
            disabled={laeuft}
            // Sonst speicherte erst das Verlassen des Feldes die halbe Eingabe, und der Tipp ginge daneben.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => speichern(null)}
          >
            auf automatisch
          </button>
        )}
      </div>
      <p className="ruhig klein">
        {falsch ? (
          'Ein Betrag in Euro, etwa 12,50 – oder leer für den automatischen Wert.'
        ) : eigen === null ? (
          `${automatisch} Gilt für ${kanal}.`
        ) : (
          <>
            {darunter
              ? `Dein Wert – liegt schon darunter (${euro(alarm.aktuellCents)}), der nächste Preislauf meldet.`
              : 'Dein Wert.'}{' '}
            Gilt für {kanal}.
            {auto !== null && auto.cents !== null && ` Ein neues Tief meldet weiterhin auch, ab ${euro(auto.cents)}.`}
          </>
        )}
      </p>
      {alarm.gesehen && (
        <p className="ruhig klein">
          Preisalarm {euro(alarm.gesehen.preisCents)} gesehen ·{' '}
          <button
            type="button"
            className="klein"
            disabled={laeuft}
            onClick={() => {
              const id = alarm.gesehen?.id
              void tue(() => anfrage(`/api/preisalarme/${id}/zuruecknehmen`, { methode: 'POST' }), 'Preisalarm wieder offen.')
            }}
          >
            Rückgängig
          </button>
        </p>
      )}
    </div>
  )
}

/** Woher der automatische Wert kommt – oder ab wann es ihn gibt. */
function automatikText(a: Automatik): string {
  if (a.cents !== null) {
    // Händler und Markt haben je ein eigenes Tief; im Feld steht das höhere.
    const je = a.schwellen.length > 1 ? ` (${a.schwellen.map((s) => `${REIHENNAME[s.reihe]} ${euro(s.cents)}`).join(', ')})` : ''
    return `Automatisch: 10 % unter dem bisherigen Tief${je}. Zum Ändern überschreiben.`
  }
  if (a.abMs !== null) return `Automatisch frühestens ab ${datumMitJahr(new Date(a.abMs).toISOString())}, nach 30 Tagen Preisverlauf.`
  return a.wartet ? 'Automatisch erst nach der nächsten Preisänderung.' : 'Automatisch erst 30 Tage nach dem ersten Preis.'
}
