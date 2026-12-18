import { useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { Aenderungen } from './Aenderungen'
import { Backlog } from './Backlog'
import { Luecken } from './Luecken'
import { Einstellungen } from './Einstellungen'
import { ErscheintBald } from './ErscheintBald'
import { Kaeufe } from './Kaeufe'
import { KAEUFE_PFAD } from './kaeufeansicht'
import { OHNE_BESITZ_PFAD } from './ohnebesitzansicht'
import { OhneBesitz } from './OhneBesitz'
import { type Ort, sollNachObenSpringen } from './ortswechsel'
import { Kaufliste } from './Kaufliste'
import { IgdbZuordnung } from './IgdbZuordnung'
import { NachOben } from './NachOben'
import { Navigation } from './Navigation'
import { Offline } from './Offline'
import { Start } from './Start'
import { OhneZuordnung } from './OhneZuordnung'
import { Pruefliste } from './Pruefliste'
import { Sammlung } from './Sammlung'
import { Scannen } from './scannen/Scannen'
import { SammlungPruefen } from './SammlungPruefen'
import { STORE_NACHTRAGEN_PFAD } from './einstellungstexte'
import { StoreNachtragen } from './StoreNachtragen'
import { Todo } from './Todo'
import { Spieldetail } from './spieldetail/Spieldetail'
import { Wunschliste } from './Wunschliste'
import { WunschlisteImport } from './WunschlisteImport'
import { Zuordnung } from './Zuordnung'
import './App.css'

/**
 * Ansichten nach Abschnitt 13. Der SPA-Fallback im Worker
 * (`not_found_handling: single-page-application`) liefert für jeden
 * unbekannten Pfad die index.html, sodass Direktaufrufe wie /spiel/42
 * funktionieren.
 */

/**
 * Ein neuer Ort beginnt oben (Nachbesserung zu 19c, 27.09.2026).
 *
 * React Router scrollt bei einem Wechsel nicht von selbst, und ohne diese
 * Zusicherung hängt die Scrollhöhe davon ab, was der Browser gerade für
 * richtig hält – Scroll-Anchoring, wiederhergestellte History-Einträge,
 * asynchron nachwachsender Inhalt.
 *
 * **Das ist eine Zusicherung, keine belegte Fehlerbehebung.** Der Nutzer hat
 * am 27.09.2026 gemeldet, dass ein Spiel auf dem Handy nach unten gescrollt
 * aufgeht; im Headless-Browser liess sich das **nicht** nachstellen – weder
 * lokal noch gegen die Produktion, beide öffneten bei 0. Die wahrscheinlichere
 * Ursache ist der fehlende Abstand über dem Cover (`.detail`): Es sass direkt
 * an der klebenden Kopfzeile, und schon ein kleiner Scroll schob es darunter.
 * Beides ist geändert, aber nur das Zweite ist gemessen – wer später sucht,
 * soll nicht glauben, hier stünde die Ursache.
 *
 * **Nur bei PUSH**, nicht bei POP: Ein „Zurück" soll die Liste dort zeigen,
 * wo man sie verlassen hat – dieselbe Absicht wie bei den Filtern in der URL
 * (Abschnitt 13). Gemessen: Der Rückweg stellt die Höhe heute ohnehin nicht
 * wieder her, weder mit noch ohne diese Zusicherung.
 *
 * **Nur bei neuem Ort** (Nachtrag f1w): Pfad oder Anker müssen sich
 * gegenüber dem letzten Stand ändern. Zeilenmenü, Filtertafel und
 * Sortiermenü navigieren per PUSH zur selben Adresse mit neuem `state` und
 * schließen per POP; vorher sprang schon der Wechsel der Navigationsart
 * nach oben. Die Entscheidung steht in `ortswechsel.ts`.
 *
 * **Nicht mit Anker** (Stufe f1l): Eine Adresse wie `/einstellungen#igdb`
 * (die Glocke) will an eine Stelle, nicht nach oben. Den Sprung macht die
 * Ansicht selbst, sobald ihr Ziel steht (`useSprung`, Einstellungen.tsx).
 */
function NeuerOrtBeginntOben() {
	const { pathname, hash } = useLocation()
	const art = useNavigationType()
	const vorher = useRef<Ort | null>(null)

	useEffect(() => {
		const jetzt = { pathname, hash }
		if (sollNachObenSpringen(vorher.current, jetzt, art)) window.scrollTo(0, 0)
		vorher.current = jetzt
	}, [pathname, hash, art])

	return null
}

function App() {
  return (
    <div className="app">
      <Navigation />
      <main>
        <NeuerOrtBeginntOben />
        <Offline />
        <Routes>
          {/* Die Startseite ist seit Stufe 19 ein eigener Ort; bis zum
              Dashboard (19a) traegt sie den Hinweisblock. */}
          <Route path="/" element={<Navigate to="/start" replace />} />
          <Route path="/start" element={<Start />} />
          <Route path="/sammlung" element={<Sammlung />} />
          <Route path="/spiel/:id" element={<Spieldetail />} />
          <Route path="/wunschliste" element={<Wunschliste />} />
          <Route path="/todo" element={<Todo />} />
          <Route path="/backlog" element={<Backlog />} />
          <Route path="/luecken" element={<Luecken />} />
          <Route path="/kaufliste" element={<Kaufliste />} />
          <Route path="/erscheint-bald" element={<ErscheintBald />} />
          <Route path="/scannen" element={<Scannen />} />
          <Route path="/pruefliste" element={<Pruefliste />} />
          <Route path="/einstellungen" element={<Einstellungen />} />
          <Route path={STORE_NACHTRAGEN_PFAD} element={<StoreNachtragen />} />
          <Route path="/zuordnung" element={<Zuordnung />} />
          <Route path="/igdb" element={<IgdbZuordnung />} />
          <Route path="/import" element={<WunschlisteImport />} />
          <Route path="/import/:id" element={<WunschlisteImport />} />
          <Route path="/ohne-zuordnung" element={<OhneZuordnung />} />
          <Route path={KAEUFE_PFAD} element={<Kaeufe />} />
          <Route path={OHNE_BESITZ_PFAD} element={<OhneBesitz />} />
          <Route path="/pruefen" element={<SammlungPruefen />} />
          <Route path="/aenderungen" element={<Aenderungen />} />
          <Route path="*" element={<Navigate to="/start" replace />} />
        </Routes>
        <NachOben />
      </main>
    </div>
  )
}

export default App
