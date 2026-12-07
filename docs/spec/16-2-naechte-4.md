← [Inhaltsverzeichnis](README.md) · [16.2 CPU-Grenze](16-2-cpu-und-betrieb.md) · [Nächte bis 25.11.](16-2-naechte-3.md) · [ab 07.12.](16-2-naechte-5.md)

## 16. Nachtmessungen ab dem 26.11.2026

Fortsetzung von [16-2-naechte-3.md](16-2-naechte-3.md), die sonst über 15 KB läge. Die Kennzahlen rechnet
`node scripts/nacht.mjs <datum>`.

#### Nächte zum 26. und 27.11.2026 – die letzten vor dem NPSSO-Ende

**Alle 60 Cron-Aufrufe `ok`, in beiden Nächten**, je zehn Standorte. Sync `erfolg` (27.11. 00:00–00:50),
Warnungen nur `zugang_endet`. Ausgewertet am 27.11.2026 um 13:13 UTC.

| Nacht | Sync Median (min–max), über 15 | Spitze | Level | Auffrischen | Leerlauf PSN / Wartung, Median |
|---|---|---|---|---|---|
| 26.11. | 7 (4–12), 0 | 15 (ORD) | 9 | 13 | 3 / 2 |
| 27.11. | 7 (4–15), 0 | 11 (OTP) | 3 | – | 3 / 2 |

**Budget:** In keiner der beiden Nächte lag ein Aufruf über 15 ms, **kein Leerlauf über 10 ms** (Höchstwerte
9 und 9) – die ersten Nächte seit 18r ohne beides. Über 10 ms nur arbeitende Aufrufe: am 26.11. zwei
Sync-Aufrufe, die Spitze und das Auffrischen, am 27.11. zwei Sync-Aufrufe und die Spitze. Eine Nacht mit
anderen Standorten als am 25.11. (dort zweimal über 15 ms, beide mit Anmeldung); hier trugen die
Anmeldungen 11 und 15 (26.11.) und 15 und 11 ms (27.11.).

**18s hält:** Wartung **25 063** und **24 276** gelesene Zeilen (25.11.: 27 157, vor 18s 73 223); Stunde 04
weiter 960 für zwölf Leerlauf-Aufrufe.

**Anmeldung:** in beiden Nächten zweimal `anmeldung=refresh` (00:00 und 00:55), kein Rückfall auf das NPSSO.
Der Refresh-Token sprang trotzdem, auf **07.12. 00:55:45** ([7.1](07-1-psn-trophaeen.md)).

**Preisläufe:** alle `success`, keiner im Cron-Fenster außer dem Store-Rückfall vom 26.11. (00:01, 21 s).

| Tag | Markt 13:17 | Markt 15:17 | Store 13:47 | Store 15:47 |
|---|---|---|---|---|
| 25.11. | 22:32 (9 h 15), 8 min 50 | 23:39 (8 h 22) | 22:46 (8 h 59), 1 min 29 | 23:47 (8 h 00) |
| 26.11. | 22:21 (9 h 04), 8 min 27 | 23:52 (8 h 35) | 22:35 (8 h 48), 1 min 35 | 00:01 (8 h 14) |

Mit dem 24.11. drei Tage zwischen 8 h 00 und 9 h 44, gestartet in allen drei zwischen 22:21 und 00:07 UTC –
dieselbe Uhrzeit wie vor 18r-b mit dem Termin 20:17. Eine Beobachtung, keine Erklärung. Zwischen zwei
prüfenden Markt-Läufen lagen höchstens rund 23 h 30, die Schwellen bleiben
([16-2-betriebswarnungen.md](16-2-betriebswarnungen.md)).

**Gelesene Zeilen:** PSN 16 094 und 16 774, Preisläufe am 26.11. 14 476. `rows_read_24h` um 13:13 UTC
**55 526** – genau Preisläufe plus Nacht, kein weiterer Betrieb; `rows_written_24h` 2 904. Im Fenster zum
26.11. stehen dazu 58 121 (Stunde 15) und 69 217 (Stunde 16, Deploy 18r-c um 16:08) vom 25.11.; die
Stunde 15 ist nicht zugeordnet, vermutlich die Auswertung jenes Tages.

