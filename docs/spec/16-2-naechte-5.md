← [Inhaltsverzeichnis](README.md) · [16.2 CPU-Grenze](16-2-cpu-und-betrieb.md) · [Nächte bis 06.12.](16-2-naechte-4.md) · [ab 13.12.](16-2-naechte-6.md)

## 16. Nachtmessungen vom 07. bis 12.12.2026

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
- **Die eine Abweichung, Ursache nicht belegt:** Release 673 (PS5) – der Lauf nahm den
  Preis der eigenen Fassung (24,99 €) statt der Deluxe (8,99 €), fiel also für diesen Release auf die Produktseite
  zurück (`store_eigen_grundspiel` leer). Am 07.12. liefert `holeFassungen` dieselbe Seite richtig. Die Seite ist
  685 KB groß, die Preisblöcke liegen heute bei höchstens 203 KB, also unter der Lesegrenze von 384 KB. Nicht
  nachstellbar; **zu prüfen im nächsten Lauf**, ob der Release wechselt.
- **Bild aus der Produktion:** Spieldetail von Release 434 (PS5) in drei Breiten, Saira geladen, kein Überstand:
  „Digital Deluxe Edition 59,39 € statt 89,99 €, günstiger als Grundversion 79,99 €".
- Die übrigen 42 Releases mit `psn_product_id` ohne Vermerk zum Grundspiel: 39 ohne Concept-Id (Produktseite wie
  vorgesehen), 2 in diesem Lauf nicht fällig, 1 zuletzt über den Einzelabruf geprüft (der liest die Concept-Seite nicht).

#### Nacht zum 08.12.2026

60 Cron-Aufrufe, alle ok, 13 Standorte, kein Leerlauf über 10 ms, **kein Aufruf über 15 ms**. Ausgewertet am
09.12.2026 um 16:00 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 08.12. | 8 (4–15), 4 / 0 (n = 11) | 10 (ORD), `spitze`, 25 Spiele | 4 / 4 | 20 898 / 57 548 |

- **Sync:** fertig 00:50, 432 Titel. Der erste Aufruf mit Anmeldung lief in ORD (11 ms), nicht in DEN; DEN 12, 15, 7.
  Level 13 (DEN), keine Trophäenliste.
- **Wartung:** `jahre` 5, `spielzeit_zuordnen` 5 (60 geprüft, 0 zugeordnet), `igdb_physisch` 8 (14 angefragt,
  0 gesetzt), `igdb_auffrischen` 3 × 7 ms (CDG, 150 Spiele).
- **Anmeldung:** zwei `refresh` (00:00, 00:55). Frist unverändert **16.12. 01:45 UTC**.
- **Zeilen vom 07.12. 15–21 UTC: 2 717 568, nicht die Preisläufe** (die liefen erst in dieser Nacht, unten). Die
  Stichprobe `d1QueriesAdaptiveGroups` nennt als größte Posten zwei einmalige lesende Abfragen aus der Sitzung
  (Durchsicht der Wünsche und Prüfbericht gegen die Produktion, 969 702 und 186 697 Zeilen) und die Nutzung der
  Anwendung nach den Deploys von f1p und f1q. Die Stunde 17 UTC allein 1 448 046.
- **Preisläufe vom 07.12. erst in dieser Nacht:** Gebrauchtpreise 02:59 (11:45 min) und 04:26 (27 s), Store 03:11
  (7:09 min) und 04:37 – **Verspätung 12 h 50 bis 13 h 42**, fast doppelt so viel wie an den Vortagen (6 h 41 bis
  7 h 59). Ihre Zeilen zählen im Wartungsfenster mit (Stunde 03: 52 266).

**Store-Lauf vom 07.12.** (Start 08.12. 03:11 UTC, der erste nach 20j-e):

- **409 s** für 324 Ziele in 33 Portionen, 302 Anfragen (285 s für 299 am Vortag) – 22 Releases neu zugeordnet, die
  erste Auflösung liest die Concept-Seite. 268 mit Preis, 0 Preisalarme.
