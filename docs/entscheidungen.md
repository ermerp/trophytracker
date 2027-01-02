# Entscheidungen des Nutzers

Jede Entscheidung, die in der Spezifikation mit Datum festgehalten ist, hier als
knappe Liste. Die Begründung steht im genannten Abschnitt in
[`spec/`](spec/README.md) – diese Datei ist ein Verzeichnis, keine Zweitstelle.

Diese Datei wird **nicht routinemäßig gelesen**. Wer wissen will, was gilt,
liest den Abschnitt; wer wissen will, **seit wann und warum so entschieden
wurde**, sieht hier nach.

Sechs Entscheidungen kehren eine frühere um. Sie stehen unten als Paar.

| Datum | Entscheidung | Abschnitt |
|---|---|---|
| 14.09.2026 | Ein Listeneintrag hat genau **eine** Quelle; Freitext nur über einen ausdrücklichen Knopf | [5](spec/05-absichten.md) |
| 14.09.2026 | Mehrdeutige Zeilen des Wunschlisten-Imports **bleiben Wünsche** | [8.2](spec/08-2-wunschlisten-import.md) |
| 15.09.2026 | Die Plattform wird **vorgeschlagen und bleibt änderbar** (kehrt den 14.09. um) | [5](spec/05-absichten.md) |
| 15.09.2026 | Der Vorschlag steht als **konkreter Wert am Treffer**, nie als Platzhalter | [5](spec/05-absichten.md) |
| 15.09.2026 | Ein Wunsch darf eine Plattform tragen, auch ohne Besitz | [3](spec/03-sammlung.md) |
| 15.09.2026 | `DELETE /api/plans/:id` räumt ein **verwaistes** Release und Spiel mit auf | [5](spec/05-absichten.md) |
| 15.09.2026 | **Priorität (1–5) abgeschafft**, der Favorit reicht | [5.1](spec/05-1-favorit-und-sortierung.md) |
| 15.09.2026 | Mit der Priorität fällt die **Rangformel** (Migration 0013 löscht `w_*`) | [5.2](spec/05-1-favorit-und-sortierung.md) |
| 15.09.2026 | Ablauf des Wunschlisten-Imports in vier Schritten | [8.2](spec/08-2-wunschlisten-import.md) |
| 15.09.2026 | Nennt die Liste keine Plattform, ist das Ziel die **neueste** | [8.2](spec/08-2-wunschlisten-import.md) |
| 15.09.2026 | Das Datum einer Wunschlisten-Zeile wird **nicht** gespeichert | [8.2](spec/08-2-wunschlisten-import.md) |
| 15.09.2026 | Abgelehnte Spiele stehen hinter einem Umschalter, mit „Doch suchen" | [8.3](spec/08-3-metadaten.md) |
| 15.09.2026 | Die Oberfläche wird eine **eigene Stufe** (bis dahin Funktion vor Form) | [16](spec/16-1-abgeschlossene-stufen.md) |
| 16.09.2026 | **Wunsch → Kauf ist eine Kopie**, der Wunsch bleibt offen | [5](spec/05-absichten.md) |
| 16.09.2026 | **Besitz erfassen erledigt Kauf und Wunsch**, ohne Rückfrage (Anlass: Anno 117) | [5](spec/05-absichten.md) |
| 16.09.2026 | **Kopplung** von To-Do/Backlog und `play_status` | [5.5](spec/05-4-todo-und-kopplung.md) |
| 16.09.2026 | `unbekannt` bekommt in der Lückenansicht einen eigenen Block (Block B) | [5.3](spec/05-3-luecke-verwerfen.md) |
| 16.09.2026 | Dritter Knopf „physisch nicht gewünscht" **auch in Block B** | [5.3](spec/05-3-luecke-verwerfen.md) |
| 16.09.2026 | Suchfeld in der Filterleiste aller drei Listen | [5.2](spec/05-1-favorit-und-sortierung.md) |
| 16.09.2026 | **Nur PlayStation, ohne Ausnahme**: ein IGDB-Eintrag ohne Plattformangabe ist kein Treffer | [7.6](spec/07-6-igdb.md) |
| 16.09.2026 | Ein Spiel **ohne** Trophäenliste übernimmt beim Verknüpfen den IGDB-Namen | [7.6](spec/07-6-igdb.md) |
| 16.09.2026 | Der Disc-Status kommt aus IGDB, der Rest bleibt `unbekannt`; nichts von Hand je Release | [7.6](spec/07-6-igdb.md), [5.3](spec/05-3-luecke-verwerfen.md) |
| 16.09.2026 | `dlc_erweitert` hat **keinen** Statusfilter | [8.1](spec/08-1-pruefliste.md) |
| 16.09.2026 | Das **Änderungsprotokoll** ist seine Idee und wird eine eigene Stufe, vor dem Scanner | [8.5](spec/08-5-aenderungsprotokoll.md), [16](spec/16-1-abgeschlossene-stufen.md) |
| 16.09.2026 | Vier Entscheidungen zum Protokoll: Sync protokolliert nur **Erkanntes**, IGDB nur **Entscheidungen**, Aufbewahrung **unbegrenzt**, **Start bei null** | [8.5](spec/08-5-aenderungsprotokoll.md) |
| 16.09.2026 | Reihenfolge der Stufen: 19 → 20 → 21 | [16](spec/16-1-abgeschlossene-stufen.md) |
| 16.09.2026 | Eingabegeräte beim Scannen: Handy-Kamera und Laptop-Webcam, **kein** USB-Handscanner | [9.1](spec/09-barcode.md) |
| 16.09.2026 | Polyfill `barcode-detector` statt `html5-qrcode` | [9.1](spec/09-barcode.md) |
| 16.09.2026 | **Keine externe EAN-Quelle** in Stufe 17 (gemessen mit drei Codes seiner Discs) | [9.2](spec/09-barcode.md) |
| 18.09.2026 | **Nutzerdaten ändert nur der Nutzer, in der Anwendung** – nie per Skript oder API | [16](spec/16-1-abgeschlossene-stufen.md) |
| 18.09.2026 | Rückmeldung: UPC-A mit führender Null lesen, die Prüfziffer bleibt gültig | [9.1](spec/09-barcode.md) |
| 18.09.2026 | Rückmeldung: Spiel **in einem Schritt** anlegen, nicht über zwei Bildschirme | [9.2](spec/09-barcode.md) |
| 18.09.2026 | Entscheidungen zu Stufe 17b (offene Scans zuordnen) | [16](spec/16-1-abgeschlossene-stufen.md) |
| 19.09.2026 | **Ein** Nachtfenster für alles, was PSN anfasst; ein Versuch je Nacht, keine Wiederholung nach `fehler` | [10.1](spec/10-1-cron.md) |
| 19.09.2026 | Ergänzung: hängengebliebene Läufe werden abgebrochen | [10.1](spec/10-1-cron.md) |
| 19.09.2026 | Alle Leseansichten müssen offline funktionieren; eigenes Pokal-Symbol | [13](spec/13-3-gestaltung-und-pwa.md) |
| 19.09.2026 | **Keine PlayStation-Logos oder -Schriftzüge**, auch nicht angedeutet | [13](spec/13-3-gestaltung-und-pwa.md) |
| 19.09.2026 | Apostrophe werden bei der Suche übergangen | [12](spec/12-api-routen.md) |
| 21.09.2026 | Ein PSN-Titel ohne Treffer in der Sammlung wird **nicht importiert** | [3](spec/03-sammlung.md), [7.7](spec/07-7-psn-weitere-daten.md) |
| 21.09.2026 | Beim Holen gilt derselbe Entwurf wie beim Sync: begrenzte Arbeit, Fortschritt in der Datenbank | [7.7](spec/07-7-psn-weitere-daten.md) |
| 21.09.2026 | **eBay live beim Scannen** statt nachts (Stufe 17c) | [9.2](spec/09-barcode.md) |
| 21.09.2026 | **Offene Scans abschaffen** (Stufe 17d): „Ein Code ohne seine Hülle lässt sich später nicht mehr zuordnen" | [9.3](spec/09-barcode.md) |
| 22.09.2026 | Sortierung nach **Spielzeit**; Titel ohne Spielzeit ans Ende | [5.2](spec/05-1-favorit-und-sortierung.md) |
| 22.09.2026 | Rückmeldung: die **ganze Karte** ist der Anfasser, die Pfeilknöpfe fallen weg | [5.4](spec/05-4-todo-und-kopplung.md) |
| 22.09.2026 | Beim digitalen Besitz nur **zwei** Zustände: `kauf` schlägt `plus` | [7.7](spec/07-7-ps-plus-gegen-kauf.md) |
| 22.09.2026 | Die PS+-Seite ist eine **Momentaufnahme**; `kauf` wird nie entfernt | [7.7](spec/07-7-ps-plus-gegen-kauf.md) |
| 22.09.2026 | **Keine Rohablage** für Spielzeit und Kaufliste | [7.7](spec/07-7-ps-plus-gegen-kauf.md) |
| 22.09.2026 | Ein erkannter Kauf erledigt einen Wunsch nur, wenn der Wunsch „nur digital" ist | [7.7](spec/07-7-ps-plus-gegen-kauf.md) |
| 22.09.2026 | 19c ist Vorbedingung für 19b; 19b kommt **nach** der Oberfläche | [16](spec/16-1-abgeschlossene-stufen.md) |
| 22.09.2026 | Die Notiz steht nicht mehr auf der Karte, nur im Spieldetail | [13](spec/13-1-ansichten.md) |
| 23.09.2026 | Das Dashboard wird als **19a** aus Stufe 19 herausgelöst | [16](spec/16-1-abgeschlossene-stufen.md) |
| 23.09.2026 | **Nur dunkel** – ein einziger Tokensatz | [13](spec/13-3-gestaltung-und-pwa.md) |
| 23.09.2026 | Eine an PlayStation angelehnte Hausschrift **abgelehnt**, Saira stattdessen | [13](spec/13-3-gestaltung-und-pwa.md) |
| 24.09.2026 | Trophäen-Zähler über **alle** Listen, auch nicht zugeordnete | [16](spec/16-1-abgeschlossene-stufen.md) |
| 24.09.2026 | Schrift aus zehn verglichenen gewählt | [13](spec/13-3-gestaltung-und-pwa.md) |
| 24.09.2026 | Filter in **zwei Ebenen** – 23 Chips nebeneinander waren „zu lang" | [13](spec/13-3-gestaltung-und-pwa.md) |
| 24.09.2026 | App-Symbol: Pokal im Fortschrittsring, aus zehn Entwürfen | [13](spec/13-3-gestaltung-und-pwa.md) |
| 24.09.2026 | Der **Ansatz**, das Cron-Fenster zu teilen | [10.1](spec/10-1-cron.md) |
| 27.09.2026 | „Es sind **zwei Achsen**, nicht vier Listen" | [5](spec/05-absichten.md) |
| 27.09.2026 | Ein Eintrag hängt **immer an einem Release**, nie am Spiel | [5](spec/05-absichten.md) |
| 27.09.2026 | **Je Release genau eine Disc**, sonst `409` in beiden Schreibwegen | [3](spec/03-sammlung.md) |
| 27.09.2026 | **Warnung und Information sind getrennt**: Gelb nur für Stillstand, Zählendes an die Glocke | [13](spec/13-2-darstellungsregeln.md) |
| 27.09.2026 | Entscheidungen zum Spieldetail (19c), an drei Prototypen abgestimmt | [13](spec/13-1-ansichten.md) |
| 27.09.2026 | „Kartei" als zweite Gestaltungslinie **verworfen** – ein Entwurf, kein Designwechsler | [16](spec/16-1-abgeschlossene-stufen.md) |
| 27.09.2026 | **Zwei Cron-Einträge** statt einem | [10.1](spec/10-1-cron.md) |
| 27.09.2026 | Der Verlauf verdichtet **jede gleichartige Arbeit**, nicht nur den Leerlauf | [10.1](spec/10-1-cron.md) |
| 27.09.2026 | 18e fasst drei angestaute Befunde in einer Stufe | [16](spec/16-1-abgeschlossene-stufen.md) |
| 27.09.2026 | Stufe 21 ist **nicht vorziehbar** | [7.4](spec/07-4-store-preise.md) |
| 28.09.2026 | „ohne Plattform" entfällt in **allen vier** Listen | [5](spec/05-absichten.md) |
| 28.09.2026 | Je ein Test für fehlenden Schlüssel, ausdrückliches `null` und leeren Text | [5](spec/05-absichten.md) |
| 29.09.2026 | **Sonys Anmeldung wird nicht nachgebaut** – kein Passwort, kein Headless-Browser, keine Erweiterung | [7.1](spec/07-1-psn-trophaeen.md) |
| 29.09.2026 | Rückmeldung: nichts heraussuchen, der **ganze** eingefügte Text wird geprüft | [7.1](spec/07-1-psn-trophaeen.md) |
| 29.09.2026 | Seine Idee: `psn_zugang` zeichnet auf, wie lange ein Zugang **hält** | [7.1](spec/07-1-psn-trophaeen.md) |
| 01.10.2026 | Erstbefüllung **nachts plus Portionsknopf**, mit Pause und Abbruch bei `429` | [7.7](spec/07-7-einzeltrophaeen-bau.md) |
| 01.10.2026 | **Keine Rohablage** für die Einzeltrophäen | [7.7](spec/07-7-einzeltrophaeen.md) |
| 01.10.2026 | Gruppen und Trophäen-Level in **dieselbe** Stufe | [7.7](spec/07-7-einzeltrophaeen.md) |
| 01.10.2026 | Seltenheitsstufe und Fortschrittszähler je Trophäe sind im Umfang | [7.7](spec/07-7-einzeltrophaeen.md) |
| 01.10.2026 | Welche Statistiken in den Prototyp gehen; „Seltenste erspielte Trophäe" **verworfen** | [7.7](spec/07-7-einzeltrophaeen.md) |
| 01.10.2026 | Das **Level ersetzt** den Trophäen-Block, es ergänzt ihn nicht | [7.7](spec/07-7-einzeltrophaeen.md) |
| 01.10.2026 | Die vier Stufen ohne Kacheln, auf Augenhöhe mit der Level-Zahl (vier Rückmeldungen am Prototyp) | [7.7](spec/07-7-einzeltrophaeen.md) |
| 01.10.2026 | Sein Vorschlag: „Trophäen je Jahr" **nachts rechnen und ablegen** – bewusste Ausnahme von „Berechnetes nicht speichern" | [7.7](spec/07-7-einzeltrophaeen.md) |
| 01.10.2026 | **Versteckte Trophäen sind zugedeckt, nicht weggelassen** | [13](spec/13-2-darstellungsregeln.md) |
| 01.10.2026 | Die Trophäenliste wird am **Prototyp** entschieden, vor dem Code | [13](spec/13-1-ansichten.md) |
| 01.10.2026 | `trophy` kommt in die **Sicherung** | [14.2](spec/14-backup-export.md) |
| 01.10.2026 | Eine erspielte Trophäe wird **kein** `game_event` | [8.5](spec/08-5-aenderungsprotokoll.md) |
| 01.10.2026 | Der Feed hat zwei Quellen, das Protokoll behält **eine** | [8.5](spec/08-5-aenderungsprotokoll.md) |
| 01.10.2026 | Verdichtung im Feed je Spiel und Tag, **Platin für sich** | [8.5](spec/08-5-aenderungsprotokoll.md) |
| 01.10.2026 | Breite am Desktop: **80 rem** | [13](spec/13-3-gestaltung-und-pwa.md) |
| 01.10.2026 | **Der Feed bleibt, wie er ist** – drei Eingriffe verworfen | [7.7](spec/07-7-einzeltrophaeen-bau.md) |
| 01.10.2026 | Rückmeldung: der Fortschritt zählt den **Bestand**, nicht den Druck | [7.7](spec/07-7-einzeltrophaeen-bau.md) |
| 01.10.2026 | Sein Hinweis auf die Zeilenlese-Grenze (4,16 von 5 Mio.) | [7.7](spec/07-7-einzeltrophaeen.md) |
| 02.10.2026 | **Händlerpreis zuerst**, sonst der günstigste geprüfte Markttreffer | [7.3](spec/07-3-ebay.md) |
| 02.10.2026 | Skalierte Wortgrenze: „lieber kein Vorschlag als ein falscher" | [7.3](spec/07-3-ebay.md) |
| 02.10.2026 | Gebrauchtpreise werden **täglich** geholt | [7.3](spec/07-3-ebay.md) |
| 02.10.2026 | Rückmeldung: das native `<select>` wird ein gemeinsames Sortier-Bedienelement | [5.2](spec/05-1-favorit-und-sortierung.md), [7.3](spec/07-3-ebay.md) |
| 02.10.2026 | **Block B hat nur noch zwei Knöpfe** | [5.3](spec/05-3-luecke-verwerfen.md) |
| 02.10.2026 | Releases mit digitaler Berechtigung `source='kauf'` sind vom Store-Preis **ausgenommen** (`plus` schließt nicht aus) | [7.4](spec/07-4-store-preise.md) |
| 02.10.2026 | **Nicht nach dem Store-Preis sortieren** – zwei Preissortierungen passen bei 360 px nicht | [7.4](spec/07-4-store-preise.md) |
| 02.10.2026 | Vier Wünsche zu Stufe 20e | [16](spec/16-1-abgeschlossene-stufen.md) |
| 02.10.2026 | Seine Idee „ungültiges Angebot" – wurde Teilstufe 20h, abgenommen am 11.10.2026 | [6](spec/06-marktdaten.md), [7.3](spec/07-3-ebay.md) |
| 02.10.2026 | Die fünf finalen Stufen bleiben **bewusst ohne Nummer** | [16.4](spec/16-4-finale-stufen.md) |
| 03.10.2026 | Abnahme-Befund: innerhalb der Treffergruppe gewinnt der **kürzeste** Produktname | [7.4](spec/07-4-store-preise.md) |
| 08.10.2026 | Das Spieldetail sagt schlicht „im deutschen Store nicht erhältlich" | [7.4](spec/07-4-store-preise.md) |
| 08.10.2026 | Er will grundsätzlich die **ungeschnittenen** Fassungen – die Frage ist bei „Die Sammlung finalisieren" vorgemerkt | [7.4](spec/07-4-store-preise.md), [16.4](spec/16-4-sammlung-finalisieren.md) |
| 08.10.2026 | Die Dokumentation wird aufgeteilt, und **keine regelmäßig gelesene Datei geht über rund 15 KB** – Abschnitt 7, 8, 13 und 16 deshalb je Unterabschnitt | CLAUDE.md |
| 08.10.2026 | Der Versionsabsatz wird auf **eine Zeile je Version** verdichtet – aber erst, nachdem je Eintrag geprüft ist, ob seine Messwerte im zugehörigen Abschnitt stehen | [changelog.md](changelog.md) |
| 09.10.2026 | Beim Wunschlisten-Import blockieren **nur offene** Wünsche; ein verworfener zählt nicht als Doppelung (`verworfen` trüge sonst zwei Bedeutungen, und für „nie wieder" gibt es „entfernen") | [8.2](spec/08-2-wunschlisten-import.md) |

