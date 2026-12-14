← [Inhaltsverzeichnis](README.md) · [16.2 CPU-Grenze](16-2-cpu-und-betrieb.md) · [Nächte bis 12.12.](16-2-naechte-5.md)

## 16. Nachtmessungen ab dem 13.12.2026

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