- **Die 7 PS4-Releases aus 20j-e:** 4 (215, 445, 471, 535) sind jetzt auf ein `PPSA`-Produkt zugeordnet, Befund
  `preis`, `store_eigen_grundspiel = 1`, je ein Ereignis `release_geaendert` (`psn_product_id`, detail `store`) –
  wie vorgelegt. **Die übrigen 3 (518, 538, 546) sind keine Store-Ziele mehr:** Ihre Wünsche wurden am 07.12.
  zwischen 19:23 und 19:36 UTC verworfen, ihr Befund bleibt `fremd` vom 06.12. Das ist kein Fehler: Der Store prüft
  nur offene Absichten und `nein`-Releases ([7.4](07-4-store-produktwahl.md)).
- **Release 673** (die eine Abweichung vom 06.12.) gilt jetzt in der höheren Fassung: Store-Punkt 08.12. 03:16 mit
  8,99 € statt 24,99 €, `store_hoeher_id` gesetzt. Die Ursache der Abweichung vom 06.12. bleibt unbelegt.

#### Nacht zum 09.12.2026

60 Cron-Aufrufe, alle ok, 15 Standorte, ein Leerlauf über 10 ms. Ausgewertet am 09.12.2026 um 16:00 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 09.12. | 11 (6–20), 6 / 3 (n = 11) | **21 (DEN)**, `spitze`, 25 Spiele | 6 / 4,5 | 49 917 / 27 868 |

- **Fünf Aufrufe über 15 ms, vier davon in DEN:** Sync 00:00 (20, mit Anmeldung), 00:35 (16) und 00:40 (17,
  Normalisierung); Spielzeit 00:55 (21, mit Anmeldung). Am selben Standort am Vortag 12 und 15, am 07.12. 19 –
  dasselbe DEN-Muster wie in den Vornächten ([Nächte bis 06.12.](16-2-naechte-4.md)); die Spielzeit lag dort bisher
  bei 17 (04.12.). Dazu `igdb_auffrischen` 03:15 in **HKG mit 20 ms** (49 Spiele; dieselbe Portion 8 in LHR, 12 in
  DFW). Kein Deploy seit dem 07.12. abends, also keine Codeänderung. **Keine Optimierung** (Entscheidung des Nutzers
  vom 06.12.: erst nach der Disc-Messung um den 16.12.).
- **Leerlauf über 10 ms:** 01:50 HKG 11 (PSN). Der höhere PSN-Median (6 gegen 4) kommt aus dem Standort: HKG
  (7–11) und DEN (9–10) statt AMS; in DEN 9–10 gegen 7–9 am Vortag.
- **Sync:** fertig 00:50, 432 Titel. Trophäen 11 (ORD, eine Liste, 55 Trophäen), Level 9 (OTP).
- **Wartung:** `jahre` 6, `igdb_auffrischen` 8–20 (3 Aufrufe, 143 Spiele, 1 ohne Antwort); `spielzeit_zuordnen` und
  `igdb_physisch` hatten nichts zu tun.
- **Anmeldung:** zwei `refresh` (00:00, 00:55). Frist **16.12. 01:45 UTC**.
- **Preisläufe vom 08.12.:** Gebrauchtpreise 00:06 (12:14 min) und 01:20 (28 s), Store 00:19 (5:32 min) und
  01:27 – Verspätung 9 h 40 bis 10 h 49. Alle im PSN-Fenster, daher dessen Zeilen (Stunde 00: 38 499).
  Store: 325 geprüft in **308 s**, 281 Anfragen, 0 neu zugeordnet, 0 Preisalarme.
- `rows_read_24h` am 09.12. um 15:50 UTC **77 785**, `rows_written_24h` 4 622.

#### Nacht zum 10.12.2026

60 Cron-Aufrufe, alle ok, 14 Standorte, kein Leerlauf über 10 ms. Ausgewertet am 10.12.2026 um 09:55 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 10.12. | 7 (4–20), 3 / 1 (n = 11) | **17 (DEN)**, `spitze`, 25 Spiele | 4 / 4 | 17 730 / 53 609 |

