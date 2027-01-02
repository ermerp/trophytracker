← [Inhaltsverzeichnis](README.md) · [16.2 CPU-Grenze](16-2-cpu-und-betrieb.md) · [Nächte bis 19.12.](16-2-naechte-6.md)

## 16. Nachtmessungen ab dem 20.12.2026

#### Nacht zum 20.12.2026

60 Cron-Aufrufe, alle ok (`workersInvocationsAdaptive` 59, 03:00 ohne Standort), 10 Standorte, ein Leerlauf-Aufruf über
10 ms (HKG). Wochennacht der Kaufliste. Ausgewertet am 20.12.2026 um 09:15 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Kaufliste Median (min–max), über 10 / 15 | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|---|
| 20.12. | 8 (4–27), 2 / 1 (n = 11) | 14 (DEN), `spitze`, 25 Spiele | 10 (5–19), 7 / 1 (n = 15) | 4 / 4 | 24 292 / 26 577 |

- **Arbeitende Aufrufe (n = 32): Median 9, P90 13, zwei über 15** – Budget in allen drei Werten verfehlt, aber näher daran
  als in der Wochennacht zum 13.12. (Median 10, P90 14, drei über 15). Über 15, beide in ORD: Sync 00:00 (27, mit
  Anmeldung) und Kaufliste 01:40 (19, ohne Anmeldung). Über 10 außerdem: Sync 00:25 (12 DEN), Spielzeit 00:55 (14 DEN,
  mit Anmeldung), Kaufliste 01:00 (11 AMS), 01:15 (12 AMS), 01:30 (13 DEN), 01:45 (13 ORD, mit Anmeldung), 02:05 (11 ORD),
  02:10 (12 ORD).
- **Kaufliste: Der Anstieg von Woche zu Woche setzt sich nicht fort** – Median 9, 10, 12 und jetzt 10 (29.11. bis 20.12.)
  bei gleicher Menge (735 Einträge, 14 × 50 und 1 × 35). In HKG lief diesmal nur ein Aufruf (9 ms; am 13.12. vier mit
  13–17). `kauf=0`, `plus=0`, `entfallen=0`, `konzept=0`, gemerkt `offen=50` (13.12.: 51): Der am 13.12. neu gemerkte
  PS4-Kauf ist nach dem Anlegen des Releases verschwunden, wie erwartet.
- **`auchplattform=1` an zwei Seiten (01:05, 02:00) ist kein Befund:** Der Zähler nennt jede **erkannte**
  Cross-Gen-Meldung, gleich ob der Vermerk neu ist (`src/sync/besitz.ts`). Geschrieben wurde nichts – kein Ereignis in der
  Nacht, weiter zwei Vermerke. Im Wochenlauf ist die Summe 2 damit der Normalfall, solange beide Käufe bestehen.
- **Leerlauf:** PSN 1–7 ms (n = 7), Wartung 1–11 (n = 21); 11 ms um 03:35 in HKG, das P99 der Wartung damit über 10. DEN im
  Leerlauf unauffällig (1, 2, 6 ms; 19.12.: bis 13), der Punkt „DEN-Abweichung" ist geschlossen
  ([Bewertung vom 20.12.](16-2-bewertung-20-12.md)).
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht, 0 Fehlversuche. Trophäen 9 (ORD), Level 9 (HKG), `jahre` 6,
  `igdb_auffrischen` 6 und 9 ms (LHR und NRT, 50 und 38 Spiele).
- **Anmeldung:** drei `refresh` (00:00, 00:55, 01:45), kein Rückfall. Frist unverändert **29.12. 00:55 UTC**.
- **Preisläufe vom 19.12.:** Gebrauchtpreise 17:37 (10:11 min) und 19:08 (29 s), Store 17:54 (5:00 min) und 19:19 (23 s) –
  **Verspätung 3 h 32 bis 4 h 20**, vor den Cron-Fenstern. Markt 527 geprüft, 0 offen. Der Store-Hauptlauf übersprang
  eines (388 geprüft, 1 offen), der Rückfall holte es nach (0 offen).
- **Sicherung:** Der Wochenlauf (Plan 03:17 UTC) war um 09:13 UTC noch nicht gestartet; am 13.12. kam er um 17:55.
- **`rows_read_24h` am 20.12. um 09:12 UTC 670 318** (19.12.: 2 075 331), `rows_written_24h` 4 555. Getragen vom 19.12.:
  **12 UTC 319 120** und **11 UTC 170 123**, dort zusammen 95 Aufrufe der Anwendung (vor allem die Abrufe der Startseite) und
  zwei Deploys (11:38, 12:03). Seit 13 UTC je Stunde höchstens 45 197. Kein Import.

