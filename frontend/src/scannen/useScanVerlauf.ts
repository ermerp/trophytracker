import { useCallback, useState } from 'react'
import { SCHLUESSEL, alsText, lesen, type ScanEintrag } from '../scanverlauf'

/** Das Gedächtnis „Letzte Scans" im `localStorage` – jeder Zugriff in `try` (Ansicht.ts). */
export function useScanVerlauf() {
  const [liste, setListe] = useState<ScanEintrag[]>(() => {
    try {
      return lesen(localStorage.getItem(SCHLUESSEL))
    } catch {
      return []
    }
  })
  const aendern = useCallback((f: (l: ScanEintrag[]) => ScanEintrag[]) => {
    setListe((alt) => {
      const neu = f(alt)
      try {
        localStorage.setItem(SCHLUESSEL, alsText(neu))
      } catch {
        // Nicht gemerkt – angezeigt wird es trotzdem.
      }
      return neu
    })
  }, [])
  return { liste, aendern }
}
