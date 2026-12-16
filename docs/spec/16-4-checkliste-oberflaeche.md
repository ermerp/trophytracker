← [Inhaltsverzeichnis](README.md) · [16.4 Finale Stufen](16-4-finale-stufen.md)

## 16.4 Finale Stufe 2 – Checkliste der Leseansichten

Damit ein zweiter Durchgang mit dem ersten vergleichbar ist, steht hier **wie** geprüft wird und **was** dabei herauskam. Geprüft wird nicht, ob etwas funktioniert – das tun die automatischen Tests –, sondern ob es **auffindbar**, **verständlich** und **kurz zu erreichen** ist ([16.4](16-4-finale-stufen.md), Stufe 2). Die Arbeitsansichten gehörten zu Stufe 1 und stehen hier nicht.

### Wie geprüft wird

- **Bestand:** lokale D1 mit erfundenen Zeilen (`scripts/testdaten.mjs`), nie die Produktion – die Bilder zeigten sonst die Sammlung des Nutzers.
- **Breiten:** 360 × 800 (Gerät des Nutzers), 390 × 844, 1280 × 900 und die Fensterbreite des Nutzers am Desktop, rund 2 030 CSS-px. Ab 48 rem ist das Layout ein anderes.
- **Überstand gemessen, nicht angesehen:** `document.documentElement.scrollWidth` gegen die Fensterbreite, und jedes Element, dessen rechter Rand über seinen Block ragt. Dass etwas genau passt, ist kein Bestand.
- **Aufgeklapptes** (Menüs, Tafeln, Sortierung, Filter) über `scripts/bilder.mjs`, jeder Handgriff ein eigener Schritt.
- **Leerer Zustand:** jede Ansicht in einer lokalen D1 ohne Fachzeilen. Erwartet: ein Satz, der sagt, warum nichts da ist und wie etwas dazukommt – kein leerer Rahmen, keine „0" als Wert ([13.2](13-2-darstellungsregeln.md)).
- **Offline:** jede Ansicht einmal online laden, dann das Netz im Browser abschalten (DevTools-Protokoll) und neu öffnen. Erwartet: Daten aus dem Cache `api`, der Offline-Balken, keine Schreibaktion, die scheinbar gelingt ([13.3](13-3-gestaltung-und-pwa.md)). Auf dem Handy prüft der Nutzer selbst im Flugmodus. **Chrome 151 setzt die Offline-Emulation der Seite bei jedem `Page.navigate` zurück** (`navigator.onLine` wieder true, kein Balken) – sie wird nach jeder Navigation neu gesetzt, auf Seite und Service-Worker-Ziel, und der Server läuft dabei nicht.
- **Sichere Bereiche:** headless sind `env(safe-area-inset-*)` null. Nachgestellt werden 37 px oben und 17 px unten, indem die `env()`-Regeln durch feste Pixelwerte ersetzt werden; geprüft werden Kopfzeile, untere Navigation, Tafeln, „nach oben" und der Offline-Balken.
- **Der Nutzer geht jede Ansicht selbst durch** (Entscheidung vom 13.12.2026), nach den Messungen und mit deren Bildern, auf dem Handy mit seinen echten Daten: Die Messung ersetzt den Alltag nicht. Je Ansicht wird festgehalten: ok, Befund oder bewusst so belassen – Spalte „Nutzer".
- **Drei Fragen je Ansicht:** Findet man, was die Ansicht verspricht, ohne es zu wissen? Versteht man jede Zahl und jede Marke ohne Erklärung? Wie viele Handgriffe bis zur häufigsten Aktion?

### Die Ansichten

**Messdurchgang am 13.12.2026** (Agent, lokal mit erfundenen Zeilen: 430 Spiele, 0 Einzeltrophäen, keine Cover; leerer Zustand in einer eigenen D1 über `--persist-to`). Ergebnis je Feld: **ok** oder **B<n>** – ein Befund unten. Die Spalte „Nutzer“ hat der Nutzer am 14.12.2026 gefüllt, mit seinen echten Daten und Bildern vom Gerät.

