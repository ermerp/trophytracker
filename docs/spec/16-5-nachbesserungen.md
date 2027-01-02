← [Inhaltsverzeichnis](README.md)

## 16.5 Abschluss und Nachbesserungen

**Das Projekt ist am 21.12.2026 abgeschlossen** (Entscheidung des Nutzers vom selben Tag). Alle Stufen aus 16.1, die offenen Teile von Stufe 20 ([16.2](16-2-offene-stufen.md)) und die fünf finalen Stufen ([16.4](16-4-finale-stufen.md)) sind gebaut, deployt und abgenommen. Ab jetzt läuft die Anwendung im Alltag. **Nachbesserungen dürfen seit dem 26.12.2026 beginnen, für Fehler und kleine Punkte** (Entscheidung des Nutzers). **Preisalarm und Verdichtung des Preisverlaufs warten bis 2027**, wenn mehr Daten vorliegen. Keine Nachbesserung ist Bedingung für den Betrieb.

Diese Datei ist der **Einstieg** für eine neue Runde: Jeder Punkt steht mit seinen Zahlen und Begründungen an seiner Stelle, hier steht nur der Verweis. Was nirgends sonst steht, steht hier.

#### Zurückgestellt

- **Verdichtung des Preisverlaufs** (Tageswerte 90 Tage, danach je Woche der letzte und der tiefste Preis, drittes Cron-Fenster): entschieden am 19.12.2026, am 21.12.2026 **zurückgestellt**, seit dem 26.12.2026 ausdrücklich bis 2027 – ohne sie geht nichts kaputt, und ob die Regel trägt, zeigt ein längerer Verlauf besser. Messung und Regel: [16.2, 20f](16-2-offene-stufen.md).
- **Preisalarm** (wartet bis 2027): im Januar 2027 die echten Meldungen der relativen Regel zählen; der einstellbare Prozentwert mit Vorschau nur bei Bedarf; der Vorrang Händler vor Markt in den Listen ([16-2-preisalarm-median.md](16-2-preisalarm-median.md), „Offen").
- **CPU-Grenze:** keine Änderung ohne Abbruch ([16-2-bewertung-20-12.md](16-2-bewertung-20-12.md)); Nächte nur bei Warnung auswerten (Skill `nachtauswertung`). Was je Schritt noch offen ist: [16-2-cpu-und-betrieb.md](16-2-cpu-und-betrieb.md), [16-2-cpu-je-schritt.md](16-2-cpu-je-schritt.md), die CPU der ersten Auflösung in [16-4-einstellungen.md](16-4-einstellungen.md) (20j-e).
- **Pakete:** `wrangler` und `@cloudflare/vitest-plugin` bleiben auf dem alten Stand, weil das neue SQLite andere Indizes wählt ([16-4-offen-dezember.md](16-4-offen-dezember.md)).

#### Kleine offene Punkte, nach Fundstelle

- [16-4-offen-dezember.md](16-4-offen-dezember.md) „Offen, klein": Rückgängig für jeden Listenknopf im Spieldetail, veralteter `store_produkt_name` nach einem Befund ohne Preis, Spielzeit unter abweichendem Namen, Kritikerwertung aus einer Kritik, wackelnde Lesekosten-Messung, falscher `NPSSO_KEY` im Cron-Verlauf, IGDB-Bremse bei gleichzeitigen Anfragen, Füllstand zählt alle Trophäen.
- [16-4-nachtraege-dezember.md](16-4-nachtraege-dezember.md): die offenen Reste von f1m (Status beim Rückgängig), f1o (PS3- und Vita-Präfixe, Ablehnung nach dem Neuladen), f1p („entschieden, nicht gebaut" und „offen, nicht geplant") und f2a (Mapping auf eine Disc ohne Code).
- [16-4-scan-durchgang.md](16-4-scan-durchgang.md): die offenen Befunde 1–4, 6, 8 und 9 aus dem Scan-Durchgang.
- [16-4-sammlung-finalisieren.md](16-4-sammlung-finalisieren.md): was beim Abschluss der Sammlung bewusst offen blieb (Disc-Fassung `unbekannt`, gespielt ohne Besitz auf PS3 und Vita, Lücken der Quellen).
- [16-4-checkliste-befunde.md](16-4-checkliste-befunde.md): die Befunde des Oberflächen-Durchgangs, die auf „so lassen" oder „auf dem Gerät bestätigen" stehen.
- [16-2-kaeufe-ohne-spiel.md](16-2-kaeufe-ohne-spiel.md): mehrere Spiele gleichen Schlüssels für einen Kauf, die lange Glockentafel.
- [16-2-wunschlisten-import-folgen.md](16-2-wunschlisten-import-folgen.md): der ungeklärte Zeilenzähler vom 09.10.2026.

#### Nur hier notiert

- **Altlasten der Fehlgriffe im Titelabgleich** ([7.3](07-3-ebay.md)): Falsche Punkte stehen weiter im Preisverlauf und können ein Allzeittief verdecken, soweit der Nutzer das Angebot nicht verworfen hat. Die zwei Disc-Fassungen, die sich nur auf einen Fehlgriff stützten (*Pathfinder: Wrath of the Righteous* auf PS5, *Brothers* auf PS3), hat der Nutzer am 02.01.2027 geändert; bei sechs weiteren mit `ja` aus eBay ist der Beleg nicht mehr feststellbar.
- Die App speichert zu einem Gebrauchtangebot weder Versandkosten noch, ob privat oder gewerblich verkauft wird; ein Preisvergleich zwischen Händlern und eBay ist deshalb ohne Versand. Nicht geplant.
- Die Filtertafel der Sammlung verschiebt beim Öffnen die Scrollposition (vermutlich Scroll-Anchoring, nicht gemessen).
- Lücken-Ansicht und -CSV zeigen den Vermerk „geschnitten" ([3](03-sammlung.md)) nicht; dafür bräuchte `v_luecken` eine Migration, nicht geplant.
- Die Nummerierung der Kommentare in `src/sync/cron.ts` weicht von den Schritten in [10.1](10-1-cron-schritte.md) ab.
- `test/lesekosten.spec.ts` enthält eine Abschrift der Disc-Auswahl statt der exportierten Bedingung – gegen die Regel „die Messung nimmt die Abfrage aus dem Code".
- `scripts/testdaten.mjs` schreibt `bewertung_geaendert` mit `field='status'` und Ereignisse außerhalb der Datumsfolge (nur erfundene Daten; die echten haben 0 solche Zeilen).
- Ein Ereignis auch für Spitze und Volllauf der Spielzeit ist erwogen, nicht entschieden.
- Startseite bei 1152 px Fensterbreite: Die Tabelle „Bestand je Plattform“ ist sehr eng (nur mit erfundenen Daten gesehen, ein Verdacht).
- `scripts/nacht.mjs` zählt bei der Dauer eines Preislaufs die Wartezeit auf einen GitHub-Runner mit (30.12.2026: 196 statt rund 10 Minuten, [16.2](16-2-naechte-7.md)).
- **Skill-Kandidaten** (Stand 02.01.2027), nicht gebaut: eine Befundseite (HTML mit markierten Bildausschnitten, 21.12.), die Fassungsabfrage über die Telemetry in `produktion-pruefen` (21.12.), eine echte eBay-Probe über eine Wegwerf-Fassung von `markt.yml` auf eigenem Branch (nur Zahlen im Log, ohne Zugang zur App; 26.12.), ein Einkaufskorb aus Lücken und Kaufliste gegen aktuelle Händlerpreise (26.12.), eine Bestellung gegen die Sammlung prüfen (Rechnung gegen neue Discs, fehlende Scans über die Telemetry des Scanners; 02.01.).

#### Betrieb nach dem Abschluss

Kein Projekt mehr, sondern Wartung; Anleitung in [`docs/anleitung/`](../anleitung/README.md).

- **Zugang zu PSN erneuern**, wenn die App es meldet – das NPSSO läuft bewusst aus und wird nicht vorsorglich erneuert ([7.1](07-1-psn-trophaeen.md)).
- **GitHub schaltet geplante Workflows nach 60 Tagen ohne Aktivität ab** – Sicherung, Markt und Store. Die App warnt (Sicherung ab acht Tagen, Markt und Store über die Betriebswarnungen), GitHub schickt eine Mail; ein Klick auf „Enable workflow" genügt ([14](14-backup-export.md), [Anleitung Sicherung](../anleitung/sicherung.md)).
