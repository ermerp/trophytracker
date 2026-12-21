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