| Ansicht | Pfad | 360 / 390 | 1280 / 2030 | leer | offline | sichere Bereiche | drei Fragen | Nutzer |
|---|---|---|---|---|---|---|---|---|
| Start | `/start` | ok | B21 | B4, B17 | ok | B1, B2, B9 | B11 | 14.12.: bauen B4 (als „–“), B9; nicht belegt B1, B2, B21; so lassen B17; B11 bei der Sammlung |
| Sammlung | `/sammlung` | ok | B13 | ok | ok (B7) | B1 | B11, B13, B22, B23 | 14.12.: bauen B7, B11 (als „nicht gespielt“), B22 (als „Erschienen“); so lassen B13, B23 |
| Spieldetail | `/spiel/:id` | B10, B19 | ok | – | B6, B7 | B10 | B20 | 14.12.: bauen B6, B7, B10 (Menü ganz ins Bild scrollen); B19, B20 gehen in die **Überarbeitung** (unten) |
| Wunschliste | `/wunschliste` | B10 | ok | B5 | B6 | B1, B2 | B12, B22 | 14.12.: bauen B5, B6, B10, B22 (als „Verwerfen“), B24; so lassen B12 |
| To-Do | `/todo` | ok | ok | ok | ok | ok | B14 | 14.12.: bauen B14 (Sanduhr für „ins Backlog“), B25; Einleitungssatz passt zu den echten Daten (4 Einträge, alle „am Spielen“) |
| Backlog | `/backlog` | B8 | B8 | B18 | B6 | B1 | B12, B14 | 14.12.: bauen B6, B14 (neues Zeichen für „auf To-Do“), B18, B25 (erledigt B8); so lassen B12 |
| Kaufliste | `/kaufliste` | ok | ok | ok | ok | ok | B12 | 14.12.: ok; Entscheidungen der Wunschliste gelten mit (B6, B10, B22, B24) |
| Lücken (Block A) | `/luecken` | B3 | ok | ok | ok | B1, B3 | B11 | 14.12.: bauen B3 (auf dem Gerät bestätigt), B11 |
| Erscheint bald | `/erscheint-bald` | ok | ok | ok (B18) | ok | B16 | B16 | 14.12.: bauen B16, B18; Zugang über den Link in Wunsch- und Kaufliste reicht (echte Daten: 1 Titel) |
| Änderungen | `/aenderungen` | B15 | B15 | B15 | ok | B16 | B15 | 14.12.: bauen B15 (alle vier Teile), B16 |
| Einstellungen | `/einstellungen` | ok | ok | – (B17) | ok | B3 | B17 | 14.12.: bauen B3; so lassen B17 |

Das Spieldetail und die Einstellungen haben keinen leeren Zustand im Sinn einer Liste; im Spieldetail werden stattdessen ein Spiel ohne Trophäenliste, ohne Release und ohne Preis geprüft.

**Bekannt vor dem Durchgang:** Die Sammlung sortiert nach Kritikerwertung und Erscheinungsdatum, zeigt aber keinen der beiden Werte (Vermerk vom 21.10.2026; für Wunsch-, Kaufliste und Lücken erledigt mit f2e). Gelöst wird er nach dem Durchgang am Prototyp (Entscheidung des Nutzers vom 13.12.2026).

### Befunde

Stehen mit den Entscheidungen des Nutzers in [16-4-checkliste-befunde.md](16-4-checkliste-befunde.md).

**Durchgang abgeschlossen am 14.12.2026.** Zu bauen (Nachträge, Bau durch Agenten): B3, B4 (als „–“), B5, B6 + B7, B9, B10 (Menü ins Bild scrollen), B11 („nicht gespielt“), B14 (Sanduhr in To-Do, neues Zeichen für „auf To-Do“ im Backlog – Vorschläge beim Bau), B15 (vier Teile), B16, B18, B22 („Erschienen“, „Verwerfen“), B24 (Gebrauchtangebot direkt verwerfen), B25 (kein „entfernen“ an offenen To-Do-/Backlog-Einträgen). So belassen oder nicht belegt: B1, B2, B12, B13, B17, B21, B23; B8 erledigt mit B25. B19 und B20 gehen in die Überarbeitung des Spieldetails.

**Geschnitten am 16.12.2026 in vier Nachträge**, nach den Dateien, die sie anfassen; keiner braucht eine Migration. **Alle vier gebaut und gemergt am 16.12.2026:**

| Nachtrag | Befunde | Inhalt |
|---|---|---|
| **f2h** Texte und leere Zustände | B4, B5, B6 + B7, B11, B18, B22 (Sortierung „Erschienen“) | deutsche Offline-Sätze, „nicht gespielt“, leere Sätze in einer Gestalt |
| **f2i** Änderungen und Erscheint bald | B15, B16, B18 in diesen beiden Ansichten | Kopfzeile mit Zurück, Zeilen wie der Feed, Quelle als Chips |
| **f2j** Menüs und verdeckte Knöpfe | B3, B9, B10, B22 („Verwerfen“), B24 | Platz unter der letzten Zeile, Menü ins Bild scrollen, Gebrauchtangebot direkt verwerfen |
| **f2k** To-Do und Backlog | B14, B25 (erledigt B8) | Sanduhr, neues Zeichen für „auf To-Do“, kein „entfernen“ an offenen Einträgen |

**Offen aus dem Bau:**
- Die Quelle `feed` heißt in der Oberfläche „Händlerfeed“ und soll **„eBay“** heißen (Entscheidung des Nutzers vom 16.12.2026, noch zu bauen; `QUELLETEXT` in `frontend/src/api.ts`).
- Offline melden mehrere Abrufe ohne `catch` nichts: Zuordnung, Sammlung prüfen, PSN-Zugang, Automatik.
- Wer weit unten ein Gebrauchtangebot verwirft, sieht die Meldung mit „Rückgängig“ erst nach dem Hochscrollen.
- Der Parameter `mitTitel` in `Verlauf.tsx` hat keinen Aufrufer mit `true` mehr.
- Nicht geprüft: der Offline-Start in der Produktion und das Gerät des Nutzers.

**Danach** die Prototypen – [Überarbeitung des Spieldetails](16-4-checkliste-befunde.md#überarbeitung-des-spieldetails) und Sortierwert der Sammlung.
