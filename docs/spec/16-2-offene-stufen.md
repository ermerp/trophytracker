← [Inhaltsverzeichnis](README.md)

## 16. Umsetzungsreihenfolge – die offenen Teile von Stufe 20

Drei Teile standen offen: 20h und 20f sind abgenommen, 20g ist deployt. Ihre Entscheidungen sind am **09.10.2026** getroffen, auf der
Messung von sechs vollständigen Tagen im täglichen Takt; was trotzdem offen bleibt, steht
unten ausdrücklich als offen.

**Reihenfolge** (Entscheidung des Nutzers vom 09.10.2026): **20h**, dann **20f**, dann
**20g** – danach die finalen Stufen ([16.4](16-4-finale-stufen.md)).
20h und 20f sind am 11.10.2026 abgenommen, 20g ist am 30.10.2026 gebaut; die relative Regel folgte am 20.12.2026 als Nachtrag **20g-b** ([16-2-preisalarm-median.md](16-2-preisalarm-median.md)). **Nächster Schritt ist die Verdichtung des Preisverlaufs ab dem 01.01.2027** (unten).

**Vor 20g eingeschoben** (16.10.2026): Stufe 18g und die Frage, ob der Free Tier die Automatik noch trägt ([16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md)), dazu die Betriebswarnungen (18m, gebaut am 18.10.2026).

