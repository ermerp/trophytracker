## 16. Umsetzungsreihenfolge – Einstellungen aufräumen (f1l) und Store-Version wählen (20j-c)

Teil der finalen Stufe 1 ([16-4-finale-stufen.md](16-4-finale-stufen.md)). Stand 05.12.2026: **f1l deployt am 05.12.2026** (Merge `98f461e`), **20j-c geplant, nicht begonnen.**

#### f1l – Einstellungen nach Prototyp (gebaut und deployt am 05.12.2026)

**Anlass (04.12.2026):** Der Nutzer arbeitete die Glocke ab und landete bei IGDB in einer Seite, die
Verbindungen, Automatik, Werkzeuge und Diagnose untereinander mischt – „benutzerfreundlicher und
selbsterklärender". Der Prototyp (statische HTML mit `tokens.css`, echten Summen vom 04.12., fünf Zustände:
heute, IGDB mit Prüffällen, offene Posten, PSN abgelaufen, Store-Nachtrag) liegt beim Nutzer; entschieden am
04.12.2026 (vier Fragen, alle „ja"): Gliederung mit Sprungleiste, eBay als eigene Karte, „Jetzt abrufen" im
Bereich „Trophäen und Spielzeit", eigene Ansicht für die Store-Nachpflege.

**Stand:** Die Seite ist gebaut, wie [13.1](13-1-ansichten-listen-und-werkzeuge.md) sie beschreibt –
Sprungleiste, Verbindungen (PlayStation, IGDB, eBay), Automatik als aufklappbare Bereiche mit Stand und
Zu-tun-Zeile, Sicherung, Werkzeuge in drei Gruppen, Diagnose mit den seltenen Handgriffen als Text statt
gesperrter Knöpfe. Die Store-Nachpflege ist die Ansicht **`/store-nachtragen`** mit dem Link „Im Store
suchen" je Zeile auf **`https://store.playstation.com/de-de/search/<Titel>`** (`storeSuchUrl`, Format am
05.12.2026 geprüft). Jeder Bereich hat einen Anker; die Glocke springt dorthin (`warnungsZiel`). Keine Route
und kein Schreibpfad hat sich geändert. Dateien: `Einstellungen.tsx` (Seite, PlayStation- und eBay-Karte),
`Automatik.tsx`, `Igdb.tsx`, `Sicherung.tsx`, `Werkzeuge.tsx`, `Diagnose.tsx`, `StoreNachtragen.tsx`,
`einstellungsdaten.ts` (lädt einmal für alle Abschnitte), `einstellungstexte.ts` (Anker, Zu-tun- und
Standzeilen, ohne React, mit Test); CSS in `einstellungen.css` und `nachpflege.css`.

**Abweichungen vom Prototyp:** Die Standzeile „Wartung" nennt nur das Fenster – für den letzten
Wartungslauf gibt es keine Quelle außer dem Cron-Verlauf als Text, und den zu zerlegen wäre brüchig.
Einzeltrophäen tragen keine Zu-tun-Zeile (auch nicht im Prototyp; die Nacht hält den Bestand). Die
Sprungleiste besteht aus `.chip` (vorhandenes Element) statt eigener Pillen. Werkzeuge ohne eigene Anfrage
tragen keine Zahl (Trophäenlisten, Prüfliste, Ohne IGDB-Eintrag) – bleibt so, eine Zahl kostete je eine Anfrage
(Entscheidung des Nutzers vom 05.12.2026).

**Offen, klein:** In `/store-nachtragen` wird bei 360 px das Eingabefeld einer Zeile mit zweizeiligem Titel schmaler
und schneidet den Platzhalter ab (Produktion, 05.12.2026).

**Nach 20j-b kleiner:** Die 161 Store-Lücken vom 04.12. waren ein Fehler (Concept-Abfrage still auf 50
gekürzt, [7.4](07-4-store-befunde.md)); nach dem ersten Lauf mit 20j-b (05.12.2026) stehen 19 ohne Concept-Id. Die
Nachtrage-Ansicht ist für diese und für künftige da.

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
