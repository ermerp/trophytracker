← [Inhaltsverzeichnis](README.md) · [14 Backup und Export](14-backup-export.md)

### 14.3 Wiederherstellung

**Der Dump lässt sich nicht unverändert einspielen.** `wrangler d1 execute --file=backup.sql` gegen eine frische Datenbank scheitert mit `no such table: main.release` (gefunden am 14.09.2026, am 19.12.2026 bestätigt). `d1 export` schreibt die Tabellen in der Reihenfolge von `sqlite_master`. Migration 0003 hat `release` neu aufgebaut, dadurch steht die Tabelle dort hinter denen, die auf sie verweisen. Jeder künftige Tabellen-Neuaufbau erzeugt den Fehler erneut – er ist SQLites Standardweg für Constraint-Änderungen (siehe die Regel zu Views in `CLAUDE.md`).

**Die Lösung** ist `scripts/dump-ordnen.mjs`, aufgerufen über `scripts/wiederherstellung-vorbereiten.mjs` – ein Skript und keine Anleitung, weil der Ernstfall der schlechteste Moment ist, sich eine Reihenfolge zusammenzusuchen:

1. **Schema vor Daten.** Ein Fremdschlüssel auf eine noch nicht existierende Tabelle ist beim Anlegen erlaubt; SQLite löst ihn erst beim Zugriff auf.
2. **Fremdschlüsselprüfung während des Imports aus**, danach `PRAGMA foreign_key_check` über den fertigen Bestand. Die `INSERT`-Anweisungen topologisch zu sortieren müsste bei jedem Schemawandel nachgezogen werden und prüfte am Ende dasselbe.
3. **Indizes und Views zum Schluss**, weil ein Index über gefüllte Tabellen schneller entsteht als einer, der bei jeder Zeile mitwächst.

`test/dump-ordnen.spec.ts` deckt die Zerlegung ab, samt Semikolon im Spieltitel, maskiertem Hochkomma und Semikolon im Kommentar. **Der Ablauf mit Befehlen steht in der README**; er endet beim Vergleich, nicht beim Einspielen.

#### Probe vom 19.12.2026

Die Sicherung frisch ausgelöst, aus dem privaten Repository geholt und in eine eigene D1 eingespielt; die Datenbank ist danach gelöscht.

| | 14.09.2026 | 19.12.2026 |
|---|---|---|
| Dump | 910 717 Byte | 18 536 125 Byte |
| `INSERT`-Anweisungen | 1 762 | 40 170 |
| Geschriebene Zeilen laut D1 | 3 632 | **87 194** |
| Tabellen / Views / Indizes | 17 / 7 / 18 | 31 / 7 / 40 |
| Abweichungen gegen die Produktion | `app_setting` 4 statt 6 (Vermerk nach dem Dump) | keine |
| `foreign_key_check` | 0 Verletzungen | 0 Verletzungen |

Das Einspielen dauerte zehn Sekunden. Verglichen sind die Zeilenzahlen aller 31 Tabellen gegen Dump und Produktion, der Text aller Views und Indizes, das Ergebnis jeder View und die Chiffrate der Zugangsdaten (gleich). Die Zahlen passen so genau, weil zwischen Dump und Vergleich niemand schrieb.

**Befund, behoben:** `DELETE FROM sqlite_sequence` stand nach dem Ordnen hinter den Daten und leerte die Tabelle wieder. Folgenlos, weil nur `d1_migrations` hochzählt und SQLite dann die höchste vorhandene Id nimmt; die Anweisung bleibt jetzt in der Reihenfolge des Dumps.

#### Die Schreibgrenze erreicht die Wiederherstellung (offen)

Der Free Tier erlaubt 100 000 geschriebene Zeilen am Tag, für das ganze Konto, und Indizes zählen mit. **Am 19.12.2026 passte das Einspielen mit 87 194 gerade noch hinein, für genau einen Versuch.** Gerechnet aus den wöchentlichen Sicherungen:

| Sicherung vom | 22.11. | 29.11. | 06.12. | 13.12. | 19.12. |
|---|---|---|---|---|---|
| Zeilen samt Indizes | 57 230 | 74 535 | 78 091 | 84 569 | 87 005 |

Seit dem 29.11. sind das rund 620 Zeilen am Tag. **Bleibt es dabei, überschreitet der Dump um den 08.01.2027 die Tagesgrenze**, mit der üblichen Tageslast von 4 000 bis 7 500 Zeilen schon um den Jahreswechsel. Was D1 bei einem Import über der Grenze tut, ist nicht gemessen. Möglich sind:

- **in zwei Teilen einspielen**, verteilt auf zwei Tage (UTC): zuerst alles außer `trophy`, `trophy_group` und `price_snapshot`. Diese drei tragen 73 212 der 87 005 Zeilen, und keine davon enthält eine Entscheidung des Nutzers. Das Skript müsste dafür zwei Dateien schreiben;
- **für den Ernstfall einen Monat Bezahlplan** – ohne Code, kostet Geld ([15.4](15-4-kosten-und-teilen.md)).

**Entscheidung des Nutzers offen.**

Eine zweite Grenze ist beobachtet, aber nicht nahe: D1 nimmt Anweisungen bis 100 KB; die längste im Dump hat 77 802 Byte.

#### Zugangsdaten nach einer Wiederherstellung

Der Dump trägt nur Chiffrate, der Schlüssel `NPSSO_KEY` liegt als Cloudflare Secret **außerhalb** jeder Sicherung, und Cloudflare gibt ihn nicht wieder heraus. Geprüft am 19.12.2026 mit erfundenen Daten gegen den echten Code (was die Anwendung dabei meldet: [7.1](07-1-psn-trophaeen.md)):

| Schlüssel | Anwendung | PSN |
|---|---|---|
| derselbe | läuft | läuft ohne Zutun weiter |
| ein anderer | läuft | Sync scheitert, bis der Nutzer ein neues NPSSO einträgt; das überschreibt alle drei Chiffrate und heilt den Zugang |
| keiner oder ein unbrauchbarer | läuft, seit Nachtrag f4b | Sync und Eintragen gehen erst, wenn das Secret gesetzt ist |

**Ein verlorener Schlüssel ist deshalb kein Datenverlust**, sondern kostet einen neuen Schlüssel und ein neues NPSSO. Solange der Worker selbst noch lebt und nur die Datenbank ersetzt wird, bleibt das Secret, wo es ist.
