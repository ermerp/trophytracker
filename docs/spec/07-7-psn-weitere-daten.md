← [Inhaltsverzeichnis](README.md)

## 7.7 PSN jenseits der Trophäen (gemessen am 21.09.2026, Stufen 18c und 19b)

Die Anbindung nutzt bis Stufe 18 nur einen einzigen Endpunkt: die Trophäenliste. Das Konto gibt mehr her. **Vor dem Bauen gemessen** (Skript im Scratchpad gegen das echte Konto, ins Repository kamen nur Zahlen), damit der Zuschnitt auf Fakten steht und nicht auf Vermutungen.

### Was es gibt

| Endpunkt | Inhalt | Bewertung |
|---|---|---|
| `GET /api/trophy/v1/users/me/trophyTitles` | Trophäenlisten mit Fortschritt | **genutzt seit Stufe 2** – `trophy_progress` |
| `GET /api/gamelist/v2/users/me/titles` | gespielte Titel mit `playDuration`, `playCount`, `firstPlayedDateTime`, `lastPlayedDateTime`, `category`, `concept` | **Stufe 18c** |
| `getPurchasedGameList` (GraphQL, `web.np.playstation.com`) | gekaufte und über PS+ verfügbare Titel mit `platform`, `titleId`, `productId`, `conceptId`, `entitlementId`, `isActive`, `subscriptionService` | **Stufe 18c** |
| `GET /api/trophy/v1/npCommunicationIds/{id}/trophyGroups/all/trophies` | Definition jeder Trophäe: Name, Beschreibung, Symbol, Art, versteckt, DLC-Gruppe | **Stufe 19b** – `npServiceName` ist Pflicht, sonst 404 (gemessen 01.10.2026) |
| `GET /api/trophy/v1/users/me/npCommunicationIds/{id}/trophyGroups/all/trophies` | je Trophäe `earned`, Zeitpunkt, Seltenheit weltweit (`trophyEarnedRate`) | **Stufe 19b** |
| `GET /api/trophy/v1/npCommunicationIds/{id}/trophyGroups` | Hauptspiel und DLC-Gruppen mit Zählern | **Stufe 19b** |
| `GET /api/trophy/v1/users/me/trophySummary` | Trophäen-Level und Zähler je Stufe | **Stufe 19b** – die Zähler je Stufe baut 19a ohne PSN als Summe über `trophy_progress`; nur das **Level** braucht diesen Abruf |
| Profil, Freunde, Präsenz, Region, Geräte | Sozial- und Kontodaten | **nicht gebraucht** – eine Sammlungsverwaltung für eine Person braucht sie nicht, und jede weitere Abfrage ist eine weitere Bruchstelle |

### Was die Messung ergab

| | Einträge | eindeutig in der Sammlung | mehrdeutig | ohne Treffer |
|---|---|---|---|---|
| Gespielte Titel (Spielzeit) | 379 | **284** | 0 | 95 |
| Käufe und PS+-Titel | 730 | **247** | 0 | 483 |