#### Nacht zum 28.11.2026 – die erste nach dem Wunschlisten-Import

**Alle 60 Cron-Aufrufe `ok`**, zehn Standorte. Sync `erfolg` (00:00–00:50, 432 Titel), zweimal
`anmeldung=refresh`, kein Rückfall auf das NPSSO. Warnungen nur `zugang_endet`. Ausgewertet am 28.11.2026 um 08:00 UTC.

| Nacht | Sync Median (min–max), über 15 | Spielzeit | Level | Disc-Prüfung | Leerlauf PSN / Wartung, Median |
|---|---|---|---|---|---|
| 28.11. | 8 (6–16), 1 | **35 (DEN) / 17 (AMS), Volllauf** | 5 | **7 (LHR, 50) / 9 (DFW, 18)** | 3 / 4 |

**Was der Import an der Nacht änderte – drei Schritte, der Sync nicht:** Die importierten Spiele haben keine
Trophäenliste, Sync, Trophäen und Level sahen denselben Bestand wie am 27.11.

- **Spielzeit lief voll statt als Spitze** (`lauf=neu`: neue Releases, `spielzeitAnlass` in `src/sync/cron.ts`):
  zwei Aufrufe, 380 geholt, 304 geschrieben. **35 ms mit Anmeldung in DEN, 17 in AMS** – der letzte Volllauf
  lag bei 22 und 23 (LHR, 05.11.). Über 15 ms lagen nur diese beiden und ein Sync-Abruf (16, DEN). Kein neuer
  Befund: der offene Punkt Spielzeit-Spitze ([16-2-bewertung-02-11.md](16-2-bewertung-02-11.md)).
- **Die Disc-Prüfung lief außer der Reihe:** Die neuen, mit IGDB verknüpften Spiele haben `unbekannt`-Releases,
  die nie geprüft waren. 68 Spiele in zwei Aufrufen, 13 Releases auf `ja`. **Erste Produktionswerte von 18p-b:
  7 ms für eine volle Portion von 50 Spielen** (vorher 35 / 38 / 33 ms, 16.11.) – n = 1 für die volle Portion, an
  einem schnellen Standort (LHR, Wartungs-Leerlauf derselben Nacht 2–6). Der fällige Lauf um den 16.12. bleibt
  die Messung mit mehreren vollen Portionen und dem Zusammenspiel in einer Nacht.
- **Gebrauchtpreise am 27.11.** (Markt 13:17, gestartet 21:58, nach dem Import): **661 Releases in 133 Portionen,
  745 s** (26.11.: 431 in 487 s) – 41 % des Zeitlimits von 30 Minuten, linear gerechnet trägt es rund 1 590
  Releases. 411 mit Preis, **167 Disc belegt** (26.11.: 0 – die neuen Releases standen auf `unbekannt`),
  164 ohne Angebot, 1 Preisalarm. Zuschnitt und Takt bleiben.

**Kein Leerlauf über 10 ms** (Höchstwerte 9 und 7). Die Kaufliste lief nicht (fällig wieder in der Nacht zum
29.11.); der Leerlauf mit 18t ist unauffällig.

**Anmeldung:** `refreshLaeuftAbUm` **07.12. 00:55:46** (27.11.: 00:55:45) – kein Sprung. Das NPSSO endet laut
Sony am 28.11. um 17:58 UTC; die erste Nacht danach ist die zum 29.11. ([7.1](07-1-psn-trophaeen.md)).

**Preisläufe:** alle `success`, keiner im Cron-Fenster.

| Tag | Markt 13:17 | Markt 15:17 | Store 13:47 | Store 15:47 |
|---|---|---|---|---|
| 27.11. | 21:58 (8 h 41), 12 min 51 | 23:29 (8 h 12) | 22:20 (8 h 33), 4 min 10 | 23:44 (7 h 57) |

