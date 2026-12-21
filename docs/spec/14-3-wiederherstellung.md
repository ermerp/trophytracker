← [Inhaltsverzeichnis](README.md) · [14 Backup und Export](14-backup-export.md)

### 14.3 Wiederherstellung

**Der Dump lässt sich nicht unverändert einspielen.** `wrangler d1 execute --file=backup.sql` gegen eine frische Datenbank scheitert mit `no such table: main.release` (gefunden am 14.09.2026, am 19.12.2026 bestätigt). `d1 export` schreibt die Tabellen in der Reihenfolge von `sqlite_master`. Migration 0003 hat `release` neu aufgebaut, dadurch steht die Tabelle dort hinter denen, die auf sie verweisen. Jeder künftige Tabellen-Neuaufbau erzeugt den Fehler erneut – er ist SQLites Standardweg für Constraint-Änderungen (siehe die Regel zu Views in `CLAUDE.md`).

**Die Lösung** ist `scripts/dump-ordnen.mjs`, aufgerufen über `scripts/wiederherstellung-vorbereiten.mjs` – ein Skript und keine Anleitung, weil der Ernstfall der schlechteste Moment ist, sich eine Reihenfolge zusammenzusuchen:

1. **Schema vor Daten.** Ein Fremdschlüssel auf eine noch nicht existierende Tabelle ist beim Anlegen erlaubt; SQLite löst ihn erst beim Zugriff auf.
2. **Fremdschlüsselprüfung erst am Ende des Imports**, danach `PRAGMA foreign_key_check` über den fertigen Bestand. Die `INSERT`-Anweisungen topologisch zu sortieren müsste bei jedem Schemawandel nachgezogen werden und prüfte am Ende dasselbe. Wirksam ist dabei das `defer_foreign_keys` aus dem Dump: `foreign_keys=OFF` beachtet die lokale D1 nicht (19.12.2026, für die entfernte nicht gemessen), eine Zeile ohne Elternzeile lässt den Import deshalb scheitern.
3. **Indizes und Views zum Schluss**, weil ein Index über gefüllte Tabellen schneller entsteht als einer, der bei jeder Zeile mitwächst.

`test/dump-ordnen.spec.ts` deckt die Zerlegung ab, samt Semikolon im Spieltitel, maskiertem Hochkomma und Semikolon im Kommentar. **Der Ablauf mit Befehlen steht in [sicherung.md](../anleitung/sicherung.md)**; er endet beim Vergleich, nicht beim Einspielen.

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

#### In Tagesteilen einspielen (Nachtrag f4c)

Der Free Tier erlaubt 100 000 geschriebene Zeilen am Tag, für das ganze Konto, und Indizes zählen mit. Am 19.12.2026 passte das Einspielen mit 87 194 gerade noch hinein. Gerechnet aus den wöchentlichen Sicherungen:

| Sicherung vom | 22.11. | 29.11. | 06.12. | 13.12. | 19.12. |
|---|---|---|---|---|---|
| Zeilen samt Indizes | 57 230 | 74 535 | 78 091 | 84 569 | 87 005 |

Seit dem 29.11. sind das rund 620 Zeilen am Tag, davon rund 380 aus `price_snapshot`; in einem Stück passte der Dump ab etwa dem 08.01.2027 nicht mehr. **Deshalb schreibt das Skript so viele Teile wie nötig** (Entscheidung des Nutzers vom 19.12.2026: aufteilen statt eines Monats Bezahlplan), jeder mit höchstens 85 000 Zeilen, weil die Tageslast 4 000 bis 7 500 braucht (`scripts/dump-teilen.mjs`; gezählt wird am Schema des Dumps, `scripts/dump-kosten.mjs`):

- **Teil 1:** das ganze Schema und alle Daten außer `trophy`, `trophy_group` und `price_snapshot` – damit jede Entscheidung des Nutzers. Die Anwendung läuft danach.
- **Weitere Teile:** nur diese drei Tabellen. Passt Teil 1 nicht ins Budget, warnt das Skript.

