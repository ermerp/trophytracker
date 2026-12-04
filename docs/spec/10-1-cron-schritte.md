← [Inhaltsverzeichnis](README.md)

### 10.1 Der Cron – die fünfzehn Schritte

Die zwei Fenster, ihre Auslastung und die Lesekosten stehen in
[10-1-cron.md](10-1-cron.md); wie eine Nacht nachträglich lesbar ist, in
[10-1-cron-verlauf.md](10-1-cron-verlauf.md).

Jeder Aufruf tut in dieser Reihenfolge genau **eines** und hört dann auf – warum, steht in
[10-1-cron.md](10-1-cron.md).

**Seit Stufe 18j sind drei davon Daueraufgaben** und kein Schritt mehr, der „dran" ist: Schritt 1
(Hänger) im PSN-Fenster, Schritte 9 (Freigabe) und 11 (Aufräumen) in der Wartung laufen in **jedem**
Aufruf im Lage-Batch mit – sie liefen schon vorher in jedem Leerlauf, nur als eigene D1-Aufrufe.
Was sie getan haben, steht an der Zeile des Aufrufs (`abgebrochen=`, `erschienen=`, `geloescht=`).
Welcher der übrigen Schritte dran ist, entscheidet `entscheide(lage)` in `src/sync/cron.ts` aus dem,
was der eine Lese-Batch geholt hat – eine reine Funktion, ohne D1 getestet. Die Reihenfolge ist
dieselbe wie vorher; ein fälliger Schritt, der leer ausgeht (Level ohne Antwort, Jahre ohne
Trophäen), lässt den nächsten zum Zug kommen ([10-1-cron.md](10-1-cron.md), „Ein Lese- und ein
Schreib-Batch").

1. **Hängengebliebene Läufe abbrechen** (Daueraufgabe im Lage-Batch seit 18j). Ein Lauf mit `status = 'laufend'`, dessen letzter
   Fortschritt älter als **drei Stunden** ist (die Länge des Fensters), wird auf `fehler` gesetzt
   mit dem festen Text „Abgebrochen: seit über 3 Stunden kein Fortschritt." Der letzte Fortschritt
   wird **abgeleitet, nicht gespeichert**: das Neueste aus `started_at`, `psn_raw_response.fetched_at`
   und `normalized_at` des Laufs (Index auf `sync_run_id`, fünf Zeilen). Warum: `syncSchritt`
   fängt Fehler und schließt den Lauf ab, aber ein Abbruch des Workers (CPU-Grenze, D1-Fehler)
   oder eine Ausnahme im Abschluss der Normalisierung lässt ihn auf `laufend` stehen, und
   `laufenderLauf()` fände ihn jede Nacht wieder – ein einzelner Abbruch legte den Sync dauerhaft
   still (Ergänzung des Nutzers vom 19.09.2026). Ein Lauf, der vor weniger als drei Stunden noch
   Fortschritt hatte – etwa ein am Abend vom Nutzer abgebrochener –, wird in Schritt 2
   **fortgesetzt**, nicht verworfen. Kein `game_event` dafür: `psn_sync_run.error_message` ist das
   Protokoll des Laufs.
2. Läuft ein Sync (`laufenderLauf()`), ein `syncSchritt` – egal, wer ihn startete. Die Schritte
   sind idempotent (UPSERT, `naechsteUnverarbeitete`); ein gleichzeitiger Klick auf „Jetzt
   abrufen" ist harmlos. **Seit Stufe 18e gehört dazu ein Lauf, dessen letzter Aufruf an einer
   Seite scheiterte:** Ein Abrufsfehler ohne Auth-Bezug (503, Ratenlimit, Netzfehler) lässt den
   Lauf auf `laufend` und zählt `failed_attempts` hoch (Migration 0024); der nächste Aufruf holt
   fünf Minuten später dieselbe Seite ab `next_offset` erneut. Nach **drei** Fehlversuchen ohne
   Fortschritt gilt der Lauf als gescheitert, erst dann steht der Zugang auf `fehler`. Jeder
   Fortschritt setzt den Zähler zurück – gezählt werden Versuche an derselben Stelle, nicht über
   die Nacht verteilte. Ein abgelehnter Token (`PsnAuthError`) bekommt **keinen** zweiten Anlauf:
   Er wird in fünf Minuten nicht gültig. **Anlass:** In der Nacht zum 27.09.2026 scheiterte die
   dritte von fünf Seiten um 03:10; der Lauf ging auf `fehler`, Schritt 3 startete wegen „ein
   Versuch je Nacht" keinen neuen, und die restlichen 29 Aufrufe taten nichts – 431 Titel blieben
   einen Tag alt, obwohl derselbe Endpunkt um 03:16 wieder antwortete (der Spielzeit-Schritt lief
   erfolgreich). Dieselbe Seite war am Morgen von Hand abrufbar: Der Fehler war vorübergehend.
3. Sonst, wenn PSN eingerichtet ist **und** `status <> 'abgelaufen'` **und** heute (UTC-Datum)
   weder ein Cron-Lauf gestartet noch irgendein Lauf erfolgreich war: einen Lauf mit
   `started_by = 'cron'` starten. Daraus folgt: **ein Cron-Versuch je Nacht**, auch nach `fehler`
   (keine Wiederholung, Entscheidung des Nutzers vom 19.09.2026); ein erfolgreicher Handabruf vom
   selben Tag macht den Nachtlauf überflüssig; ein fehlgeschlagener oder in Schritt 1 abgebrochener
   Handlauf blockiert ihn nicht. Bei `abgelaufen` entsteht gar kein Lauf – sonst stünde jede Nacht
   eine Fehlerzeile in der Historie; ein neues NPSSO setzt `ok`, dann geht es von allein weiter.
4. Sonst, mit PSN-Zugang: **Spielzeit** (7.7) – täglich, seit 18o nur die Spitze, voll nur bei Frist oder abweichender Sortierung, seit 18o-b in Seiten zu 100 Titeln; eine Seite je Aufruf; der Stand steht als `datum:offset[:versuche[:lauf]]` in `app_setting`, ein abgeschlossener Tag ruht. **Ein Abrufsfehler beendet den Tag seit Stufe 18f nicht mehr:** Der Offset bleibt stehen, der nächste Aufruf holt fünf Minuten später dieselbe Seite, nach drei Anläufen ruht der Tag (`FEHLVERSUCHE_HOECHSTENS`, dieselbe Zahl wie beim Sync). **Anlass war die Nacht zum 01.10.2026:** Die erste Seite kam durch, die zweite bekam `403`, und weil jeder Fehler damals `-1` schrieb, blieben **179 von 379 Titeln** ohne frische Spielzeit, während 20 Aufrufe des Fensters leer liefen. Die Verlaufszeile nennt `versuch=n/3` wie beim Sync und `lauf=`.
5. Sonst **Kaufliste** (7.7) – eine Seite je Aufruf, wöchentlich und seit Stufe 18t **zusätzlich in der Nacht einer neuen Trophäenliste ohne Release** (`besitzAnlass`: `woche`, `neu`, `hand`; erst nach dem Sync der Nacht; die Menge der Listen ohne Release liest ein Baustein im Lage-Batch, gemerkt wird sie am Laufende im Stand – fehlt sie, gilt nichts als neu); danach beginnt die Wochenfrist von vorn; der Stand hält Blätterung und die bisher gesehenen PS+-Releases. Erst nach der letzten Seite wird aufgeräumt, ein abgebrochener Lauf löscht nichts. **Ein Fehler schreibt `{fehlerAm}`, nicht `{fertigAm}`** (Stufe 18e): Vorher hinterließen beide Ausgänge dieselbe Marke, ein gescheiterter Lauf sah aus wie ein vollständiger und legte den Schritt für sieben Tage still – genau daran blieb der Ausfall aus 18c vier Tage unentdeckt (7.7). Von Hand anstoßen lässt er sich über `POST /api/sync/besitz` und den Knopf „Kaufliste jetzt abrufen" in den Einstellungen; das überspringt die Frist, nicht die Blätterung. Ein erfolgreicher PSN-Schritt räumt ausserdem ein altes `fehler` am Zugang weg – am Morgen des 27.09.2026 stand dort „Fehler beim letzten Versuch", obwohl zwei Abrufe kurz danach durchgelaufen waren; `last_success_at` bleibt dem Sync vorbehalten.
6. Sonst **Einzeltrophäen** (7.7, Stufe 19b) – eine Liste je Aufruf. Ganz hinten in der
   PSN-Kette, weil der Portionsknopf der Hauptweg ist: Dieser Schritt ist das Netz für den Fall,
   dass niemand drückt, und die Nachführung für Listen, an denen sich etwas geändert hat. Beides
   ist **dieselbe Auswahl** – `naechsteZumFuellen` fragt „Stempel fehlt" und „Zählersumme weicht
   ab", seit Stufe 18j als **zwei Teilabfragen über je einen Teilindex** statt eines `OR` (Migration
   0034); im Leerlauf sind beide Indizes leer. Kein eigener Fehlversuchszähler: Hier hängt kein Offset an einem Lauf, den ein Fehler
   verlieren könnte; scheitert der Abruf, wird nicht gestempelt, und derselbe Aufruf wählt die
   Liste in fünf Minuten erneut – die Wiederholung **ist** die Auswahl. Mit dem `OR` las sie 430
   Zeilen je Aufruf im Dauerbetrieb, 15 480 je Nacht – die Lesekosten-Messung sah das bis 18j nicht,
   weil sie ohne PSN-Zugang lief und gar nicht bis zu diesem Schritt kam (gefunden in den
   D1-Analytics der Nacht zum 17.10.2026).