#### Nacht zum 21.12.2026

60 Cron-Aufrufe, alle ok (`workersInvocationsAdaptive` 59, 01:20 ohne Standort), 10 Standorte, ein Leerlauf-Aufruf über
10 ms (DEN). Ausgewertet am 21.12.2026 um 11:25 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 21.12. | 9 (5–27), 3 / 2 (n = 11) | 16 (AMS), `spitze`, 25 Spiele | 4 / 4 | 19 005 / 28 616 |

- **Arbeitende Aufrufe (n = 19): Median 9, P90 18, vier über 15** – Budget in allen drei Werten verfehlt, hingenommen
  ([Bewertung vom 20.12.](16-2-bewertung-20-12.md)). Über 15: Sync 00:00 (27 ORD, mit Anmeldung), Sync 00:15 (17 DEN),
  Spielzeit 00:55 (16 AMS, mit Anmeldung), Level 01:05 (18 ORD). Über 10 außerdem: Sync 00:10 (11 HKG), Trophäen 01:00
  (11 AMS, eine Liste).
- **Level 18 ms in ORD** liegt über allen Werten des Schritts in [Nächte 5](16-2-naechte-5.md) und [6](16-2-naechte-6.md) (4–13, ORD 6); ein Aufruf,
  kein Muster.
- **Leerlauf:** PSN 1–15 ms (n = 22), 15 ms um 01:15 in DEN, das P99 des PSN-Leerlaufs damit über 10; Wartung 1–8 (n = 19).
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht. `jahre` 7, `igdb_auffrischen` 4–9 ms (LHR, EWR, FRA; 1 + 49 + 50 + 50 Spiele).
- **Anmeldung:** zwei `refresh` (00:00, 00:55), kein Rückfall. Frist unverändert **29.12. 00:55 UTC**.
- **Preisläufe vom 20.12.** (erste mit 20g-b): Gebrauchtpreise 17:46 (10:22 min) und 19:21 (47 s), Store 17:56 (5:26 min)
  und 19:35 (24 s) – **Verspätung 3 h 48 bis 4 h 29**, vor den Cron-Fenstern. Markt 527 geprüft, 0 offen, 1 Preisalarm;
  Store 389 geprüft, 0 offen; beide Rückfälle ohne Arbeit (0 geprüft).
- **`rows_read_24h` am 21.12. um 11:20 UTC 115 933** (20.12.: 670 318), `rows_written_24h` 4 421. Höchste Stunde 20.12.
  17 UTC mit 37 525 (Preisläufe), kein Import, kein Deploy.

#### Nächte zum 22. bis 26.12.2026

Je Nacht 60 Cron-Aufrufe, **alle 300 ok**, je 10 Standorte (`workersInvocationsAdaptive` ohne 22.12. 03:35 und 04:40 sowie
25.12. 04:35). Gemeinsam ausgewertet am 26.12.2026 um 20:15 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 (n = 11) | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 22.12. | 10 (8–25), 5 / 2 | 25 (DEN) | 4 / 4 | 19 104 / 30 033 |
| 23.12. | 8 (6–32), 3 / 3 | 20 (ORD) | 3,5 / 4 | 19 203 / 29 106 |
| 24.12. | 9 (7–19), 5 / 2 | 12 (OTP) | 4 / 4 | 19 133 / 25 299 |
| 25.12. | 9 (6–23), 4 / 3 | 11 (OTP) | 5 / 2,5 | 19 232 / 25 065 |
| 26.12. | 10 (6–18), 4 / 1 | 20 (ORD) | 4 / 1 | 19 331 / 28 688 |

- **Arbeitende Aufrufe (n = 86): Median 9, P90 20, höchstens 32, 15 über 15** – Budget verfehlt, hingenommen
  ([Bewertung vom 20.12.](16-2-bewertung-20-12.md)). Median wie dort, die Spitze höher (dort P90 15, 12 über 15 bei 139 Aufrufen,
  höchstens 27); ohne DEN P90 15 (dort 14). Dazwischen lag kein Deploy. Sync je Standort, Median: DEN 16, ORD 12,5, AMS 9.
