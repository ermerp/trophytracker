← [Inhaltsverzeichnis](README.md) · [16.2 CPU-Grenze](16-2-cpu-und-betrieb.md) · [Nächte bis 12.12.](16-2-naechte-5.md) · [ab 20.12.](16-2-naechte-7.md)

## 16. Nachtmessungen vom 13. bis 19.12.2026

#### Nacht zum 13.12.2026

60 Cron-Aufrufe, alle ok (`workersInvocationsAdaptive` 59, 04:15 ohne Standort), 10 Standorte, kein Leerlauf über
10 ms. Wochennacht der Kaufliste. Ausgewertet am 13.12.2026 um 20:00 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Kaufliste Median (min–max), über 10 / 15 | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|---|
| 13.12. | 9 (4–17), 2 / 1 (n = 11) | 11 (AMS), `spitze`, 25 Spiele | **12 (5–17), 10 / 2** (n = 15) | 3 / 4 | 23 230 / 26 667 |

- **Drei Aufrufe über 15 ms, alle in HKG:** Sync 00:00 (17, mit Anmeldung) und Kaufliste 01:15 (16) und 01:40
  (17). HKG lag in dieser Nacht bei allen vier Kaufliste-Aufrufen dort über 10 (13, 16, 17; dazu 01:05 mit 13).
  Arbeitende Aufrufe (n = 31): **Median 10, P90 14** – Budget verfehlt, getragen von der Kaufliste. Ihr Median
  steigt von Woche zu Woche (29.11.: 9, 06.12.: 10, 13.12.: 12), bei gleicher Menge (735 Einträge). Ob das am
  Standort liegt, ist nicht getrennt; **keine Optimierung** (Entscheidung des Nutzers vom 06.12.: erst nach der
  Disc-Messung um den 16.12.).
- **Kaufliste (`lauf=woche`):** 735 Einträge (14 × 50, 1 × 35) wie in den Vorwochen, `kauf=0`, `plus=1`,
  `entfallen=1`, gemerkt `offen=51` (06.12.: 50), `konzept=0`.
- **Prüflauf f1o (Cross-Gen-Kauf, 7.7): bestanden.** `auchplattform=1` an zwei Seiten (01:05 und 02:00), zusammen
  **2 wie erwartet**, und genau die zwei erwarteten Ereignisse `berechtigung_geaendert` (Quelle `sync`, `detail=psn`,
  `auch_plattform` null → PS4, je an einem PS5-Release mit Kauf). Erster Lauf seit f1o, nicht erst in der Nacht zum
  14.12. wie notiert. Der eine neu gemerkte Kauf ist **kein** f1o-Fall: PS4-Meldung mit PS4-Präfix (`CUSA`), deren
  PS4-Release der Nutzer am 06.12. gelöscht hatte – richtig gemerkt; der Nutzer hat das Release am 13.12. um 19:59
  UTC von Hand neu angelegt, den gemerkten Eintrag räumt der nächste Wochenlauf.
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht. Level 10 (DEN).
- **Wartung:** `jahre` 5 (LHR), `igdb_auffrischen` 9 und 12 ms (NRT, 50 und 38 Spiele; am 06.12. in NRT 14 für 38);
  Leerlauf 2–9 ms.
- **Anmeldung:** drei `refresh` (00:00, 00:55, 01:45). Frist **16.12. 01:45 UTC**.
- **Preisläufe vom 12.12.:** Gebrauchtpreise 05:13 (9:56 min) und 05:59 (24 s), Store 05:23 (5:42 min) und 06:06 –
  **Verspätung 14 h 19 bis 15 h 56**, etwas weniger als an den Vortagen; alle nach dem Ende der Cron-Fenster.
  Zwischen 12.12. 13 UTC und Mitternacht 0 gelesene Zeilen (keine Nutzung).
- `rows_read_24h` am 13.12. um 20:05 UTC **149 917**, `rows_written_24h` 4 356.

#### Nacht zum 14.12.2026

