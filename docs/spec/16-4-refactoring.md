← [Inhaltsverzeichnis](README.md)

## 16. Umsetzungsreihenfolge – finale Stufe 3: Refactoring

Effizienz, Redundanz, Netz- und Fensterauslastung, toter Code; abgeschlossen am 18.12.2026 ([16.4](16-4-finale-stufen.md)).

**Bestandsaufnahme vom 18.12.2026** (nur gelesen) und was daraus wurde, je Paket ein Merge:

| Ziel | Befund | Ergebnis |
|---|---|---|
| Toter Code | eine Komponente, eine CSS-Klasse, 13 Bezeichner ohne Aufrufer, eine Route ohne Knopf | entfernt (f), samt `POST /api/zuordnung/liste/:npCommId` (Entscheidung des Nutzers); davor CSS am 09.10., Ansichten am 29.10. (Stufe 23), `unresolved_scan` am 29.11. (Migration 0044). **Offen:** `v_kaufkandidaten` ohne Leser, geht mit der nächsten Migration an `v_luecken` |
| Redundanz | 22 wörtliche Kopien, 0,4 % der Zeilen; dazu mehrfach gebaute Helfer | zusammengelegt (g): JSON-Körper, Ids, IGDB-Fehlerantworten, Kandidaten, Kaufabschluss, Zugang der Preis-Actions, Platzhalter an der Stelle einer Zeile |
| Fehlertexte | 72 Stellen konnten „HTTP 500" zeigen | alle über `fehlersatz` (h, [13.3](13-3-gestaltung-und-pwa.md)) |
| Effizienz | außerhalb dieser Stufe: Index-Nachtrag 18s, Nachtrag 24d ([16.2](16-2-offene-stufen.md)) | Lesekosten vor und nach dem Umbau gleich, bis auf Schwankungen, die auch der alte Stand zeigt |
| Netz | je Ansicht gemessen (Produktion, 360 px): Start 13 Abrufe, 20 KB, 230–380 ms; Einstellungen 10, 16 KB, 124 ms; Wunschliste 2, 43 KB, 590 ms; Lücken 1, 24 KB, 129 ms; übrige höchstens 4 Abrufe, 7 KB, 220 ms. JavaScript ein Stück, 183 KB komprimiert, danach im Cache | kein Umbau nötig |
| Cron-Fenster | in 18 und 20 entlastet ([16.2](16-2-cpu-und-betrieb.md)) | – |
| Große Dateien | `games.ts` 1 775 Zeilen, `Scannen.tsx` 1 608, `cron.ts` 1 043 | `Scannen.tsx` als elf Dateien in `frontend/src/scannen/` (i, 48 Bildpaare ohne Unterschied); `games.ts` 933 Zeilen, dazu `sammlung.ts` und `plattformumzug.ts` (j). `cron.ts` bleibt bewusst: hängt an den CPU-Messungen, kleiner Nutzen |

**Bewusst nicht zusammengelegt oder umgebaut:** `alsToken`/`zugangAus` bei eBay und IGDB (verschiedene Fristen und Geheimnisse), die drei `tageSeit` (drei Bedeutungen), die Beschriftungstabellen von Worker und Frontend, das Aufteilen des JavaScripts je Ansicht (liegt nach dem ersten Laden im Cache) und Funktionen, die nur Tests als Einstieg nutzen (`sitzungBesorgen`, `bloeckeAus`, `cronStand` u. a.). Gesucht wurde mit `knip` (ungenutzte Exporte, dazu eine Zählung der Bezeichner ohne Tests) und `jscpd` (Kopien), beide außerhalb des Projekts installiert.

**Struktur, 09.10.2026** (ein Branch, fünf Merges): `Spieldetail.tsx` (1 318 Zeilen) liegt als eine Datei je Komponente in `frontend/src/spieldetail/`, `App.css` (3 848 Zeilen) als 16 Ausschnitte in `frontend/src/css/` – beides nachweislich ohne Verhaltensänderung, das gebaute CSS war byte-identisch (13.3). Dazu 21 tote CSS-Regeln, die Wartungsfenster-Zahl aus dem Cron-Ausdruck statt als Literal in zwei Tests (10.1), die Testausgabe von 71 auf 13 Zeilen und `worker-configuration.d.ts` (580 KB, erzeugt) aus Git.

**Nachtrag c am 09.10.2026: die Typprüfung hängt in der Action.** Ein Typfehler im Worker lässt den Deploy jetzt scheitern. Wie die Env-Typen dabei ohne `.dev.vars` zustande kommen, steht in [15.1](15-repository-deployment.md) – hier nur, was der Nachtrag geräumt hat.