- **Über 15 ms:** 22.12. Sync 00:20 (16 ORD) und 00:30 (25 DEN), Spielzeit 00:55 (25 DEN); 23.12. Sync 00:00 (32 DEN), 00:30
  (20 ORD) und 00:40 (25 DEN), Spielzeit 00:55 (20 ORD), Level 01:05 (20 DEN); 24.12. Sync 00:10 (19 ORD) und 00:15 (17 DEN);
  25.12. Sync 00:00 (21 ORD), 00:10 (23 DEN) und 00:40 (22 DEN); 26.12. Sync 00:00 (18 ORD), Spielzeit 00:55 (20 ORD).
- **Über 10 bis 15 ms:** 22.12. Sync 00:00 (14 AMS), 00:25 und 00:50 (je 11 ORD); 23.12. `jahre` 03:00 (11 DFW); 24.12. Sync 00:00
  (13 AMS), 00:20 (11 DEN) und 00:40 (13 DEN), Spielzeit 00:55 (12 OTP); 25.12. Sync 00:30 (15 ORD), Spielzeit 00:55 (11 OTP);
  26.12. Sync 00:25 (15 DEN), 00:30 (14 ORD) und 00:50 (14 DEN).
- **Leerlauf (n = 214): Median 4, P99 14**, zehn über 10, alle im PSN-Fenster: neun in DEN (11–16), einer in ORD (14).
  Die Wartung blieb überall bei höchstens 10.
- **Sync:** jede Nacht fertig 00:50, 432 Titel, 0 eingereiht. `igdb_auffrischen` am 22.12. mit vier Aufrufen an der Grenze der
  Nacht (`aufrufe=4/4`), am 23.12. noch einmal vier (193 Spiele, eines ohne Antwort), danach nicht mehr an der Grenze.
- **Anmeldung:** je Nacht zwei `refresh` (00:00, 00:55), kein Rückfall. **Sony hat die Frist neu gesetzt:** auf
  **05.01.2027 00:00 UTC** ([7.1](07-1-psn-trophaeen.md)).
- **Preisläufe vom 21. bis 25.12.:** alle 20 erfolgreich, **Verspätung 5 h 05 bis 8 h 23** (am 19. und 20.12. 3 h 32 bis 4 h 29), der
  letzte Start am 21.12. um 22:44. Keiner fiel in ein Cron-Fenster.
- **`rows_read_24h` am 26.12. gegen 20:15 UTC 345 726**, `rows_written_24h` 4 583. Höchste Stunde: 26.12. 08 UTC mit 197 574
  (102 Aufrufe, Nutzung der App). Der Höchstwert der Woche ist der **23.12. 13 UTC mit 681 472** (151 Aufrufe), laut Stichprobe
  zu rund drei Vierteln die Lückenliste. Kein Import, kein Deploy.
- **Befund: Verworfene Käufe verteuern Lückenliste und Preisläufe**, seit am 23.12. 47 dazukamen. Die Preisläufe lesen je Tag rund
  82 000 statt 51 000 Zeilen. Messung und Ursache: [Folgen des Wunschlisten-Imports](16-2-wunschlisten-import-folgen.md).

#### Nächte zum 27.12.2026 bis 02.01.2027

Je Nacht 60 Cron-Aufrufe, **alle 420 ok**, je 10 Standorte (`workersInvocationsAdaptive` ohne 28.12. 04:00). Der 27.12. war die
Wochennacht der Kaufliste. Gemeinsam ausgewertet am 02.01.2027 um 11:15 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 (n = 11) | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 27.12. | 9 (4–16), 4 / 1 | 13 (DEN) | 3,5 / 4 | 24 896 / 27 515 |
| 28.12. | 7 (4–22), 2 / 1 | 11 (OTP) | 4 / 4 | 19 529 / 30 595 |
| 29.12. | 7 (5–21), 1 / 1 | 16 (DEN) | 4 / 4,5 | 25 245 / 29 158 |
| 30.12. | 8 (5–15), 3 / 0 | 13 (AMS) | 4,5 / 4 | 19 896 / 29 805 |
| 31.12. | 8 (4–16), 2 / 1 | 9 (AMS) | 4 / 4 | 19 826 / 26 231 |
| 01.01. | 8 (4–15), 2 / 0 | 16 (ORD) | 4 / 4 | 20 094 / 25 081 |
| 02.01. | 8 (6–13), 4 / 0 | 12 (DEN) | 4 / 4 | 20 193 / 28 854 |