60 Cron-Aufrufe, alle ok, 12 Standorte, zwei Leerlauf-Aufrufe über 10 ms (beide DEN). Keine Kaufliste (Wochenlauf
erst zum 20.12.). Ausgewertet am 14.12.2026 um 14:35 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Kaufliste Median (min–max), über 10 / 15 | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|---|
| 14.12. | 10 (6–18), 5 / 1 (n = 11) | **22 (DEN)**, `spitze`, 25 Spiele | – | 4 / 4 | 17 953 / 60 262 |

- **Arbeitende Aufrufe (n = 20): Median 10, P90 15, zwei über 15** – Budget verfehlt. Über 15: Spielzeit 00:55
  (22, DEN; 09.12. ebenfalls DEN 21) und Sync 00:05 (18, DEN, Abruf `offset=200`). Über 10 außerdem: Sync 00:00
  (11 AMS, mit Anmeldung), 00:25 (11 ORD), 00:30 (11 NRT), 00:35 (11 DEN); `jahre` 03:00 (12 NRT),
  `spielzeit_zuordnen` 03:05 (11 DFW, 61 geprüft, 0 zugeordnet), `igdb_auffrischen` 03:20 (15 HKG, 50 Spiele;
  09.12. HKG 20). Keine Optimierung vor der Disc-Messung um den 16.12. (Entscheidung des Nutzers vom 06.12.).
- **Leerlauf PSN über 10:** 01:35 (12) und 02:55 (14), beide DEN – P99 im PSN-Leerlauf damit über 10; die
  übrigen 21 Leerlauf-Aufrufe 2–9 ms. Offener Punkt „DEN-Abweichung" (16.2).
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht. Level 6 (ORD). Wartung: `igdb_auffrischen` 1 + 49 + 50 + 50,
  `igdb_physisch` 1 gesetzt (6 ms DFW), danach `grenze 4/4`.
- **Anmeldung:** zwei `refresh` (00:00, 00:55). Frist **16.12. 01:45 UTC**.
- **Preisläufe vom 13.12.:** Gebrauchtpreise 04:24 (9:51 min) und 05:42 (22 s), Store 04:36 (6:06 min) und 05:55 –
  **Verspätung 14 h 08 bis 15 h 07**; die beiden langen Läufe **erstmals seit dem 07.12. wieder im
  Wartungsfenster**, daher Wartung 60 262 Zeilen (13.12.: 26 667; Stunden 03 und 04 je rund 30 000). Der
  Wartungs-Leerlauf blieb dabei bei 1–7 ms.
- **`rows_read_24h` am 14.12. um 14:35 UTC 966 325** (13.12.: 149 917), `rows_written_24h` 4 450. Getragen von
  der **Stunde 13.12. 20 UTC mit 743 367 Zeilen: App-Nutzung**, belegt an der Telemetry (397 Ereignisse, darunter
  23 × `PATCH /api/releases/:id` – die 23 Vermerke „geschnitten" –, 84 × `GET /api/plans`, 66 Spieldetails,
  2 CSV-Exporte); größter Anteil in der Stichprobe (`d1QueriesAdaptiveGroups`) die Planlisten mit rund 2 500 Zeilen
  je Abruf. Kein Import, kein Ausreißer einer Abfrage.

#### Nächte zum 15. und 16.12.2026

Je 60 Cron-Aufrufe, alle ok, je 10 Standorte (ohne Standort: 15.12. 04:55, 16.12. 00:10). Keine Kaufliste.
Ausgewertet am 16.12.2026 um 15:55 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Kaufliste | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|---|
| 15.12. | 9 (4–15), 3 / 0 (n = 11) | 18 (ORD), `spitze`, 25 Spiele | – | 5 / 4 | 18 051 / 29 783 |
| 16.12. | 10 (6–21), 5 / 3 (n = 11) | 14 (AMS), `spitze`, 25 Spiele | – | 5 / 4 | 18 149 / 27 803 |

- **Arbeitende Aufrufe – Budget beide Male verfehlt:** 15.12. Median 9, P90 14, einer über 15 (n = 20); 16.12.
  Median 10, P90 19, drei über 15 (n = 17).