Am Dump vom 19.12.2026: **zwei Teile mit 33 086 und 54 107 Zeilen**, zusammen 87 193 gegen 87 194 von D1 gemessene. Nacheinander eingespielt (`node:sqlite`) ist jede Tabelle Zeile für Zeile gleich dem ungeteilten Weg; die lokale D1 nahm beide Teile an. **In eine entfernte Wegwerf-D1 eingespielt am 20. und 21.12.2026**, an zwei UTC-Tagen, am Dump vom 20.12.2026 (vor Migration 0055): Teil 1 mit 33 083, Teil 2 mit 54 520 geschriebenen Zeilen, beide genau wie vom Skript geschätzt (Teil 2 in 1,0 s). Verglichen gegen den Dump, nicht gegen die Produktion, die weiterschreibt: Schematext gleich (31 Tabellen, 7 Views, 40 Indizes), alle 38 Zeilenzahlen gleich (zusammen 41 113), INSERT-Zeilen des Dumps je Tabelle gleich, `foreign_key_check` leer. Die Wegwerf-D1 und der Klon der Sicherung sind danach gelöscht. Eine Probe zählt ins Tageskontingent des ganzen Kontos: Am 19.12.2026 stand es mit 89 112 geschriebenen Zeilen bei 89 %, und Cloudflare schickte eine Warnmail.

**Schreibt die Anwendung zwischen den Teilen**, bleibt das Neuere stehen: Ab Teil 2 gilt `INSERT OR IGNORE`, die Preiszeile mit der höchsten Id liegt schon in Teil 1, damit neue Preise keine Id belegen, die noch kommt, und Zeilen zu einem inzwischen gelöschten Release fallen am Ende des Teils weg. Zwei Lücken bleiben: Wird genau das Release dieser höchsten Id gelöscht, werden Ids wieder frei und alte Preise gehen verloren; und kürzt Sony eine Liste in der Zwischenzeit, kommen alte Trophäen zurück, bis sie neu geschrieben wird.

Was bis zum letzten Teil falsch ist (aus dem Code gelesen, nicht beobachtet):

| Bereich | Verhalten | danach von selbst richtig |
|---|---|---|
| Trophäenlisten, Feed, Preisverlauf, „Preisalarm unter" | leer oder unvollständig | sofort |
| Trophäen je Jahr | laufendes Jahr zu niedrig, bei halb gefülltem `trophy` alle Jahre | nach der nächsten Wartungsnacht |
| Nachfüllen der Einzeltrophäen | ruht, die Stempel stehen in Teil 1 | – |
| **Preisläufe** | zusätzliche Punkte, verpasstes oder falsches Allzeittief | **nein** – deshalb die Actions abschalten ([Ablauf](../anleitung/sicherung.md)) |

Eine zweite Grenze ist beobachtet, aber nicht nahe: D1 nimmt Anweisungen bis 100 KB; die längste im Dump hat 77 802 Byte.

#### Zugangsdaten nach einer Wiederherstellung

Der Dump trägt nur Chiffrate, der Schlüssel `NPSSO_KEY` liegt als Cloudflare Secret **außerhalb** jeder Sicherung, und Cloudflare gibt ihn nicht wieder heraus. Geprüft am 19.12.2026 mit erfundenen Daten gegen den echten Code (was die Anwendung dabei meldet: [7.1](07-1-psn-trophaeen.md)):

| Schlüssel | Anwendung | PSN |
|---|---|---|
| derselbe | läuft | läuft ohne Zutun weiter |
| ein anderer | läuft | Sync scheitert, bis der Nutzer ein neues NPSSO einträgt; das überschreibt alle drei Chiffrate und heilt den Zugang |
| keiner oder ein unbrauchbarer | läuft, seit Nachtrag f4b | Sync und Eintragen gehen erst, wenn das Secret gesetzt ist |

**Ein verlorener Schlüssel ist deshalb kein Datenverlust**, sondern kostet einen neuen Schlüssel und ein neues NPSSO. Solange der Worker selbst noch lebt und nur die Datenbank ersetzt wird, bleibt das Secret, wo es ist.