7. Sonst das **Trophäen-Level** (`trophySummary`), höchstens einmal am Tag und nur, wenn nichts
   mehr zu füllen ist: ein einzelner Abruf, der nie einen Aufruf kostet, den die Erstbefüllung
   braucht. Schlägt er fehl, bleibt der alte Stand stehen. **Die Sitzung holt der Schritt selbst,
   und erst, wenn das Level heute noch fehlt** (Stufe 18i): `levelSchritt` bekommt statt des Tokens
   eine Funktion, die es holt. Bis dahin holten Cron und Portionsknopf die Sitzung vorher, und jeder
   PSN-Leerlauf erneuerte das Token bei Sony und schrieb es zurück – rund zwanzigmal je Nacht, drei
   D1-Aufrufe und eine Anfrage an eine inoffizielle Schnittstelle, die nichts holte (gefunden in der
   Messung 18h).
8. **Entfallen seit Stufe 20j:** Die Store-Preise laufen als GitHub Action am Nachmittag (7.4); das
   PSN-Fenster liest ihre Auswahl nicht mehr. Bis dahin stand der Schritt hier, außerhalb der
   Zugangsprüfung, zehn Releases je Aufruf, und kostete 29–103 ms CPU je Aufruf (16.2); die Auswahl
   las im Leerlauf in der Produktion 192 Zeilen, 36-mal je Nacht.
