import { useEffect, useState } from 'react'

/** Ob eine Medienabfrage gerade zutrifft – folgt dem Fenster. */
export function useMedienabfrage(abfrage: string): boolean {
  const [trifft, setTrifft] = useState(() => window.matchMedia(abfrage).matches)
  useEffect(() => {
    const liste = window.matchMedia(abfrage)
    const folgen = () => setTrifft(liste.matches)
    folgen()
    liste.addEventListener('change', folgen)
    return () => liste.removeEventListener('change', folgen)
  }, [abfrage])
  return trifft
}