Der Abgleich läuft über `titelSchluessel` gegen `game.sort_title` – dieselbe Normalisierung wie überall (7.2) – und braucht dort einen Index, sonst ist jeder Lookup ein Tabellenscan über alle Spiele (Migration 0025, Abschnitt 2). Spielzeit (seit Stufe 18k) und Kaufliste (seit 18k-b) fragen alle Titel einer Seite in `IN`-Listen in einem Batch; die Kaufliste prüft in derselben Anweisung, ob am Release schon ein Kauf liegt, und schreibt die Berechtigungen der Seite in einem Batch. **Kauf schlägt PS+ auch auf derselben Seite** – bis 18k-b hing das an der Reihenfolge der Einträge (16.2). Die 95 gespielten Titel ohne Treffer sind überwiegend gar keine Spiele (Streaming-Apps) oder Titel, deren Eintrag in der Sammlung eine Jahreszahl zur Unterscheidung trägt („Red Dead Redemption (2010)"); die 483 Käufe ohne Treffer sind PS+-Katalogtitel, die nie gespielt wurden. **Beides bleibt bewusst liegen** – Entscheidung des Nutzers vom 21.09.2026: Der Abgleich ergänzt nur, was die Sammlung schon kennt, und importiert nichts.

`subscriptionService` beantwortet die Frage „gekauft oder über PS+" **im Datensatz selbst**: gemessen 117 `NONE` (gekauft) gegenüber 613 `PS_PLUS`. Damit ist keine Heuristik nötig; das Feld entspricht `digital_entitlement.quelle` (`kauf` / `plus`).

### Drei harte Grenzen

- **Spielzeit gibt es nur für PS4 und PS5.** Alle Kategorien der Antwort sind `ps4_*` oder `ps5_*`; Sony erfasst Spielzeit erst seit der PS4. Rund 137 der 431 Trophäenlisten des Nutzers sind PS3 oder Vita – für sie bleibt das Feld **dauerhaft leer**. Nach Abschnitt 3 ist das ein „unbekannt", niemals eine 0, und es darf keine Sortierung entstehen, die Unbekanntes als „wenig gespielt" einreiht.
- **Digitale PS3-Käufe fehlen.** Die Kaufliste lieferte 554 PS4- und 176 PS5-Einträge, keinen einzigen PS3-Eintrag – obwohl die Abfrage `ps3` mitverlangt. Ein fehlender Eintrag heißt deshalb **nie** „nicht besessen"; der Abgleich darf ausschließlich hinzufügen und niemals etwas entfernen, das der Nutzer selbst erfasst hat.
- **Alles davon ist inoffiziell**, die GraphQL-Kaufliste noch stärker als die Trophäen-API. Jeder neue Abruf ist eine weitere Stelle, die brechen kann; es gilt dieselbe Regel wie für den Sync (Abschnitt 17): Ein Fehler lässt vorhandene Daten stehen und macht die Anwendung nie unbenutzbar.

### Umfang und warum das die Grenzen nicht sprengt

Die Sammlung umfasst 18 355 definierte Trophäen in 431 Listen (11 168 erspielt, gemessen am 01.10.2026). Eine Stichprobe (PS3-Titel, 66 Trophäen) ergab 22,3 kB für die Definitionen, 9,1 kB für den eigenen Stand, 1,4 kB für die Gruppen. **Alle 431 Listen hängen an einem Release** – es gibt keine Liste, zu der die Anzeige keinen Ort hätte.

Das ist für D1 unkritisch **beim Speichern** – die Datenbank liegt bei **1,79 MB** von 5 GB (gemessen am 01.10.2026; hier standen bis dahin 2,6 MB, der Aufräumschritt aus 18d hat die Rohablage abgetragen). Kritisch wäre nur das Lesen, und das bleibt es nicht: Mit einem Index auf der Trophäenliste sind die Trophäen *eines* Spiels rund 43 gelesene Zeilen, nicht 18 000 (Abschnitt 2).

**Die engere Grenze ist nicht das Lesen, sondern das Schreiben:** D1 erlaubt **100 000
geschriebene Zeilen am Tag** (15.4), und Index-Schreibungen zählen mit. 18 355 Trophäen in einer
Tabelle mit einem Index sind rund **37 000 Schreibungen** – an einem Tag, an dem sonst 799 anfallen
(gemessen am 01.10.2026). Eine Erstbefüllung am Stück verbraucht gut ein Drittel des Tagesbudgets,
ein zweiter Durchlauf am selben Tag zwei Drittel, ein dritter nähme der Anwendung das Schreiben. Die
Lesegrenze war beim

Beim Holen gilt derselbe Entwurf wie beim Sync (Entscheidung des Nutzers vom 21.09.2026, in drei
Punkten entschieden am 01.10.2026):

1. **Einmal füllen, gestaffelt – nachts und auf Knopfdruck.** Je Liste zwei Abrufe (Definitionen,
   eigener Stand) und bei den 18 % mit DLC ein dritter für die Gruppennamen – gemessen am
   01.10.2026 rund **940 Anfragen** für den Bestand. Eine Liste je Cron-Aufruf, Fortschritt
   in der Datenbank. Dazu ein **Portionsknopf** in den Einstellungen, der dieselbe Arbeit im
   Vordergrund in Portionen durchläuft, mit Pause zwischen den Portionen und Abbruch bei `429`
   (Entscheidung des Nutzers vom 01.10.2026). **Höchstens ein Durchlauf je Tag** – wegen der
   Schreibgrenze, nicht wegen PSN.

   **Seit der Messung vom 01.10.2026 ist der Knopf der Hauptweg, nicht die Abkürzung** (Frage des
   Nutzers): Die ganze Erstbefüllung dauert rund vier Minuten, nicht drei Wochen. Ein einziger
   Aufruf schafft sie trotzdem nicht – 50 Fremdanfragen je Aufruf sind die Grenze, 940 brauchen
   mindestens 19 –, also treibt die Oberfläche die Portionen, und für den Nutzer sieht es aus wie
   ein Knopfdruck. Der nächtliche Schritt bleibt, aber als **Netz und Nachführung**, nicht als
   geplante Dauer: Er fragt „nächste Liste ohne Trophäen" – dieselbe Abfrageform wie „nächste
   geänderte Liste", die er für den Dauerbetrieb ohnehin braucht. Die Rechnung „rund 19 Nächte"
   ist damit keine Erwartung mehr, sondern nur noch die Antwort auf „was, wenn der Knopf nie
   gedrückt wird".
2. **Danach nur bei Änderung.** Welche Liste sich verändert hat, stellt der Sync seit Stufe 13 ohnehin fest (`neue_trophaeen`, `dlc_erweitert`). Nur diese Titel werden nachgeholt; im Dauerbetrieb sind das wenige Abrufe je Woche.
3. **Keine Rohablage** (Entscheidung des Nutzers vom 01.10.2026) – die Antworten werden direkt
   normalisiert. Begründung und Maßstab stehen jetzt bei der Regel selbst statt als Ausnahme
   dahinter: Rohablage gibt es für den Trophäen-**Sync**, weil dort teurer Abruf, komplexe
   Normalisierung und einzige Aufzeichnung zusammentreffen. Hier trifft keines davon zu – je
   Liste ein eigener, jederzeit wiederholbarer Abruf, Normalisierung ist Feldkopieren –, und die
   grob **9 MB** Rohtext (hochgerechnet aus der Stichprobe) wären das Fünffache der ganzen
   Datenbank und gingen über `d1 export` in jede wöchentliche Sicherung (14.2). Genau dafür
   musste 18d einen Aufräumschritt bauen.

**Die freie Kapazität ist gemessen, nicht gerechnet.** Im PSN-Fenster bleiben nach Sync und
Spielzeit **23 der 36 Aufrufe** frei – `cron_verlauf` zeigt für die Nächte zum 30.09.2026 und zum
01.10.2026 beide Male `nichts ×23` nach dreizehn Aufrufen Arbeit. An einer Kaufliste-Nacht sind es
8, also gut 146 je Woche. Bei einer Liste je Aufruf bräuchte die Erstbefüllung damit **rund drei
Wochen**; der Portionsknopf ist der Weg, sie nicht abwarten zu müssen.

**Gruppen und Trophäen-Level gehören in dieselbe Stufe** (Entscheidung des Nutzers vom
01.10.2026). Die Gruppe ist die Voraussetzung dafür, dass „was fehlt mir noch zu Platin" bei
Spielen mit DLC stimmt: Platin hängt am Hauptspiel, DLC-Trophäen zählen nicht dazu. Die
**Zugehörigkeit** jeder Trophäe kommt dabei ohne eigenen Abruf mit – sie steht als
`trophyGroupId` schon in den Definitionen. Der dritte Endpunkt (`trophyGroups`) liefert nur die
**Namen** der Gruppen und ihre Zähler und wird deshalb nur für die Listen geholt, deren
Definitionen mehr als eine Gruppe nannten. Das Trophäen-Level aus `trophySummary` ist ein
einzelner Abruf je Lauf und schließt die Lücke, die 19a ausdrücklich offen gelassen hat (13);
dasselbe gilt für das echte „letztes Platin", das erst mit dem Zeitpunkt je Trophäe entsteht.

### Was daraus folgt

#### Spielzeit: die Spitze statt des ganzen Bestands (Stufe 18o)

**Gebaut und deployt am 04.11.2026; erster Volllauf in der Nacht zum 05.11. (22 und 23 ms), erste Spitze in der Nacht zum 06.11. (14 ms in FRA, geschätzt waren 11–12 ms), zweite in der Nacht zum 07.11. (38 ms in LAX; [16-2-naechte-2.md](16-2-naechte-2.md)).** Bis dahin holte jede Nacht alle Titel in zwei Aufrufen, und jeder lag über dem Budget (14 von 14 über 15 ms in den Nächten 29.10.–04.11., Median 22, höchstens 64) – für **303** gespeicherte Titel, von denen am 04.11. **1** in den letzten 7 und **3** in den letzten 30 Tagen gespielt waren. Rund 12 der 22 ms sind die Seite selbst (gegen Level mit Median 10; hergeleitet, nicht je Aufruf gemessen).

- **Sonys Liste kommt nach „zuletzt gespielt" absteigend.** Gemessen am 04.11.2026: Seite 1 reicht bis 09.03.2020, Seite 2 beginnt am 02.03.2020, und in der Einfügereihenfolge stehen auf 303 Zeilen nur 2 Umkehrungen. Das ist gemessen, nicht zugesagt.
- **Jede Nacht die ersten 25 Titel** (`SPITZE_JE_SEITE`), ein Aufruf. Weitergeblättert wird nur, wenn auch der älteste Titel der Seite nach dem Vortag der letzten fertigen Nacht gespielt wurde – nach einer verpassten Nacht reicht die Spitze also weiter zurück. Fest 25 statt nur der neuen: Auch ein Titel vom Vortag wird so noch einmal geschrieben, falls Sony nachzieht.
- **Der Volllauf hat seit Nachtrag 18o-b zwei Anlässe** (`spielzeitAnlass`, `lauf=` in der Verlaufszeile): `frist`, wenn der letzte Volllauf 30 Tage her ist (`VOLLLAUF_FRIST_TAGE`), auch in der ersten Nacht – das Netz für das, was keine Prüfung sieht: eine Korrektur durch Sony, ein umbenanntes Spiel; `sortierung`, wenn die Spitze nicht absteigend kommt (`sortierung=abweichend`; gleich im nächsten Aufruf derselben Nacht). Er holt **100 Titel je Seite** (`GESPIELTE_JE_SEITE`, bis 18o-b 200), bei rund 380 Titeln vier Aufrufe; erwartet etwa 13–14 ms je Aufruf statt 15–18 (geschätzt aus Spitze und Volllauf, nicht gemessen – der erste Lauf ist in der Nacht zum 05.12.2026 vorgezogen: Am 04.12. ist `vollAm` in `psn_spielzeit_runde` auf Wunsch des Nutzers auf den 03.11. gesetzt, damit die Seitengröße gemessen statt geschätzt wird; danach läuft die Frist ab dem 05.12.). **Der Anlass `neu` ist entfallen** (Entscheidung des Nutzers vom 04.12.2026): Er holte nach jedem Tag mit einem neuen Release alle Titel bei Sony – in den Nächten zum 28. bis 30.11.2026 dreimal hintereinander, 12–35 ms je Aufruf –, obwohl sich nur für die Titel ohne Zuordnung etwas ändern kann (64 von 304 am 04.12.), und deren Name und Plattform stehen schon in `psn_played_title`.
- **Die lokale Zuordnung** ([10.1](10-1-cron-schritte.md) Schritt 10b) übernimmt ihn: Steigt `MAX(release.id)`, ordnet die Wartung die Titel ohne Release mit derselben Regel zu wie Spitze und Volllauf – Titelschlüssel, genau ein Release mit passender Plattform – und überschreibt nie ein gesetztes `release_id`. Ein Lese-Aufruf für die Titel, einer für die Kandidaten, ein Schreib-Batch aus drei Anweisungen gleich wie viele Treffer (die Treffer als ein JSON-Wert über `json_each`): Ereignis, UPDATE, Stand. Gezählt im Bestand in Produktionsgröße: 4 D1-Aufrufe, 406 Zeilen gelesen, 97 geschrieben bei 64 Titeln und 16 Treffern. Gegen die Produktion am 04.12. geprüft: Der erste Lauf ordnet nichts zu (63 Titel ohne Schlüsseltreffer, einer nur auf anderer Plattform). Anders als Spitze und Volllauf schreibt er je Zuordnung ein Ereignis `zugeordnet` (Quelle `sync`, `detail='spielzeit'`, [8.5](08-5-aenderungsprotokoll.md)); **dass Spitze und Volllauf ihre Zuordnungen nicht protokollieren, ist offen** ([16.2](16-2-bewertung-02-11.md)).
- **Stand und Fehlerstatus stehen im Schreib-Batch der Seite**, dahinter. Scheitert der Batch, ist weder die Seite noch der Stand geschrieben, und der nächste Aufruf versucht dieselbe Seite; still steht nur die Spielzeit, nach drei Versuchen für diese Nacht. Nur eine fertige Nacht schreibt `psn_spielzeit_runde` – ein gescheiterter Volllauf bleibt fällig.
- **D1-Aufrufe je Spielzeit-Aufruf: 6 statt 8.** Der Token bleibt ein eigener Schreibvorgang vor der Arbeit, weil er rotiert. Gelesen / geschrieben in `test/lesekosten.spec.ts`: 133 / 77 Zeilen für die Spitze gegen 1 100–1 300 / 400–600 je voller Seite.
- **Was das kostet:** Ein nicht frisch gespielter Titel bekommt seine Zuordnung zu einem neuen Release in der Wartung der nächsten Nacht, eine Umbenennung erst mit der Frist, bis zu 30 Tage später.
- **Am Tag der Kaufliste gibt es keine Sonderregel:** Fällt die Frist auf eine Kaufliste-Nacht, sind es Sync 11, Volllauf 4, Level 1, Einzeltrophäen 1 und Kaufliste rund 15 Aufrufe – 32 der 36 des PSN-Fensters (gerechnet am 04.12.2026; bis 18o-b: 29 Aufrufe mit zwei für die Spielzeit).
- **Verworfen:** Stand und Fehlerstatus in den Ausgangs-Batch – der Schreib-Batch der Seite spart gleich viel und macht beides zu einer Transaktion. **Zurückgestellt:** nur Geändertes schreiben, erst wenn der Volllauf mit 100 Titeln je Seite über 15 ms bleibt.

- Die Spielzeit gehört als Feld an das Release beziehungsweise die Trophäenliste, nicht an das Spiel: Sie kommt je Titel-Id von Sony. Anzeige im Spieldetail und als Sortierkriterium der Listen (5.2); Titel ohne Spielzeit stehen dabei am Ende (entschieden und gebaut in Stufe 18c).
- Der digitale Besitz aus PSN ist **Fremddatum** und braucht eine Herkunftsspalte an `digital_entitlement`, wie `physical_source` bei der Disc-Fassung (Abschnitt 3): Was der Nutzer selbst erfasst hat, darf ein automatischer Lauf nie überschreiben.