- **Zwei Aufrufe über 15 ms, beide mit Anmeldung:** Sync 00:00 in **ORD, 20 ms** – der erste Sync-Ausreißer über
  15 ms außerhalb von DEN (ORD am 08.12.: 11) – und Spielzeit 00:55 in DEN, 17 (wie am 04.12., am 09.12. 21). Über
  10 ms außerdem Sync 00:15 (DEN, 12) und 00:30 (DEN, 13, Normalisierung) sowie `igdb_auffrischen` 03:15 (DFW, 15,
  28 Spiele; am 09.12. in DFW 12 für 49). Arbeitende Aufrufe (n = 16): Median 7, P90 über 10 – Budget wie in den
  Vornächten verfehlt. **Keine Optimierung** (Entscheidung des Nutzers vom 06.12.: erst nach der Disc-Messung um
  den 16.12.).
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht. Trophäen 7 (DEN, eine Liste, 55 Trophäen), Level 6 (HKG).
- **Wartung:** `jahre` 6 (Standort fehlt in GraphQL), `igdb_auffrischen` ein Aufruf (28 Spiele, 0 ohne Antwort);
  sonst Leerlauf 1–8 ms.
- **Anmeldung:** zwei `refresh` (00:00, 00:55). Frist **16.12. 01:45 UTC**.
- **Preisläufe vom 09.12.:** Gebrauchtpreise 04:09 (12:09 min) und 05:44 (24 s), Store 04:37 (5:30 min) und 05:56 –
  **Verspätung 14 h 09 bis 14 h 52**, mehr als an allen Vortagen (09.12.: 9 h 40 bis 10 h 49, 08.12.: bis 13 h 42).
  Die ersten beiden liefen im Wartungsfenster, daher dessen Zeilen (Stunde 04: 29 242, Stunde 03 ohne Läufe 24 367).