9. **Wartung, immer zuerst:** `erschieneneFreigeben` (8.4) – nur SQL, protokolliert selbst; im PSN-Fenster passiert das nicht. Daueraufgabe im Lage-Batch seit 18j. Protokoll und UPDATE lasen dabei je einmal die ganze Tabelle `game` (2 × 479 Zeilen je Aufruf in der Produktion); seit Migration 0034 liest der Teilindex `idx_game_angekuendigt` nur die angekündigten Spiele.
10. Sonst die **Trophäen je Jahr** durchrechnen (Stufe 19b) – einmal am Tag, im billigen Fenster, und **vor allem, was das Fenster füllen kann** (Stufe 18g, Begründung unter Schritt 14). 18 060 gelesene Zeilen sind für die Startseite zu teuer (Abschnitt 2); hier stören sie niemanden, und das Dashboard liest danach eine Zeile aus `app_setting`.
10b. Sonst die **Spielzeit lokal zuordnen** (Nachtrag 18o-b, [7.7](07-7-psn-weitere-daten.md)), wenn `MAX(release.id)` seit dem letzten Lauf gestiegen ist – ohne Sony, deshalb in der Wartung. Stand in `psn_spielzeit_zuordnung` (`{release, fertigAm}` / `{release, fehlerAm}`, am Fehlertag ruht der Schritt); die höchste Release-Id liest der Lage-Batch mit (Leerlauf der Wartung 77 statt 74 Zeilen, kein Aufruf mehr). Zählt als getan, auch ohne Treffer – er läuft nur einmal je neuem Release.
11. **Alte Rohantworten aufräumen** (Stufe 18d; seit 18j eine Daueraufgabe im Lage-Batch jedes Wartungsaufrufs, Entscheidung des Nutzers vom 17.10.2026): `psn_raw_response` behält die Seiten der jüngsten **drei** Läufe, die überhaupt Seiten haben, und **alles noch nicht Normalisierte** – unabhängig vom Alter, denn das ist unerledigte Arbeit, kein Archiv. **Die Lücke dabei ist seit Stufe 18e geschlossen:** Die Seiten eines endgültig gescheiterten Laufs sind keine unerledigte Arbeit mehr – `naechsteUnverarbeitete` filtert auf die Lauf-Id, der nächste Lauf holt alles neu. Sie blieben trotzdem dauerhaft liegen und wanderten in jede Sicherung; in der Nacht zum 27.09.2026 waren es zwei Seiten und 117 KiB aus Lauf 13. Jetzt räumt der Schritt auch sie weg, sobald ihr Lauf aus dem Fenster der jüngsten drei fällt – bis dahin sind sie das Beweisstück zum Fehler, und ein Lauf mit bloßen Fehlversuchen steht ohnehin noch auf `laufend`. Ein einzelnes `DELETE` über den Index auf `sync_run_id`, also die leichteste Arbeit der Reihenfolge. Bis 18j war es ein eigener Schritt, der nur zurückkehrte, wenn er etwas gelöscht hatte; das `DELETE` lief aber in jedem Leerlauf mit. Seit 18j steht es im Lage-Batch, und `geloescht=n` steht an der Zeile des Aufrufs, der es tat – nur wenn etwas gelöscht wurde (in der Regel einmal je neuem Lauf, neben `jahre`). Kein `game_event`: Es ändert sich kein Spiel und keine Entscheidung, nur Fremddaten, die jederzeit neu abrufbar sind (8.5). **Warum überhaupt:** Der Zweck der Rohablage ist eine ohne PSN wiederholbare Normalisierung (7.1), nicht ein Archiv jeder Nacht. Am 23.09.2026 waren **2,31 von 3,26 MB** der Datenbank Rohantworten – fünf Seiten je Nacht, immer dieselben 431 Titel, 263 KiB täglich –, und nichts löschte sie je. Über `d1 export` wandern sie zusätzlich in jede wöchentliche Sicherung und damit dauerhaft in die Historie des privaten Backup-Repositorys (14.2).
12. Sonst, mit IGDB-Zugang: `igdbAuffrischSchritt` mit Frist sieben Tage (7.6), wenn etwas fällig ist **und die Grenze der Nacht nicht erreicht** (Stufe 18n, Vorgabe des Nutzers vom 24.10.2026): höchstens ⌈verknüpfte Spiele ÷ 200⌉ Aufrufe zu 50 je UTC-Tag (`auffrischGrenze`). Das ist Spiele ÷ 7 Tage plus 75 % Puffer und baut einen vollen Stau – alle Stempel vom selben Tag, etwa nach „Auffrischen" von Hand – bei jeder Bestandsgröße in höchstens vier Nächten ab (simuliert am 24.10.2026; an dem Tag trugen 420 von 478 Stempeln den 20.10., und ohne Grenze frischte eine Nacht je Woche alles in rund zehn Aufrufen zu 20–54 ms auf). **Die Grenze kappt nur, sie verteilt nicht:** Nach einem Stau bleiben Gruppen (bei 480 Spielen 3 / 3 / 3 / 1 Aufrufe, dann drei leere Nächte) – zehn Aufrufe je Woche statt vierzehn bei gleichmäßiger Verteilung, die nach einem Ausfall nie aufholte. Gezählt wird **vor** der Arbeit (`igdb_auffrischen_nacht` in `app_setting`: Datum, Aufrufe und die verknüpften Spiele beim ersten Aufruf des Tages), damit ein Aufruf, den die Laufzeit abbricht oder der scheitert, die Grenze trotzdem verbraucht; ruht der Schritt an ihr, sagt die Logzeile `auffrischen=grenze aufrufe=3/3`. Der Knopf „Auffrischen" zählt nicht und kennt keine Grenze. Hängt das Auffrischen trotzdem hinterher, meldet es `auffrischen_stau` ([16.2](16-2-betriebswarnungen.md)). **Geschrieben wird die ganze Portion in einem Batch** (Nachtrag 18n-c): Ereignis, Metadaten, Stempel; scheitert eine Anweisung, bleibt die ganze Portion offen und wird erneut gewählt. Spiele, die IGDB nicht zurückgibt, werden trotzdem gestempelt – sonst wählt der nächste Aufruf dieselben und der Schritt dreht sich im Kreis (Befund vom 21.09.2026). Die Schritte 12 und 13 laufen in `try/catch`: Eine Ausnahme darf nicht den ganzen Aufruf reißen.
13. Sonst `igdbPhysischSchritt` (30-Tage-Frist in `DISC_OFFEN`), wenn etwas fällig ist; seit Nachtrag 18p-b wie Schritt 12 ein Schreib-Batch je Portion ([7.6](07-6-igdb.md)).
14. Sonst **Gebrauchtpreise und Disc-Nachweis aus eBay** (7.3, Stufe 20) – als **letzte** Arbeit, weil sie als einzige das Fenster füllen kann: zwanzig Releases je Aufruf, zwei Suchen je Release – also vierzig von fünfzig erlaubten Fremdanfragen, zehn Reserve für eine Token-Erneuerung mitten in der Portion. Gefragt wird **täglich** (Stufe 20e) und nur, was in der Lückenansicht auftaucht oder auf einer offenen Absicht steht – derselbe Zuschnitt, den 7.4 für die Store-Preise festlegt. Bei 431 Releases sind das rund 22 Aufrufe. **Der Stand steht je Zeile in `release.markt_geprueft_am`, nicht als Marke in `app_setting`:** Damit gibt es den Fehlerfall aus 18e hier nicht – ein abgebrochener Lauf lässt die ungeprüften Releases ungestempelt, und Erfolg und Fehler können keine gemeinsame Marke hinterlassen, weil es keine gibt. Ein Aufruf liest bis zu **1 514** Zeilen (gemessen am 16.10.2026): 940 bis Stufe 20h, 60 für die Sperrliste der verworfenen Angebote (20h), dazu der Zähler des Fälligen (864 Zeilen, wenn alles fällig ist, eine im Leerlauf) und zwanzig Schreibpfade statt der zehn, mit denen die Summe bis 18g rechnete. **Im Leerlauf liest die Auswahl selbst 430 Zeilen**, weil SQLite für `ORDER BY markt_geprueft_am` den ganzen Index entlanggeht – seit 20e in jedem Wartungsaufruf, bis 18g in keiner Messung; offen für den Markt-Nachtrag ([16.2](16-2-offene-stufen.md)). **Warum die Tagesarbeiten seit Stufe 18g davor stehen:** Bis dahin standen Jahre und Aufräumen hinter diesem Schritt, „damit sie keinen Aufruf belegen, in dem echte Arbeit wartet". Das hielt nur, solange er sicher fertig wurde. Vom 11. bis 16.10.2026 starb er an der CPU-Grenze ([10-1-cron.md](10-1-cron.md)), füllte das Fenster mit unfertiger Arbeit, und beide liefen keinen Tag: `trophaeen_jahre` blieb auf dem 10.10., `psn_raw_response` hielt neun Läufe statt drei. **Regel: Was einmal am Tag mit einem Aufruf erledigt ist, steht vor dem, was das Fenster füllen kann** – es kostet genau zwei Aufrufe. Die Zahl `offen` in der Verlaufszeile zählt seit 18g, was **in der Auswahl jetzt fällig** ist; vorher zählte sie Releases ohne Stempel im ganzen Bestand – die 59 außerhalb der Auswahl, die nie gefragt werden, jede Nacht dieselbe Zahl.
15. Sonst nichts.
