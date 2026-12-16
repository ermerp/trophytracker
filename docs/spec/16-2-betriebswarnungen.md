← [Inhaltsverzeichnis](README.md) · [16.2 CPU-Grenze](16-2-cpu-und-betrieb.md)

## 16. Betriebswarnungen und Nachtläufe

Ausgelagert aus [16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md), weil die Datei sonst über 15 KB läge.

#### Stufe 18m: Betriebswarnungen in der App (gebaut am 18.10.2026)

Anforderung des Nutzers vom 17.10.2026: im Alltag mitbekommen, wenn die Automatik Probleme hat; vor
20g. Entscheidungen vom 18.10.2026. **Keine Migration, kein Eingriff in den Cron.** **Die Fakten
schreibt der Cron, das Urteil entsteht beim Lesen:** `GET /api/betrieb/warnungen` liest `cron_stand`
([10-1-cron-verlauf.md](10-1-cron-verlauf.md)), die zwei jüngsten Nacht-Syncs, Status und
Ablaufzeiten des Zugangs (nie das Geheimnis), die kürzeste gemessene Lebensdauer aus `psn_zugang`,
den Sicherungsstand und `fehlerAm` der Kaufliste in **einem** Batch aus Bausteinen
(`src/db/betrieb.ts`); `urteile` in `src/domain/betrieb.ts` fällt das Urteil, rein und ohne Uhr.
Gespeichert wird nichts: Eine Warnung verschwindet, sobald ihre Fakten sie nicht mehr tragen, und ein
ganz ausgefallener Cron fällt gerade deshalb auf. Die drei Warnungen, die bis 18m das Frontend aus
drei Antworten zusammensetzte, kommen von hier. **Kosten, gemessen als Route im Stand nach einer
Nacht** (`test/lesekosten.spec.ts`): ein D1-Aufruf, **9** gelesene Zeilen je Öffnen des Dashboards (seit 18m-c ohne die Lebensdauer aus `psn_zugang`; davor 11, bis 18n 10).
Die CPU der Route wird nach dem Deploy an `workersInvocationsAdaptive` gemessen.