**Gelesene Zeilen:** PSN 18 187 (27.11.: 16 774, mehr durch den Spielzeit-Volllauf), Wartung 26 785 (24 276,
mehr durch die zwei Disc-Aufrufe), Stunde 04 weiter 960. **`rows_read_24h` um 08:00 UTC 3 637 847**,
`rows_written_24h` 21 475 – fast alles am Import-Abend des 27.11.: Stunde 20 618 439, **Stunde 21 1 892 567**
(f1f gemergt gegen 21:45 UTC, davor brach die Import-Durchsicht mit `exceededCpu` ab). Mit Import kein Alarm
nach CLAUDE.md, aber eine Stunde mit rund 38 % des Tageslimits; welche Abfrage, ist **nicht zerlegt**
(`d1QueriesAdaptiveGroups`, Anteile).

#### Nacht zum 29.11.2026 – der erste Kaufliste-Lauf mit 18t, die erste nach dem NPSSO-Ende

**Alle 60 Cron-Aufrufe `ok`**, neun Standorte. Sync `erfolg` (00:00–00:50, 432 Titel, nichts eingereiht),
dreimal `anmeldung=refresh` (00:00, 00:55, 01:45). Ausgewertet am 29.11.2026 um 08:00 UTC.

| Nacht | Sync Median (min–max), über 15 | Spielzeit | Kaufliste Median (min–max), über 10 / 15 | Level | Leerlauf PSN / Wartung, Median |
|---|---|---|---|---|---|
| 29.11. | 9 (6–14), 0 | 18 (AMS) / 15 (DEN), `lauf=neu` | **9 (5–20), 7 / 1** (n = 15) | 7 | 4 / 3 |

- **Kaufliste (`lauf=woche`):** 735 Einträge (14 × 50, 1 × 35), `kauf=1`, `plus=14`, `entfallen=0`. CPU
  Median 9 (01.11.: 13, 25.10.: 19), einer über 15 (01:50 ORD, 20 ms); die Aufrufe, in denen gemerkt wurde
  (02:05–02:15), lagen bei 11, 15 und 7 ms. Weiter über dem Budget (Median ≤ 8), aber kein Abbruch.
- **Gemerkt: `offen=62`, `konzept=0`.** Kein einziger Kauf trägt eine Concept-Id, alle eine `productId`
  (lesend gezählt). Die Kaufliste ist eine feste Abfrage-Kennung, ob das Feld fehlt oder leer ist, ist ohne
  Rohablage nicht zu sehen. Nach Titel eingeteilt, nicht nach einem Merkmal von Sony: rund 23 Spiele, 10
  kostenlos spielbare, 14 Demos und Betas, 13 Apps und Videos, 2 Beigaben (Soundtrack, Artbook). **5 der 62
  haben ein Spiel mit gleichem Titelschlüssel auf einer anderen Plattform** (drei PS4-Käufe zu einem
  PS5-Release, je einer zu PS3 und Vita), keiner passt zu der einen wartenden Trophäenliste. Folgen für 18t-b in
  [16-2-kaeufe-ohne-spiel.md](16-2-kaeufe-ohne-spiel.md).
- **Spielzeit** wieder als Volllauf (`lauf=neu`), 15 und 18 ms – der offene Punkt Spielzeit-Spitze.
- **Wartung:** `jahre` 8 ms, `igdb_physisch` 6 ms (1 angefragt, 0 gesetzt), Leerlauf 1–6.

**Anmeldung:** Das NPSSO endete laut Sony am 28.11. um 17:58 UTC; der Refresh trug die Nacht trotzdem.
`refreshLaeuftAbUm` **07.12. 00:55:45** – kein Sprung nach dem 28.11., das passt zur NPSSO-Erklärung
([7.1](07-1-psn-trophaeen.md)). Die Beobachtung läuft bis zum ersten Fehlschlag oder bis zum 08.12.

**Preisläufe:** alle `success`, keiner im Cron-Fenster.

| Tag | Markt 13:17 | Markt 15:17 | Store 13:47 | Store 15:47 |
|---|---|---|---|---|
| 28.11. | 20:55 (7 h 38), 12 min 15 | 22:09 (6 h 52) | 21:21 (7 h 34), 2 min 50 | 22:14 (6 h 27) |