## Umkehrungen

Sechs Entscheidungen haben eine frühere aufgehoben. Beide Daten gehören
zusammen, weil die zweite ohne die erste nicht zu verstehen ist.

| zuerst | dann | worum es geht |
|---|---|---|
| 14.09.2026: die Plattform wird gesetzt | **15.09.2026**: sie wird vorgeschlagen und bleibt änderbar | ein Vorschlag mit Korrekturmöglichkeit, kein stiller Standardwert ([5](spec/05-absichten.md)) |
| 15.09.2026: „ohne Plattform" bleibt wählbar | **27./28.09.2026**: ein Wunsch hängt immer an einem Release | erst die Plattform entscheidet über Lücke, Kauf und Preis ([5](spec/05-absichten.md)) |
| 16.09.2026: dritter Knopf auch in Block B | **02.10.2026**: Block B hat zwei Knöpfe | in Block B steht eine einzige Frage; die Absicht entscheidet sich danach ([5.3](spec/05-3-luecke-verwerfen.md)) |
| bis Version 30: fehlende Plattformangabe ist kein Gegenbeweis | **16.09.2026**: ohne nachgewiesene Plattform kein Treffer | ein PC-Eintrag war als PS4-Wunsch durchgekommen ([7.6](spec/07-6-igdb.md)) |
| 18.10.2026: die Glocke zählt Rot, sonst Grau (Kenntnis), sonst Gelb (Posten) | **20.10.2026**: Rot vor Gelb vor Grau, Tafel in derselben Folge | „zur Kenntnis" heißt „nichts zu tun", ein Posten „Arbeit wartet" ([13.2](spec/13-2-darstellungsregeln.md)) |
| 10.12.2026: Fälle mit offenem Wunsch oder Kauf bleiben ruhig in „Offen" | **10.12.2026** (abends): eigener Reiter „Auf der Liste" | die ruhigen Zeilen standen um den einen Fall herum, der zu entscheiden war – 24, die es nicht mehr waren ([13.1](spec/13-1-ansichten-listen-und-werkzeuge.md)) |

## Offen

Eine Frage ist gestellt und **nicht** entschieden. Sie bleibt hier stehen,
damit sie nicht stillschweigend geschlossen wird.

| Datum | Frage | Abschnitt |
|---|---|---|
| 09.10.2026 | Soll der Wunschlisten-Import **Besitz** prüfen? Ein erledigter Wunsch blockiert nicht, eine alte Liste legt ihn also neu an – zu entscheiden bei „Die Sammlung finalisieren" | [8.2](spec/08-2-wunschlisten-import.md) |

Beantwortet am 09.10.2026: ob ein **verworfener** Wunsch als Doppelung zählt (Frage vom
15.09.2026) – nein, siehe die Liste oben.

**09.10.2026, Refactoring (finale Stufe 3), vier Entscheidungen zur Ablage** – alle im Vorfeld
gestellt, weil sie die Gestalt des Repositories festlegen (13.3, 16.2):

- **Die Detailansicht wandert vollständig** nach `frontend/src/spieldetail/`, Einstieg
  eingeschlossen. Die Alternative – Einstieg bleibt oben, nur die Teile wandern – hätte `App.tsx`
  unberührt gelassen, aber den Ordner halb gemacht.
- **Die Kaskade von `App.css` bleibt unangetastet:** nur lückenlose Ausschnitte, keine
  Verschiebung, auch um den Preis, dass zwei Ansichten zwei Dateien tragen. Verschiebungen wären
  mit Nachweis erlaubt gewesen; der Nutzer hat den beweisbaren Weg gewählt.