- **Arbeitende Aufrufe (n = 145): Median 8, P90 13, höchstens 22, sieben über 15** – der Median hält das Budget, P90 und Spitze
  nicht, hingenommen ([Bewertung vom 20.12.](16-2-bewertung-20-12.md)). Sync je Standort, Median: DEN 6,5, ORD 8, AMS 8 (22. bis
  26.12.: 16, 12,5 und 9).
- **Über 15 ms:** 27.12. Sync 00:00 (16 DEN) und Kaufliste 02:00 (16 DEN); 28.12. Sync 00:00 (22 ORD); 29.12. Sync 00:00 (21 ORD)
  und Spielzeit 00:55 (16 DEN); 31.12. Sync 00:00 (16 OTP); 01.01. Spielzeit 00:55 (16 ORD). Sechs der sieben mit Anmeldung.
- **Über 10 bis 15 ms:** 27.12. Sync 00:05 (12 OTP), 00:25 (15 ORD) und 00:40 (11 OTP), Spielzeit 00:55 (13 DEN), Kaufliste 01:20
  (12 ORD), 01:30 (11 ORD), 01:45 (13 AMS), 02:05 (13 OTP) und 02:10 (13 ORD), `igdb_auffrischen` 03:20 (11 DFW); 28.12. Sync 00:40
  (15 ORD), Spielzeit 00:55 (11 OTP), `igdb_auffrischen` 03:30 (12 HKG); 30.12. Sync 00:00 (13 AMS), 00:25 (15 ORD) und 00:35
  (13 DEN), Spielzeit 00:55 (13 AMS), Trophäen 01:00 (12 ORD), `igdb_auffrischen` 03:30 (13 NRT); 31.12. Sync 00:05 (14 ORD);
  01.01. Sync 00:00 (11 NRT) und 00:25 (15 ORD); 02.01. Sync 00:00 (11 HKG), 00:15 (11 OTP), 00:30 (11 HKG) und 00:40 (13 ORD),
  Spielzeit 00:55 (12 DEN).
- **Kaufliste am 27.12. (n = 15):** Median 10 (5–16), 6 / 1, wie am 20.12.; 735 Einträge, `plus=1`, gemerkt `offen=50`.
- **Leerlauf (n = 275): Median 4, P99 10**, zwei über 10: 29.12. 03:55 (11 HKG) und 30.12. 01:45 (11 ORD).
- **Sync:** jede Nacht fertig 00:50, 432 Titel, 0 eingereiht.
- **Disc-Schritt (`igdb_physisch`) am 28.12.:** 37 und 10 Spiele, 6 und 7 ms – die erwartete große Portion ohne Folgen.
- **Anmeldung:** nur `refresh`, kein Rückfall. **Sony hat die Frist wieder neu gesetzt:** auf **11.01.2027 00:00 UTC**
  ([7.1](07-1-psn-trophaeen.md)).
- **Preisläufe vom 26.12. bis 01.01.:** alle 28 erfolgreich, **Verspätung 3 h 56 bis 10 h 05**. Am 28.12. starteten die Hauptläufe
  erst nach 23 UTC, die beiden Rückfälle deshalb im PSN-Fenster (29.12. 00:12 und 00:18, je unter 30 s, ohne Folgen). Am 30.12.
  nennt das Skript 108 bis 196 Minuten Dauer: Die vier Läufe warteten bis 23:21 und länger auf einen Runner von GitHub, gearbeitet
  haben die Hauptläufe rund 10 und 7 Minuten. Die „Dauer" des Skripts enthält diese Wartezeit.
- **Zeilen der Preisläufe nach Migration 0056:** rund **39 000 am Tag** (27., 29., 30. und 31.12.: 38 794 bis 39 257), vorher rund
  82 000; erwartet waren 51 000. Am 28.12. und 01.01. kam Nutzung der App dazu.
- **medimops liefert seit dem 27.12.:** 3 bis 7 neue Preispunkte am Tag, am 02.01. sieben aktuelle Angebote. Keine Alarmflut:
  14 Meldungen vom 27.12. bis 01.01., höchstens 5 am Tag; ein neuer Disc-Beleg aus den Preisläufen.
- **Sicherung:** Wochenlauf vom 27.12. erfolgreich (10:26 UTC).
- **`rows_read_24h` am 02.01. gegen 11:10 UTC 122 639**, `rows_written_24h` 4 513. Höchste Stunde der abgefragten Zeiten: 26.12. 20 UTC mit 324 911
  (zwei Deploys und die Messungen zu Migration 0056). Kein Import.