| Regel | Stufe |
|---|---|
| Ein Bereich – PSN oder Wartung – seit über **26 h** ohne vermerkten Ausgang, die Store-Action (20j) und die Markt-Action (seit 20i-c) seit über **30 h** (Normalabstand 24 h plus größte beobachtete Verspätung 5 h 30, Entscheidungen vom 22. und 23.10.2026 – ihr Rückfall liegt nur zwei Stunden nach dem Hauptlauf, 26 reichten nicht; nachgerechnet bei 18r-b, unten); fehlt der Stand ganz, eine Warnung | rot |
| Zugang abgelaufen – **sofort**, unabhängig von der Zahl der Nächte; ein Sync, der daran scheitert, wird nicht zusätzlich gemeldet | rot |
| Nacht-Sync gescheitert, jünger als 24 h: **zwei aufeinanderfolgende UTC-Nächte** / eine | rot / zur Kenntnis |
| Sicherung älter als acht Tage oder keine (14.2) | rot |
| Kette ohne Ausgang, gemeldet in den letzten 24 h – und ein Lauf der Markt- oder Store-Action, der seit über einer Stunde begonnen ist und keinen Ausgang hat (20i, 20j) | zur Kenntnis |
| Letzter Ausgang eines Bereichs mit Meldung, jünger als 24 h (außer dem schon gemeldeten Sync) | zur Kenntnis |
| Kaufliste mit `fehlerAm` von heute oder gestern | zur Kenntnis |
| Markt-Action: jüngster Ausgang ohne Meldung mit `geprueft = 0` **und** seit über **30 h** kein Lauf mit `geprueft > 0` (`markt_geprueft`, 20i-b; 26 h bis 20i-c) – ein einzelner leerer Lauf ist der normale Rückfall um 15:17; nach einem Tag müsste bei zwölf Stunden Frist alles fällig sein. Ein Ausgang ohne `geprueft` (vor 20i-b) schweigt | zur Kenntnis |
| Store-Action (`store_leer`, 20j): dasselbe mit **30 h**; `store_geprueft` setzt **auch ein leerer Lauf ohne Meldung, nach dem nichts fällig ist** – das liest die Ausgangs-Route selbst. Sonst meldete die Warnung nach einem Probelauf am Vormittag sicher: Er stempelt alles, beide geplanten Läufe finden nichts, der nächste prüfende kommt nach bis zu 40 h 38 (bis 18r-b, Probelauf am Nachmittag: gut 33 h). **Sicherheitsnetz** (Rückfrage des Nutzers vom 22.10.2026): „nichts fällig" kommt aus derselben Auswahl wie die Lage – liefert sie durch einen Fehler immer 0, gälte jeder leere Lauf als auf dem Stand. Deshalb meldet `store_leer` auch, wenn der **älteste Prüfstempel** der Ziele älter als **42 h** ist (12 h Frist + 30 h: seit über 30 h fällig und nicht geprüft) – aus einer eigenen Abfrage ohne gemeinsamen Text mit der Auswahl (`AELTESTER_STEMPEL`: offene Absichten ohne gekaufte Berechtigung, ohne Stempel ab dem Anlegen der Absicht; die `nein`-Releases ohne Absicht deckt sie nicht ab). 30 h auf den Stempel selbst hätten nach dem Probelauf angeschlagen (33,5 h). Defektprobe am 22.10.2026: Auswahl auf 0 gesetzt – die Warnung kommt; ohne das Netz bleibt sie aus | zur Kenntnis |
| IGDB-Auffrischen hängt hinterher (`auffrischen_stau`, 18n): der älteste Auffrischstempel der verknüpften Spiele ist älter als **11 Tage** (Entscheidung des Nutzers vom 24.10.2026). Im Normalbetrieb ist er 7–8 Tage alt; ein voller Stau ist mit der Grenze ([10.1](10-1-cron-schritte.md) Schritt 12) knapp unter 10 Tagen abgebaut, mit einer ausgefallenen Nacht knapp unter 11 – erst zwei Ausfälle oder eine kaputte Grenze reichen darüber (ein Test hält die Summe für jede Bestandsgröße bis 3 000). Eigene Abfrage über den Teilindex aus Migration 0036 (`AELTESTER_AUFFRISCH_STEMPEL`), nicht die Auswahl des Schritts; Defektprobe am 24.10.2026: ohne den Index liest die Route 440 statt 11 Zeilen | zur Kenntnis |
| Schritt nach Fensterschluss nicht fertig (`offen > 0`), bei Markt- und Store-Action nach ihrem Ausgang | zur Kenntnis, **scharf seit 20i** – bis dahin ruhte die Regel, weil die Wartung jede Nacht mit Rest schloss (`offen=18` am 18.10.) |

**Kein Zugangsende vorab** (Nachtrag 18m-c, Entscheidung des Nutzers vom 04.12.2026): Die Warnung
`zugang_endet` (früher von Sonys Datum und kürzester gemessener Lebensdauer, 14 / 3 Tage) ist entfallen –
beide Grundlagen widerlegt, Begründung in [7.1](07-1-psn-trophaeen.md). Zeiten und Daten in den Sätzen
stehen in Ortszeit (Europe/Berlin). **Kurze Fehler,
die sich im nächsten Aufruf selbst beheben, zeigt 18m nicht:** `cron_stand` hält je Bereich nur den
letzten Ausgang (Nachtrag 18m-b, unten) – mit den Ausnahmen `markt_geprueft` aus 20i-b und `store_geprueft` aus 20j.

**Bekannte Lücke im Sicherheitsnetz der Store-Action** (vermerkt am 22.10.2026): Der älteste
Prüfstempel kommt aus den offenen Absichten. Releases mit `physical_release_status = 'nein'` **ohne**
offene Absicht gehören zum Zuschnitt (7.4), werden vom Netz aber nicht gesehen – bleiben nur sie
ungeprüft und sagt die Auswahl fälschlich „nichts fällig", kommt keine Warnung. Heute steht bei
keinem Release ein `nein` (7.4); die Lücke wächst, sobald Block B der Lückenansicht abgearbeitet ist.

**Darstellung, am Prototyp entschieden:** Rot steht als Block auf der Seite – er ersetzt den gelben
Block – und oben in der Tafel; „zur Kenntnis" still, ohne eigenen Farbton, nur hinter der Glocke; die
Glocke zählt die höchste Stufe, seit dem 20.10.2026 in der Rangfolge Rot vor Gelb (Posten) vor Grau (Kenntnis). Einzelheiten in 13.2; der Preisalarm aus 20g bekommt eine eigene
Gruppe, **nicht in Gold** ([20g](16-2-offene-stufen.md)).