- **`.leise` bleibt**, obwohl ungenutzt: gewolltes Paar mit `.still` aus Stufe 19c.
- **Testreporter `dot`** – nach der Messung zurückgenommen und vom Nutzer **bestätigt**
  („Reporter bleibt ungesetzt, deine Messung gilt"): `dot` ergab 209 statt 71 Zeilen, weil es in
  einer Pipe je Datei eine Zeile schreibt und zusätzlich die Messwerte druckt. Knapp wird die
  Ausgabe stattdessen über `WRANGLER_LOG=error` (13 Zeilen). Die ursprüngliche Wahl stand auf
  einer geschätzten Zahl von mir; der Vorfall steht in [`lehren.md`](lehren.md).

**09.10.2026, Nachtrag c zum Refactoring, drei Entscheidungen zur Typprüfung** (15.1, 16.2):

- **Die Env-Geheimnisse stehen von Hand und optional in `src/env.d.ts`**, die Bindings werden als
  `CfBindings` erzeugt. Zur Wahl stand auch, `.dev.vars.example` in der Action als `--env-file`
  einzuhängen – kleinerer Eingriff, aber die Prüfung hätte den falschen Typ `NPSSO_KEY: string`
  bestätigt. Ausschlaggebend war die vor der Frage gemessene Zahl: Derselbe ungeprüfte
  Secret-Zugriff fällt gegen die optionale Typisierung auf und gegen die erzeugte nicht.
- **In zwei Schritten**, Mechanik getrennt von den Testkorrekturen – gleiche Endlage, aber die
  Historie trennt beides.
- **Ein reparierter Test wird nachgewiesen:** Der Nutzer hat verlangt, den wirkungslosen Leck-Test
  nach der Korrektur gegen eine absichtlich undichte Stelle laufen zu lassen (er muss rot werden,
  dann zurückbauen) und zu datieren, seit wann er grün war, ohne zu prüfen. Daraus ist die
  geschärfte Belegregel in CLAUDE.md geworden; der Vorfall steht in [`lehren.md`](lehren.md).
  **Ein PR nur zum Vorführen des Riegels war nicht nötig** – die Action zeigt den Schritt als
  gelaufen, der Fehlschlag ist lokal belegt.

**09.10.2026, Reihenfolge und Altbestand** (16.2):

- **20f und 20g kommen als Nächstes**, danach die finalen Stufen 1, 2, 4, 5 in ihrer geplanten
  Reihenfolge. Stufe 3 (Refactoring) ist abgetragen.
- **Die zwölf Zeilen in `unresolved_scan` sind Material, keine Altlast.** In Stufe 1 werden sie
  lesend aufgelistet (`ean`, `title_raw`), nur im Chat; der Nutzer prüft sie gegen die Sammlung.
  Erst danach und **vor Stufe 4** fällt die Tabelle, in zwei Deployments.
- **Die Basisadresse steht in der README einmal als `BASIS`-Variable**, die Beispiele benutzen
  `$BASIS` – kopierfertig für den Nutzer, eindeutig für andere. Löst die Platzhalter
  `<subdomain>` ab.

**09.10.2026, Preisverlauf und Preisalarm** (16.2, 16.3) – entschieden auf der Messung von
sechs vollständigen Tagen im täglichen Takt:

- **Reihenfolge: Angebotskorrektur zuerst**, als eigene Teilstufe **20h**, dann 20f
  (Preisverlauf), dann 20g (Preisalarm). Grund: Jeder Tag ohne Korrektur schreibt 157 Punkte
  ohne Angebotskennung, und 13 % der Markttreffer sind Kandidaten für ein untaugliches
  Angebot.
- **Verdichtung des Preisverlaufs nur beim Lesen.** Der Bestand bleibt vollständig
  (7,3 MB im Jahr); die Leseroute liefert je Reihe höchstens rund 120 Punkte. Die Frage nach
  einer Verdichtung beim Schreiben wird **im Januar 2027 neu aufgerufen** – sie ist jederzeit
  nachholbar, und sie wäre die einzige der drei Varianten, die Daten unumkehrbar vernichtet.
- **Die Angebotskennung kommt in beide Tabellen**, `market_offer` und `price_snapshot`. Nur
  dann lässt sich genau der Punkt streichen, der von einem verworfenen Angebot stammt: In 9 %
  der Reihen kommt derselbe Preis mehrfach vor.
- **Der Alarm ist absolut und kanalgebunden**, dazu ein **Allzeittief-Alarm** mit
  Mindesthistorie. Der Kanal folgt der Absicht: Disc-Fassung `ja` → Gebrauchtpreis, `nein`
  oder „physisch nicht gewünscht" → Store-Preis, `unbekannt` → beide anzeigen, nicht
  alarmieren. **Die relative Regel (20 % unter dem 30-Tage-Median) bleibt ausdrücklich
  offen** als späterer Nachtrag.

Was in 20f und 20g noch offen ist, steht dort: [16.2](spec/16-2-offene-stufen.md).

## Stufe 20h, 11.10.2026 – zwei Entscheidungen zur Angebotskorrektur

| Datum | Entscheidung | Abschnitt |
|---|---|---|
| 11.10.2026 | **Die Rücknahme steht im Punktmenü aller vier Ansichten**, nicht als Zusatzzeile nur im Spieldetail (so der Bauplan). Das Menü gibt es überall schon; eine fünfte Angabe in einer Zeile, die auf 360 px voll ist, hätte es nicht gegeben | [7.3](spec/07-3-ebay.md) |
| 11.10.2026 | **Ein loser Datenträger wird automatisch übergangen – aber nur beim Preis.** Nicht in `KEIN_DATENTRAEGER` aufnehmen: Das hätte auch den Disc-Nachweis gekostet, und eine lose Disc belegt die Disc-Fassung besonders gut. Stattdessen zwei Antworten aus `guenstigstesGeprueft` | [7.3](spec/07-3-ebay.md) |
| 11.10.2026 | **Die Sperrliste trägt `titel` und `preis_cents` mit.** Ohne sie könnte die Rücknahme nur eine Zahl nennen – die eBay-Kennung allein ist nicht lesbar, und „zurücknehmen", ohne zu sagen, was zurückkommt, ist keine Korrektur | [6](spec/06-marktdaten.md) |

## Stufe 20f, 11.10.2026 – vier Entscheidungen zum Preisverlauf

| Datum | Entscheidung | Abschnitt |
|---|---|---|
| 11.10.2026 | **Inline-SVG statt einer Diagramm-Bibliothek.** Der Umfang ist klein (drei Reihen, nach einem Jahr rund 130 Punkte, kein Zoom), und eine Canvas-Bibliothek kennt keine CSS-Variablen – die Tokenfarben müssten über `getComputedStyle` ausgelesen werden | [6](spec/06-marktdaten.md) |
| 11.10.2026 | **Die Reihen werden als Treppe gezeichnet, nicht als Linie von Punkt zu Punkt.** Geschrieben wird nur bei Änderung; dazwischen gilt der alte Preis weiter, und die letzte Stufe läuft bis heute | [6](spec/06-marktdaten.md) |
| 11.10.2026 | **Antippen zeigt Preis und Datum** – auf dem Handy gibt es kein Hover. Der Wert steht in einer festen Zeile über dem Diagramm, nicht in einer schwebenden Tafel. **Gewählt wird die nächstliegende Kurve, nicht ein Punkt** (nachgeschärft am selben Tag): Ein Punkt ist 3,5 px breit, und ein Trefferfeld je Stufe verdeckt die dichtere von zwei Reihen | [13.1](spec/13-1-ansichten.md) |
| 11.10.2026 | **Farbsatz ohne Gold** (Händler hellblau, Markt grün, Store violett). Gold ist der einzige Akzent und gehört Favoritenstern, 100 % und Platin – nicht einer Preisreihe | [13.3](spec/13-3-gestaltung-und-pwa.md) |

## Stufe 20g, 11.10.2026 – drei Entscheidungen zum Preisalarm

Getroffen, bevor 20g gebaut wird; sie schließen die drei Fragen, die [16.2](spec/16-2-offene-stufen.md) seit dem 09.10.2026 offen führte.

| Datum | Entscheidung | Abschnitt |
|---|---|---|
| 11.10.2026 | **`unbekannt` ohne Gebrauchtreihe fällt in den Store-Zweig**, und zwar **zur Lesezeit** bestimmt: Sobald eine Gebrauchtreihe besteht oder die Disc-Fassung `ja` ist, gilt der Gebrauchtzweig. So alarmiert ein Eintrag auf dem einzigen Kanal, den er hat, und wechselt von selbst mit – ohne gespeicherte Zuordnung, die veralten könnte | [16.2](spec/16-2-offene-stufen.md) |
| 11.10.2026 | **Meldungen werden durch Antippen quittiert. Keine Sperrfrist, sondern höchstens eine offene Meldung je Reihe:** Ein tieferes Tief aktualisiert die offene Meldung, statt eine neue anzulegen. Die absolute Schwelle meldet beim Unterschreiten und wird erst wieder scharf, wenn der Preis darüber zurückgeht | [16.2](spec/16-2-offene-stufen.md) |
| 11.10.2026 | **Stammt ein gemeldetes Tief aus einem später verworfenen Angebot (20h), entfällt die Meldung** – und der danach tiefste Punkt löst **keine** neue aus: Er stand schon da, als verworfen wurde, und eine Korrektur soll nichts Neues melden | [16.2](spec/16-2-offene-stufen.md) |

## Stufe 18g und die CPU-Grenze, 16.10.2026

| Datum | Entscheidung | Abschnitt |
|---|---|---|
| 16.10.2026 | **Kein Bezahlplan, die Anwendung bleibt auf dem Free Tier** – auch nachdem gemessen ist, dass kein Cron-Schritt unter 10 ms CPU bleibt | [10.1](spec/10-1-cron.md) |
| 16.10.2026 | **Die Marke „begonnen" wird unabhängig von der Ursache gebaut:** Sie ändert kein Verhalten, sie macht nur sichtbar, was spurlos verschwindet. **Verwaist ab zwei Minuten** – der nächste reguläre Aufruf kommt nach fünf Minuten und muss sie sicher erkennen, die doppelte Auslösung lag eine Minute auseinander | [10.1](spec/10-1-cron-verlauf.md) |
| 16.10.2026 | **`offen` in der Marktzeile zählt nur Releases der Auswahl** (gebaut als „in der Auswahl fällig", weil „in der Auswahl ungestempelt" dauerhaft 0 wäre) | [10.1](spec/10-1-cron-schritte.md) |
| 16.10.2026 | **Erst messen, dann über eine Verlagerung in GitHub Actions entscheiden:** Leerlauf, kleinste Arbeitseinheit je Schritt, Cron je Minute. Gemessen wird in einem **eigenen Worker ohne D1 und ohne Secrets**, nicht als Vorschau-Version des Produktions-Workers (die hätte alle Routen, die Produktions-D1 und alle Secrets, und ob Access die Vorschau-Adressen schützt, ist nicht sicher); Code auf eigenem Branch, der Worker wird danach gelöscht | [16.2](spec/16-2-offene-stufen.md) |
| 16.10.2026 | **Bestätigt sich der Abgleich als Ursache, richtet sich die Behebung an „Abgleiche bereiten den Bestand einmal vor" aus** – Index einmal je Aufruf statt jedes Angebot gegen alle Spiele –, in einem eigenen Nachtrag | [16.2](spec/16-2-offene-stufen.md) |
| 16.10.2026 | **Für den Nachweis des D1-Anteils eine Wegwerf-D1** – leer, nur nachgebaute Zeilen, danach gelöscht und bestätigt –, gemessen auch über die Größe der Ergebnisse (1, 100, 1 000 Zeilen), um Kosten je Aufruf und je Zeile zu trennen | [10.1](spec/10-1-cron.md) |
| 16.10.2026 | **Bevor der Marktschritt als Kandidat für GitHub Actions gilt, wird geprüft, ob sich die vorbereitete Sammlung auf Modulebene halten lässt** (Ergebnis: keine warme Instanz, 0 von 28) | [16.2](spec/16-2-offene-stufen.md) |
| 16.10.2026 | **Die Token-Erneuerung im PSN-Leerlauf wird ein eigener kleiner Nachtrag**, unabhängig vom Rest | [16.2](spec/16-2-offene-stufen.md) |
| 16.10.2026 | **Die Messzahlen kommen erst in die Spezifikation, wenn der D1-Anteil belegt ist** | [10.1](spec/10-1-cron.md) |
| 16.10.2026 | **Reihenfolge und Zuschnitt der CPU-Nachträge:** 18i Token im Leerlauf → 18j Ablauf (Lese- und Schreib-Batch je Cron-Aufruf, gemessen am Leerlauf) → 18k Spielzeit mit `IN`-Listen und 18l Store-Leser (ein Release je Aufruf) → nachmessen → 20i Markt (Titel einmal zerlegen, D1 bündeln). **Jeder Punkt ein eigener Nachtrag**, damit jeder einzeln zurücknehmbar und seine Wirkung einzeln belegt ist; zwischen 18j und 18k/18l eine Nacht | [16.2](spec/16-2-offene-stufen.md) |
| 16.10.2026 | **Bündeln ist das Grundmuster aller Cron-Schritte, als Regel in CLAUDE.md – als Rangfolge, nicht absolut:** gleichartige Abfragen zusammenfassen, unabhängige in einen Batch, nacheinander nur Abhängiges; ein Lese- und ein Schreib-Batch je Aufruf als Ziel, ein Schreib-Batch nur mit dem, was gemeinsam gelingen oder scheitern soll. Budget Median um 5 ms, P99 unter 10 ms | CLAUDE.md, [10.1](spec/10-1-cron.md) |
| 16.10.2026 | **Zwischen Wortindex-Zeile, Cron je Minute und GitHub Actions für den Marktschritt wird erst mit den Zahlen aus 20i entschieden** | [16.2](spec/16-2-offene-stufen.md) |
| 17.10.2026 | **Die Marke „begonnen" wird eine Zeile je Aufruf**, gelesen über einen Schlüsselbereich statt `LIKE`; Marken älter als einen Tag werden **gemeldet, nicht still entfernt**, und über 200 kappt der Lage-Batch mit `gekappt=ja` in der nächsten Meldung | [10.1](spec/10-1-cron-verlauf.md) |
| 17.10.2026 | **Aufräumen der Rohantworten wird eine Daueraufgabe** im Lage-Batch jedes Wartungsaufrufs; `geloescht=` steht nur an der Zeile, wenn etwas gelöscht wurde | [10.1](spec/10-1-cron-schritte.md) |
| 17.10.2026 | **Der Lage-Batch ist eine Transaktion mit Schreibzugriffen:** Reihenfolge festgelegt und im Code begründet, und benannt, was beim Scheitern einer Anweisung geschieht (alles zurück, „cron: abgebrochen", die ganze Automatik steht) | [10.1](spec/10-1-cron.md) |
| 17.10.2026 | **Die Portionsknöpfe bekommen ihre Auswahl aus denselben Bausteinen wie der Cron** – keine zweite Fassung einer Abfrage (die Lehre aus 18e) | [10.1](spec/10-1-cron.md) |
| 17.10.2026 | **`naechsteZumFuellen` ohne `OR`**, gemessen mit eingerichtetem Zugang; dafür eine Migration in 18j | [10.1](spec/10-1-cron-schritte.md) |
| 17.10.2026 | **Der Cron schreibt Fakten (`cron_stand`) schon in 18j, ohne Anzeige** – die Betriebswarnungen fassen den Cron dann nicht mehr an | [10.1](spec/10-1-cron-verlauf.md) |
| 17.10.2026 | **Der Standort des Crons wird nur dokumentiert**; ob er sich festlegen lässt, wird nach 18j bis 18l recherchiert | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 17.10.2026 | **Für 20i vorgemerkt: Marktfrist kürzer als 24 Stunden** (Vorschlag 20), damit Releases nicht täglich hinter das Fenster rutschen | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 17.10.2026 | **Betriebswarnungen in der App als nächste Stufe nach 18j**, vor 20g; Plan erst nach dem Deploy von 18j; gemeinsam mit dem Preisalarm in der Glocke, optisch getrennt | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 17.10.2026 | **Die Nachtläufe sollen spätestens um 05:00 UTC fertig sein** – eigener Nachtrag nach 20i, mit zwei Prüffragen (UTC-Datum, Kapazität) | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Betriebswarnungen als Stufe 18m**, eine Route für alle Warnungen; die drei bestehenden (Zugang, Nachtlauf, Sicherung) ziehen mit um | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Schwellen der Betriebswarnungen:** 26 h ohne Ausgang rot; NPSSO 14 Tage vorher „zur Kenntnis", 3 Tage vorher rot, Text „läuft laut Sony am … ab" | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Ein gescheiterter Nacht-Sync ist „zur Kenntnis", zwei Nächte hintereinander rot** – bis 18m stand schon einer im gelben Block. Scheitert er am abgelaufenen oder ungültigen Zugang, ist das **sofort rot** über die Regel „Zugang abgelaufen", unabhängig von der Zahl der Nächte | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Kurze Fehler zeigt 18m nicht;** der Zähler „Fehler in dieser Nacht" je Bereich kommt als eigener Nachtrag 18m-b (Reset beim ersten Aufruf eines neuen UTC-Tags), nicht in 18k | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Der Bestand der Lesekosten-Messung kommt auf Produktionsgröße, spätestens in 20i** | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Am Prototyp von 18m:** „zur Kenntnis" still (grau, keine neue Farbe); die Glocke zählt die höchste Stufe; der Block auf der Seite trägt nur Rot | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Der Preisalarm (20g) bekommt einen eigenen Ton, nicht Gold** – Gold liegt zu nah am Warn-Gelb, ein Preisalarm ist eine gute Nachricht; ein Grün aus den Tokens im 20g-Prototyp prüfen | [16.2](spec/16-2-offene-stufen.md) |
| 18.10.2026 | **Der Index-Nachtrag für die drei Auswahlen des Lage-Batches kommt vor die Entscheidung „Cron je Minute"**, spätestens mit 20i | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Das Zugangsende ist das frühere von Sonys Ankündigung und „eingetragen + kürzeste gemessene Lebensdauer"**; die Vorläufe 14 (zur Kenntnis) und 3 Tage (rot) bleiben, die Einstellungen rechnen dasselbe. Ersetzt die feste 18-Tage-Schwelle aus 19e und die zuvor beschlossene Rechnung nach Sonys Datum | [7.1](spec/07-1-psn-trophaeen.md) |
| 18.10.2026 | **18l ohne „ein Release je Aufruf": Die Store-Portion bleibt bei zehn** und wird zusammen mit „Cron je Minute" entschieden – mit einem Release je Aufruf bekämen nur ~22 von 79 Releases je Nacht einen frischen Preis. Aus der Nacht zum 19.10. wird die CPU je Store-Release abgeleitet und daraus, wie viele ins Budget von ~5 ms passen | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 18.10.2026 | **Das NPSSO wird bewusst erst ab dem 21.10. erneuert**, um die Zugangswarnung in beiden Stufen zu beobachten (zur Kenntnis bis 20.10., rot ab 21.10.) | [7.1](spec/07-1-psn-trophaeen.md) |
| 18.10.2026 | **Die Erinnerung „Projektstand" hält nur Sitzungsstand, der in wenigen Tagen erledigt ist**; Dauerhaftes steht in 16.2, `/wrapup` streicht Erledigtes | CLAUDE.md, Session-Abschluss |
| 18.10.2026 | **`/catchup` liest die ersten fünf Tabellenzeilen des Changelogs** und aus 16.2 nur die nächste Stufe und die offenen Punkte | CLAUDE.md, Session-Start |
| 19.10.2026 | **Das Zugangsende zählt Kalendertage in Ortszeit (Europe/Berlin)**, nicht abgerundete 24-Stunden-Spannen: rot ab 21.10. wie geplant, am 19.10. „in 5 Tagen" | [7.1](spec/07-1-psn-trophaeen.md) |
| 19.10.2026 | **Die kürzere Frist aus 20i gilt für Markt und Store** – beide wandern sonst täglich hinter das Fenster | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 19.10.2026 | **Budget arbeitender Aufrufe: Median ≤ 8 ms, P90 ≤ 10 ms, keiner über 15 ms** – als Arbeitshypothese, neu bewertet am 02.11.2026 mit den Abbruchdaten | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 19.10.2026 | **Die Kaufliste wird gebündelt wie in 18k, als nächster Nachtrag vor 18m-b** – auch wegen bis zu 150 Abfragen je Aufruf gegen die dokumentierte Grenze von 50 | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 19.10.2026 | **Der Markt wandert in eine GitHub Action; 20i wird zu dieser Stufe.** Wie geschrieben wird (Worker-Route oder D1-Schnittstelle), entscheidet ein Plan | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 19.10.2026 | **Über den Store wird erst nach einem Probelauf aus GitHub Actions entschieden** | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 19.10.2026 | **20i: Weg A** – die Markt-Action schreibt über Routen des Workers in Portionen, nicht direkt über D1; keine Vorab-Messung im Messworker, gemessen wird der erste Lauf per `workflow_dispatch`, die Portion ist eine Konstante | [7.3](spec/07-3-ebay.md) |
| 19.10.2026 | **Die Markt-Action läuft um 02:17 UTC**, mit Puffer für Verspätungen von GitHub bis 05:00 UTC; eigenes Service Token `github-markt` | [7.3](spec/07-3-ebay.md), [15](spec/15-repository-deployment.md) |
| 19.10.2026 | **eBay-Zugangsdaten dürfen als GitHub Secrets liegen** – unter der Bedingung, dass die Action nur über `schedule` und `workflow_dispatch` läuft, nie über `pull_request` oder `pull_request_target` | [15](spec/15-repository-deployment.md), CLAUDE.md |
| 19.10.2026 | **Der Knopf „Gebrauchtpreise jetzt prüfen" entfällt** mit Hinweis auf die Action; kein GitHub-Token im Worker. Der Neuabruf eines einzelnen Releases bleibt im Worker | [7.3](spec/07-3-ebay.md) |
| 19.10.2026 | **Store: eine Probe in voller Größe**, nur lesend; entschieden wird nach 20i | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 20.10.2026 | **Marktfrist 12 statt 20 Stunden, Rückfall-Lauf um 08:17 UTC** – GitHub startete den Lauf von 02:17 erst um 07:31; die Store-Frist bleibt bei 20 Stunden, ihr Cron ist pünktlich | [7.3](spec/07-3-ebay-betrieb.md), [16.2](spec/16-2-cpu-und-betrieb.md) |
| 20.10.2026 | **Warnung „zur Kenntnis", wenn die Markt-Action läuft, aber nichts prüft:** jüngster Ausgang mit 0 geprüft **und** seit über 26 h kein Lauf mit mehr als 0 – nicht schon beim einzelnen leeren Lauf, der der normale Rückfall ist | [16.2](spec/16-2-betriebswarnungen.md) |
| 20.10.2026 | **Store in eine GitHub Action nach dem Muster von 20i**; Plan vorlegen, gebaut erst nach der Nacht zum 21.10., damit die Frist-Änderung für sich gemessen wird | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 20.10.2026 | **Reihenfolge:** Store-Action → Index-Nachtrag (mit dem Bestand der Lesekosten-Messung, soll auch den Wartungs-Leerlauf senken) → 18m-b → Neubewertung 05:00 / Cron je Minute → 20g | [16.2](spec/16-2-offene-stufen.md) |
| 20.10.2026 | **20j – Store-Action:** Frist 12 Stunden, Lauf `47 1 * * *` mit Rückfall `47 7 * * *` (versetzt zum Markt, nicht zur vollen Stunde; Zeitplan ersetzt am 21.10.2026), eigene Workflow-Datei, eigenes Service Token `github-store`; gebaut nach der Auswertung der Nacht zum 21.10. | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 20.10.2026 | **Defektproben in einem eigenen `git worktree`**, nie mit `git checkout` im Arbeitsbaum | CLAUDE.md, [lehren.md](lehren.md) |
| 20.10.2026 | **Rangfolge der Glocke: Rot vor Gelb (Posten) vor Grau (Kenntnis)**; die Zahl zählt die höchste Stufe, ein Punkt in der Farbe der nächsten zeigt, dass darunter etwas liegt; die Tafel zeigt ihre Gruppen in derselben Folge. Ersetzt den Punkt aus dem Prototyp vom 18.10. | [13.2](spec/13-2-darstellungsregeln.md) |
| 20.10.2026 | **Dashboard am Desktop:** die Trophäenzahlen skalieren mit ihrem Block (Untergrenze die Handy-Größe); links zwei Spalten erst ab 72 rem, der Feed rechts ab 64 rem, darunter unter dem Inhalt | [13.2](spec/13-2-darstellungsregeln.md) |
| 20.10.2026 | **Der Zugang vom 29.09. läuft bewusst aus** – echte Lebensdauer messen, die rote Warnung einmal echt sehen, dann sofort erneuern | [7.1](spec/07-1-psn-trophaeen.md) |
| 21.10.2026 | **20j – Zeitplan des Stores:** auch mit fünf Stunden Verspätung vor 05:00 UTC fertig, also der Hauptlauf am Vorabend; ob der Markt genauso vorgezogen wird, ist zur Entscheidung vorgeschlagen (offen). Planung ab 22.10. | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 21.10.2026 | **Markt-Lage mit 19 ms ist ein Beobachtungspunkt:** Wiederholt sie sich, wird sie vor dem Index-Nachtrag untersucht | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 21.10.2026 | Abschnitt 15 wird **im Zuge von 20j** aufgeteilt, sobald er 15 KB überschreitet, nicht vorher (heute 14,8 KB) | [15](spec/15-repository-deployment.md) |
| 21.10.2026 | Sammlung und Lücken sortieren auch nach **Kritikerwertung** (beste zuerst) und **Erscheinungsdatum**; das Erscheinungsdatum steht in **allen** Listen auf „neueste zuerst" | [5.2](spec/05-1-favorit-und-sortierung.md) |
| 21.10.2026 | Werte, nach denen sortiert wird, sichtbar machen: **in Stufe 2 der finalen Stufen** (Redesign), nicht vorher | [16.4](spec/16-4-finale-stufen.md) |
| 21.10.2026 | **Veraltete Ansichten aufräumen** (`/trophaeen` und was die Durchsicht findet) als einer der nächsten Schritte, nach 20j | [16.2](spec/16-2-offene-stufen.md) |
| 22.10.2026 | **20j – Store-Action um 20:47 UTC mit Rückfall 22:47 UTC.** Der Store-Schritt im Worker wird erst abgeschaltet, wenn ein Lauf über `workflow_dispatch` vollständig und fehlerfrei durchgelaufen ist | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 22.10.2026 | **Der Markt rückt auf 20:17 / 22:17 UTC, eine Nacht nach 20j** – eine Änderung je Nacht; im selben Schritt wird die Schwelle von `markt_geprueft` neu berechnet (Normalabstand plus größte beobachtete Verspätung) | [7.3](spec/07-3-ebay-betrieb.md), [16.2](spec/16-2-cpu-und-betrieb.md) |
| 22.10.2026 | **Die Markt-Lage (18–19 ms) wird als Teil der 20j-Planung untersucht**, weil die Store-Action ihr Muster übernimmt; eine Verbesserung der Markt-Lage wird ein eigener Schritt, nicht in derselben Nacht wie 20j | [16.2](spec/16-2-cpu-je-schritt.md) |
| 22.10.2026 | **Store-Action: 30 h** für Stillstehen und `store_geprueft`; ein leerer Lauf ohne Meldung, nach dem nichts fällig ist, gilt als „auf dem Stand" | [16.2](spec/16-2-betriebswarnungen.md) |
| 22.10.2026 | **Der Portions-Knopf „Store-Preise holen" entfällt** mit dem Abschalten des Store-Schritts im Worker; der Einzelabruf bleibt | [7.4](spec/07-4-store-preise.md) |
| 22.10.2026 | **Markt-Lage-Schritt zurückgestellt**, bis die Store-Lage gemessen ist; Vorwärm-Aufruf als Idee danach, nicht in 20j | [16.2](spec/16-2-cpu-je-schritt.md) |
| 22.10.2026 | **Deploy B (Store aus dem Worker) nur nach vollständigem, fehlerfreiem Probelauf und spätestens um 20:30 UTC**; wird es knapp, bleibt der Store eine Nacht länger im Worker | [16.2](spec/16-2-offene-stufen.md) |
| 22.10.2026 | **Sicherheitsnetz der Store-Warnung: 42 h auf den ältesten Prüfstempel** (12 h Frist + 30 h – seit über 30 h fällig und nicht geprüft), aus einer Abfrage ohne gemeinsamen Text mit der Auswahl; nicht 30 h auf den Stempel, das schlüge nach einem Probelauf am Nachmittag an | [16.2](spec/16-2-betriebswarnungen.md) |
| 22.10.2026 | **Reihenfolge nach 20j:** Markt-Verschiebung am 23.10. → Vorwärm-Versuch in einer eigenen Nacht (die Store-Lage mit 13 ms bei 79 Zeilen in IAD stützt die Kaltstart-Vermutung) → danach Index-Nachtrag | [16.2](spec/16-2-offene-stufen.md) |
| 22.10.2026 | **Die Spielerwertung von IGDB ist wichtiger als die Kritikerwertung:** eigene Sortierung, und „Favoriten zuerst" sortiert nach ihr statt nach der Kritik; die Kritikerwertung bleibt als eigenes Kriterium | [5.2](spec/05-1-favorit-und-sortierung.md) |
| 22.10.2026 | **Auf Karten „Wertung 82"** (Spielerwertung), nicht „Spieler", „Community", „IGDB" oder „Rating"; im Spieldetail „Spieler" vor „Kritiker", auf dem Handy untereinander | [13.1](spec/13-1-ansichten.md) |
| 23.10.2026 | **20k erst nach der nächsten Nachtauswertung** – sie ändert das Auffrischen, das das Wartungsfenster jede Nacht ruft; heute nur der Markt-Umzug (eine Änderung je Nacht) | [16.2](spec/16-2-offene-stufen.md) |
| 23.10.2026 | **Stillstand der Markt-Action und `markt_leer` nach 30 h** – dieselbe Formel wie beim Store (24 h + größte beobachtete Verspätung 5 h 30); die kleinere Verspätung am Abend ändert daran nichts | [7.3](spec/07-3-ebay-betrieb.md), [16.2](spec/16-2-betriebswarnungen.md) |
| 23.10.2026 | **Vorwärm-Versuch gestrichen, der Index-Nachtrag rückt vor** – „Ausgang begonnen" läuft schon vor jeder Lage am selben Standort, und die Store-Lage blieb bei 13 ms in IAD | [16.2](spec/16-2-cpu-je-schritt.md) |
| 23.10.2026 | **„Veraltete Ansichten aufräumen" braucht keinen eigenen Nachtplatz** und kann an jedem Tag parallel laufen – `/trophaeen` fasst keinen Cron-Code an; jede weitere Ansicht, die wegfallen soll, wird ebenso geprüft | [16.2](spec/16-2-offene-stufen.md) |
| 24.10.2026 | **Der bessere Wartungs-Leerlauf der Nacht zum 24.10. gilt nicht als erreichtes Budget** – er kommt vom Standortwechsel, die Zeilen je Aufruf sind unverändert; Store- und Markt-Lage werden nur weiter beobachtet, keine eigene Untersuchung | [16.2](spec/16-2-cpu-je-schritt.md) |
| 24.10.2026 | **Reine Nachtauswertungen werden direkt geschrieben, ohne Diff vorab** – einen Diff gibt es nur, wenn sich eine Regel, eine Entscheidung oder der Plan ändert | CLAUDE.md |
| 24.10.2026 | **Endlos-Scrollen in der Sammlung:** Zwischenspeicher je Filterkombination, beim Zurückkommen sofort anzeigen und den geladenen Bereich still neu holen | [16.2](spec/16-2-endlos-scrollen.md) |
| 24.10.2026 | **Das Änderungsprotokoll scrollt mit, die Arbeitslisten blättern weiter** – aus ihnen verschwinden Einträge nach jeder Entscheidung | [16.2](spec/16-2-endlos-scrollen.md) |
| 24.10.2026 | **`g.id` als letzter Sortierschlüssel der Sammlung**, mit Test | [16.2](spec/16-2-endlos-scrollen.md) |
| 24.10.2026 | **Endlos-Scrollen heute bauen und deployen, `paths-ignore` für `docs/**`, `README.md`, `CLAUDE.md` gleich mit** (Stufe 22) | [16.2](spec/16-2-endlos-scrollen.md), [15.2](spec/15-repository-deployment.md) |
| 24.10.2026 | **Stufe 22 (Endlos-Scrollen) abgenommen** | [16.2](spec/16-2-endlos-scrollen.md) |
| 24.10.2026 | **Obergrenze fürs IGDB-Auffrischen (18n):** höchstens ⌈verknüpfte Spiele ÷ 200⌉ Aufrufe je Nacht (Puffer 75 %), statt fest zwei; eigene Nacht vor dem 01.11., vor dem Index-Nachtrag | [10.1](spec/10-1-cron-schritte.md), [16.2](spec/16-2-offene-stufen.md) |
| 24.10.2026 | **`auffrischen_stau` zur Kenntnis (grau) ab 11 Tagen** – nicht 10: Der Abbau eines vollen Staus erreicht knapp 10, mit einer ausgefallenen Nacht knapp 11 | [16.2](spec/16-2-betriebswarnungen.md) |
| 24.10.2026 | **„Metadaten auffrischen" läuft mit einem Klick durch alle verknüpften Spiele**, mit Fortschritt direkt unter den Knöpfen (Nachtrag 18n-b) – statt zehn Klicks ohne sichtbare Rückmeldung | [7.6](spec/07-6-igdb.md) |
| 25.10.2026 | **Sicherung (`backup.json`, 212 ms CPU) und Kaufliste-Portion werden bei der Budget-Bewertung am 02.11. entschieden**; bis dahin ein Vorschlag, gebaut wird erst danach | [16.2](spec/16-2-bewertung-02-11.md) |
| 25.10.2026 | **Der Dump wird abgelegt, auch wenn `backup.json` scheitert, und der Lauf endet dann rot** – sofort gebaut, nicht erst nach der Bewertung; ob `backup.json` portioniert oder ohne Worker entsteht, bleibt für den 02.11. | [14.2](spec/14-backup-export.md), [16.2](spec/16-2-bewertung-02-11.md) |
| 25.10.2026 | **Die Zeiten der Automatik in den Einstellungen werden aus UTC in der Ortszeit des Geräts gerechnet**, statt als Uhrzeit dazustehen | [10.1](spec/10-1-cron.md) |
| 25.10.2026 | **Nachtläufe werden nicht mehr täglich ausgewertet**, sondern bei einer Betriebswarnung und zu Messterminen – der nächste ist die Nacht zum 01.11. (erste Auffrisch-Grenze, Kaufliste, erste Sonntagssicherung mit neuem Ablauf); für die Bewertung am 02.11. die Nächte 31.10. bis 02.11. (Telemetry hält drei Tage) | [16.2](spec/16-2-bewertung-02-11.md) |
| 25.10.2026 | **Kleinanzeigen wird keine Datenquelle, auch kein Suchlink** – keine offizielle Such-API gefunden, Scraping hieße Bot-Schutz umgehen (öffentliches Repository), Freitext-Titel, Pakete und VB-Preise passen nicht zu Plattformprüfung, Zuordnung und Preisverlauf | [7.3](spec/07-3-ebay-betrieb.md) |
| 29.10.2026 | **Von den veralteten Ansichten wird nur `/trophaeen` entfernt** (Stufe 23); `/pruefen`, die übrigen Werkzeuge sowie „Abweichungen" und „Anzeige" in den Einstellungen bleiben | [16.2](spec/16-2-offene-stufen.md) |
| 29.10.2026 | **Green Compute ist ein offener Versuch, frühestens nach der Auswertung vom 01.11.**, in eigener Nacht und je Standort gemessen – einen festen Standort für den Cron bietet Cloudflare nicht | [10.1](spec/10-1-cron-cpu.md) |
| 30.10.2026 | **20g (Preisalarm) wird vorgezogen**, vor Index-Nachtrag, 18m-b und die Neubewertung „Nachtläufe bis 05:00 UTC / Cron je Minute“: Keiner davon ist Bedingung für 20g, und 20g rechnet in den Abendläufen, nicht in den Nachtfenstern. Prototyp sofort, Bau bis 02.11., Deploy frühestens nach der Bewertung am 02.11. | [16.2](spec/16-2-offene-stufen.md) |
| 30.10.2026 | **Preisalarm (20g): Die Glocke wird grün, sobald ein Preisalarm offen ist** – Rangfolge Rot → Preis → Posten → zur Kenntnis; Posten darunter zeigt der Nebenpunkt (am Prototyp) | [16.2](spec/16-2-offene-stufen.md) |
| 30.10.2026 | **Preisalarm (20g): eigener Ton Türkis `#39b5a4`**, nicht das Grün von „am Spielen“ und PS Vita – neben einem Vita-Kennzeichen wäre das doppeldeutig | [16.2](spec/16-2-offene-stufen.md) |
| 30.10.2026 | **Preisalarm (20g): eine Meldung je Release und Kanal mit dem tiefsten Preis**, statt je Reihe – sonst zwei Zeilen, wenn Händler- und Marktreihe am selben Tag denselben Preis tragen (18.10.2026 gesehen) | [16.2](spec/16-2-offene-stufen.md) |
| 30.10.2026 | **Preisalarm (20g): Quittiert wird nur über den Haken**; der Titel führt ins Spieldetail, ohne zu quittieren | [16.2](spec/16-2-offene-stufen.md) |
| 30.10.2026 | **Preisalarm (20g): Das Feld „Preisalarm unter … €“ steht in der Release-Karte**, nur bei offenem Wunsch oder Kauf, leer und nie vorbelegt | [16.2](spec/16-2-offene-stufen.md) |
| 30.10.2026 | **Preisalarm (20g): Die Grenze sitzt am Release, nicht an der Absicht** – ein Wunsch auf der Kaufliste ist eine Kopie, der Wunsch bleibt offen; zwei Grenzen für ein Release hätten keine Regel. Wirksam und sichtbar nur bei offener Absicht | [16.2](spec/16-2-offene-stufen.md) |
| 30.10.2026 | **Preisalarm (20g): Eine neu gesetzte Grenze über dem aktuellen Preis meldet beim nächsten Abendlauf**; das Feld sagt gleich „liegt schon darunter“ | [16.2](spec/16-2-offene-stufen.md) |
| 01.11.2026 | **Messskripte, die nur Betriebszahlen lesen, kommen ins Repository** (`scripts/nacht.mjs`); solche mit Nutzerdaten bleiben im Scratchpad | [16.2](spec/16-2-naechte.md) |
| 02.11.2026 | **Das IGDB-Auffrischen schreibt eine Portion in einem Batch, statt die Portion zu verkleinern** (Nachtrag 18n-c); **20g wird erst nach der Nacht zum 03.11. deployt**, damit die erste Nacht mit 18n-c für sich steht. Budget, Sicherung und Kaufliste aus der Bewertung vom 02.11. bleiben dabei offen | [16.2](spec/16-2-cpu-je-schritt.md) |
| 02.11.2026 | **`backup.json` entsteht in der Sicherungs-Action aus dem Dump, nicht über die Route**; die Route bleibt für den Download von Hand. **Die Kaufliste behält 50 Käufe je Aufruf.** Das Budget arbeitender Aufrufe wird erst mit der Nacht zum 03.11. bewertet | [14.2](spec/14-backup-export.md), [16.2](spec/16-2-bewertung-02-11.md) |
| 03.11.2026 | **Das Budget arbeitender Aufrufe bleibt Ziel und wird gezielt angegangen** (Median ≤ 8, P90 ≤ 10, keiner über 15 ms) – nicht gelockert, obwohl seit dem 17.10. nichts abbrach; erst 20g, dann die Schritte nach dem Muster von 18n-c, zuerst der Sync | [16.2](spec/16-2-bewertung-02-11.md) |
| 03.11.2026 | **Das IGDB-Auffrischen bleibt mit 8–10 ms, wie es ist**; erst bei einem Abbruch oder einem Wert über 15 ms wird es wieder angesehen | [16.2](spec/16-2-bewertung-02-11.md) |
| 04.11.2026 | **Die Optimierung geht vom teuersten Aufruf abwärts**: Spielzeit, dann Sync, dann Kaufliste (statt nach Häufigkeit mal Überschreitung) | [16.2](spec/16-2-bewertung-02-11.md) |
| 04.11.2026 | **Die Spielzeit holt nachts nur die Spitze; voll läuft sie nur bei neuem Release, abweichender Sortierung oder nach 30 Tagen** – dass ein nicht frisch gespielter Titel dadurch später zugeordnet wird, ist in Ordnung (Stufe 18o) | [7.7](spec/07-7-psn-weitere-daten.md) |
| 04.11.2026 | **Der Haken am Preisalarm soll zurücknehmbar werden, aber nicht jetzt** | [16.2](spec/16-2-preisalarm.md) |
| 04.11.2026 | **Die 22 ms beim IGDB-Auffrischen ändern vorerst nichts**: Entschieden wird nach dem nächsten Stau ab dem 08.11., an mehreren Aufrufen und Standorten | [16.2](spec/16-2-bewertung-02-11.md) |
| 06.11.2026 | **Am Cron wird frühestens nach der Auswertung der Nacht zum 08.11. etwas geändert**, und der Sync-Plan wartet bis dahin | [16.2](spec/16-2-naechte-2.md) |
| 06.11.2026 | **Ein Preisalarm entfällt automatisch, wenn der Preis weg ist** („wenn weg, dann weg"), eine Grenz-Meldung erst über der Grenze; **kommt der Preis wieder, meldet er neu**. Die relative Regel wird im Dezember neu gemessen; der Haken bleibt im Spieldetail 15 Tage zurücknehmbar, so lange wie ein Store-Sale | [16.2](spec/16-2-preisalarm.md) |
| 06.11.2026 | **Eine abgehakte Preisalarm-Zeile bleibt an ihrem Platz**, kleiner und weiter als Link | [16.2](spec/16-2-preisalarm.md) |
| 07.11.2026 | **Dashboard neu angeordnet** (Stufe 24): am Desktop oben Trophäen-Level mit „Anteil je Stufe" neben Je Plattform mit dem Bestand, gleich hoch; darunter vier flache Kästen (Trophäen, Spiele, Physisch, Digital) mit Zeichen; dann Kreis, letztes Platin und **letzte Trophäe** dreispaltig, wo die Breite reicht; unten die Jahre. Auf dem Handy Trophäen-Level, Je Plattform, Kästen, Kreis, Jahre, Log. **Flächen** je Abschnitt gegen das Überladene (aus drei Varianten), die Legende eng am Text | [13.1](spec/13-1-ansichten.md), [13.2](spec/13-2-darstellungsregeln.md) |
| 07.11.2026 | **Backlog und To-Do fallen als Kasten weg** (in der Navigation erreichbar); „Digital" zeigt alle Releases mit digitaler Berechtigung und „davon n" mit dem PS-Plus-Zeichen; die letzte Trophäe trägt unseren Pokal in der Stufenfarbe, nicht Sonys Bild – **am selben Tag zurückgenommen** (Stufe 24b): Gemeint war das Symbol aus PSN | [13.1](spec/13-1-ansichten.md) |
| 07.11.2026 | **Plattformen stehen überall die neueste zuerst**: PS5, PS4, PS3, Vita | [13.2](spec/13-2-darstellungsregeln.md) |
| 07.11.2026 | **Zeichen:** Trophäen als Gruppe (Platin groß hinten, Silber und Bronze leicht dahinter, Gold vorn), die Sammlung als **Regal** – auch in der Navigation | [13.1](spec/13-1-ansichten.md) |
| 07.11.2026 | **Die letzte Trophäe zeigt ihr Symbol aus PSN** wie die Trophäenliste, unser Pokal nur als Rückfall; **Spiele, Physisch und Digital führen in die Sammlung**, nach Besitz gefiltert (Stufe 24b) | [13.1](spec/13-1-ansichten.md) |
| 07.11.2026 | **Der Wrap-up läuft ohne Zwischenhalt durch:** schreiben, committen, mergen, pushen, erst danach melden – geänderte Regeln stehen als Diff im Abschlussbericht statt vorab zur Freigabe | CLAUDE.md |
| 08.11.2026 | **Das IGDB-Auffrischen bleibt, wie es ist** – auch mit zwei Aufrufen knapp über 15 ms | [16.2](spec/16-2-bewertung-02-11.md) |
| 08.11.2026 | **Sync-Plan: alles planen und am Stück bauen, ausgeliefert getrennt** – Änderungen an einzelnen Schritten dürfen zusammen raus, gemeinsamer Code (Token, Lage) in eigener Nacht | [16.2](spec/16-2-bewertung-02-11.md) |
| 08.11.2026 | **Das PSN-Access-Token wird wiederverwendet** statt in jedem Aufruf erneuert, verschlüsselt in `psn_credentials` wie das Refresh-Token (Nachtrag 18q) | [7.1](spec/07-1-psn-trophaeen.md) |
| 12.11.2026 | **18q (Token-Pfad) vor 18p (Schritte bündeln)**, 18p erst nach der Kaufliste-Nacht zum 15.11. ausgeliefert; was sinnvoll ist, wird gleich deployt | [16.2](spec/16-2-bewertung-02-11.md) |
| 15.11.2026 | **Die Klartext-Prüfung des Dumps wird an 18q angepasst** – `d1_migrations` ausgenommen, sechs statt vier Chiffrat-/IV-Werte (Nachtrag 18q-b) | [14.5](spec/14-backup-export.md) |
| 15.11.2026 | **Zurück leert zuerst die Suche** und bleibt in der Liste – für alle Listen mit Suche, nicht nur die Sammlung (finale Stufe 2, f2a) | [13.3](spec/13-3-bedienung.md) |
| 15.11.2026 | **Erspieltes Platin in der Platinfarbe**, nicht in Gold (f2a) | [13.2](spec/13-2-darstellungsregeln.md) |
| 15.11.2026 | **Der Feed „Neu“ endet am Desktop mit der linken Spalte** und wird auf ganze Einträge abgeschnitten, kein Scrollbereich (f2d) | [13.2](spec/13-2-trophaeen-und-dashboard.md) |
| 15.11.2026 | **Zeichen für Kaufliste, Lücken und Backlog nur am Desktop** (Reiter und Seitenleiste, dort auch Stern und Haken); gewählt Einkaufswagen, gestrichelte Hülle, Sanduhr, für „Spiel anlegen“ die Hülle mit Plus (f2c) | [13.2](spec/13-2-darstellungsregeln.md), [13.3](spec/13-3-gestaltung-und-pwa.md) |
| 15.11.2026 | **Filter und Sortierung in einer Zeile**, alle Pillen **28 px**; gesetzte Filter am Handy in eigener Zeile (f2b) | [13.3](spec/13-3-bedienung.md) |
| 15.11.2026 | **Kurztext in der Sortier-Pille**: „Favoriten zuerst“ und „Release“ (für Erscheinungsdatum) (f2b) – im Menü zunächst der volle Text, am selben Tag zurückgenommen (Zeile unten) | [5.1](spec/05-1-favorit-und-sortierung.md) |
| 15.11.2026 | **Zurück schließt die offene Filtertafel** am Handy, wie bei der Suche (f2b) | [13.3](spec/13-3-bedienung.md) |
| 15.11.2026 | **„Spiel anlegen“ als Zeichen in der Kopfzeile der Sammlung**, am Handy und am Desktop; im Scanner bleibt der Textknopf (f2c) | [13.2](spec/13-2-darstellungsregeln.md) |
| 15.11.2026 | **Auch im Sortiermenü stehen „Favoriten zuerst“ und „Release“** – je Kriterium eine Beschriftung (Nachtrag f2b-b) | [5.1](spec/05-1-favorit-und-sortierung.md) |
| 15.11.2026 | **Zurück schließt auch das offene Sortiermenü**; Zurück aus einer Suche nimmt nur den Begriff, nie Filter oder Sortierung (Nachtrag f2b-c) | [13.3](spec/13-3-bedienung.md) |
| 15.11.2026 | **Das Suchfeld bleibt nach dem Leeren per Kreuz offen** | [13.3](spec/13-3-bedienung.md) |
| 15.11.2026 | **Die Platin-Zahl der Plattformtabelle im Dashboard bleibt golden** – nur das Platin-Zeichen der Sammlung ist platinblau | [16.4](spec/16-4-finale-stufen.md) |
| 15.11.2026 | **Fehlende PS+-Berechtigungen (Befund GTA V) gehören zu Stufe 1**, nicht vor die Nacht zum 22.11.; bis dahin von Hand im Spieldetail | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 21.11.2026 | **Die Disc-Prüfung wird gebündelt** (Nachtrag 18p-b), die Portion bleibt 50; gemessen wird in der Nacht zum 16.12., **nicht vorab im Messworker** | [16.2](spec/16-2-bewertung-02-11.md) |
| 21.11.2026 | **Die Grenze 05:00 UTC gilt nur für den Cron des Workers**, nicht für die Actions; ihr leerer Rückfall darf später enden | [16.2](spec/16-2-betriebswarnungen.md) |
| 21.11.2026 | **Die rote Warnung `zugang_endet` wird erst nach dem 28.11. umgebaut**, wenn feststeht, ob Sonys Datum für die ganze Kette gilt; NPSSO weiter nicht vorsorglich erneuern | [7.1](spec/07-1-psn-trophaeen.md) |
| 22.11.2026 | **Nachtfenster: PSN 00:00–02:55 (36 Aufrufe), Wartung 03:00–04:55 UTC (24)**; der Index-Nachtrag ist keine Bedingung dafür | [10.1](spec/10-1-cron.md), [16.2](spec/16-2-betriebswarnungen.md) |
| 22.11.2026 | **Die Actions rücken auf 13:17 / 15:17 (Markt) und 13:47 / 15:47 UTC (Store)**, als eigener Nachtrag 18r-b einen Tag nach 18r | [16.2](spec/16-2-betriebswarnungen.md) |
| 23.11.2026 | **18r-b wird noch am 23.11. gemergt, beide Preis-Actions danach einmal von Hand gestartet**, statt bis zum 24.11. zu warten | [16.2](spec/16-2-betriebswarnungen.md) |
| 23.11.2026 | **Der Index-Nachtrag wird am 24.11. nach der Nachtauswertung geplant** | [16.2](spec/16-2-offene-stufen.md) |
| 24.11.2026 | **Der Anmeldeweg (Refresh-Token oder NPSSO) steht in der Cron-Zeile**, vor dem NPSSO-Ende am 28.11. deployt (Nachtrag 18q-c) | [7.1](spec/07-1-psn-trophaeen.md) |
| 24.11.2026 | **Index-Nachtrag 18s in einem Rutsch**, Testbestand der Lesekosten im selben Branch (zwei Commits), noch am 24.11. deployt | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 24.11.2026 | **Die Spielzeit-Spitze wird erst geplant, wenn sie auch gebaut und deployt wird** | [16.2](spec/16-2-offene-stufen.md) |
| 24.11.2026 | **Kein Handlauf der Preis-Actions am 24.11.**, auch nicht bei einer Stillstand-Warnung: Erst die Nacht zum 25.11. zeigt, ob der neue Zeitplan von selbst läuft | [16.2](spec/16-2-betriebswarnungen.md) |
| 25.11.2026 | **Kein Teilindex für `discBelegt`**: zu wenig Gewinn für eine Migration | [16.2](spec/16-2-cpu-und-betrieb.md) |
| 27.11.2026 | **Die Schwellen der Preisläufe bleiben bei 30 h Stillstand und 42 h Store-Ziel**, trotz 8 bis 9 h 44 Verspätung am Nachmittag; 36 h / 48 h verworfen | [16.2](spec/16-2-betriebswarnungen.md) |
| 27.11.2026 | **Die Spielzeit-Spitze wartet bis zum Ende der NPSSO-Beobachtung** (Nacht zum 08.12. oder ein neues NPSSO): Ihr Hebel ist die Anmeldung um 00:55, die beobachtet wird | [16.2](spec/16-2-bewertung-02-11.md) |
| 27.11.2026 | **Der Sync wird in einem Rutsch optimiert** (Abruf und Normalisierung), mit der Spitze nach dem Ende der NPSSO-Beobachtung; nichts davon wird vorab gebaut | [16.2](spec/16-2-offene-stufen.md) |
| 27.11.2026 | **Die Startseite wird nicht umgebaut**, nur bewertet (rund 11 000 Zeilen je Öffnen, 0,2 % des Tages); ihr Messtest bleibt mit Grenze | [16.2](spec/16-2-offene-stufen.md) |
| 27.11.2026 | **Wunschliste, Kaufliste und Lücken nur als Zeilen** (Preisliste am Prototyp), die Kacheln dort sind gestrichen | [13.3](spec/13-3-bedienung.md) |
| 27.11.2026 | **Die Kandidatenblöcke der Kaufliste entfallen**; Lücken bekommen ein eigenes „auf die Kaufliste" | [13.1](spec/13-1-ansichten-listen-und-werkzeuge.md) |
| 27.11.2026 | **„auf die Kaufliste" liegt am Handy nur im Menü „⋯"**, am Desktop als Knopf in der Zeile | [13.3](spec/13-3-bedienung.md) |
| 27.11.2026 | **Erledigt wird durch Erfassen, nicht von Hand:** „Disc erfassen" und „digital erfassen" in Wunschliste, Kaufliste (und Disc in Lücken), „erledigt" entfällt dort | [5](spec/05-absichten.md), [13.1](spec/13-1-ansichten.md) |
| 27.11.2026 | **Der Prüfstempel der Disc-Fassung bleibt nach einem Rückgängig auf „jetzt"**; Lücken-Kaufstatus und Scanner-Rückgängig als eigene Nachträge später | [5](spec/05-absichten.md), [16.4](spec/16-4-finale-stufen.md) |
| 27.11.2026 | **Am Desktop keine Hauptaktion doppelt im Menü**; der Angebotseintrag heißt „Gebrauchtangebot prüfen …" | [13.3](spec/13-3-bedienung.md) |
| 27.11.2026 | **Trophäenlisten werden weiter von Hand zugeordnet**, der Hinweis bleibt in der Glocke – kein deutlicherer Posten | [7.2](spec/07-2-matching.md) |
| 27.11.2026 | **Ein digitaler Neuzugang geht vom Kauf aus, nicht von der Trophäenliste:** Sonys Kaufliste trägt Produkt- und Concept-Id; Stufe 18t merkt Käufe ohne Release, Stufe b legt daraus mit einem Tipp Spiel, Release mit IGDB, Store-Produkt und Berechtigung an. Physisch bleibt der Barcode | [7.7](spec/07-7-psn-weitere-daten.md), [16.2](spec/16-2-offene-stufen.md) |
| 27.11.2026 | **Übernommen wird nach einem Tipp, nicht automatisch**, auch bei einem Treffer über die Concept-Id – mindestens bis die ersten Fälle gesehen sind | [16.2](spec/16-2-offene-stufen.md) |
| 27.11.2026 | **Die Kaufliste läuft zusätzlich in der Nacht einer neuen Trophäenliste ohne Release** (Auslöser statt einer nächtlichen ersten Seite, deren Reihenfolge nicht gemessen ist); sonst wöchentlich | [7.7](spec/07-7-psn-weitere-daten.md) |
| 27.11.2026 | **Stufe 18t wird noch am 27.11. deployt**, nicht erst nach der NPSSO-Beobachtung: Sie berührt die Anmeldung nicht, die Nacht zum 28.11. misst den Leerlauf, die zum 29.11. den ersten Lauf | [16.2](spec/16-2-offene-stufen.md) |
| 27.11.2026 | **f2e-c vor der finalen Stufe 2.** „im Angebot" heißt im Preisfilter nur der Store, kein Gebrauchtangebot; der Filter gilt auch für die Lücken | [13.1](spec/13-1-ansichten.md) |
| 27.11.2026 | **Einmalige Ausnahme von „Nutzerdaten ändert nur der Nutzer":** Die vier Korrekturen aus der Prüfung der importierten Wunschlisten (16.4) hat Claude auf ausdrückliche Erlaubnis über die Routen der Anwendung ausgeführt – drei IGDB-Verknüpfungen, ein Umbenennen, zwei Plattformwechsel samt Löschen der leeren Releases. Das Änderungsprotokoll trägt sie mit Quelle `nutzer`. Gilt nur für diese vier Spiele; die Regel bleibt | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 27.11.2026 | **Plattform beim Import nach dem Datum der Liste:** die neueste, die es damals gab, statt der neuesten überhaupt (ersetzt für den Import die Regel vom 15.09.2026); im Dropdown änderbar | [8.2](spec/08-2-wunschlisten-import.md) |
| 27.11.2026 | **Ein einziger Titeltreffer mit mehr als einem Jahr Abstand zur Liste geht zur Durchsicht**, statt still übernommen zu werden – das Jahr ist ein Hinweis, kein Zwang | [8.2](spec/08-2-wunschlisten-import.md) |
| 27.11.2026 | **Besitz beim Import:** Disc oder gekaufte Berechtigung am selben Release verhindert die Übernahme; PS Plus zählt nicht, eine andere Plattform blockiert nicht | [8.2](spec/08-2-wunschlisten-import.md) |
| 27.11.2026 | **„Wunsch umhängen" zurückgestellt**, bis ein Fall auftritt, den „Anderen Eintrag wählen" nicht löst | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 27.11.2026 | **Ähnliche Wünsche nur als Hinweis**, beim Hinzufügen und in der Import-Durchsicht – keine Sperre | [8.2](spec/08-2-wunschlisten-import.md) |
| 27.11.2026 | **Der Cursor steht im Feld, das ein Tipp aufklappt**, überall; nicht in Feldern, die von selbst offen stehen | [13.3](spec/13-3-bedienung.md) |
| 27.11.2026 | **Ein Vorgang, eine Zeile** in Änderungen, Spielverlauf und Feed – als Zeile mit Zusatz, nicht aufklappbar | [8.5](spec/08-5-aenderungsprotokoll.md) |
| 27.11.2026 | „Zustand …" an den Backlog-Kandidaten **zunächst ohne Rückgängig**; ein vollständiges käme als eigener Nachtrag | [5.4](spec/05-4-todo-und-kopplung.md) |
| 27.11.2026 | **Kein Umbau der Blockübernahme** des Wunschlisten-Imports – ein so großer Import kommt nicht wieder | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 28.11.2026 | **Der Scanner wird nur für das Handy gestaltet**; der PC-Weg bleibt lauffähig, ohne Weiterentwicklung | [9.1](spec/09-1-scanner-am-handy.md) |
| 28.11.2026 | Scanner: **eine Karte je Fall**, vier Muster aus Ton und Vibration, eigene Tokens `--scan-regal` / `--scan-erfasst` (Türkis trotz Nähe zu PS4 abgenommen), flachere Kamera bei Treffern | [9.1](spec/09-1-scanner-am-handy.md) |
| 28.11.2026 | **Letzte Scans nur auf dem Gerät**, die letzten 50, Abgebrochene mit; **Fall 3 in einem Tipp** (Anlegen + Disc erfassen); Erfasst-Karte kompakt, Kamera läuft weiter | [9.1](spec/09-1-scanner-am-handy.md) |
| 28.11.2026 | **Reihenfolge der finalen Stufe 1:** f1g → zweiter vollständiger Scan-Durchgang (alte offene Codes laufen mit) → Prüfbericht → Block B, PS+, Schnittfassungen | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 28.11.2026 | **Bluetooth-Verzögerung des Scanner-Tons wird nicht ausgeglichen** – über den Lautsprecher synchron, mit Kopfhörern kommt der Ton nach der Vibration | [9.1](spec/09-1-scanner-am-handy.md) |
| 28.11.2026 | **Collection-Disc: ein Exemplar je enthaltenem Spiel mit demselben Code**, kein eigenes Spiel „Collection"; Disc-Gesamtzahlen zählen Hüllen | [3](spec/03-sammlung.md) |
| 28.11.2026 | Scanner: **Rahmen bleibt in der Farbe des Falls, bis wieder gescannt werden kann** | [9.1](spec/09-1-scanner-am-handy.md) |
| 28.11.2026 | Scanner: **IGDB-Bundle in Fall 3 führt zu den Spielen der Sammlung**, vorab angekreuzt; eigenes Spiel nur als leiser Weg | [9.1](spec/09-1-scanner-am-handy.md) |
| 28.11.2026 | **Keine Optimierung der Lesekosten von Dashboard und Sammlung** trotz 80 % des D1-Tageskontingents – der Scan-Tag war ein Ausnahmefall | [16.2](spec/16-2-offene-stufen.md) |
| 29.11.2026 | Stufe 18t-b: **gemerkte Käufe lassen sich auch mehrere auf einmal ausblenden** (Mehrfachauswahl), dauerhaft und zurücknehmbar | [16.2](spec/16-2-kaeufe-ohne-spiel.md) |
| 29.11.2026 | 18t-b: ein übernommener Kauf wird **markiert statt gelöscht** (`psn_purchase_open.release_id`) | [7.7](spec/07-7-ps-plus-gegen-kauf.md) |
| 29.11.2026 | 18t-b: der Feed **bündelt** mehrere ausgeblendete Käufe zu einer Zeile; das Änderungsprotokoll nicht | [8.5](spec/08-5-aenderungsprotokoll.md) |
| 29.11.2026 | 18t-b: die übernommene Berechtigung hat Herkunft **`psn`**; „ohne IGDB übernehmen" setzt **„gibt es bei IGDB nicht"** | [7.7](spec/07-7-ps-plus-gegen-kauf.md) |
| 29.11.2026 | Getrennte DLC-Trophäenlisten (HITMAN 2 Expansion) **erst im Prüfbericht zählen**, dann über „Zusatzliste am Release" entscheiden | [16.4](spec/16-4-scan-durchgang.md) |
| 29.11.2026 | Der letzte offene Code war ein Fehlscan und **fällt mit der Tabelle `unresolved_scan`** | [9.3](spec/09-3-ean-quellen.md) |
| 29.11.2026 | Scanner f1j: **fehlende Spiele eines Bundles sind ankreuzbar, aber nie vorgewählt** – IGDB führt auch Download-Beigaben | [9.1](spec/09-1-scanner-am-handy.md) |
| 29.11.2026 | Stufe 18t-b nach Prototyp: **eigene Ansicht „Käufe ohne Spiel"** statt Block in den Einstellungen; Glocke als gelber Posten; „Spiel schon da" als Gruppe oben; „ohne IGDB-Eintrag übernehmen" leise; bei IGDB-Zweifel „als eigenes Spiel" als Hauptknopf | [16.2](spec/16-2-kaeufe-ohne-spiel.md) |
| 04.12.2026 | 18m-c: **keine Vorhersage des Zugangsendes** – `zugang_endet` entfällt, den Ablauf meldet nur `zugang_abgelaufen`; keine schwache Vorwarnung auf der Refresh-Frist | [7.1](spec/07-1-psn-trophaeen.md) |
| 04.12.2026 | 18m-c: Liegt Sonys Datum zurück, **entfällt die Zeile „Sony nennt als Frist"** in den Einstellungen; der Satz oben nennt das Datum | [7.1](spec/07-1-psn-trophaeen.md) |
| 04.12.2026 | 18o-b: **Spielzeit-Volllauf ohne Anlass `neu`** – eine lokale Zuordnung im Wartungsfenster übernimmt ihn, mit Ereignis `zugeordnet` (Quelle `sync`); der Volllauf läuft nur noch bei Frist und Sortierung, **100 statt 200 Titel je Seite** | [7.7](spec/07-7-psn-weitere-daten.md) |
| 04.12.2026 | **Sync-Seiten bleiben bei 100 Titeln** (50 verworfen); `ACCESS_RESTZEIT_MS` 10 → 3 min **zurückgestellt bis nach dem 13.12.** – verschiebt die Anmeldung nur | [16.2](spec/16-2-bewertung-02-11.md) |
| 04.12.2026 | 18o-b: **ersten Volllauf mit 100 Titeln vorziehen** – `vollAm` der Spielzeit-Runde in der Produktion von Hand auf den 03.11. gesetzt (Betriebszustand, keine Nutzerdaten), Messung in der Nacht zum 05.12. | [7.7](spec/07-7-psn-weitere-daten.md) |
| 04.12.2026 | 20j-b: Die Produktwahl **bevorzugt das Grundspiel, nicht das günstigste Produkt** – ein Sale soll das Produkt nicht wechseln; eine andere Edition wählt der Nutzer künftig im Punktmenü (Nachtrag 20j-c) | [7.4](spec/07-4-store-produktwahl.md) |
| 04.12.2026 | Ein Remaster, das die Trophäenliste des Originals teilt, bleibt **ein Release am Original-Spiel** (Version), kein eigenes Spiel (Anlass: ein PS5-Remaster, 04.12.) | [3](spec/03-sammlung.md) |
| 04.12.2026 | f1l: Einstellungen **in vier Abschnitte** (Verbindungen, Automatik, Sicherung und Werkzeuge, Diagnose), **eBay als eigene Karte**, „Jetzt abrufen" in der Automatik-Zeile „Trophäen und Spielzeit", **eigene Ansicht „Store-Einträge nachtragen"** mit Link „Im Store suchen" je Zeile – am Prototyp | [16.4](spec/16-4-einstellungen.md) |
| 04.12.2026 | 20j-b durfte **am selben Tag** deployt werden, nach Durchsicht der Liste des ersten Laufs durch den Nutzer | [7.4](spec/07-4-store-befunde.md) |
| 05.12.2026 | **Lesekosten-Nachtrag 24d gebaut, revidiert „keine Optimierung“ vom 28.11.** – die Wunsch-Prüfung in `NUR_WUNSCH` geht über den Release-Index | [16.2](spec/16-2-offene-stufen.md) |
| 05.12.2026 | f1l: Die Werkzeuge Trophäenlisten zuordnen, Prüfliste und Ohne IGDB-Eintrag tragen **keine Zahl** – jede kostete eine Anfrage beim Öffnen | [16.4](spec/16-4-einstellungen.md) |
| 06.12.2026 | 20j-c: Store-Fassung wählen als **eine Zeile im Punktmenü mit „ändern“ und eigener Auswahltafel** (Variante B), nicht als Liste direkt im Menü | [16.4](spec/16-4-einstellungen.md) |
| 06.12.2026 | 20j-c: je Fassung **Sonys Inhaltsliste immer offen**, der **Preis als Link** auf die Produktseite; markiert wird nur das **Grundspiel**, nicht wer gewählt hat | [16.4](spec/16-4-einstellungen.md) |
| 06.12.2026 | Wird eine gewählte Fassung unkäuflich, **wechselt der Store-Preis aufs Grundspiel** (wie bisher); die eBay-Suche bleibt titelweit und kennt keine Fassung | [7.4](spec/07-4-store-produktwahl.md) |
| 06.12.2026 | **Kein Verweis auf Bündel** bei beiden Spielen (verworfen) – ein Bündel steht nur im Concept eines der Spiele | [16.4](spec/16-4-einstellungen.md) |
| 06.12.2026 | Nachtläufe vorerst **nicht optimieren** (Kaufliste über dem Budget, kein Abbruch) – neu bewerten nach der Disc-Messung um den 16.12. | [16.2](spec/16-2-naechte-4.md) |
| 06.12.2026 | Neuer Laptop: Regel „ein `wrangler dev` und ein Chrome, nie neben Vitest oder Build“ **gelockert** nach Messung – Vitest, Build und Bilder dürfen nebeneinander laufen | CLAUDE.md, [lehren.md](lehren.md) |
| 06.12.2026 | 20j-d: Der Store-Preis kommt von der **günstigsten Fassung aus der eigenen und allen mit strikt höherem regulärem Preis**; Rang ist der reguläre Preis – hebt „ein Sale soll das Produkt nicht wechseln" (04.12.) für den Preis auf, die Zuordnung bleibt | [7.4](spec/07-4-store-produktwahl.md) |
| 06.12.2026 | 20j-d: gilt **für alle Releases, ohne Schalter**; `psn_product_id` ändert sich nie, jeder Lauf entscheidet neu | [7.4](spec/07-4-store-produktwahl.md) |
| 06.12.2026 | 20j-d: **gleicher Normalpreis = gleicher Rang, kein Wechsel**; **bei gleichem aktuellem Preis gewinnt die höhere Fassung** | [7.4](spec/07-4-store-produktwahl.md) |
| 06.12.2026 | 20j-d: Preisalarm rechnet mit dem geltenden Preis; das **Allzeittief einer höheren Fassung wird beim ersten Lauf nach dem Deploy einmal abgefangen**, die Grenze nicht | [16.2](spec/16-2-preisalarm.md) |
| 06.12.2026 | 20j-d: Anzeige **Variante D** (Fassungsname ohne Spieltitel, zweite Zeile „günstiger als Grundversion …"/„deine Fassung …"), „Digital:" **mit Doppelpunkt**; die **Listen bleiben unverändert** | [7.4](spec/07-4-store-produktwahl.md) |
| 06.12.2026 | 20j-d: Das Diagramm **nennt die höhere Fassung beim Antippen**, ohne eigene Markierung an der Linie | [7.4](spec/07-4-store-produktwahl.md) |
| 06.12.2026 | **Store-Punkte vor dem letzten Zuordnungswechsel** werden in Preisverlauf und Preisalarm ausgeblendet, nicht gelöscht; die Regel „Punkte bei Befund `fremd` ausblenden" ist verworfen, weil das einzige Release inzwischen zugeordnet ist | [7.4](spec/07-4-store-befunde.md) |
| 06.12.2026 | 20j-c: „Grundspiel“ in der Menüzeile **bleibt wie gebaut** (erst nach dem Laden der Liste); die Zeile zeigt den Store-Namen der gewählten Fassung | [16.4](spec/16-4-einstellungen.md) |
| 06.12.2026 | Plattform aus `platforms` statt Präfix als **eigener Nachtrag 20j-e**, gebaut erst nach dem ersten Lauf von 20j-d | [16.4](spec/16-4-einstellungen.md) |
| 06.12.2026 | 20j-c-b: **„Nicht im Store" als Vermerk des Nutzers** in `/store-nachtragen` und im Spieldetail, als eigene Spalte statt Befund, **vor 20j-e gezogen**, zusammen mit „Im Store suchen" im Spieldetail | [16.4](spec/16-4-einstellungen.md) |
| 06.12.2026 | 20j-c-b: Die **Korrektur der Punktmenü-Breite bleibt**; die Karte zeigt **„Digital: nicht im Store (von dir vermerkt)"** statt „unbekannt – … kein brauchbarer Store-Eintrag bekannt" | [7.4](spec/07-4-store-befunde.md) |
| 06.12.2026 | f1e-b: Ein **offener Wunsch am selben Release** nimmt den Titel aus den Backlog-Kandidaten (Regel „A"; nicht gewählt: Regel „B", PS Plus zählt für die Kandidaten nicht als Besitz); Knopf **„auf die Wunschliste"** nur bei reinem PS-Plus-Besitz | [5.4](spec/05-4-todo-und-kopplung.md) |
| 07.12.2026 | f1m: Wer To-Do wählt, während Backlog offen ist (und umgekehrt), **hängt den Eintrag um**, statt einen zweiten anzulegen; nicht gewählt: sperren | [16.4](spec/16-4-nachtraege-dezember.md) |
| 07.12.2026 | f1n: Ein Release **nur mit PS Plus und nicht gespielt** zählt in der Sammlung nicht mit; **gespielt = Spielzeit über 0 oder Trophäenliste**, ohne Wunsch-Bedingung; dieselbe Definition gilt für die Backlog-Kandidaten, dort schließt der offene Wunsch weiter aus | [16.4](spec/16-4-nachtraege-dezember.md) |
| 07.12.2026 | f1o: Ein **Cross-Gen-Kauf hängt am vorhandenen Release** der anderen Plattform („Weg 1"), statt einen zweiten Release anzulegen; nicht gewählt: Releases mit nur einer Trophäenliste zusammenlegen („Weg 2") | [16.4](spec/16-4-nachtraege-dezember.md) |
| 07.12.2026 | f1m: „Rückgängig" nach dem Umhängen stellt **Art und Position** wieder her, **nicht den alten Status** – die Lücke teilt es mit dem Rückgängig von „auf To-Do" und bleibt in 5.5 offen, zu schließen für beide zusammen | [5.5](spec/05-4-todo-und-kopplung.md) |
| 07.12.2026 | f1m: „Rückgängig" für **jeden Listenknopf im Spieldetail** wird ein **eigener kleiner Nachtrag**, nicht Teil von f1m | [16.4](spec/16-4-offen-dezember.md) |
| 07.12.2026 | f1n: **Jede Trophäenliste, auch bei 0 %**, nimmt einen Release aus den Backlog-Kandidaten – „gespielt" hat genau eine Definition | [5.4](spec/05-4-todo-und-kopplung.md) |
| 07.12.2026 | f1o: Merkmal für „derselbe Kauf" ist eine **PS4-Kaufmeldung mit PS5-Produkt (`PPSA`), deren Spiel schon einen PS5-Release mit Kauf hat** – statt Berechtigungs-Id oder `platforms`, die der Wochenlauf nicht kennt; gestützt auf zwei Fälle, als Vermutung zu prüfen | [16.4](spec/16-4-nachtraege-dezember.md) |
| 07.12.2026 | f1o: Die Regel gilt für **jede Kombination von Plattformen**, nicht nur PS4/PS5; Präfixe nur aus gemessenen Daten (PS3/Vita offen, bis eine echte Meldung sie zeigt) | [7.7](spec/07-7-ps-plus-gegen-kauf.md) |
| 07.12.2026 | f1o: **genau ein Release** auf der Produktplattform mit Kauf, sonst bleibt die Meldung gemerkt; **keine Beta-Ausnahme**; „gilt nicht für X" mit Rückgängig gehört in f1o, vor dem ersten Lauf | [16.4](spec/16-4-nachtraege-dezember.md) |
| 07.12.2026 | Wiederkehrende Abläufe werden **Projekt-Skills** (`.claude/skills/`): der Skill hält das Wie, die Regel bleibt in CLAUDE.md und verweist auf ihn; der Wrap-up schlägt höchstens zwei Kandidaten vor, gebaut wird nach Zustimmung | – |
| 07.12.2026 | f1p: Wunsch und Kauf erfüllt **eine Disc immer**; digital **nur bei Disc-Fassung `nein`**, und dann durch einen Kauf oder PS Plus an einem **gespielten** Release (`NICHT_GESPIELT`); `trial` und `sonstiges` nie. Jeder Weg zu „erfüllt" erbt die Regel, auch der Sync (Entscheidung A) | [5](spec/05-absichten.md) |
| 07.12.2026 | f1p: Ein **leerer Release** (keine Disc, keine Berechtigung, nicht gespielt, keine Bewertung, kein offener Eintrag) zählt **nicht zur Sammlung**, auch mit `ja` von IGDB (Entscheidung B1) | [3](spec/03-sammlung.md) |
| 07.12.2026 | f1p: Eine Waise hält nur ein **vom Nutzer gesetzter** Physisch-Status (`physical_source = 'manuell'`), kein `ja` von IGDB oder eBay (Entscheidung B2) | [5](spec/05-absichten.md) |
| 07.12.2026 | f1p: **Später gespielt** erledigt nichts automatisch (kein Bau für die Normalisierung); ein **Cross-Gen-Vermerk** (`auch_plattform`) erfüllt keinen Wunsch am anderen Release; **„übernehmen"** in „Käufe ohne Spiel" erledigt keinen Wunsch, solange der neue Release auf `unbekannt` steht | [16.4](spec/16-4-nachtraege-dezember.md) |
| 07.12.2026 | f1p: Erinnerung in der Glocke an eine seit über 30 Tagen unbelegte Disc-Fassung – **Idee, offen**, nicht geplant | [16.4](spec/16-4-nachtraege-dezember.md) |
| 07.12.2026 | Prüfbericht **einmalig und lesend**, keine dauerhafte Ansicht; danach in dieser Reihenfolge: Block B (Sammelaktion), Arbeitsansicht „gespielt ohne Besitz" (PS4/PS5), Nachtrag „PS4/PS5 zählt für PS5 nicht" (Befund 8) | [16.4](spec/16-4-pruefbericht.md) |
| 07.12.2026 | f1q: Ein **verworfener Wunsch** am selben Release nimmt ihn aus den Backlog-Kandidaten – **nur, solange er nur über PS Plus besessen wird**; Disc oder Kauf machen ihn wieder zum Kandidaten | [5.4](spec/05-4-todo-und-kopplung.md) |
| 09.12.2026 | Block B: **keine Sammelaktion** (am Prototyp mit drei Varianten verworfen) – jede Zeile unter „Disc unklar" einzeln, auch die 35 mit Angeboten ohne Beleg; Ziel: **keine Disc-Fassung `unbekannt` in der Sammlung** | [16.4](spec/16-4-pruefbericht.md) |
| 09.12.2026 | Block B: Der Assistent recherchiert je Release und liefert eine **Datei mit Tendenz, Grund und Quelle**, die der Nutzer **in der App einliest**; der Hinweis steht in der Zeile, setzt nie `ja`/`nein`; vorher Blindmessung an belegten Discs | [16.4](spec/16-4-pruefbericht.md) |
| 09.12.2026 | Neue Store-Ziele durch ein `nein` werden **hingenommen und beobachtet** (Glocke „Store nachtragen" nach dem ersten Lauf zählen) | [7.4](spec/07-4-store-preise.md) |
| 09.12.2026 | Blindmessung genügt (0–1 von 20 falsch); die Block-B-Ergebnisse der Messung werden **behalten** | [16.4](spec/16-4-pruefbericht.md) |
| 09.12.2026 | Hinweis-Zeile: **Variante A** – ausgeschrieben, Grund auf zwei Zeilen, kein Aufklappen, kein hervorgehobener Knopf; Hinweise nicht in der Sicherung, kein Ereignis | [16.4](spec/16-4-pruefbericht.md) |
| 09.12.2026 | Hinweise erst **nach der Nachprüfung der 59 schwachen Fälle** einlesen, nicht die vorläufige Datei | [16.4](spec/16-4-pruefbericht.md) |
| 10.12.2026 | **Einmalige Ausnahme von „Nutzerdaten ändert nur der Nutzer“:** Der Assistent stellt zwei Releases mit geteilter Trophäenliste von PS3 auf Vita um (Status und Verlauf bleiben, Ereignis `release_geaendert` mit Quelle `nutzer`); die Regel selbst bleibt | [16.4](spec/16-4-pruefbericht.md) |
| 10.12.2026 | Store-Ziele: **Backlog und To-Do nur ohne eigene Disc** (Plus zählt nicht als eigenes Exemplar) – die Regel wird erweitert, der Code folgt ihr (Nachtrag 20j-f) | [7.4](spec/07-4-store-preise.md) |
| 10.12.2026 | Vorauswahl bei geteilten Listen **bleibt PS5 → PS4 → PS3 → Vita**: künftig kommen PS3-Spiele dazu, keine für die Vita | [7.2](spec/07-2-matching.md) |
| 10.12.2026 | Suche in Lücken: **Zähler filtern mit** wie in Wunsch- und Kaufliste (nur Treffer gezählt) | [13.1](spec/13-1-ansichten.md) |
| 10.12.2026 | **Befund 8 vor „gespielt ohne Besitz“** – Reihenfolge vom 07.12.2026 umgekehrt | [16.4](spec/16-4-pruefbericht.md) |
| 10.12.2026 | Befund 8: Doppelangabe **nur bei PS5** neben PS4 kein Preis und kein Beleg; „nie Beleg“ und „nie gültig“ für alle Plattformen verworfen | [7.3](spec/07-3-ebay.md) |
| 10.12.2026 | „Gespielt ohne Besitz": **Fälle** sind PS4/PS5-Releases mit Trophäenliste oder Spielzeit, ohne Disc und ohne digitale Berechtigung; die Ursachen (ausgeliehen, früheres PS Plus, fremdes Konto, als zweiter Spieler) ersetzen den Vorschlag „Zahl der Einträge ohne Treffer" | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 10.12.2026 | **Vermerk je Release, ohne Grund**; keine Automatik setzt oder nimmt ihn, der Sync nie; bei Besitz ausgeblendet (Lesebedingung, kein Schreibpfad) | [3](spec/03-sammlung.md) |
| 10.12.2026 | Einstieg **nur** über Einstellungen → Werkzeuge → „Durchsehen" mit Marke (Zahl zu entscheiden), **nicht in der Glocke**; Reihenfolge PS5 vor PS4, dann zuletzt gespielt, „unbekannt" zuletzt | [13.1](spec/13-1-ansichten-listen-und-werkzeuge.md) |
| 10.12.2026 | Aktionen: am Desktop „Gespielt ohne Besitz" und „Besitz erfassen …" als Pillen, „Auf die Wunschliste" nur im Menü; am Handy alles im Menü; Wunsch über `POST /api/plans` mit Rückgängig; **keine Mehrfachauswahl** | [13.1](spec/13-1-ansichten-listen-und-werkzeuge.md) |
| 10.12.2026 | Offener Wunsch oder Kauf am Release: Fall bleibt in „Offen", „nichts zu entscheiden", zählt nicht; Backlog und To-Do zählen dafür nicht | [13.1](spec/13-1-ansichten-listen-und-werkzeuge.md) |
| 10.12.2026 | Spieldetail: Vermerkzeile mit „entfernen", im Release-Menü Abschnitt „Besitz" mit „vermerken" an jedem Release ohne Besitz; die Ansicht listet nur PS4/PS5 | [13.1](spec/13-1-ansichten-listen-und-werkzeuge.md) |
| 10.12.2026 | Scanner: Die Plattform der Hülle kommt zuerst aus dem Release, an dem der Code hängt, dann aus dem Händlerangebot, erst dann aus der neuesten IGDB-Plattform (Nachtrag f1x, gebaut in der nächsten Session) | [16.4](spec/16-4-scan-durchgang.md) |
| 10.12.2026 | Scanner, Fall 3: dieselbe Vorrangfolge der Plattform auch für „Anlegen + Disc erfassen" (f1x); die Plattform aus dem eBay-Titel bleibt offen statt vierter Quelle | [9.1](spec/09-1-scanner-am-handy.md) |
| 10.12.2026 | „Gespielt ohne Besitz" bekommt **drei Reiter** – Offen, Auf der Liste, Vermerkt; ein Vermerk geht vor (f1y, kehrt die Entscheidung vom selben Tag um, Fälle mit Wunsch oder Kauf in „Offen" zu lassen) | [13.1](spec/13-1-ansichten-listen-und-werkzeuge.md) |
| 10.12.2026 | Reihenfolge: f1y, dann „Plattform eines Release umstellen" (f1z), dann „Code an eine Disc ohne Code hängen", dann die Schnittfassungen | [16.4](spec/16-4-offen-dezember.md) |
| 10.12.2026 | f1z: Plattform umstellen **per Umzug** („Weg B") – die Bewertung zieht samt Trophäenliste auf ein Release der Zielplattform, `release.platform` des alten bleibt; nicht gewählt: das Release umbenennen | [7.2](spec/07-2-matching.md) |
| 10.12.2026 | f1z: **Digitale Berechtigungen von Hand ziehen mit um, von PSN erkannte bleiben** am alten Release – nach dem Befund zum Wochenlauf (ordnet nach Titel und Plattform zu); präzisiert die Entscheidung vom selben Tag, alle zögen mit | [7.2](spec/07-2-matching.md) |
| 10.12.2026 | f1z: Ein **offener Wunsch und Kauf bleiben am alten Release** – sie gelten für dessen Plattform | [7.2](spec/07-2-matching.md) |
| 10.12.2026 | f1z: **Automatische Zuordnung unverändert**, kein Altbestand wird umgestellt; an der Plattformwahl nur ein **Hinweis**, was Sony an Spielzeit meldet – fehlende Spielzeit ist kein Gegenbeleg, dann steht nichts da | [7.2](spec/07-2-matching.md) |
| 10.12.2026 | f1z: **Kein Angebot, das alte Release nach dem Umzug zu löschen** – es bleibt stehen, gelöscht wird bei Bedarf über „Release löschen“ | [16.4](spec/16-4-offen-dezember.md) |
| 11.12.2026 | 20j-g: **Nur Beigaben wie ein Soundtrack fallen aus der Store-Produktwahl**; Testversions- oder DLC-Kürzel in einer Produkt-Id sind kein Grund, entschieden wird am Namen. Ein kombiniertes PS4/PS5-Angebot gilt für beide Releases (bestätigt die Regel aus 20j-e) | [7.4](spec/07-4-store-produktwahl.md) |
| 11.12.2026 | f2a: **Ein gescannter Code kommt an eine Disc ohne Code nur über den Scanner** (Variante A); ein Code von Hand im Release-Menü (Variante B) ist gestrichen. **Eine Disc ohne Code auf der Hülle ist kein Mangel** – keine Warnung, keine Liste „Code fehlt" | [9](spec/09-barcode.md) |
| 11.12.2026 | f2a: **Beim Vorschlag steht eine Disc ohne Code vor der neuesten Plattform ohne Disc**; die Lesekosten-Grenzen für Bundle-Inhalt und Titel-Lookup werden für `ohneCode` gelockert (10 → 12 Zeilen je Id), **kein Index** auf `physical_copy(release_id, ean)` | [9](spec/09-barcode.md) |
| 11.12.2026 | Schnittfassungen: **nur ein Vermerk „geschnitten" am Release, von Hand gesetzt** – kein dreiwertiges Feld, „ungeschnitten" und „unbekannt" werden nicht erfasst, die Reichweite (DE/Europa) nicht; kein Import der Rechercheergebnisse | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 11.12.2026 | **Die Logs der 314 Deploy- und Backup-Läufe mit dem alten Dump-Link bleiben** – die Links galten eine Stunde, die Logs laufen nach 90 Tagen von selbst ab (bis etwa 10.03.2027) | [15](spec/15-repository-deployment.md) |
| 13.12.2026 | **Nachtrag f2f freigegeben:** Spalte `release.geschnitten` (0/1), gesetzt nur im Release-Menü, Marke im Spieldetail und in Wunsch- und Kaufliste, CSV „ja“ oder leer | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 13.12.2026 | f2g: Ein besessenes Release ist **kein Backlog-Kandidat, wenn ein anderes Release desselben Spiels gespielt ist** – „gespielt" in der Definition von f1n (Liste auch bei 0 % oder Spielzeit), nicht „komplettiert"; wer beide Fassungen im Backlog will, nimmt „Auf eine Liste" im Spieldetail, kein eigener Weg | [5.4](spec/05-4-todo-und-kopplung.md) |
| 13.12.2026 | Recherche der 75 Discs mit 18er-Freigabe beauftragt; den Vermerk „geschnitten" setzt der Nutzer auch an Wünschen, deren Spiel in DE gar nicht erschienen ist (als Hinweis „auf die Fassung achten"), nicht an Discs, die er ungeschnitten besitzt | 16.4 |
| 13.12.2026 | **Finale Stufe 1 abgeschlossen**, ohne erneuten Prüfbericht; offen bleiben bewusst 16 Releases der Sammlung mit Disc-Fassung „unbekannt“ (nie gestartet, nicht in Block B), 74 Wünsche mit „unbekannt“, 70 PS3-/Vita-Fälle ohne Besitz und die kleinen Nachträge; als Nächstes Stufe 2 | [16.4](spec/16-4-sammlung-finalisieren.md) |
| 13.12.2026 | Finale Stufe 2: Der Nutzer geht jede Leseansicht nach dem Messdurchgang selbst durch und gibt Feedback (Spalte „Nutzer" in der Checkliste); der Prototyp für den Sortierwert der Sammlung kommt nach dem Durchgang | [16.4](spec/16-4-checkliste-oberflaeche.md) |
| 14.12.2026 | Durchgang Start: Die Kachel „Trophäen“ zeigt bei leerer Sammlung **„–“** statt „unbekannt“ – bewusste Ausnahme von 13.2, weil der Fall praktisch nie eintritt; Glockentafel (B9) wird gekürzt; B1, B2, B21 auf dem Gerät nicht belegt, B17 bleibt | [16.4](spec/16-4-checkliste-oberflaeche.md) |
| 14.12.2026 | Offene Einträge in To-Do und Backlog bekommen keinen „entfernen“ mehr: was auf „am Spielen“ steht, steht auf To-Do, was „pausiert“ ist, im Backlog – von der Liste nur über einen Status; an erledigten und abgelehnten Einträgen bleibt „entfernen“ | [16.4](spec/16-4-checkliste-oberflaeche.md) |
| 14.12.2026 | **Durchgang der finalen Stufe 2 abgeschlossen**, je Befund entschieden (bauen, so lassen, anders); u. a. überall „nicht gespielt“ statt „kein Status“, Gebrauchtangebot direkt verwerfen mit Rückgängig, Menüs scrollen beim Öffnen ganz ins Bild; das **Spieldetail wird überarbeitet** (Prototyp nach den Nachträgen, zusammen mit dem Sortierwert) | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Nachtläufe **nach dem Wochenlauf vom 20.12.** neu bewerten statt nach der Disc-Messung (die ohne volle Portionen ausfällt) – ersetzt den Zeitpunkt vom 06.12. | [16.2](spec/16-2-bewertung-02-11.md) |
| 16.12.2026 | B14: „auf To-Do“ bekommt das **Klemmbrett mit Haken** (Variante B von vier), und es ersetzt den Haken **überall, wo er für To-Do steht** (Navigation, Reiter, Knopf im Backlog) | [16.4](spec/16-4-checkliste-oberflaeche.md) |
| 16.12.2026 | Überarbeitung des Spieldetails: **Reihenfolge nach Lage** angenommen (Sammlung: Trophäen, Status, Spielzeit, Preise zugeklappt; Wunsch/Kauf: Preis offen oben, ohne Status und Trophäensatz; besessen und nie gestartet: Status und Listen, Preise zugeklappt); gebaut wird erst nach dem Prototyp | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Spieldetail (am Prototyp): **mit Hintergrundbild** aus IGDB – braucht Migration und IGDB-Abruf, Plan folgt | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Spieldetail (am Prototyp): **alle drei Preiskurven in einem Diagramm** mit gemeinsamer Achse, ein Tipp auf die Reihe blendet sie aus – hebt „ein Diagramm je Kanal“ vom 11.10. auf | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Spieldetail (am Prototyp): **gespielt und gewünscht** (36 Releases) zeigt Trophäen, Status und Spielzeit oben, die Preise offen darunter | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Spieldetail: Das Feld **„Preisalarm unter“ zeigt ohne eigene Grenze den automatischen Wert** (10 % unter dem bisherigen Tief), gerechnet und nicht gespeichert; der Nutzer kann ihn überschreiben – ändert „leer und nie vorbelegt“ vom 30.10. | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Preisalarm: **eigene Grenze und automatischer Tiefstpreis-Alarm bleiben nebeneinander**, beide lösen aus – die Grenze schaltet die automatischen Meldungen darüber nicht ab | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Spieldetail: Das **Hintergrundbild ist wechselbar** – automatisch ein Artwork, ersatzweise ein Screenshot; von Hand eine Auswahl aus den IGDB-Bildern, „kein Bild“ und „wieder automatisch“; das Auffrischen überschreibt die Wahl nicht; kein eigener Upload | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Spieldetail: **Plan für das Hintergrundbild freigegeben**, samt Migration mit drei Spalten; Abruf einmal je Spiel beim ersten Öffnen statt im Nachtlauf; gebaut zusammen mit der neuen Ansicht | [16.4](spec/16-4-checkliste-befunde.md) |
| 16.12.2026 | Änderungsprotokoll und Feed: Die Quelle „Händlerfeed“ heißt künftig **„eBay“** | [16.4](spec/16-4-checkliste-oberflaeche.md) |
| 16.12.2026 | Bricht die Verbindung beim Speichern ab, bleibt es beim Satz **„vermutlich nicht gespeichert“** | [13.3](spec/13-3-gestaltung-und-pwa.md) |
| 16.12.2026 | Spieldetail: Das **× an den Pillen** entfällt bei offenen To-Do- und Backlog-Einträgen; Release- und Kopfmenü **schließen mit einem Tipp daneben** | [13.1](spec/13-1-spieldetail.md), [13.3](spec/13-3-bedienung.md) |
| 16.12.2026 | Spieldetail: Groß steht beim Wunsch der **Händlerpreis vor dem Markt**, wie in den Listen, auch wenn der Markt billiger ist – weicht vom Prototyp ab | [13.1](spec/13-1-spieldetail.md) |
| 17.12.2026 | Wunschliste, Kaufliste, Lücken: Die **Meldung mit „Rückgängig“ klebt unten** über der Navigation und bekommt ein ×; was schon auf der Kaufliste steht, zeigen auch die Lücken | [13.3](spec/13-3-bedienung.md) |
| 17.12.2026 | Der **Offline-Balken bleibt**, wie er ist, auch über dem Hintergrundbild im Spieldetail | [16.4](spec/16-4-checkliste-oberflaeche.md) |
| 17.12.2026 | `/api/purchase-candidates` **entfällt**; die View `v_kaufkandidaten` geht mit der nächsten Migration, die `v_luecken` anfasst | [16.4](spec/16-4-finale-stufen.md) |
| 18.12.2026 | Sammlung: Der **Sortierwert** steht in Kacheln **auf dem Cover**, in Zeilen **unter dem Titel**; fehlende Spielzeit heißt nur bei gespielten PS4- und PS5-Spielen „unbekannt“, bei reinen PS3- und Vita-Spielen und nie gespielten steht nichts; bei Sortierung nach Titel kein Wert | [13.1](spec/13-1-ansichten.md) |
| 18.12.2026 | Lücken: **„physisch nicht gewünscht" ist eine dritte Kategorie** neben „Disc belegt" und „Disc unklar"; was dort liegt, verschwindet aus „Disc belegt" – ersetzt den Filter „auch verworfene" | [5.3](spec/05-3-luecke-verwerfen.md) |
| 18.12.2026 | **Stufe 3 (Refactoring) ist nicht fertig**; Reihenfolge: erst Stufe 3 zu Ende, dann 4 und 5 | [16.4](spec/16-4-finale-stufen.md) |
| 18.12.2026 | Refactoring: **alle vier Pakete** der Bestandsaufnahme; die Route für einzelne Trophäenlisten (`POST /api/zuordnung/liste`) **entfällt**, statt einen Knopf zu bekommen; danach holt der Nutzer den **Befund einer fremden KI** ein | [16.4](spec/16-4-finale-stufen.md) |
| 18.12.2026 | Befund der fremden KI: **Schutz vor fremden Seiten, Sync-Sperre und Datumsprüfung bauen**, Formeln im CSV-Export **nicht** entschärfen | [16.4](spec/16-4-finale-stufen.md) |
| 18.12.2026 | Zweite Runde der fremden KI: **Auswertung sicher wiederholen und Zeitgrenzen für PSN bauen**, die übrigen Vorschläge nicht; **Stufe 4 um drei Fragen erweitern** (Zugangsdaten, Abbruch in den Migrationen, Deploy zurücknehmen) | [16.4](spec/16-4-finale-stufen.md) |
| 19.12.2026 | Plan der finalen Stufe 4 bestätigt, samt Nachtrag: **Ohne `NPSSO_KEY` fällt nur PSN aus** | [7.1](spec/07-1-psn-trophaeen.md), [16.4](spec/16-4-finale-stufen.md) |
| 19.12.2026 | Wiederherstellung über der Schreibgrenze: **in Tagesteilen einspielen**, kein Bezahlplan | [14.3](spec/14-3-wiederherstellung.md) |
| 19.12.2026 | **Tagesteile einmal echt bei Cloudflare einspielen** (20. und 21.12., Wegwerf-D1 mit echten Daten, danach löschen); Reihenfolge: Stufe 5, danach die relative Regel des Preisalarms | [14.3](spec/14-3-wiederherstellung.md), [16.4](spec/16-4-finale-stufen.md) |
| 19.12.2026 | Außendarstellung: **Funktionen vor Technik, Anleitungen nicht auf der Startseite**, deutsch mit englischer Fassung am Schluss, KI-Anteil offen genannt, **Lizenz MIT** | [16.4](spec/16-4-finale-stufen.md) |
| 19.12.2026 | Bilder für GitHub: **echte Cover, erfundene Daten** | [16.4](spec/16-4-finale-stufen.md) |
| 19.12.2026 | Startseite **abgenommen**: Bildauswahl, echte Trophäensymbole, eigenes Kamerabild im Scanner, heller Rahmen; Schlagwörter **ohne Technik** | [16.4](spec/16-4-finale-stufen.md) |
| 19.12.2026 | **Die relative Regel des Preisalarms und die Verdichtung des Preisverlaufs beim Schreiben werden noch umgesetzt**, nicht gestrichen | [16.2](spec/16-2-preisalarm.md) |
| 19.12.2026 | **Zum Abschluss werden alle gemergten Branches gelöscht**, lokal und auf GitHub, außer etwas muss unbedingt bleiben | [16.4](spec/16-4-finale-stufen.md) |
| 19.12.2026 | **Relative Regel des Preisalarms: 25 % unter dem 30-Tage-Median und mindestens 5 € Ersparnis**; Plan 20g-b freigegeben, gebaut wird in einer neuen Sitzung | [16.2](spec/16-2-preisalarm.md) |
| 19.12.2026 | **Verdichtung des Preisverlaufs: je Woche bleiben der letzte und der tiefste Preis** | [16.2](spec/16-2-offene-stufen.md) |
| 20.12.2026 | **Abweichung der Nachtläufe vom CPU-Budget hingenommen**: Solange Cloudflare keinen Lauf abbricht, wird nichts geändert – ersetzt die Bewertung vom 16.12. und die Bedingung zur Disc-Portion | [16.2](spec/16-2-bewertung-20-12.md) |
| 20.12.2026 | **Relative Preisregel bekommt eine Bremse:** 30 Tage nach einer Meldung meldet sie nur, was tiefer liegt als der tiefste gemeldete Preis – Ausnahme von „keine Sperrfrist“ (11.10.) und „kommt der Preis wieder, meldet er neu“ (06.11.), nur für diese Regel | [16.2](spec/16-2-preisalarm-median.md) |
| 20.12.2026 | **Prozentwert des Preisalarms in den Einstellungen, mit Vorschau: nur wenn nötig**, nach den echten Meldungen im Januar 2027 | [16.2](spec/16-2-preisalarm-median.md) |
| 21.12.2026 | **Projekt abgeschlossen**; Nachbesserungen erst nach dem Praxistest 2027, wenn mehr Daten vorliegen. **Die Verdichtung des Preisverlaufs (19.12.) wird nicht ab dem 01.01.2027 gebaut**, sondern mit den übrigen offenen Punkten zurückgestellt | [16.5](spec/16-5-nachbesserungen.md) |
| 26.12.2026 | **`CLAUDE.md` und die Projekt-Skills liegen in einem eigenen privaten Repository** (`trophytracker-private`), nicht mehr im öffentlichen; die Historie bleibt, wie sie ist. Die `CLAUDE.md` wird auf rund 15 KB gekürzt – kehrt „im README verlinkt“ (16.4) um | [15.1](spec/15-repository-deployment.md) |
| 26.12.2026 | **Offenes kommt beim Session-Abschluss nach 16.5**, nicht mehr nach 16.2 | [16.5](spec/16-5-nachbesserungen.md) |
| 26.12.2026 | **Branches heißen `nachbesserung-<kurzbeschreibung>`**, nicht mehr `stufe-<n>-…` | CLAUDE.md |
| 26.12.2026 | **Projekt-Skills entstehen ohne Rückfrage**, nach den Bedingungen des globalen `/wrapup` – ersetzt „gebaut wird nach Zustimmung“ vom 07.12. | CLAUDE.md, Session-Abschluss |
| 26.12.2026 | **Kleine Aufgaben werden direkt erledigt, Agenten bekommen keine festgeschriebene Modellversion** (globale Regel) – ersetzt „gebaut wird immer von Agenten“ vom 15.11. | CLAUDE.md, global |
| 26.12.2026 | **Jede Arbeitsregel steht nur an einer Stelle:** in der `CLAUDE.md`, was in jeder Session gilt, in den Themendateien nur Einzelheiten und Themenregeln | CLAUDE.md |
| 26.12.2026 | **Nachbesserungen dürfen ab sofort beginnen, für Fehler und kleine Punkte**; Preisalarm und Verdichtung des Preisverlaufs warten bis 2027, wenn mehr Daten da sind – ersetzt insoweit „erst nach dem Praxistest 2027“ vom 21.12. | [16.5](spec/16-5-nachbesserungen.md) |
| 26.12.2026 | **Das Kürzel `b` bleibt nur für Nachträge zu alten Stufen**; alles Neue heißt `nachbesserung-<kurzbeschreibung>` | CLAUDE.md, Branches |
| 26.12.2026 | **Die vier Kästen der Startseite stehen bei schmaler Spalte zwei mal zwei** (Wunsch bei 250 % Zoom, am selben Tag abgenommen) | [13.2](spec/13-2-trophaeen-und-dashboard.md) |
| 26.12.2026 | **Verworfene Käufe über den Release-Index lesen, mit Migration 0056** | [16.2](spec/16-2-wunschlisten-import-folgen.md) |
| 02.01.2027 | **`.dev.vars` bleibt für Claude gesperrt**; nur das Access-Service-Token für die Prüfung der Produktion steht in der Umgebung | Themendatei Geheimnisse |
| 02.01.2027 | **Commits tragen die Noreply-Adresse von GitHub**, in beiden Repositories eingestellt; die Historie bleibt, wie sie ist | `local/README.md` |
| 02.01.2027 | **Anmeldung an der App nur noch einmal im Monat** statt täglich; eine Bindung an die IP-Adresse gibt es nicht | [15.3](spec/15-3-zugriffsschutz.md) |
| 02.01.2027 | **Falsche Gebrauchtpreise: Wortlaut und eine kurze Liste verwechselbarer Spiele**, keine allgemeine Regel für kurze Titel; Zweifelsfälle bleiben | [7.3](spec/07-3-ebay.md) |
| 02.01.2027 | **Keine Fassung für andere Nutzer:** Die Anwendung bleibt für eine Person, der Umbau ist zu umfangreich. Wer sie nachbauen will, folgt weiter der Anleitung | [15.5](spec/15-4-kosten-und-teilen.md) |
