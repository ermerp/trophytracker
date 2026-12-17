import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { rechtsVersatz, scrollWeg } from './menuelage'

/**
 * Was alle verankerten Menüs (`.menueanker` + `.menuetafel`) gemeinsam haben:
 * Sie rücken beim Öffnen ganz ins Bild, und ein Tipp daneben schließt sie.
 */

/** Abstand zu Kopfzeile, Leiste und Rand – so viel wie `--a2`, das die Regel in spieldetail.css freihält. */
const LUFT = 8

/** Wer Bewegung abgestellt hat, bekommt den Sprung. */
export function scrollVerhalten(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

/**
 * Scrollt beim Öffnen so weit, dass das ganze Menü zwischen Kopfzeile und
 * Leiste steht (Nachtrag f2j, Vorschlag des Nutzers vom 14.12.2026) – nur,
 * wenn es nötig ist.
 *
 * - **Gemessen statt gerechnet:** Kopfzeile und Leiste enthalten die sicheren
 *   Bereiche schon, hier kommt nichts davon noch einmal dazu.
 * - **Die letzte Zeile:** Dort endet die Seite unter dem Menü. Den Platz zum
 *   Scrollen schafft das CSS, solange das Menü offen ist
 *   (`.menueanker > .menuetafel::after`, spieldetail.css).
 * - **Relativ** (`scrollBy`): Das Menü öffnet über einen Verlaufseintrag mit
 *   derselben Adresse; nach oben springt dabei nichts (`ortswechsel.ts`, f1w).
 *
 * `wenn` löst aus: falsch heißt zu, ein anderer Wert misst neu – etwa wenn
 * der Inhalt nachgeladen ist.
 */
export function useMenueInsBild(anker: RefObject<HTMLElement | null>, wenn: string | boolean) {
  useLayoutEffect(() => {
    if (!wenn) return
    const tafel = anker.current?.querySelector<HTMLElement>('.menuetafel')
    if (!tafel) return

    tafel.style.right = ''
    const rand = tafel.closest('main')?.getBoundingClientRect().left ?? 0
    const versatz = rechtsVersatz(tafel.getBoundingClientRect().left, rand, LUFT)
    if (versatz > 0) tafel.style.right = `${-versatz}px`

    const kopf = document.querySelector('.kopfzeile')?.getBoundingClientRect().bottom ?? 0
    // Am Desktop steht die Navigation links und beginnt ganz oben: Dann
    // endet der Streifen erst am Fensterrand.
    const leiste = document.querySelector('.nav')?.getBoundingClientRect().top ?? 0
    const r = tafel.getBoundingClientRect()
    const weg = scrollWeg(
      { oben: r.top, unten: r.bottom },
      { oben: Math.max(0, kopf), unten: leiste > 0 ? leiste : window.innerHeight },
      LUFT,
    )
    if (weg !== 0) window.scrollBy({ top: weg, behavior: scrollVerhalten() })
  }, [anker, wenn])
}

/**
 * Ein Tipp daneben schließt das Menü und tut sonst nichts – dasselbe Muster
 * wie die Sortierung (`Sortierung.tsx`): Ginge er durch, liefe sein Ziel
 * gegen das Zurück, das noch unterwegs ist.
 *
 * `anker` ist alles, was als „drinnen" zählt. Mehrere sind es, wo Knopf und
 * Tafel nicht in einem gemeinsamen Element stehen (die Glocke, `Start.tsx`,
 * Nachtrag f2m). Geprüft wird in der Einfangphase, also **bevor** der Klick
 * sein Ziel erreicht: Ein Knopf, der beim Klick seine eigene Zeile austauscht,
 * hängt dann noch in der Tafel.
 */
export function useDanebenSchliesst(
  offen: boolean,
  anker: RefObject<HTMLElement | null> | readonly RefObject<HTMLElement | null>[],
  schliessen: () => void,
) {
  useEffect(() => {
    if (!offen) return
    const alle = 'current' in anker ? [anker] : anker
    const daneben = (ev: Event) => !alle.some((a) => a.current?.contains(ev.target as Node))
    const halten = (ev: MouseEvent) => {
      if (daneben(ev)) ev.preventDefault()
    }
    const zu = (ev: MouseEvent) => {
      if (!daneben(ev)) return
      ev.preventDefault()
      ev.stopPropagation()
      schliessen()
    }
    document.addEventListener('mousedown', halten, true)
    document.addEventListener('click', zu, true)
    return () => {
      document.removeEventListener('mousedown', halten, true)
      document.removeEventListener('click', zu, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offen])
}
