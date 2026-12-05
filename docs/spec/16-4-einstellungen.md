## 16. Umsetzungsreihenfolge – Einstellungen aufräumen (f1l) und Store-Version wählen (20j-c)

Teil der finalen Stufe 1 ([16-4-finale-stufen.md](16-4-finale-stufen.md)). Stand 05.12.2026: **geplant, nicht begonnen.**

#### f1l – Einstellungen nach Prototyp

**Anlass (04.12.2026):** Der Nutzer arbeitete die Glocke ab und landete bei IGDB in einer Seite, die
Verbindungen, Automatik, Werkzeuge und Diagnose untereinander mischt – „benutzerfreundlicher und
selbsterklärender". Der Prototyp (statische HTML mit `tokens.css`, echten Summen vom 04.12., fünf Zustände:
heute, IGDB mit Prüffällen, offene Posten, PSN abgelaufen, Store-Nachtrag) liegt beim Nutzer; entschieden am
04.12.2026 (vier Fragen, alle „ja"):

1. **Gliederung** in vier Abschnitte mit Sprungleiste: *Verbindungen* (Karten PlayStation, IGDB, eBay),
   *Automatik* (aufklappbare Bereiche je Lauf mit Stand und Zu-tun-Zeile: „n Spiele warten …" mit Knopf),
   *Sicherung und Werkzeuge* (Werkzeuge gruppiert: Zuordnen, Durchsehen, Importieren), *Diagnose*
   (Abweichungen, letzte Cron-Aufrufe, Anzeige, seltene Handgriffe als Text statt gesperrter Knöpfe).
2. **eBay bekommt eine eigene Karte** unter Verbindungen.
3. **„Jetzt abrufen"** (Trophäen) steht in der aufgeklappten Automatik-Zeile „Trophäen und Spielzeit", nicht
   als eigener Block.
4. **Neue Ansicht „Store-Einträge nachtragen"** (heute `StoreNachpflege` in den Einstellungen): je Zeile ein
   Link „Im Store suchen" (Suchadresse des Stores mit dem Titel; Format vor dem Bau prüfen).

Die Glocke springt auf die Bereiche (Anker je Bereich). Neue Klassen im Prototyp (am 04.12. gegrept, unbenutzt):
`sprung`, `verbindungen`, `bereiche`, `bereich`, `zutun`, `werkzeuggruppe`, `diagnose`, `marke`,
`nachpflegekopf`; mitbenutzt `.karte.zugang`, `.fakten`, `.knopf.gross`, `details.block`, `.nachpflege*`.
Betroffene Dateien: `Einstellungen.tsx`, `Igdb.tsx`, `Sicherung.tsx`, `Abweichungen.tsx`, `Anzeigewerte.tsx`,
die Werkzeug-Links in `App.tsx`, `Offenes.tsx` (Anker). Keine Route und kein Schreibpfad ändern sich. Bilder in
drei Breiten, Desktop zusätzlich in der Fensterbreite des Nutzers.

**Nach 20j-b kleiner:** Die 161 Store-Lücken vom 04.12. waren ein Fehler (Concept-Abfrage still auf 50
gekürzt, [7.4](07-4-store-befunde.md)); nach dem ersten Lauf mit 20j-b bleiben rund 18 ohne Concept-Id. Die
Nachtrage-Ansicht wird trotzdem gebaut – für diese und für künftige.

#### 20j-c – Store-Version im Punktmenü wählen

Entscheidung des Nutzers vom 04.12.2026 ([7.4](07-4-store-produktwahl.md)): Die Produktwahl nimmt das
Grundspiel; eine andere Edition wählt der Nutzer im Punktmenü des Releases (heute nur Freitextfeld
„Store-Adresse", `PsnProduktId.tsx`). Gedacht: die Kandidaten der Produktreihe zur Auswahl. Nicht geplant im
Einzelnen – nach f1l.

#### Befunde aus dem Aufräumen der Käufe ohne Spiel (04.12.2026)

- **Titelschlüssel und Zählweise:** Mehrere Käufe fanden ihr Spiel nicht, weil Sony „2" schreibt, IGDB „II"
  (*Knack*), oder einen deutschen Namen führt (*Die Zwerge*). Zweimal dieselbe Korrektur → **messen**, ob ein
  Muster dahintersteht (CLAUDE.md, „jede Korrektur von Hand ist ein Befund"), bevor `titelSchluessel` sich ändert
  – die Änderung wirkt auf alle Abgleiche.
- **Ausgeblendet, obwohl in der Sammlung:** Unter den 40 ausgeblendeten Käufen sind rund ein Dutzend echte
  Spiele (Hinweis an den Nutzer am 04.12.); ob er sie wieder einblendet, entscheidet er in der Ansicht.