- `rows_read_24h` am 10.12. um 09:50 UTC **380 359** (09.12.: 77 785), `rows_written_24h` 4 859. Der Zuwachs sind die
  Stunden 09.12. 15–17 UTC (48 612 / 107 807 / 130 687), Deploy und Prüfung von f1r (Merge 17:04 UTC): Laut
  Stichprobe (`d1QueriesAdaptiveGroups`) Statuszählung und Plattformtabelle des Dashboards, die Lücken-Liste
  (`v_luecken`, „Disc unklar") und die Backlog-Kandidaten – Nutzung der App, keine einzelne große Abfrage.

#### Nacht zum 11.12.2026

60 Cron-Aufrufe, alle ok, 10 Standorte, ein Leerlauf über 10 ms. Ausgewertet am 11.12.2026 um 11:00 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 11.12. | 11 (5–16), 6 / 2 (n = 11) | **19 (DEN)**, `spitze`, 25 Spiele | 4 / 4 | 18 329 / 25 204 |

- **Vier Aufrufe über 15 ms:** Sync 00:10 (DEN, 16, Abruf) und 00:45 (DEN, 16, Normalisierung), Spielzeit 00:55
  (DEN, 19, mit Anmeldung; Vornächte in DEN 17 und 21) und **Trophäen 01:00 (OTP, 19)** – die bisher teuerste
  Trophäenliste (69 Trophäen, 3 Gruppen; Vornächte 7–11 ms für 55 Trophäen in einer Gruppe). Über 10 ms außerdem
  Sync 00:00 (AMS, 12, mit Anmeldung), 00:25 (OTP, 11), 00:30 (HKG, 12), 00:40 (ORD, 15) und Trophäen 01:10 (ORD,
  12, 84 Trophäen, 5 Gruppen). Arbeitende Aufrufe (n = 19): **Median 10, P90 19** – Budget verfehlt, deutlicher
  als in den Vornächten (10.12.: Median 7), weil drei Trophäenlisten eingereiht waren. **Keine Optimierung**
  (Entscheidung des Nutzers vom 06.12.: erst nach der Disc-Messung um den 16.12.).
- **Leerlauf über 10 ms:** 01:20 DEN 12 (PSN); DEN-Leerlauf sonst 2–10.
- **Sync:** fertig 00:50, 432 Titel, **3 eingereiht** – daher drei Trophäen-Aufrufe (01:00–01:10). Level 6 (ORD).
- **Wartung:** `jahre` 5 (FRA), `spielzeit_zuordnen` 7 (61 geprüft, 0 zugeordnet), `igdb_physisch` 4 (1 angefragt,
  0 gesetzt), kein `igdb_auffrischen`; Leerlauf 1–9 ms.
- **Anmeldung:** zwei `refresh` (00:00, 00:55). Frist **16.12. 01:45 UTC**.
- **Preisläufe vom 10.12.:** Gebrauchtpreise 06:36 (9:52 min) und 07:39 (30 s), Store 06:49 (5:22 min) und 07:48 –
  **Verspätung 16 h 01 bis 17 h 19**, wieder mehr als am Vortag (14 h 09 bis 14 h 52); alle nach dem Ende der
  Cron-Fenster (Stunde 06: 30 657 Zeilen).
- `rows_read_24h` am 11.12. um 11:00 UTC **2 063 769**, `rows_written_24h` 6 237 – über einer Million, aber ohne
  Befund: Die Stunden ab 10.12. 11 UTC ergeben die Summe genau, und davon entfallen **1 983 996 auf 10.12. 11–21 UTC**
  (Stunden 11/12/14/16/20: 347 510 / 351 696 / 226 167 / 495 643 / 322 188) – die Sitzungen des 10.12. mit neun
  Merges (20j-f bis f1z), ihren Produktionsprüfungen und der Arbeit des Nutzers in der App (Block B, Umzug).
  Nacht und Preisläufe zusammen rund 80 000.

**Store-Lauf vom 10.12.** (Start 11.12. 06:49 UTC, der erste nach den 141 Entscheidungen aus Block B, [16-4-pruefbericht.md](16-4-pruefbericht.md)):

- **388 geprüft** in 39 Portionen, **295 s**, 366 Anfragen (09.12.: 325 in 308 s) – erwartet waren 371 Ziele;
  die 17 mehr sind nicht aufgeschlüsselt. 304 mit Preis, 84 ohne, **47 neu zugeordnet** (erwartet aus Block B:
  42 PS4/PS5 ohne Store-Zuordnung), 0 übersprungen, 0 offen, 0 Preisalarme, 0 entfallen.
- **Keine Warnung `store_leer`:** `/api/betrieb/warnungen` am 11.12. um 11:00 UTC leer.
- **„Store nachtragen" (`/api/sync/store/offen`): 3 offen, alle PS4**, 3 als „nicht im Store" vermerkt – im
  Prüfbericht vor Block B 0 offen. Abarbeiten in `/store-nachtragen` ist Sache des Nutzers.

#### Nacht zum 12.12.2026

60 Cron-Aufrufe, alle ok, 10 Standorte, kein Leerlauf über 10 ms. Ausgewertet am 13.12.2026 um 20:00 UTC.

| Nacht | Sync Median (min–max), über 10 / 15 | Spielzeit | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 12.12. | 9 (7–12), 3 / 0 (n = 11) | 14 (AMS), `spitze`, 25 Spiele | 4 / 4 | 17 757 / 30 547 |

- **Kein Aufruf über 15 ms.** Über 10 ms: Sync 00:05 (ORD, 11), 00:30 (AMS, 12, Normalisierung), 00:40 (DEN, 11)
  und Spielzeit 00:55 (AMS, 14, mit Anmeldung). Arbeitende Aufrufe (n = 18): **Median 8,5, P90 12** – Budget knapp
  verfehlt, deutlich ruhiger als am 11.12. (Median 10, P90 19), weil keine Trophäenliste eingereiht war. **Keine
  Optimierung** (Entscheidung des Nutzers vom 06.12.: erst nach der Disc-Messung um den 16.12.).
- **Sync:** fertig 00:50, 432 Titel, 0 eingereiht. Level 7 (OTP).
- **Wartung:** `jahre` 6 (EWR), `igdb_auffrischen` vier Aufrufe 5–8 ms (FRA/EWR, 157 Spiele, 0 ohne Antwort) –
  daher Stunde 03 mit 28 411 Zeilen; Leerlauf 2–9 ms.
- **Anmeldung:** zwei `refresh` (00:00, 00:55). Frist **16.12. 01:45 UTC**.
- **Preisläufe vom 11.12.:** Gebrauchtpreise 06:33 (9:21 min) und 07:44 (21 s), Store 06:45 (4:52 min) und 07:52 –
  **Verspätung 16 h 05 bis 17 h 16** (10.12.: 16 h 01 bis 17 h 19); alle nach dem Ende der Cron-Fenster.
- **Stunde 11.12. 20 UTC: 108 154 Zeilen** – nach dem Ende der Sitzungen (letzter Merge 17:29 UTC) und vor den
  Preisläufen. Laut Stichprobe (`d1QueriesAdaptiveGroups`) die Sammlungsliste (8 Aufrufe, 58 096) mit ihrer
  Zählung (18 Aufrufe, 46 782), dazu Dashboard und Scanner – Nutzung der App, keine einzelne große Abfrage.
