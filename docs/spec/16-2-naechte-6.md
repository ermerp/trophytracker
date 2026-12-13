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
