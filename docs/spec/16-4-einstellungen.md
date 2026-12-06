## 16. Umsetzungsreihenfolge – Einstellungen aufräumen (f1l) und Store-Version wählen (20j-c)

Teil der finalen Stufe 1 ([16-4-finale-stufen.md](16-4-finale-stufen.md)). Stand 05.12.2026: **f1l deployt am 05.12.2026** (Merge `98f461e`), **20j-c am Prototyp entschieden am 06.12.2026, im Bau.**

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

#### 20j-c – Store-Fassung im Punktmenü wählen (geplant am 06.12.2026)

Entscheidung des Nutzers vom 04.12.2026 ([7.4](07-4-store-produktwahl.md)): Die Produktwahl nimmt das
Grundspiel; eine andere Fassung wählt der Nutzer im Punktmenü des Releases. Bis dahin nur Freitextfeld
„Store-Adresse" (`PsnProduktId.tsx`). Am Prototyp entschieden am 06.12.2026 (`docs/entscheidungen.md`).

**Gemessen am 06.12.2026** (öffentliche Concept-Seiten, 25 zufällige Concepts des Bestands, lesend): Die
Concept-Seite führt **jede Fassung mit Kaufpreis** – 54 Fassungen, 52 mit Preis (ohne: eine Demo, ein reines
PS-Plus-Produkt), Sale-Preise inklusive (Outcast: 2,99 statt 14,99 €). Die Preise stehen in einem späteren
Block als der Concept-Block, spätestens bei Byte **201 525** (Far Cry 6) – unter der Lesegrenze von 262 144,
aber nicht weit. Je Fassung trägt `Product.edition.features` **Sonys Inhaltsliste** (Far Cry 6 GOTY: acht
Zeilen) und `edition.type` (`STANDARD`/`PREMIUM`/`OTHER`); bei Concepts mit mehreren Fassungen haben **22 von 44**
eine nicht leere Liste. 13 der 25 Concepts führen mehr als eine Fassung. Ein Abruf dauert rund 1 s.
Ein Bündel steht nur im Concept **eines** Spiels (*Raccoon City Edition* bei Resident Evil 3, nicht bei 2).

**Was gebaut wird** – keine Migration, kein Cron, keine Action:

1. **Reine Funktion** in `src/domain/store.ts`: aus den Blöcken einer Concept-Seite die Fassungen eines
   Releases – nur Produkte mit dem Präfix seiner Plattform (`PLATTFORM_PRAEFIX`), Probespiele heraus
   (`PROBE_WOERTER`, ihre Zahl wird genannt), je Fassung Id, Name, Kaufpreis (dieselbe Regel wie `kaufpreisAus`:
   Kauftyp mit `serviceBranding: ["NONE"]`), Grundpreis, Inhaltsliste; das Grundspiel ist das erste der heutigen
   `produktReihe` und wird markiert, es steht vorn.
2. **Store-Client:** die Concept-Seite als Strom lesen, bis zu jeder Fassung ein Preisblock gesehen ist, sonst bis
   Seitenende oder 256 KB; Zeitgrenze wie bisher.
3. **`GET /api/sync/store/:releaseId/fassungen`** – schreibt nichts; ein Fremdabruf, eine kleine Leseabfrage
   (in `test/lesekosten.spec.ts`). PS3/Vita (`OHNE_WEBSTORE`) und Releases ohne `store_concept_id` bekommen keine
   Liste (dann bleibt das Adressfeld); ein Store, der nicht antwortet, ist ein `502` mit Meldung, die gespeicherte
   Wahl bleibt. Keine Rohablage (keines der drei Merkmale).
4. **Wählen** über das bestehende `POST /api/sync/store/:releaseId` mit der Produkt-Id (Quelle `nutzer`,
   Protokoll, Preis sofort); **„automatisch (Grundspiel)"** über den bestehenden Rücksetzweg (leeren, neu auflösen).
5. **Oberfläche:** Im Punktmenü eine Zeile „Store-Fassung" mit Name, Preis und „Grundspiel", falls es das ist,
   und „ändern" (Variante B); „ändern" holt die Liste in eine eigene Auswahltafel. Je Fassung Name, Preis als
   **Link auf die Produktseite** (neuer Tab), „statt …" bei Sale, **Inhaltsliste immer offen** als Stichpunkte,
   ohne Liste nichts (keine Angabe ist hier keine Lücke). Darunter „n Probeversionen ausgeblendet",
   „automatisch (Grundspiel)" und leise „Adresse von Hand" (das bisherige Feld). Gewählt wird per Tipp auf die Zeile.
6. **CPU:** Das Zerlegen einer Seite muss in der Route unter 10 ms bleiben – gemessen an einer nachgebauten Seite
   in Produktionsgröße, nach dem Deploy an `workersInvocationsAdaptive`.

**Verworfen** (06.12.2026): ein Verweis auf Bündel bei beiden Spielen – er bräuchte die Fassungen aller Concepts
gespeichert. **Unverändert:** Wird eine gewählte Fassung unkäuflich, löst der Store-Lauf wie bisher übers Concept
neu auf und nimmt das Grundspiel; die eBay-Suche (7.3) kennt keine Fassung.

#### Befunde aus dem Aufräumen der Käufe ohne Spiel (04.12.2026)

- **Titelschlüssel und Zählweise:** Mehrere Käufe fanden ihr Spiel nicht, weil Sony „2" schreibt, IGDB „II"
  (*Knack*), oder einen deutschen Namen führt (*Die Zwerge*). Zweimal dieselbe Korrektur → **messen**, ob ein
  Muster dahintersteht (CLAUDE.md, „jede Korrektur von Hand ist ein Befund"), bevor `titelSchluessel` sich ändert
  – die Änderung wirkt auf alle Abgleiche.
- **Ausgeblendet, obwohl in der Sammlung:** Unter den 40 ausgeblendeten Käufen sind rund ein Dutzend echte
  Spiele (Hinweis an den Nutzer am 04.12.); ob er sie wieder einblendet, entscheidet er in der Ansicht.
