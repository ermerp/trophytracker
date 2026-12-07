← [Inhaltsverzeichnis](README.md) · [16.2 CPU-Grenze](16-2-cpu-und-betrieb.md) · [Nächte bis 06.12.](16-2-naechte-4.md)

## 16. Nachtmessungen ab dem 07.12.2026

#### Nacht zum 07.12.2026

60 Cron-Aufrufe, alle ok, 11 Standorte, kein Leerlauf über 10 ms. Ausgewertet am 07.12.2026 um 15:00 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 07.12. | 7 (2–19), 1 / 1 (n = 11) | 10 (ORD), `spitze`, 25 Spiele | 2 / 3 | 17 401 / 29 589 |

- **Über 15 ms nur der erste Sync-Aufruf mit Anmeldung:** 00:00, **DEN, 19 ms** – dasselbe Muster wie in den
  Vornächten (alle Sync-Ausreißer über 15 ms in DEN, [Nächte bis 06.12.](16-2-naechte-4.md)). Keine Änderung
  (Entscheidung des Nutzers vom 06.12.: Optimierung erst nach der Disc-Messung um den 16.12.).
- **Sync:** fertig 00:50, 432 Titel. Trophäen 7 ms (eine Liste, 55 Trophäen), Level 4.
- **Wartung:** `jahre` 9, `spielzeit_zuordnen` 7, `igdb_auffrischen` 3–8 ms (4 Aufrufe, 155 Spiele), `igdb_physisch` 2.
- **Anmeldung:** zwei `refresh` (00:00, 00:55). Frist unverändert **16.12. 01:45 UTC** ([7.1](07-1-psn-trophaeen.md)).
- `rows_read_24h` am 07.12. um 15:00 UTC **450 142**, `rows_written_24h` 4 876. Preisläufe vom 06.12.
  (13 UTC bis 00 UTC) 592 407 Zeilen, davon die Stunden 15–18 UTC mit je 103 000–189 000 – Deploys und Prüfungen
  von 20j-c-b und f1e-b am selben Nachmittag, nicht die Läufe (Stunden 21/22: 26 749 / 4 069).

**Preisläufe vom 06.12.:** Gebrauchtpreise 21:16 (12:15 min) und 22:23 (21 s), Store 21:29 und 22:28 – Verspätung
6 h 41 bis 7 h 59 gegen den Plan, wie an den Vortagen ([16-2-betriebswarnungen.md](16-2-betriebswarnungen.md)).

**Erster Store-Lauf nach 20j-d** (21:29 UTC, [7.4](07-4-store-produktwahl.md)):

- **285 s** für 299 Ziele in 30 Portionen, 259 Anfragen – gegen 105–153 s vor 20j-d und hochgerechnet 205 s.
  Über der Hochrechnung, weit unter dem Limit der Action (30 Minuten).
- **239 neue Store-Punkte, alle mit `product_id`**, 45 davon mit dem Namen einer höheren Fassung. 0 Preisalarme –
  keine Allzeittief-Meldung zu einer höheren Fassung (das Abfangen aus [16-2-preisalarm.md](16-2-preisalarm.md) griff).
- **45 von 46 Wechseln** stimmen mit der Liste vom 06.12. in Fassung und Preis genau überein.
- **Die eine Abweichung, Ursache nicht belegt:** *Legacy of Kain: Defiance Remastered* (PS5) – der Lauf nahm den
  Preis der eigenen Fassung (24,99 €) statt der Deluxe (8,99 €), fiel also für diesen Release auf die Produktseite
  zurück (`store_eigen_grundspiel` leer). Am 07.12. liefert `holeFassungen` dieselbe Seite richtig. Die Seite ist
  685 KB groß, die Preisblöcke liegen heute bei höchstens 203 KB, also unter der Lesegrenze von 384 KB. Nicht
  nachstellbar; **zu prüfen im nächsten Lauf**, ob der Release wechselt.
- **Bild aus der Produktion:** Spieldetail *Death Stranding 2* (PS5) in drei Breiten, Saira geladen, kein Überstand:
  „Digital Deluxe Edition 59,39 € statt 89,99 €, günstiger als Grundversion 79,99 €".
- Die übrigen 42 Releases mit `psn_product_id` ohne Vermerk zum Grundspiel: 39 ohne Concept-Id (Produktseite wie
  vorgesehen), 2 in diesem Lauf nicht fällig, 1 zuletzt über den Einzelabruf geprüft (der liest die Concept-Seite nicht).