#### Nach 18m vorgemerkt: Nachtrag 18m-b, Fehler je Nacht

Vorgabe des Nutzers vom 18.10.2026, als eigener Nachtrag statt in 18k, damit 18k allein die
Spielzeit misst. Der Ausgangs-Batch zählt je Bereich unter `cron_stand` die **Fehler in dieser
Nacht** mit; eine spätere Regel kann dann Häufungen zeigen. Zurückgesetzt wird beim ersten Aufruf
eines neuen UTC-Tags, im selben `json_set` und ohne den Stand vorher zu lesen – kein zusätzlicher
D1-Aufruf. Ein Abbruch durch die Laufzeit erreicht den Zähler nicht; den zeigt weiter die Kette
ohne Ausgang.

#### Stufe 18r: Nachtläufe bis 05:00 UTC (gebaut am 22.11.2026)

Vorgabe des Nutzers vom 17.10.2026: Die Nachtläufe sind spätestens um **05:00 UTC** fertig, damit sie
in Sommer- wie Winterzeit vor 7 Uhr abgeschlossen sind. **Die Grenze gilt nur für den Cron des
Workers, nicht für die Actions** (Entscheidung vom 21.11.2026). Gebaut: PSN `*/5 0-2` (00:00–02:55,
36 Aufrufe), Wartung `*/5 3-4` (03:00–04:55, 24) – Aufteilung entschieden am 22.11.2026; Fenster
und Gründe in [10.1](10-1-cron.md).

- **UTC-Datum:** Alle Schritte, die an „heute" hängen (`heuteIso`: ein Sync je Nacht, Level, Jahre,
  Kaufliste nach sieben Tagen, Auffrischen), liegen weiter an einem Datum. Der Übergang verliert
  und verdoppelt keine Nacht; der Stillstand (26 h) schlägt beim kürzeren Abstand nicht an.
- **Kapazität:** PSN 29 von 36 in der Kaufliste-Nacht zum 22.11.2026 (gemessen). Wartung 1 bis 4
  Arbeitsaufrufe, mit fälliger Disc-Prüfung rund 8 von 24 – gerechnet, **zusammen nicht gemessen**;
  erste Gelegenheit um den 16.12. (18p-b).
- **Fensterende:** `fenster_offen` leitet das Ende seit 18r aus den Cron-Ausdrücken ab
  (`src/domain/cron-fenster.ts`), vorher feste Stunden 6 und 9.
