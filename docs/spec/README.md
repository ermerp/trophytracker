# Trophytracker – Technische Spezifikation

*Stand bei Abschluss, 21.12.2026. Die
Abschnittsnummern sind unverändert; die Versionsgeschichte steht in
[`../changelog.md`](../changelog.md).*

Die Spezifikation ist die maßgebliche Quelle. Jeder Abschnitt beschreibt den
**aktuellen Stand**. Wie er dazu kam, steht im
[Changelog](../changelog.md); Vorfälle, aus denen eine Regel entstanden ist,
in [`lehren.md`](../lehren.md); Entscheidungen des Nutzers mit Datum in
[`entscheidungen.md`](../entscheidungen.md).

## Abschnitte

| Abschnitt | Datei | Inhalt |
|---|---|---|
| 1 | [01-use-cases.md](01-use-cases.md) | die 14 Use Cases und die zwei Designprinzipien |
| 2 | [02-stack.md](02-stack.md) | Technologie und die Grenzen des Free Tier (CPU, Zeilen, Binds) |
| 3 | [03-sammlung.md](03-sammlung.md) | `game`, `release`, `physical_copy`, `digital_entitlement`, Disc-Fassung |
| 3 | [03-psn-besitz.md](03-psn-besitz.md) | Spielzeit und digitaler Besitz aus PSN, `herkunft` |
| 4 | [04-fortschritt.md](04-fortschritt.md) | 4.1 Trophäen als Fremddaten, 4.1b Einzeltrophäen, 4.2 eigene Bewertung |
| 5 | [05-absichten.md](05-absichten.md) | `plan_entry`: zwei Achsen, Übergänge, Plattformpflicht, Waisen |
| 5.1, 5.2 | [05-1-favorit-und-sortierung.md](05-1-favorit-und-sortierung.md) | Favorit statt Priorität; Sortierung der Listen |
| 5.3 | [05-3-luecke-verwerfen.md](05-3-luecke-verwerfen.md) | eine Lücke bewusst verwerfen, Block A und B |
| 5.4 | [05-4-todo-und-kopplung.md](05-4-todo-und-kopplung.md) | To-Do-Reihenfolge, Backlog-Kandidaten |
| 5.5 | [05-5-kopplung.md](05-5-kopplung.md) | Kopplung von To-Do und Backlog mit `play_status` |
| 6 | [06-marktdaten.md](06-marktdaten.md) | `market_offer`, `price_snapshot`, die zwei Kanäle |
| 7 | [07-externe-anbindungen.md](07-externe-anbindungen.md) | Übersicht der sieben externen Anbindungen |
| 7.1 | [07-1-psn-trophaeen.md](07-1-psn-trophaeen.md) | NPSSO, Token, Zugang erneuern |
| 7.2 | [07-2-matching.md](07-2-matching.md) | das Matching-Problem |
| 7.3 | [07-3-ebay.md](07-3-ebay.md) | Gebrauchtpreise und Disc-Nachweis aus eBay |
| 7.3 | [07-3-ebay-betrieb.md](07-3-ebay-betrieb.md) | Umfang, Takt und Betrieb: die GitHub Action seit 20i, Lesekosten, verworfene Wege |
| 7.3 | [07-3-ebay-reihen.md](07-3-ebay-reihen.md) | wie sich Händler-, Markt- und Store-Reihe bewegen (Messung für 20g) |
| 7.3 | [07-3-ebay-verworfen.md](07-3-ebay-verworfen.md) | geprüft und verworfen: AWIN, eBays Aspekt `Spielname`, Quellen für „nur digital" |
| 7.4 | [07-4-store-preise.md](07-4-store-preise.md) | PSN Store-Preise: Endpunkt, Lesen, Zuschnitt und Takt |
| 7.4 | [07-4-store-produktwahl.md](07-4-store-produktwahl.md) | Produktwahl: Fallen, Produkt-Id aus dem Concept, Grundspiel bevorzugen |
| 7.4 | [07-4-store-befunde.md](07-4-store-befunde.md) | was ohne Preis dasteht, Nachpflegeliste, Anzeige |
| 7.5 | [07-5-kritikerwertungen.md](07-5-kritikerwertungen.md) | Kritiker- und Spielerwertungen |
| 7.6 | [07-6-igdb.md](07-6-igdb.md) | IGDB-Abgleich |
| 7.6 | [07-6-hintergrundbild.md](07-6-hintergrundbild.md) | Hintergrundbild im Spieldetail |
| 7.7 | [07-7-psn-weitere-daten.md](07-7-psn-weitere-daten.md) | Spielzeit und Kaufliste: Messung, Grenzen, Umfang |
| 7.7 | [07-7-ps-plus-gegen-kauf.md](07-7-ps-plus-gegen-kauf.md) | gekauft oder PS+: zwei Zustände, Momentaufnahme, Handlauf |
| 7.7 | [07-7-einzeltrophaeen.md](07-7-einzeltrophaeen.md) | Einzeltrophäen: Messung, Statistiken, Dashboard-Block |
| 7.7 | [07-7-einzeltrophaeen-bau.md](07-7-einzeltrophaeen-bau.md) | Einzeltrophäen: wie es gebaut ist, Feed, Anzeige |
| 8 | [08-pruefliste-und-import.md](08-pruefliste-und-import.md) | Übersicht Prüfliste und Import |
| 8.1 | [08-1-pruefliste.md](08-1-pruefliste.md) | die Prüfliste |
| 8.2 | [08-2-wunschlisten-import.md](08-2-wunschlisten-import.md) | Wunschlisten-Import aus Textdateien |
| 8.3 | [08-3-metadaten.md](08-3-metadaten.md) | Nachpflege fehlender Metadaten |
| 8.4 | [08-4-unveroeffentlicht.md](08-4-unveroeffentlicht.md) | unveröffentlichte Titel |
| 8.5 | [08-5-aenderungsprotokoll.md](08-5-aenderungsprotokoll.md) | Änderungsprotokoll je Spiel |
| 9 | [09-barcode.md](09-barcode.md) | Barcode-Erfassung, Auflösungskette |
| 9.1 | [09-1-scanner-am-handy.md](09-1-scanner-am-handy.md) | Scanner am Handy: Karten je Fall, Rückgängig, Ton und Vibration, letzte Scans |
| 9.2, 9.3 | [09-3-ean-quellen.md](09-3-ean-quellen.md) | geprüfte und verworfene EAN-Quellen; warum es keine offenen Scans gibt |
| 10 | [10-sync-protokoll.md](10-sync-protokoll.md) | `psn_sync_run`, Rohablage, zwei Phasen |
| 10.1 | [10-1-cron.md](10-1-cron.md) | die Automatik: zwei Cron-Fenster, Auslastung, Lesekosten |
| 10.1 | [10-1-cron-schritte.md](10-1-cron-schritte.md) | die 15 Schritte in ihrer Reihenfolge |
| 10.1 | [10-1-cron-cpu.md](10-1-cron-cpu.md) | was ein Aufruf an CPU kostet, Standort, Messweg |
| 10.1 | [10-1-cron-verlauf.md](10-1-cron-verlauf.md) | `cron_verlauf`, Verdichtung, örtlicher Aufruf |
| 11 | [11-sichten.md](11-sichten.md) | die sieben Views |
| 12 | [12-api-routen.md](12-api-routen.md) | Routen für Sammlung, Besitz, Bewertung, Absichten, Prüfliste; Filter |
| 12 | [12-api-routen-extern-und-sync.md](12-api-routen-extern-und-sync.md) | Routen für IGDB, Import, Export, Warnungen, Preisalarme, Lücken, Scan |
| 12 | [12-api-routen-sync-und-kennzahlen.md](12-api-routen-sync-und-kennzahlen.md) | Routen für Markt, Store, Sync, Feed, Preisverlauf, Kennzahlen |
| 13 | [13-frontend.md](13-frontend.md) | Übersicht Frontend |
| 13 | [13-1-ansichten.md](13-1-ansichten.md) | die Ansichten: Dashboard bis Wunschliste |
| 13 | [13-1-spieldetail.md](13-1-spieldetail.md) | die Ansichten: Spieldetail |
| 13 | [13-1-ansichten-listen-und-werkzeuge.md](13-1-ansichten-listen-und-werkzeuge.md) | die Ansichten: To-Do bis Einstellungen |
| 13 | [13-2-darstellungsregeln.md](13-2-darstellungsregeln.md) | Navigation, Routing, Darstellungsregeln |
| 13 | [13-2-trophaeen-und-dashboard.md](13-2-trophaeen-und-dashboard.md) | Darstellungsregeln: Trophäenliste, Dashboard am Desktop |
| 13 | [13-3-gestaltung-und-pwa.md](13-3-gestaltung-und-pwa.md) | Gestaltung, Tokens, PWA, App-Symbol |
| 13 | [13-3-bedienung.md](13-3-bedienung.md) | Bedienung: Suche, Filterzeile, Kacheln, sichere Bereiche |
| 14 | [14-backup-export.md](14-backup-export.md) | Sicherung, CSV-Export |
| 14.3 | [14-3-wiederherstellung.md](14-3-wiederherstellung.md) | Wiederherstellung: Ablauf, Probe vom 19.12.2026, Tagesgrenze, Zugangsdaten |
| 15 | [15-repository-deployment.md](15-repository-deployment.md) | zwei Repositories, Deployment |
| 15.3 | [15-3-zugriffsschutz.md](15-3-zugriffsschutz.md) | Zugriffsschutz: Access, Service Tokens, Schutz vor fremden Seiten |
| 15 | [15-4-kosten-und-teilen.md](15-4-kosten-und-teilen.md) | Kostenmodell, Schutz vor ungewollten Kosten, was das Teilen wert ist |
| 16 | [16-umsetzung.md](16-umsetzung.md) | Übersicht Umsetzungsreihenfolge |
| 16 | [16-1-abgeschlossene-stufen.md](16-1-abgeschlossene-stufen.md) | eine Zeile je abgeschlossener Stufe |
| 16 | [16-2-offene-stufen.md](16-2-offene-stufen.md) | die Teile von Stufe 20: 20h, 20f (mit der zurückgestellten Verdichtung), 20g |
| 16 | [16-2-wunschlisten-import-folgen.md](16-2-wunschlisten-import-folgen.md) | nach dem Wunschlisten-Import: Takt, Zeilenzähler, Nachtrag 24d |
| 16 | [16-2-preisalarm.md](16-2-preisalarm.md) | 20g Preisalarm: Kanal, Auslöser, Schreibweg, Glocke, Grenze |
| 16 | [16-2-preisalarm-median.md](16-2-preisalarm-median.md) | 20g-b: 25 % unter dem üblichen Preis, Bremse, Messung, offene Punkte |
| 16 | [16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md) | CPU-Grenze: Budget, Wege je Schritt, Cron je Minute, Fristen, Index-Nachtrag |
| 16 | [16-2-cpu-je-schritt.md](16-2-cpu-je-schritt.md) | CPU-Grenze: was je Schritt folgt, mit den Nachtmessungen |
| 16 | [16-2-naechte.md](16-2-naechte.md) | Nachtmessungen vom 26.10. bis 03.11.2026 |
| 16 | [16-2-naechte-2.md](16-2-naechte-2.md) | Nachtmessungen ab dem 04.11.2026 |
| 16 | [16-2-naechte-3.md](16-2-naechte-3.md) | Nachtmessungen ab dem 09.11.2026 |
| 16 | [16-2-naechte-4.md](16-2-naechte-4.md) | Nachtmessungen ab dem 26.11.2026 |
| 16 | [16-2-naechte-5.md](16-2-naechte-5.md) | Nachtmessungen vom 07. bis 12.12.2026, erster Store-Lauf nach 20j-d |
| 16 | [16-2-naechte-6.md](16-2-naechte-6.md) | Nachtmessungen vom 13. bis 19.12.2026, Prüflauf f1o |
| 16 | [16-2-naechte-7.md](16-2-naechte-7.md) | Nachtmessungen ab dem 20.12.2026 |
| 16 | [16-2-kaeufe-ohne-spiel.md](16-2-kaeufe-ohne-spiel.md) | Stufe 18t (Käufe ohne Spiel) und der Plan für Stufe b |
| 16 | [16-2-bewertung-02-11.md](16-2-bewertung-02-11.md) | Vorlagen für die Budget-Bewertung am 02.11.: Sicherung (`backup.json`), Kaufliste-Portion |
| 16 | [16-2-bewertung-20-12.md](16-2-bewertung-20-12.md) | Bewertung der Nachtläufe am 20.12.: Abweichung hingenommen, keine Änderung ohne Abbruch |
| 16 | [16-2-betriebswarnungen.md](16-2-betriebswarnungen.md) | Betriebswarnungen (18m, 18m-b, 18m-c), Nachtläufe bis 05:00 UTC |
| 16 | [16-2-endlos-scrollen.md](16-2-endlos-scrollen.md) | Endlos-Scrollen in der Sammlung und im Änderungsprotokoll (Stufe 22) |
| 16 | [16-4-finale-stufen.md](16-4-finale-stufen.md) | die fünf finalen Stufen |
| 16 | [16-4-refactoring.md](16-4-refactoring.md) | Finale Stufe 3: Bestandsaufnahme, Pakete, zwei Runden einer fremden KI |
| 16 | [16-4-sammlung-finalisieren.md](16-4-sammlung-finalisieren.md) | Finale Stufe 1: Stand und Befunde der Finalisierung, gespielt ohne Besitz |
| 16 | [16-4-pruefbericht.md](16-4-pruefbericht.md) | Finale Stufe 1: der Prüfbericht vom 07.12.2026 – Lücken je Art gezählt |
| 16 | [16-4-nachtraege-dezember.md](16-4-nachtraege-dezember.md) | Finale Stufe 1: Nachträge f1m bis f1q (Dezember) |
| 16 | [16-4-offen-dezember.md](16-4-offen-dezember.md) | Finale Stufe 1: Durchsicht der Wünsche (07.12.), kleine offene Punkte, f1z |
| 16 | [16-4-scan-durchgang.md](16-4-scan-durchgang.md) | Finale Stufe 1: Stand des Scan-Durchgangs, offene Befunde |
| 16 | [16-4-einstellungen.md](16-4-einstellungen.md) | Finale Stufe 1: Einstellungen aufräumen (f1l), Store-Version wählen (20j-c), Befunde Käufe |
| 16 | [16-4-checkliste-oberflaeche.md](16-4-checkliste-oberflaeche.md) | Finale Stufe 2: Checkliste der Leseansichten, Prüfweise, Ergebnis je Ansicht und Bauliste |
| 16 | [16-4-checkliste-befunde.md](16-4-checkliste-befunde.md) | Finale Stufe 2: Befunde des Durchgangs mit den Entscheidungen des Nutzers |
| 16.5 | [16-5-nachbesserungen.md](16-5-nachbesserungen.md) | Abschluss am 21.12.2026 und alles Offene für Nachbesserungen nach dem Praxistest |
| 17 | [17-risiken.md](17-risiken.md) | bekannte Risiken und wie damit umgegangen wird |

Im Code stehen Verweise der Form „Abschnitt 5.3". Die Nummern gelten weiter;
diese Tabelle sagt, in welcher Datei sie stehen. **Abschnitte werden nicht
umnumeriert.**
