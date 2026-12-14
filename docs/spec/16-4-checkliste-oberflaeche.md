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

Aus dem Messdurchgang vom 13.12.2026; Bilder beim Nutzer (`C:\Users\phili\Downloads\f2-durchgang`), nicht im Repository. **[g]** gemessen, **[n]** gemessen in der Nachstellung der sicheren Bereiche (auf dem Gerät zu bestätigen), **[b]** beobachtet. Entscheidung des Nutzers steht hinter dem Befund (→), sonst offen. **Nicht belegt** heißt: auf dem Gerät oder mit den echten Daten nicht aufgetreten – nach CLAUDE.md wird dann nicht gebaut.

**Fehler**
- **B1** [n] Untere Leiste rechnet den sicheren Bereich doppelt (`height: calc(64px + env())` und `padding-bottom: env()` bei `content-box`): mit 17 px 99 statt 82 px hoch, am Seitenende rund 10 px Inhalt darunter, „nach oben" 2 px überdeckt. → **Nicht belegt** (14.12., Bild vom Gerät, installierte App): Leiste rund 82 px, kein Leerraum unter den Symbolen, letzter Feed-Eintrag frei. Die doppelte Rechnung bleibt im Code und würde erst bei einem unteren sicheren Bereich in der Seite sichtbar.
- **B2** [n] Mit 37 px oben verdeckt die Kopfzeile (`margin-top: -37px`) die unteren 21 px des Offline-Balkens. → **Nicht belegt** (14.12., Bild vom Gerät im Flugmodus): Balken ganz lesbar, Kopfzeile darunter.
- **B3** [g] Lücken, 360: „nach oben" verdeckt am Listenende das „⋯" der letzten Zeile ganz (32 × 33 px); in den Einstellungen 31 × 22 px vom Pfeil bei „Anzeige". → **Bauen** (14.12., vom Nutzer auf dem Gerät bestätigt): unter der letzten Zeile Platz für den Knopf, auch in den Einstellungen.
- **B4** [g] Start, leerer Bestand: „unbekannt" in der Kachel „Trophäen" abgeschnitten (105 px Text, 62 px sichtbar bei 360). → **Bauen, als „–“** statt „unbekannt“ – bewusste Ausnahme von der Regel „unbekannt“ (13.2), nur für diese Kachel, weil der Fall nur bei leerer Sammlung eintritt (Entscheidung vom 14.12.).
- **B5** [b] Leere Wunschliste sagt „Nichts passt zum Filter." ohne Filter, und nicht, wie ein Wunsch dazukommt. → **Bauen** (14.12.): ohne Filter ein eigener Satz mit dem Weg über „+“, mit Filter bleibt der jetzige.
- **B6** [b] Offline scheitern Schreibversuche richtig, die Meldung ist aber das englische „Failed to fetch" – im Spieldetail weit weg vom Statusfeld. → **Bauen** (14.12.): deutscher Satz, zusammen mit B7.
- **B7** [b] Offline zeigt ein online nie geöffnetes Spiel „Failed to fetch" (in der App) oder Chromes Fehlerseite (direkter Aufruf); ebenso die nie aufgeklappte Trophäenliste. Folge von Network-First, offen ist der Text. → **Bauen** (14.12.): deutscher Satz, der sagt, warum nichts vorliegt; zusammen mit B6.