- **Über 15 ms:** 15.12. Spielzeit 00:55 (18, ORD); 16.12. Sync 00:20, 00:30 und 00:40 (17, 19, 21), **alle drei in DEN**.
  Über 10 außerdem: 15.12. Sync 00:00 (14 ORD, mit Anmeldung), 00:05 (13 HKG), 00:25 (15 HKG); 16.12. Sync 00:00
  (11 AMS, mit Anmeldung), 00:35 (12 HKG), Spielzeit 00:55 (14 AMS), `igdb_auffrischen` 03:30 (15 DFW, 45 Spiele).
- **Leerlauf über 10 nur in DEN:** 15.12. 02:15 (15); 16.12. 01:30, 01:45 und 02:25 (15, 12, 16). Das P99 liegt im
  PSN-Leerlauf damit beide Male über 10, der Wartungs-Leerlauf blieb bei höchstens 9. Offener Punkt „DEN-Abweichung" (16.2).
- **Sync:** beide Nächte fertig 00:50, 432 Titel, 0 eingereiht. Level 7 und 9 (NRT). Auffrischen 21 + 50 + 50 + 50 und
  49 + 49 + 45 Spiele (am 16.12. eines ohne Antwort), `igdb_physisch` am 15.12. 7 ms (LHR, 1 angefragt, 0 gesetzt).
- **Anmeldung:** je zwei `refresh` (00:00, 00:55), kein Rückfall. **Die Frist vom 16.12. 01:45 UTC ist nicht
  eingetreten:** Sony setzte sie bei der Anmeldung um 00:55 neu, auf **26.12. 00:55 UTC** ([7.1](07-1-psn-trophaeen.md)).
- **Disc-Messung: hat nicht stattgefunden, und die erwarteten vollen Portionen gibt es nicht mehr.** Lesend gezählt am 16.12.:
  Vom Lauf des 16.11. sind noch **11 Spiele** (12 Releases) `unbekannt`, fällig seit 06:30–06:45 UTC, also erst in der
  Nacht zum 17.12. an der Reihe. Die nächste fast volle Portion sind **49 Spiele am 28.12.**, danach höchstens 14 an
  einem Tag. Folge für 18p-b: [16-2-bewertung-02-11.md](16-2-bewertung-02-11.md).
- **Preisläufe so spät wie nie:** Die Läufe vom 14.12. starteten am 15.12. um 10:49 bis 12:13 UTC, **Verspätung 20 h 26
  bis 21 h 32**; die vom 15.12. am 16.12. um 06:33 bis 07:28, 15 h 41 bis 17 h 16. Alle erfolgreich und vollständig
  (Markt je 527 geprüft, Store 389 und 388, 0 offen), alle außerhalb der Cron-Fenster. Was das für die Warnungen
  heißt: [16-2-betriebswarnungen.md](16-2-betriebswarnungen.md).