**Reihenfolge** (Entscheidung des Nutzers vom 20.10.2026): **20j – Store in eine GitHub Action**
nach dem Muster von 20i (gebaut am 22.10.2026, [7.4](07-4-store-preise.md); der Store-Schritt im Worker geht erst nach einem fehlerfreien Probelauf über `workflow_dispatch` und spätestens um 20:30 UTC desselben Tages vom Netz, sonst eine Nacht später; [16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md)) →
**der Markt auf 20:17 / 22:17** mit Schwelle 30 h für `markt_geprueft` und Stillstand (Nachtrag
**20i-c**, gebaut am 23.10.2026, erste Abende 23.10., abgelöst durch 18r-b; Entscheidung vom 22.10.2026, eine Änderung je Nacht) →
**20k – Spielerwertung** (gebaut am 22.10.2026, deployt am 24.10. nach der Nachtauswertung, weil sie das
Auffrischen ändert, das das Wartungsfenster jede Nacht ruft; [5.2](05-1-favorit-und-sortierung.md),
[7.5](07-5-kritikerwertungen.md); den Altbestand füllt „Auffrischen") → **18n – Obergrenze fürs
IGDB-Auffrischen** (Vorgabe des Nutzers vom 24.10.2026, gebaut am 24.10.): höchstens ⌈verknüpfte
Spiele ÷ 200⌉ Aufrufe je Nacht ([10.1](10-1-cron-schritte.md) Schritt 12) und `auffrischen_stau` zur
Kenntnis (grau) ab 11 Tagen ([Betriebswarnungen](16-2-betriebswarnungen.md)). Eigene Nacht: deployt am
25.10. nach der Nachtauswertung, scharf spätestens in der Nacht zum 01.11. → **Index-Nachtrag** für die
Auswahlen des Lage-Batches, mit dem Bestand der Lesekosten-Messung und dem Ziel, den
Wartungs-Leerlauf (rund 2 000 Zeilen je Aufruf, 23.10.2026) zu senken – er rückt vor, weil der
**Vorwärm-Versuch gestrichen** ist: „Ausgang begonnen" läuft schon vor jeder Lage
([16-2-cpu-je-schritt.md](16-2-cpu-je-schritt.md), Entscheidung vom 23.10.2026); ein Markt-Lage-Schritt
gegen die Zeilen entfällt vorerst → **18m-b** → **neu bewerten: Nachtläufe
bis 05:00 UTC und Cron je Minute** – ohne Markt und Store werden beide Fenster fast leer.

**20g vorgezogen** (Entscheidung des Nutzers vom 30.10.2026): 20g kommt **vor** Index-Nachtrag, 18m-b
und die Neubewertung. Keiner davon ist Bedingung für 20g, und 20g rechnet in den Preisläufen
(Preisschritte als Action), nicht in den Nachtfenstern. Gebaut am 30.10.2026, deployt am 03.11.2026
nach der Nachtauswertung ([16-2-preisalarm.md](16-2-preisalarm.md)).
Gebaut sind 18k-b (Kaufliste gebündelt, CPU gemessen am 25.10.: Median 19 statt 35–108 ms), 20i (Markt als Action, erste
volle Nacht 20.10.) und 20i-b (Frist 12 Stunden, Rückfall, Warnung; erste Nacht 21.10. wie gebaut; [16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md)).
Das Budget arbeitender Aufrufe ist am 03.11.2026 bewertet: Ziel bleibt, gearbeitet wird nach 20g, vom teuersten Aufruf abwärts, zuerst die Spielzeit (18o), dann der Sync ([16-2-bewertung-02-11.md](16-2-bewertung-02-11.md)). **Reihenfolge vom 23.11.2026** (Entscheidung des Nutzers): der Index-Nachtrag (18s, gebaut am 24.11.; seine Disc-Auswahl ist bei der Messung von 18p-b um den 16.12. mitzulesen). Danach die Spielzeit-Spitze mit dem Sync (Entscheidung des Nutzers vom 27.11.2026, nach dem Ende der NPSSO-Beobachtung am 04.12.2026): **am 04.12.2026 gezählt** – die Anmeldung kostet rund 1 ms, nicht 5–10; teuer sind Grundkosten, Datenmenge je Seite und der Standort ([16-2-bewertung-02-11.md](16-2-bewertung-02-11.md)). Daraus **Nachtrag 18o-b** (gebaut am 04.12.2026): Volllauf der Spielzeit nur noch monatlich und mit 100 Titeln je Seite, lokale Zuordnung im Wartungsfenster ([7.7](07-7-psn-weitere-daten.md)); der erste Volllauf mit 100 Titeln ist auf die Nacht zum 05.12.2026 vorgezogen (Frist von Hand zurückgesetzt) und wird gegen die Seiten zu 200 vom 28. bis 30.11. gelesen, je Standort. Sync-Seiten bleiben bei 100, die Restzeit des Tokens frühestens nach dem 13.12. Nichts davon wird vorab gebaut; die Kaufliste nach dem zweiten Wert vom 29.11. Wohin 18m-b rückt, ist offen – es ändert jeden Ausgangs-Batch und verschöbe laufende Messungen. Fest sind die Abhängigkeiten:

- **20g kommt nach 20i**; der Allzeittief-Auslöser bliebe bis zum 03.11.2026 ohnehin still
  (Mindesthistorie, unten). Deployt am 03.11.2026.
- **18n kommt vor die Nacht zum 01.11.** und vor den Index-Nachtrag: Der bringt die Auffrisch-Auswahl
  auf den Teilindex aus 18n und misst den Zähler im Lage-Batch mit.
- **Der Index-Nachtrag kommt vor die Entscheidung „Cron je Minute"** ([16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md)).
  Geht der Markt in die Action, entfällt seine Auswahl im Lage-Batch (596 Zeilen je Wartungsaufruf);
  der Nachtrag betrifft dann noch IGDB-Auffrischen und Disc-Prüfung.
- **Der große Wunschlisten-Import erst nach 20i und nach der Kapazitätsfrage:** Der Weg für den
  Markt ist entschieden (GitHub Action, 19.10.2026); offen bleibt, ob die Action den größeren
  Bestand im täglichen Takt trägt, und „Cron je Minute"
  ([16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md)); was sie für den täglichen Takt heißt, steht
  unten.
- **Endlos-Scrollen** in Sammlung und Änderungsprotokoll ist gebaut (Stufe 22, 24.10.2026,
  [16-2-endlos-scrollen.md](16-2-endlos-scrollen.md)), mit ihr `paths-ignore` für Doku-Pushes ([15.2](15-repository-deployment.md)).
- **Veraltete Ansichten aufgeräumt** (Stufe 23, 29.10.2026): nur `/trophaeen` samt `GET /api/trophies`
  entfernt – Sammlung und Spieldetail zeigen dasselbe besser. Die Durchsicht aller 22 Routen fand keine
  weitere: `/pruefen` ist die einzige Stelle für „Release abtrennen" und „Sortierschlüssel neu berechnen"
  ([13.1](13-1-ansichten-listen-und-werkzeuge.md)), die übrigen Werkzeuge verlinken Offenes, Listen oder
  Feed, „Abweichungen" zeigt sonst niemand, „Anzeige" ist bewusst dauerhaft.
- **Dashboard neu angeordnet** (Stufe 24, 07.11.2026, am Prototyp in mehreren Runden entschieden): Flächen je Abschnitt, flache Kästen mit eigenen Zeichen (Pokalgruppe, Regal – das Regal auch in der Navigation), letzte Trophäe am Desktop, Plattformen überall PS5 → Vita ([13.1](13-1-ansichten.md), [13.2](13-2-darstellungsregeln.md)). Den Cron berührt sie nicht. **Lesekosten der Startseite:** bewertet, nicht umgebaut (Nachtrag 24c, Entscheidung des Nutzers vom 27.11.2026) – im Bestand in Produktionsgröße **10 925** Zeilen je Öffnen, Handy wie Desktop (Produktion am 07.11.: 13 424), 0,2 % der 5 Millionen am Tag; davon `/api/stats` 6 305, `/api/review/progress` 1 724, `/api/backlog-candidates` 985, `/api/igdb/status` 971, `/api/sync/store/offen` 491, der Feed 432; rund 1 700 ließen sich sparen (aus Review, IGDB und Store nur Zahlen). Nach dem Wunschlisten-Import ein Vielfaches, behoben mit 24d (unten). `test/lesekosten.spec.ts` misst die Summe ihrer Routen.

#### 20h – Angebotskorrektur (**abgeschlossen am 11.10.2026**)

Ein untaugliches Angebot lässt sich verwerfen und das Verwerfen zurücknehmen. Idee des Nutzers
vom 02.10.2026; sein Beispiel war *11-11: Memories Retold* für 6,98 € mit „Nur Disc" im
Angebotstitel. Gebaut wie geplant – Migration 0033, Sperrliste je Release statt Löschen, Filter
in `guenstigstesGeprueft`, zwei Routen plus eine Leseroute für die Tafel. **Der Stand steht in
[6](06-marktdaten.md), [7.3](07-3-ebay.md), [12](12-api-routen-extern-und-sync.md) und
[8.5](08-5-aenderungsprotokoll.md)**; der Bauplan ist damit aufgegangen und entfallen.

**Zwei Abweichungen vom Bauplan**, beide Entscheidungen des Nutzers vom 11.10.2026: Die
Sperrliste trägt `titel` und `preis_cents` mit (ohne sie könnte die Rücknahme nur eine Zahl
nennen), und die Rücknahme steht im Punktmenü **aller vier Ansichten** statt als Zusatzzeile
nur im Spieldetail. Dazu eine dritte, technische: Die Routen heißen `/api/sync/markt/verwerfen`
– `src/api/markt.ts` hängt unter `/api/sync`, der Bauplan nannte den Pfad ohne dieses Präfix.

**Was das Rückgängig nicht kann**, steht in [6](06-marktdaten.md): Ist das verworfene Angebot
inzwischen verkauft, holt es auch die Rücknahme nicht zurück.

#### 20f – Preisverlauf als Diagramm (**abgeschlossen am 11.10.2026**)

Je Release ein Diagramm im Spieldetail, zugeklappt, mit drei getrennten Reihen – Händler,
Markt, Store –, die nach Abschnitt 6 nie verrechnet werden. Gebaut ohne Migration: Die
Leseroute trägt `idx_price_release`, und die Verdichtung beim Lesen braucht keine neue Spalte.
**Der Stand steht in [6](06-marktdaten.md), [12](12-api-routen-extern-und-sync.md) und
[13.1](13-1-ansichten.md)**; der Bauplan ist damit aufgegangen und entfallen.

**Vier Entscheidungen des Nutzers vom 11.10.2026**: Inline-SVG statt einer Diagramm-Bibliothek;
die Reihen als **Treppe**, deren letzte Stufe bis heute läuft; **Antippen** statt Hover, weil
es auf dem Handy keines gibt; und Farbsatz **ohne Gold** – der Akzent bleibt Favoritenstern,
100 % und Platin.

**Zwei Befunde aus dem Prototyp**, die der Bauplan nicht hatte: Eine gemeinsame Preisachse
quetscht Händler und Markt platt, sobald der Store weit darüber liegt – es gibt deshalb **ein
Diagramm je Kanal**; und am Desktop braucht die Fläche mehr Höhe (120 statt 84 px), sonst läuft
die Treppe als flacher Strich durch die Breite.

**Die Verdichtung beim Schreiben wird gebaut** (Entscheidung des Nutzers vom 19.12.2026): Tageswerte
90 Tage, danach je Woche. Die ältesten Punkte mit Kanal sind vom 03.10.2026, zu tun gibt es also erst
ab dem 01.01.2027. **Je Woche bleiben der letzte und der tiefste Preis** (Entscheidung vom selben Tag). Gemessen am 19.12.2026 an 4 964 Punkten
in 611 Reihen (offene Absichten): Bleibt nur der letzte, sind es 2 007 Punkte, aber **148 Reihen
verlören ihr Allzeittief**, aus dem der Alarm rechnet; mit dem letzten **und** dem tiefsten sind es
2 841 (43 % weniger). Der ganze Verlauf hat 11 910 Punkte (3 950 im Oktober, 4 263
im November, 3 697 bis zum 18.12.). Sie gehört in ein **drittes Cron-Fenster** – drei der fünf erlaubten
Einträge sind frei.

#### 20g – Preisalarm (**gebaut am 30.10.2026, deployt am 03.11.2026**)

Steht in [16-2-preisalarm.md](16-2-preisalarm.md): Kanal, Auslöser, Schreibweg, Oberfläche; die relative
Regel (20g-b) und was offen bleibt in [16-2-preisalarm-median.md](16-2-preisalarm-median.md).

#### 18t – Käufe ohne Spiel (gebaut und deployt am 27.11.2026) und Stufe b

Stehen in [16-2-kaeufe-ohne-spiel.md](16-2-kaeufe-ohne-spiel.md): was 18t merkt, der erste Lauf am 29.11.2026 und der Plan für Stufe b (Ausblenden, Übernehmen per Tipp).

#### Nach dem grossen Wunschlisten-Import

Der Import ist am **27.11.2026** abgeschlossen (16.4). Die Frage, ob der tägliche Takt der Gebrauchtpreise den grösseren Bestand trägt, stellt sich seit 20i nicht mehr an den Wartungsaufrufen, sondern am Zeitlimit der Action von 30 Minuten (04.11.: 431 Releases in 87 Portionen, 529 s; 26.11.: 487 s); die alte Decke von 520 bis 660 Releases (09.10.2026, 24 von 36 Wartungsaufrufen, Ende neun Minuten vor Fensterschluss; vor dem Import 57 offene Wünsche aus drei Listen) gilt für den Worker-Weg und ist überholt. **Gemessen am 27.11.2026** (Lauf 13:17, gestartet 21:58 nach dem Import): 661 Releases in 745 s, 41 % des Limits, linear rund 1 590 Releases – Zuschnitt und Takt bleiben ([Nächte](16-2-naechte-4.md)).

**Ungeklärt, als Befund notiert:** `rows_read_24h` stand am 09.10.2026 bei **1 212 977**.
Über einer Million ohne Import heisst laut CLAUDE.md „stimmt etwas nicht". Der gerechnete
Leerlauf einer Nacht ist 80 784, die arbeitenden Aufrufe erklären rund 60 000 weitere
(`markt` 24 × 940 – seit 20h 1 000 –, `store` 10 × 791, `jahre` 18 060) – der Rest ist **nicht erklärt**. Das
Fenster ist rollierend und enthielt einen Arbeitstag mit Deploy-Prüfungen; das ist eine
Vermutung, keine Messung – und **eine, die am 11.10.2026 nicht trug:** An dem Tag liefen zwei
Deploys samt Produktionsprüfungen, und der Zähler stand bei **282 512**. Deploy-Betrieb allein
erklärt die Million also nicht; näher liegt die Messsitzung des 09.10. selbst, die über sechs
Tage Preisverlauf und alle Releases gelesen hat. Gehört einmal eigens angesehen, blockiert
aber keine Teilstufe. **Am 28.11.2026 kam das Tageskontingent auf über 80 %** (4,16 Mio. bis 11 UTC, Mail von Cloudflare): Scan-Durchgang mit drei Deploys (je eine Sicherung) und häufigem Öffnen der App. Laut Stichprobe (`d1QueriesAdaptiveGroups`) lesen **Dashboard und Sammlung je Öffnen rund 45 000 bis 100 000 Zeilen** (Zählung der Sammlung rund 44 000, Plattformtabelle rund 46 000), der Scanner selbst wenig (Suche rund 2 000). Die App öffnet immer auf dem Dashboard. **Keine Optimierung** (Entscheidung des Nutzers vom 28.11.2026): ein Ausnahmetag, im Alltag wird die App seltener geöffnet. **Behoben mit Nachtrag 24d** (Entscheidung des Nutzers vom 05.12.2026): „Nur Wunsch“ (`NUR_WUNSCH`, `NUR_WUNSCH_GEJOINT`, seit f1n `AUSSER_SAMMLUNG`, `src/db/stats.ts`) fragte `plan_entry` nach `kind` und `status`, und D1 nahm dafür `idx_plan_offen` statt `idx_plan_release` – je Release ohne Liste, Disc und Berechtigung alle offenen Wünsche (295 am 05.12.). In 24c (07.11.) las das ganze `/api/stats` 6 305 Zeilen; am 04.12. 13–15 UTC las die App 1,48 Mio., laut Stichprobe zu rund 90 % Plattformtabelle und Zählung der Sammlung. Jetzt `+pe0.kind`, `+pe0.status`. `meta.rows_read` der Produktion am 05.12., vorher → nachher, Ergebnis gleich (md5): Plattformtabelle 43 946 → 4 394, Status 41 994 → 2 442, Spielezahl 41 034 → 1 482, Zählung der Sammlung 41 991 → 2 439, Seite der Sammlung 5 392 → 702. **Die lokale D1 wählt den Release-Index auch ohne `+`** (jeder Bestand, auch mit ANALYZE; Produktion ohne `sqlite_stat1`): `test/lesekosten.spec.ts` prüft deshalb den Plan mit erzwungenem `idx_plan_offen` und misst die Routen mit 300 offenen Wünschen. **Offen, heute billig:** `kauf_verworfen` (Spieldetail, Preisalarm-Lage) und `verworfen` in `v_luecken` weichen ebenso aus, lesen aber nur verworfene Käufe (einer am 05.12.; Lage 333, mit `+` 337). Die View bräuchte eine Migration und eine eigene Entscheidung.

#### Die CPU-Grenze (bewertet am 20.12.2026, [keine Änderung ohne Abbruch](16-2-bewertung-20-12.md)), Betriebswarnungen, Verspätung der Actions am Nachmittag (18r-b)

Stehen in [16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md) (die Nachträge 18i bis 20i, Budget und
Wege je Schritt), [16-2-cpu-je-schritt.md](16-2-cpu-je-schritt.md) (die Messungen je Schritt) und
[16-2-betriebswarnungen.md](16-2-betriebswarnungen.md) (Stufe 18m mit dem Nachtrag 18m-b, Stufe 18r –
Nachtläufe bis 05:00 UTC, deployt am 22.11.2026 – und der Nachtrag 18r-b, gebaut und deployt am 23.11.2026).

**Die fünf finalen Stufen** – die Sammlung finalisieren, Oberfläche, Refactoring,
Wiederherstellungsprobe, Außendarstellung – stehen in
[16.4](16-4-finale-stufen.md).