- **Auswertung:** `scripts/nacht.mjs` zählt 00–05 UTC, die Preisläufe seit 18r-b ab 13 UTC des Vortags (vorher Abend ab 18 UTC); vollständig ab
  05:00 UTC. Seit 18r-c (25.11.2026) nennt es je Preislauf Termin, Start und Verspätung (GitHub-API, der Reihenfolge nach
  zugeordnet, sonst „unbekannt"); ändert sich ein Zeitplan, wandert `ZEITPLAN_AB` in `scripts/preislaeufe.mjs` mit. **Der Index-Nachtrag** ist keine Bedingung: Er gehört vor „Cron je Minute"
  ([16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md)), und 18r braucht keinen schnelleren Takt.

#### Nachtrag 18r-b: die Actions am Nachmittag (gebaut und deployt am 23.11.2026)

Vom Nutzer am 22.11.2026 angenommen: Markt **13:17 / 15:17**, Store **13:47 / 15:47 UTC**. Bis dahin
(seit 20i-c) 20:17 / 20:47 mit Rückfall 22:17 / 22:47, von GitHub 3 bis 6 h 38 verspätet – also im
neuen PSN-Fenster. Jetzt trennt `d1AnalyticsAdaptiveGroups` je Stunde Preisläufe und Nacht wieder, und
der Markt sieht den Sync desselben Tages. Frist (12 h), Stillstand (30 h) und Alter des Store-Ziels
(42 h) bleiben.

- **Gemessen am 24.11.2026** (erster Tag): Markt 13:17 kam um 23:01 (**9 h 44**), Store 13:47 um 23:15 (9 h 28), die
  Rückfälle um 23:55 (8 h 38) und 00:07 (8 h 20). Die Verspätung ist größer als am Abend. Den Sync ab
  00:00 UTC berührt der Rückfall ab 8 h 43 (Markt) und 8 h 13 (Store): Der leere Store-Rückfall (1 s) lag
  schon im Fenster, der Hauptlauf des Marktes 59 Minuten davor. Beim leeren Store-Lauf vom 24.11. 02:36 bleibt offen, ob er der neue Termin
  15:47 vom Vortag (10 h 49) oder der alte um 22:47 (3 h 49) war.
- **Am 25. und 26.11.** 9 h 15 / 8 h 59 / 8 h 22 / 8 h 00 und 9 h 04 / 8 h 48 / 8 h 35 / 8 h 14
  ([16-2-naechte-4.md](16-2-naechte-4.md)). Drei Tage zwischen 8 h 00 und 9 h 44, Start jeden Abend
  zwischen 22:21 und 00:07 UTC; zwischen zwei prüfenden Markt-Läufen lagen höchstens rund 23 h 30.
- **Die Schwellen bleiben bei 30 h und 42 h** (Entscheidung des Nutzers vom 27.11.2026, nach drei
  Messtagen). Sie reißen nur, wenn ein Lauf pünktlich kommt und der nächste wieder rund 9 h 44 spät: vom
  pünktlichen Rückfall zum verspäteten Hauptlauf 31 h 44 (über 30 h), vom Store-Probelauf um 03:47 zum
  nächsten um 23:15 des Folgetags 43 h 28 (über 42 h) – an keinem der drei Tage kam ein Lauf pünktlich.
  Verworfen: 36 h Stillstand und 48 h Store-Ziel. Sie meldeten einen ausgefallenen Tag sechs Stunden später, und
  48 h auf den Stempel griffen nach einem ausgefallenen Store-Tag erst kurz vor dem nächsten Lauf. Die
  Verspätung zeigt `scripts/nacht.mjs` jede Nacht (18r-c). Zwischen Handlauf (23.11. 15:53) und Markt
  (24.11. 23:10) lagen 31 h 17 – rechnerisch stand die Stillstand-Warnung gut eine Stunde. Kein Handlauf
  (Entscheidung des Nutzers vom 24.11.2026).
- **Am 15.12.2026 kam der Markt 21 h 32 zu spät** (Plan 14.12. 13:17, Start 10:49; [Nächte](16-2-naechte-6.md)). Zwischen den
  Enden der prüfenden Markt-Läufe lagen 30 h 25 (14.12. 04:34, 15.12. 10:59): Rechnerisch stand `markt_leer` rund
  25 Minuten, nachgesehen hat es niemand. Der Stillstand riss nicht (Rückfall 05:42 dazwischen), `store_leer` auch nicht.
  Schwellen unverändert; eine weitere Schwankung um mehr als sechs Stunden von Tag zu Tag löst sie wieder aus.
- **Nachgerechnet mit 6 h 38**, der bis dahin größten gemessenen Verspätung (überholt, oben): vom pünktlichen Rückfall zum
  maximal verspäteten Hauptlauf 28 h 38 (unter 30 h); vom Probelauf um 03:47 zum nächsten prüfenden
  Store-Lauf um 20:25 des Folgetags 40 h 38 (unter 42 h). **Nicht gedeckt, wie schon bei 20:17:** vom
  pünktlichen Hauptlauf zum nächsten, maximal verspäteten sind es 30 h 38 – `markt_leer` schlüge bis
  zu dessen Ende an, der Stillstand nur, wenn auch der Rückfall ausfiel. Dafür müsste die Verspätung
  von Tag zu Tag um mehr als sechs Stunden schwanken; an den Abenden vom 15. bis 20.11.2026 waren es höchstens 2 h 58.
  **Nicht gedeckt ist auch `markt_leer` nach einem Markt-Lauf von Hand** zwischen rund 03:17 und
  13:17: Beide Läufe des Tages können leer bleiben, anders als beim Store zählt ein leerer nicht.
- **Übergang:** Umgestellt am 23.11. vor den Abendläufen, beide Actions danach einmal von Hand gestartet
  (Entscheidung des Nutzers vom 23.11.2026). Ohne den Handlauf lägen rund 37 h zwischen den Läufen, und
  die 30 h Stillstand rissen. Startet GitHub am selben Abend doch noch einen alten Lauf, ist er leer (12 h Frist).
  Handläufe am 23.11.: Markt 15:44–15:53 UTC (431 geprüft in 87 Portionen, 507 s, 0 offen), Store
  15:44–15:45 (79 geprüft, 62 s, 0 offen).