- **`rows_read_24h` am 16.12. um 15:51 UTC 163 768**, `rows_written_24h` 4 238. Auffällige Stunden, an der Telemetry
  als App-Nutzung belegt: 14.12. 15–17 UTC zusammen 343 720 (221 Aufrufe, vor allem Startseite, Planlisten,
  „Erscheint bald") und 15.12. 21 UTC 81 509 (60 Aufrufe, Startseite). Die Preisläufe lasen je Tag rund 36 000.

#### Nacht zum 17.12.2026

60 Cron-Aufrufe, alle ok (`workersInvocationsAdaptive` 59, 00:00 ohne Standort), 10 Standorte, kein Leerlauf über
10 ms. Keine Kaufliste. Erste Nacht mit f2l. Ausgewertet am 17.12.2026 um 16:00 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Kaufliste | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|---|
| 17.12. | 9 (5–15), 3 / 0 (n = 11) | 13 (AMS), `spitze`, 25 Spiele | – | 4 / 4 | 18 416 / 26 193 |

- **Arbeitende Aufrufe (n = 17): Median 8, P90 14, keiner über 15** – Median und Höchstwert im Budget, P90 verfehlt.
  Über 10: Sync 00:00 (14, Standort unbekannt, mit Anmeldung), 00:05 (11 HKG), 00:50 (15 ORD, Abschluss des Laufs)
  und Spielzeit 00:55 (13 AMS, mit Anmeldung; 16.12. AMS 14).
- **Leerlauf im Budget:** PSN 1–9 ms, Wartung 1–5. **DEN diesmal unauffällig** – Sync 5–9, Trophäen 8, Leerlauf 1–6 ms
  (16.12.: Sync bis 21, Leerlauf bis 16). Der offene Punkt „DEN-Abweichung" (16.2) bleibt: eine Nacht.
- **Disc-Prüfung wie erwartet:** 03:05 UTC **11 Spiele** (12 Releases), 0 gesetzt, **9 ms** (FRA). Die Portion bestimmt
  die CPU-Zeit bisher nicht erkennbar: 50 Spiele 7 ms (LHR, 28.11.), 18 Spiele 9 ms (DFW, 28.11.), 1 Spiel 7 ms (LHR, 15.12.) –
  je n = 1. Nächste größere Portion unverändert 49 Spiele am 28.12.
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht. Level 8 (OTP), `jahre` 5 (LHR), `igdb_auffrischen` 8 ms (FRA, 27 Spiele).
- **Anmeldung:** zwei `refresh` (00:00, 00:55), kein Rückfall. Frist unverändert **26.12. 00:55 UTC**.
- **Preisläufe vom 16.12.:** Gebrauchtpreise 21:44 (10:44 min) und 22:38 (34 s), Store 21:55 (7:57 min) und 22:47 (31 s) –
  **Verspätung 7 h 00 bis 8 h 27**, nach 15 bis 21 Stunden an den beiden Vortagen. Alle erfolgreich und vollständig
  (527 und 389 geprüft, 0 offen), vor den Cron-Fenstern.
- **`rows_read_24h` am 17.12. um 15:58 UTC 574 478** (16.12.: 163 768), `rows_written_24h` 4 229. Zwei Stunden tragen
  es, beide vom 16.12. und an der Telemetry belegt: **16 UTC 258 480** (147 Aufrufe: Startseite, Planlisten, Spieldetails)
  und **22 UTC 208 620** (221 Aufrufe: 40 Spieldetails, 28 Abrufe der Hintergrundbilder, Sammlung). In beide fällt ein
  Deploy (16:52 und 22:10) mit Sicherung und Zählabfragen. Kein Import, kein Ausreißer einer Abfrage.

#### Nacht zum 18.12.2026

60 Cron-Aufrufe, alle ok, 11 Standorte, kein Leerlauf über 10 ms. Keine Kaufliste. Erste Nacht mit f2m.
Ausgewertet am 18.12.2026 um 14:32 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Kaufliste | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|---|
| 18.12. | 8 (5–13), 4 / 0 (n = 11) | 13 (AMS), `spitze`, 25 Spiele | – | 4 / 3 | 18 345 / 25 054 |

- **Arbeitende Aufrufe (n = 15): Median 8, P90 13, keiner über 15** – Median und Höchstwert im Budget, P90 verfehlt,
  wie in der Vornacht. Über 10: Sync 00:00 (12 DEN, mit Anmeldung), 00:05 (13 OTP), 00:30 (12 OTP), 00:40 (11 AMS)
  und Spielzeit 00:55 (13 AMS, mit Anmeldung; 17.12. AMS 13, 16.12. AMS 14).
- **Leerlauf im Budget:** PSN 2–9 ms, Wartung 1–7. **DEN zum zweiten Mal in Folge unauffällig** – Sync 5–12, Leerlauf
  2–6 ms. Der offene Punkt „DEN-Abweichung" (16.2) bleibt.
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht. Level 7 (AMS), `jahre` 5 (LHR), `igdb_auffrischen` 7 ms (FRA, 1 Spiel).
- **Anmeldung:** zwei `refresh` (00:00, 00:55), kein Rückfall. Frist unverändert **26.12. 00:55 UTC**.
- **Preisläufe vom 17.12.:** Gebrauchtpreise 18:26 (11:13 min) und 19:46 (24 s), Store 18:39 (5:48 min) und 19:59 (35 s) –
  **Verspätung 4 h 12 bis 5 h 09**, der dritte Rückgang in Folge. Alle erfolgreich und vollständig (527 und 389 geprüft,
  0 offen), vor den Cron-Fenstern.
- **`rows_read_24h` am 18.12. um 14:32 UTC 546 834** (17.12.: 574 478), `rows_written_24h` 4 079. Getragen von der
  Stunde **17.12. 16 UTC mit 368 298 Zeilen**, belegt an der Telemetry: 201 Aufrufe, zehnmal die Startseite, dazu
  Planlisten, Lücken und Spieldetails. In dieselbe Stunde fällt der Deploy von f2m (16:45); seine Zählabfragen machen in
  der Stichprobe rund 14 % aus, Plattformtabelle, Backlog-Kandidaten und Lücken zusammen rund 59 %. Kein Import.

#### Nacht zum 19.12.2026

60 Cron-Aufrufe, alle ok, 10 Standorte, drei Leerlauf-Aufrufe über 10 ms (alle DEN). Keine Kaufliste. Erste Nacht mit
dem Refactoring f bis p. Ausgewertet am 19.12.2026 um 07:50 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Kaufliste | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|---|
| 19.12. | 11 (6–19), 6 / 3 (n = 11) | 17 (OTP), `spitze`, 25 Spiele | – | 5 / 4 | 18 743 / 28 696 |

- **Arbeitende Aufrufe (n = 18): Median 11, P90 19, vier über 15** – Budget in allen drei Werten verfehlt, nach zwei
  Nächten ohne Aufruf über 15. Über 15: Sync 00:05 und 00:30 (je 19, DEN), 00:35 (16, ORD), Spielzeit 00:55 (17, OTP, mit
  Anmeldung). Über 10 außerdem: Sync 00:00 (11 AMS, mit Anmeldung), 00:10 (12 OTP), 00:40 (11 AMS), Level 01:00 (13 AMS;
  18.12. AMS 7), `jahre` 03:00 (11 HKG), `igdb_auffrischen` 03:20 (11 EWR, 49 Spiele).
- **DEN wieder auffällig:** Sync zweimal 19 (16.12.: 17–21, 17. und 18.12.: 5–12), Leerlauf 13, 11, 11, 10 und 4; das P99
  liegt im PSN-Leerlauf damit über 10. Der Wartungs-Leerlauf blieb bei 1–8. **Ob das Refactoring etwas beiträgt, ist nicht
  getrennt:** Sync in AMS 8–11 und in HKG 8–10 liegt im Rahmen der Vornächte. Bewertung nach dem Wochenlauf vom 20.12.
- **PSN-Zeitgrenzen von 10 s (Refactoring p): keine hat ausgelöst.** `error_message` leer, 0 Fehlversuche, kein Fehler im
  Cron-Verlauf.
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht. `igdb_auffrischen` 9 + 49 + 49 + 50 Spiele (4–11 ms).
- **Anmeldung:** zwei `refresh` (00:00, 00:55), kein Rückfall. **Sony hat die Frist neu gesetzt:** auf **29.12. 00:55 UTC**
  (bisher 26.12.), zehn Tage ab der Anmeldung um 00:55, wie am 16.12.
- **Preisläufe vom 18.12.:** Gebrauchtpreise 18:07 (10:32 min) und 19:47 (23 s), Store 18:23 (6:04 min) und 20:05 (30 s) –
  **Verspätung 4 h 18 bis 4 h 50**, wie am Vortag. Alle erfolgreich und vollständig (527 und 389 geprüft, 0 offen), vor den
  Cron-Fenstern.
- **`rows_read_24h` am 19.12. um 07:50 UTC 2 075 331** (18.12.: 546 834), `rows_written_24h` 5 517. Die Zeilen stammen vom
  18.12., dem Tag mit fünf Deploys: **15 UTC 1 159 170** (269 Aufrufe, darunter 94 × `GET /api/games`, 40 × `GET /api/gaps`,
  16 × Lücke verwerfen; dazu zwei Deploys), 17 UTC 480 843 (172 Aufrufe, zwei Deploys) und 18 UTC 250 733 (ein Deploy,
  Preisläufe). Um 15 UTC verteilt sich die Stichprobe auf viele Abfragen, keine über 15 %; um 18 UTC macht
  `COUNT(*) FROM trophy` (Füllstand in den Einstellungen, rund 18 500 Zeilen je Abruf) 64 % aus. Kein Import.