**Gelesene Zeilen:** PSN 21 936, Wartung 25 021, Preisläufe 28 445. **Der UTC-Tag 28.11. endete bei
4 262 513** (85 % des Tageslimits, davon 4,19 Mio. von 07 bis 11 UTC, der Scan-Durchgang, 16.2);
`rows_read_24h` um 07:50 UTC 4 253 198, `rows_written_24h` 5 875.

#### Nächte zum 30.11. bis 04.12.2026 – das Ende der NPSSO-Beobachtung

**Alle 300 Cron-Aufrufe `ok`**, kein Abbruch, je neun bis 13 Standorte. Sync jede Nacht `erfolg` (00:00–00:50,
432 Titel; am 04.12. `eingereiht=1` mit einer neuen Trophäenliste), Warnungen nur `zugang_endet` (rot, erwartet).
Ausgewertet am 04.12.2026 um 09:25 UTC.

| Nacht | Sync Median (min–max), über 15 | Spielzeit | Leerlauf PSN / Wartung, Median (max) | Zeilen PSN / Wartung |
|---|---|---|---|---|
| 30.11. | 8 (5–21), 1 | 17 / 12, `lauf=neu` | 4 (11) / 3 (5) | 18 314 / 28 774 |
| 01.12. | 8 (3–15), 0 | 11, `spitze` | 3 (9) / 3,5 (6) | 16 777 / **52 185** |
| 02.12. | 7 (4–17), 1 | 12, `spitze` | 3 (9) / 4 (5) | 16 706 / 27 715 |
| 03.12. | 8 (3–20), 1 | 11, `spitze` | 4 (9) / 3 (6) | 16 973 / 25 256 |
| 04.12. | 9 (3–18), 1 | 17, `spitze` | 3 (8) / 3 (6) | 17 059 / 24 288 |

- **Über 15 ms nur arbeitende Aufrufe:** vier Sync-Aufrufe, **alle in DEN** (21 mit Anmeldung am 30.11., 17, 20 und
  18 ohne), dazu die Spielzeit (17, ORD am 30.11. und DEN am 04.12.). Ein Leerlauf über 10 ms: 11 ms (DEN, 30.11.).
- **Spielzeit:** am 30.11. der dritte Volllauf in Folge (380 geholt, 304 geschrieben), seit dem 01.12. wieder die
  Spitze mit 25 Spielen – mit Anmeldung 11 bis 17 ms. Der offene Punkt Spielzeit-Spitze
  ([16-2-bewertung-02-11.md](16-2-bewertung-02-11.md)).
- **Trophäen** 5–14 ms (14 für die neue Liste mit zwei Gruppen, DEN), **Level** 4–7, `jahre` 5–7.
- **Wartung:** IGDB-Auffrischen 150, 150, 143 (eines ohne Antwort) und 28 Spiele, am 04.12. nichts fällig, 3–9 ms;
  `igdb_physisch` am 30.11. 3 ms (5 angefragt, 3 gesetzt). Keine Disc-Prüfung, keine Kaufliste (nächste Wochennacht).

**Anmeldung:** alle zehn `anmeldung=refresh`, kein Rückfall auf das NPSSO. `refreshLaeuftAbUm` am 04.12. um 09:20 UTC:
**13.12. 00:55:46** (29.11.: 07.12. 00:55:45) – zehn Tage nach der Anmeldung um 00:55 in der Nacht zum 03.12.
**Der Punkt sprang nach dem NPSSO-Ende**; damit ist die Beobachtung beendet ([7.1](07-1-psn-trophaeen.md)).

**Preisläufe: alle `success`, aber für die fünf Termine 29.11. bis 03.12. nur vier Paare** (direkt aus
`gh run list` gelesen):

| Markt-Hauptlauf | Rückfall | Store | Rückfall | Verspätung zum Termin |
|---|---|---|---|---|
| 29.11. 21:18, 11 min 43 | 22:10 | 21:27 | 22:16 | 8 h 01 (29.11.) |
| **01.12. 03:52**, 11 min 03 | 05:50 | 04:13 | 06:08 | **14 h 35** (30.11.) |
| **02.12. 11:48**, 11 min 58 | 13:07 | 11:59 | 13:17 | **22 h 31** (01.12.) |
| 03.12. 15:53, 12 min 27 | 17:20 | 16:05 | 17:30 | 2 h 36 (03.12.) oder 26 h 36 (02.12.) |

