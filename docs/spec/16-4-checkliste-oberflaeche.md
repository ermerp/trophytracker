← [Inhaltsverzeichnis](README.md) · [16.4 Finale Stufen](16-4-finale-stufen.md)

## 16.4 Finale Stufe 2 – Checkliste der Leseansichten

Damit ein zweiter Durchgang mit dem ersten vergleichbar ist, steht hier **wie** geprüft wird und **was** dabei herauskam. Geprüft wird nicht, ob etwas funktioniert – das tun die automatischen Tests –, sondern ob es **auffindbar**, **verständlich** und **kurz zu erreichen** ist ([16.4](16-4-finale-stufen.md), Stufe 2). Die Arbeitsansichten gehörten zu Stufe 1 und stehen hier nicht.

### Wie geprüft wird

- **Bestand:** lokale D1 mit erfundenen Zeilen (`scripts/testdaten.mjs`), nie die Produktion – die Bilder zeigten sonst die Sammlung des Nutzers.
- **Breiten:** 360 × 800 (Gerät des Nutzers), 390 × 844, 1280 × 900 und die Fensterbreite des Nutzers am Desktop, rund 2 030 CSS-px. Ab 48 rem ist das Layout ein anderes.
- **Überstand gemessen, nicht angesehen:** `document.documentElement.scrollWidth` gegen die Fensterbreite, und jedes Element, dessen rechter Rand über seinen Block ragt. Dass etwas genau passt, ist kein Bestand.
- **Aufgeklapptes** (Menüs, Tafeln, Sortierung, Filter) über `scripts/bilder.mjs`, jeder Handgriff ein eigener Schritt.
- **Leerer Zustand:** jede Ansicht in einer lokalen D1 ohne Fachzeilen. Erwartet: ein Satz, der sagt, warum nichts da ist und wie etwas dazukommt – kein leerer Rahmen, keine „0" als Wert ([13.2](13-2-darstellungsregeln.md)).
- **Offline:** jede Ansicht einmal online laden, dann das Netz im Browser abschalten (DevTools-Protokoll) und neu öffnen. Erwartet: Daten aus dem Cache `api`, der Offline-Balken, keine Schreibaktion, die scheinbar gelingt ([13.3](13-3-gestaltung-und-pwa.md)). Auf dem Handy prüft der Nutzer selbst im Flugmodus.
- **Sichere Bereiche:** headless sind `env(safe-area-inset-*)` null. Nachgestellt werden 37 px oben und 17 px unten, indem die `env()`-Regeln durch feste Pixelwerte ersetzt werden; geprüft werden Kopfzeile, untere Navigation, Tafeln, „nach oben" und der Offline-Balken.
- **Der Nutzer geht jede Ansicht selbst durch** (Entscheidung vom 13.12.2026), nach den Messungen und mit deren Bildern, auf dem Handy mit seinen echten Daten: Die Messung ersetzt den Alltag nicht. Je Ansicht wird festgehalten: ok, Befund oder bewusst so belassen – Spalte „Nutzer".
- **Drei Fragen je Ansicht:** Findet man, was die Ansicht verspricht, ohne es zu wissen? Versteht man jede Zahl und jede Marke ohne Erklärung? Wie viele Handgriffe bis zur häufigsten Aktion?

### Die Ansichten

Ergebnis je Feld: **ok** mit Datum, oder **B<n>** – ein Befund unten. Leer heißt: noch nicht geprüft.

| Ansicht | Pfad | 360 / 390 | 1280 / 2030 | leer | offline | sichere Bereiche | drei Fragen | Nutzer |
|---|---|---|---|---|---|---|---|---|
| Start | `/start` | | | | | | | |
| Sammlung | `/sammlung` | | | | | | | |
| Spieldetail | `/spiel/:id` | | | – | | | | |
| Wunschliste | `/wunschliste` | | | | | | | |
| To-Do | `/todo` | | | | | | | |
| Backlog | `/backlog` | | | | | | | |
| Kaufliste | `/kaufliste` | | | | | | | |
| Lücken (Block A) | `/luecken` | | | | | | | |
| Erscheint bald | `/erscheint-bald` | | | | | | | |
| Änderungen | `/aenderungen` | | | | | | | |
| Einstellungen | `/einstellungen` | | | – | | | | |

Das Spieldetail und die Einstellungen haben keinen leeren Zustand im Sinn einer Liste; im Spieldetail werden stattdessen ein Spiel ohne Trophäenliste, ohne Release und ohne Preis geprüft.

**Bekannt vor dem Durchgang:** Die Sammlung sortiert nach Kritikerwertung und Erscheinungsdatum, zeigt aber keinen der beiden Werte (Vermerk vom 21.10.2026; für Wunsch-, Kaufliste und Lücken erledigt mit f2e). Gelöst wird er nach dem Durchgang am Prototyp (Entscheidung des Nutzers vom 13.12.2026).

### Befunde

Noch keine. Je Befund: Nummer, Ansicht, Breite, was zu sehen ist (mit gemessener Zahl, wo es eine gibt), Entscheidung des Nutzers und der Nachtrag, der ihn behebt.