**Unklarheiten**
- **B11** „kein Status" neben „nicht gespielt" (Sammlung, Start, Lücken); die Filtertafel kennt „kein Status" nicht. → **Bauen:** überall **„nicht gespielt“** statt „kein Status“, wie Ring und Filter (`COALESCE`) es schon zählen; keine Datenänderung (14.12.). Mit den echten Daten (14.12., gelesen): 10 Releases der Sammlung ohne Status, alle besessen und ohne Trophäenliste, also nie gestartet; 0 ausdrücklich `nicht_gespielt`.
- **B12** „Wertung 94" in den Listenzeilen sagt nicht, welche (es ist die Spielerwertung). → **So lassen** (14.12.).
- **B13** Besitz- und Platinzeichen der Sammlung erklären sich nur über `title`, auf dem Handy nicht erreichbar; in der Listenansicht bei 1280 stehen sie rund 900 px vom Titel entfernt. → **So lassen** (14.12.): Der Nutzer versteht die Zeichen.
- **B14** To-Do und Backlog: Knopfleisten nur aus Symbolen, zwei Haken nebeneinander; „Ins Backlog" ist ein Download-Pfeil. → **Bauen** (14.12.): „ins Backlog“ bekommt die Sanduhr des Reiters „Backlog“; die übrigen Zeichen bleiben. Im Backlog bekommt **„auf To-Do“** ein neues Zeichen statt des einfachen Hakens neben „durchgespielt“ – Vorschläge legt Claude beim Bau vor, der Nutzer wählt (14.12.).
- **B15** Änderungen: Rohwerte („am_spielen"), „leer" statt „ohne Code", jede Zeile beginnt mit „– ", Quellenfilter ist ein natives `select`, der leere Zustand nennt „Stufe 16". → **Bauen** (14.12.): Zeilen in der Gestalt des Feeds „Neu“ auf Start (mit Uhrzeit), „ohne Code“ statt „leer“ bei der EAN, Filter „Quelle“ als Chips hinter „Filter“, leer nur „Noch keine Änderungen protokolliert.“ Rohwert „status: … → am_spielen“ und die Reihenfolge nicht nach Datum kamen nur aus den Testdaten (echte Daten 14.12.: 0 `bewertung_geaendert` mit `field='status'`).
- **B16** Erscheint bald und Änderungen ohne Kopfzeile und Zurück; Erscheint bald ist nur über drei Handgriffe erreichbar. → **Bauen** (14.12.): Kopfzeile mit Pfeil zurück und Titel wie im Spieldetail, in beiden Ansichten; der Zugang bleibt (Link in Wunsch- und Kaufliste, sobald etwas vorgemerkt ist).
- **B17** Leerer Anfang: Start zeigt nur Nullen ohne Hinweis, womit man beginnt (Start → **so lassen**, 14.12.); Einstellungen sagen „Zugang erneuern", obwohl es noch keinen gab (→ **so lassen**, 14.12.).
- **B20** Spieldetail: Der Preisverlauf zeigt zugeklappt keinen Wert. → In die Überarbeitung des Spieldetails (14.12.).
- **B22** „Verworfen" im Menü „⋯" (Aktion oder Ansicht?); „Release" in der Sortierung meint das Erscheinungsdatum. → Sortierung: **„Erschienen“** statt „Release“ (14.12.); im Menü „⋯“ **„Verwerfen“** statt „Verworfen“ (14.12.).

**Kleinigkeiten**
- **B8** [g] Backlog: vier Knöpfe zu 40 px in 146,8 px, der Mülleimer ragt bei 360 um 13,2 px über die Knopfleiste (auch 1280 und 2030; bei 390 passt es). → Erledigt mit B25 (kein Mülleimer an offenen Einträgen).
- **B9** [g] Start: Die Glockentafel endet 10 px unter dem Beginn der Leiste (`max-height` ohne Polsterung), mit sicheren Bereichen 27 px; sie scrollt in sich. → **Bauen** (14.12.; gemessen auch ohne sichere Bereiche, auf dem Gerät nicht prüfbar, weil die Glocke leer war).
- **B10** [g] Release-Menü im Spieldetail und „⋯" der letzten Wunschzeile reichen bei 360 unter bzw. an die Leiste. → **Bauen, anders** (Vorschlag des Nutzers, 14.12.): Beim Öffnen über „⋯“ scrollt die Seite so weit, dass das ganze Menü über der Leiste sichtbar ist.
- **B18** Leere Sätze uneinheitlich gesetzt (grau und klein gegen weiß und größer). → **Bauen** (14.12.): alle leeren Sätze in einer Gestalt.
- **B19** Spieldetail, 360: „nicht gespielt · auf Backlog" bricht neben „ändern" in zwei Zeilen. → In die Überarbeitung des Spieldetails (14.12.).
- **B21** Start, ab 1280: rund 100 px Leerraum in der Kachel „Trophäen-Level". → **Nicht belegt** (14.12., Bild vom Desktop des Nutzers): Mit echten Daten füllen Level, Punkte und Fortschrittsbalken die Kachel; die Testdaten haben kein Trophäen-Level.
- **B24** [b, vom Nutzer auf dem Gerät gemeldet, 14.12.] Wunschliste (und jede Preiszeile mit „⋯“): Die Tafel „Gebrauchtangebot prüfen …“ (`AngebotMenue`, `Preis.tsx`) schließt nur mit Escape oder beim Scrollen – kein Schließen-Knopf, kein Tipp daneben; auf dem Handy bleibt sie offen. Dazu war dem Nutzer nicht klar, wofür der Punkt da ist (das günstigste eBay-Angebot, aus dem der Marktpreis stammt, ansehen und als unpassend verwerfen). → **Bauen, anders** (Entscheidung des Nutzers, 14.12.): Der Menüpunkt heißt **„Gebrauchtangebot verwerfen“** und verwirft das aktuelle Angebot **direkt**, ohne Tafel; danach „Angebot verworfen · Rückgängig“ wie bei den Listenknöpfen (Zuordnungen bleiben korrigierbar). Angesehen wird das Angebot vorher über den verlinkten Preis. Ohne eBay-Kennung kein Menüpunkt. „Verworfene Angebote (n)“ bleibt als Menüpunkt, nur wenn es welche gibt, und öffnet die Liste zum Zurücknehmen – die schließt dann wie die übrigen verankerten Menüs (Tipp daneben).
- **B25** (Wunsch des Nutzers, 14.12.) To-Do und Backlog: „entfernen“ (Mülleimer) an **offenen** Einträgen löst die Kopplung (5.5) – der Eintrag verschwindet, der Status bleibt. Der Nutzer will, dass alles auf „am Spielen“ auf To-Do und alles auf „pausiert“ im Backlog steht. → **Bauen:** kein Mülleimer an offenen Einträgen in To-Do und Backlog; von der Liste geht es nur über einen Status („durchgespielt“, „abgebrochen“, „nicht vorgesehen“) oder das Umhängen. An erledigten und abgelehnten Einträgen bleibt er (dort macht er „nicht vorgesehen“ rückgängig). Erledigt B8 mit. Bestand am 14.12. (gelesen): 4 × `am_spielen`, alle auf To-Do; 29 × `pausiert`, alle im Backlog, dazu 5 nie gestartete.
- **B23** Titel werden nicht natürlich sortiert („13" vor „4") – ob echte Reihen betroffen sind, ist nicht geprüft. → **So lassen** (14.12.): unter 739 echten Spielen eine Stelle („1943“ vor „3“).

**Mit den Testdaten nicht prüfbar:** Cover offline, Einzeltrophäenliste, „Erscheint bald" gefüllt, ein Spiel ohne Release – das sieht der Nutzer beim eigenen Durchgang.

**Überarbeitung des Spieldetails** (Wunsch des Nutzers vom 14.12.2026, nach dem Durchgang; erst Prototyp mit echten Summen, dann Code): Die Ansicht hat noch keine eigene Gestaltungsrunde bekommen. Was den Nutzer stört bzw. was er möchte:
- Preise: alle drei Kurven (Händler, Markt, Store) in **einem** Diagramm; der Preisabschnitt wirkt unaufgeräumt.
- Reihenfolge nach Lage: Bei einem Release **in der Sammlung** zuerst Trophäen, Status, Spielzeit, dann Preise (heute umgekehrt). Bei einem **Wunsch** ist der Preis das Wichtigste und steht aufgeklappt oben; „Keine Trophäenliste – …“ und der Status wirken dort fehl am Platz.
- Mehrere Releases: Ein nicht gespieltes und nicht gewolltes Release neben einem gespielten ist zu präsent.
- „Verlauf“ (Ereignisse) wirkt am Desktop wie ein dünner Strich; die Seite ist am Desktop insgesamt leer.
- Idee: ein Hintergrundbild hinter den Releases (IGDB-Artwork) – bräuchte ein neues Feld und einen IGDB-Abruf, also Migration und externe Schnittstelle: vorher planen; im Prototyp mit und ohne Bild zeigen.

**Durchgang abgeschlossen am 14.12.2026.** Zu bauen (Nachträge, Bau durch Agenten): B3, B4 (als „–“), B5, B6 + B7, B9, B10 (Menü ins Bild scrollen), B11 („nicht gespielt“), B14 (Sanduhr in To-Do, neues Zeichen für „auf To-Do“ im Backlog – Vorschläge beim Bau), B15 (vier Teile), B16, B18, B22 („Erschienen“, „Verwerfen“), B24 (Gebrauchtangebot direkt verwerfen), B25 (kein „entfernen“ an offenen To-Do-/Backlog-Einträgen). So belassen oder nicht belegt: B1, B2, B12, B13, B17, B21, B23; B8 erledigt mit B25. B19 und B20 gehen in die Überarbeitung des Spieldetails.

**Nächster Schritt:** die Bauliste in Nachträge schneiden und bauen; danach die Prototypen – Überarbeitung des Spieldetails (oben) und Sortierwert der Sammlung.