Der Lauf von 11:48 lag vor dem Termin 13:17 seines Tages, gehört also zum 01.12.; **ausgefallen ist der Termin
vom 02.12. oder vom 03.12.**, welcher, nennt GitHub nicht. Die Hauptläufe vom 01.12. lagen **im Wartungsfenster**
(Stunde 04: 12 356 Zeilen statt 960, `workersInvocationsAdaptive` 227 statt 60 Aufrufe); die Wartungsaufrufe
blieben unauffällig (Leerlauf höchstens 6 ms).

**Rechnerisch standen zwei Warnungen**, aus den Endzeiten bei GitHub, nicht gesehen – die Datenbank hält nur den
letzten Ausgang ([16-2-betriebswarnungen.md](16-2-betriebswarnungen.md)): `markt_leer` (zur Kenntnis) am 01.12.
rund eine halbe Stunde (vom prüfenden Lauf 29.11. ~21:30 bis 04:03: 30 h 33) und am 02.12. rund zwei Stunden
(04:03 bis 12:00: 31 h 57); **`automatik_still` (rot) für die Markt-Action am 02.12. rund zehn Minuten** (vom
Rückfall 01.12. 05:51 bis 12:00: 30 h 09) – das erste Mal seit 18r-b, dass ein Abstand zwischen zwei
Markt-Ausgängen 30 h übersteigt. Store blieb darunter (29 h 52). Die Schwellen bleiben, bis der Nutzer anders
entscheidet (27.11.2026).

**Gelesene Zeilen:** Nächte unauffällig (Tabelle; der 01.12. mit den Preisläufen). Nachmittage: 30.11. und 01.12.
null, 02.12. 4 051 (die Rückfälle), am 29.11. 952 410 (Stunde 13 631 823, 16 152 730, 19 139 526 – der Arbeitstag
mit f1k und dem Abschluss) und am 03.12. 300 661, davon **Stunde 16 285 533** neben dem Markt-Lauf (der sonst rund
24 000 liest) – vermutlich Öffnen der App, **nicht zerlegt**. `rows_read_24h` am 04.12. um 09:25 UTC **342 008**,
`rows_written_24h` 4 209.

#### Nacht zum 06.12.2026 – Wochennacht der Kaufliste

60 Cron-Aufrufe, alle ok, 10 Standorte, kein Leerlauf über 10 ms. Ausgewertet am 06.12.2026 um 08:45 UTC
(die Telemetry der Nacht zum 29.11. war da schon verfallen; Vergleich mit der Tabelle oben).

| Nacht | Sync Median (min–max), über 10 | Spielzeit | Kaufliste Median (min–max), über 10 / 15 | Leerlauf PSN / Wartung, Median | Zeilen PSN / Wartung |
|---|---|---|---|---|---|
| 06.12. | 7 (3–13), 3 | 15 (AMS), `spitze` | **10 (7–16), 6 / 1** (n = 15) | 4 / 4 | 21 299 / 25 480 |

- **Kaufliste (`lauf=woche`):** 735 Einträge (14 × 50, 1 × 35) wie am 29.11., `kauf=0`, `plus=1`; gemerkt
  `offen=50` (29.11.: 62 – der Nutzer hat am 04.12. aufgeräumt). Teuerster Aufruf der letzte, in dem gemerkt wird
  (02:10 DEN, 16 ms). Weiter über dem Budget (Median ≤ 8), kein Abbruch; keine Änderung (Entscheidung des Nutzers
  vom 06.12.: Optimierung erst nach der Disc-Messung um den 16.12.).
- **Wartung:** `jahre` 8, `igdb_auffrischen` 14 ms (NRT, 38 Spiele), Leerlauf 1–9.
- **Anmeldung:** drei `refresh` (00:00, 00:55, 01:45); danach Frist **16.12.** ([7.1](07-1-psn-trophaeen.md)).
- `rows_read_24h` am 06.12. um 08:50 UTC **385 044**; Preisläufe vom 05.12. (13 UTC bis 00 UTC) 23 104 Zeilen.