In `test/` waren 102 Fehler aus acht Ursachen zu räumen, keiner mit `any` oder `@ts-ignore`: zwei ungetypte Helfer in `plan-route.spec.ts` (75 – `.json()` gibt `unknown`), ein seit dem Plugin-Wechsel funktionsloses `test/env.d.ts` (14 – `ProvidedEnv` gibt es in `@cloudflare/vitest-plugin` 1.x nicht mehr, `env` ist `Cloudflare.Env`), drei `CronErgebnis`-Fixtures ohne `abgebrochen`, vier ungetypte `.json()`-Aufrufe, eine unnötige `@ts-expect-error`-Direktive, `TextDecoder`-Optionen und ein Typprädikat für `istBestaetigt`. Dazu **ein echter Befund**: `test/keine-lecks.spec.ts` prüfte seinen 18e-Fall seit dem 27.09.2026 nicht (falscher Markierungsname) – belegt gegen ein absichtlich eingebautes Leck, [`docs/lehren.md`](../lehren.md).

**„Verhält sich noch genauso" braucht Zahlen, nicht nur grüne Tests.** Die Tests prüfen Verhalten, `test/lesekosten.spec.ts` prüft Kosten – und die sind hier der eigentliche Vertrag. Ein Refactoring, das eine Abfrage schöner macht und dabei den Index verliert, ist grün und trotzdem ein Ausfall. Also dieselben Messungen vorher und nachher, Zahl gegen Zahl.

**In kleinen Merges**, jeder mit `git revert -m 1` einzeln zurücknehmbar – die `--no-ff`-Konvention trägt das bereits.

**Feedback einer fremden KI ist ausdrücklich erwünscht, aber als Hinweisliste**, nicht als Vorlage: Ein Außenstehender kennt die Grenzen dieses Projekts nicht (10 ms CPU je Aufruf, 5 Millionen gelesene Zeilen am Tag, 50 Fremdanfragen je Aufruf, fünf Terme in einem zusammengesetzten SELECT). Vieles, was allgemein sauberer heißt, wäre hier falsch. Jeder Punkt wird gegen die Regeln in CLAUDE.md gemessen – als Anstoß für eigene Ideen taugt er trotzdem.

**Der Befund (18.12.2026, auf dem Stand vor f bis k) und was daraus wurde:**

| Punkt | Ergebnis |
|---|---|
| Kein Schutz vor fremden Seiten | gebaut (l, [15.3](15-repository-deployment.md)); betraf grundsätzlich alle 51 POST-Routen, nicht nur `/api/sync` |
| Zwei Sync-Läufe zugleich möglich | gebaut (m, [10.1](10-1-cron-schritte.md)), ohne Migration; in 95 Läufen nie vorgekommen |
| `2026-02-30` gilt als Datum | gebaut (m, `istIsoDatum`); die Oberfläche hat kein solches Feld, im Bestand kein Fall. `istEinlesung` bleibt, die Kennung vergibt der Server |
| Formeln im CSV | bewusst nicht ([14.4](14-backup-export.md)) |
| `workers_dev: false` | falsch: Die Anwendung läuft unter dieser Adresse. Access schützt sie samt Vorschau-Adressen (geprüft: `302` zur Anmeldung) |
| Große Dateien | vorher erledigt (i, j) |

**Zweite Runde (18.12.2026, auf dem Stand 291), Entscheidung des Nutzers vom selben Tag:**

| Punkt | Ergebnis |
|---|---|
| Auswertung wiederholen: zwei aktive Läufe, Hängersperre | gebaut (o, [10](10-sync-protokoll.md)), Migration 0054; dazu die Wahl des jüngsten statt des letzten erfolgreichen Laufs. In 96 Läufen nie vorgekommen. In der Produktion erprobt (18.12., Lauf 96: 5 Seiten, 432 Titel, kein Ereignis) |
| PSN-Abrufe ohne Zeitgrenze | gebaut (p, [7.1](07-1-psn-trophaeen.md)) |
| Spielzeit-Upserts verkleinern | nicht: drei Anweisungen in einem Batch; die 13–14 ms der Nächte vom 16. bis 18.12. enthielten je eine Anmeldung bei Sony (dass sie der Grund ist, ist Vermutung) |
| Wartung alle zehn Minuten | nicht: kein Aufruf würde billiger, halb so viele Plätze für Wiederholungen |
| Statistik der Anfragen je Aufruf und der IGDB-Suchen | nicht: CPU, Laufzeit und Standort stehen in der Telemetry, die volle Rückfallkette betraf 11 von 420 Titeln |
| IGDB-Bremse | nicht, [offener Punkt](16-4-offen-dezember.md) |
| Prüfung von Sicherung und Wiederherstellung | ist Stufe 4, um drei Fragen erweitert |
