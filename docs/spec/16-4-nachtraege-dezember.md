← [Inhaltsverzeichnis](README.md) · [16.4 finale Stufen](16-4-finale-stufen.md)

## 16. Umsetzungsreihenfolge – Nachträge f1m bis f1o (geplant am 07.12.2026)

Teil der finalen Stufe 1 ([16-4-finale-stufen.md](16-4-finale-stufen.md)). Drei Nachträge aus Beobachtungen des
Nutzers vom 07.12.2026, alle entschieden ([entscheidungen.md](../entscheidungen.md), 07.12.2026). **Reihenfolge:**
f1m, f1n, f1o – je ein Branch, alle drei gebaut.

#### f1m – To-Do und Backlog: umhängen statt doppelt (gebaut)

**Befund (07.12.2026, Protokoll):** Ein Release stand zugleich auf To-Do und im Backlog – erst To-Do (`am_spielen`),
zwei Minuten später über „Auf eine Liste" ins Backlog (`pausiert`); der To-Do-Eintrag blieb offen, bis der Nutzer ihn
von Hand entfernte. **Ursache:** `ListenTafel` sperrte nur dieselbe Art, `POST /api/plans` lehnte nur einen doppelten
Eintrag derselben Art ab (`offenerEintrag`, 409). Bestand am 07.12.: **0** Releases mit beiden offenen Einträgen.

**Entschieden und gebaut: umhängen** (5.5) – in der Route, mit „Rückgängig" auf alte Art und Position (`PATCH` mit
`position`); im Spieldetail steht „Rückgängig" seither an der Meldung nach dem Umhängen. Verworfen: sperren (der
Nutzer wollte genau dieses Umhängen und musste es von Hand tun). Mitgebaut: `PlanRepository.anlegen` schreibt sein
Ereignis im selben Batch wie das INSERT (8.5, Befund vom 06.12.2026). Offen bleibt der Status beim Rückgängig eines nie
gestarteten Releases (5.5).

#### f1n – Ungespielte PS-Plus-Releases nicht in der Sammlung (gebaut)

**Entschieden** (07.12.2026): Ein Release zählt in der Sammlung nicht mit (wie ein Release, der nur
einen Wunsch trägt), wenn er **nur PS Plus** ist (keine Disc, keine Berechtigung außer `plus`) und
**nicht gespielt** – weder Spielzeit über 0 noch eine Trophäenliste. Ohne Wunsch-Bedingung. Die
Regel steht in Abschnitt 3 (`AUSSER_SAMMLUNG`), „nicht gespielt" einmal (`NICHT_GESPIELT`) und gilt
auch für die Backlog-Kandidaten (5.4): Dort schließt seither **jede** Trophäenliste aus, auch bei 0 %
(Entscheidung des Nutzers vom 07.12.2026, „gespielt" hat genau eine Definition), und der offene Wunsch
weiter (Regel „A", f1e-b). Keine Migration: Die Bedingung steht in `BACKLOG_KANDIDATEN`, die View
bleibt und ist allein nicht mehr die ganze Regel.

**Gemessen am 07.12.2026** (lesend, Bedingung aus dem Code): 162 Releases nur PS Plus, davon 147 gespielt, **15
ausgeblendet** (4 PS4, 11 PS5; alle mit offenem Wunsch, jeweils der einzige Release des Spiels).
Spielzeit allein reicht nicht: 20 gespielte Releases haben eine Trophäenliste, aber keine Spielzeit
(18 PS4, 1 PS5, 1 PS3). 3 Releases bleiben trotz offenem Wunsch, weil sie Spielzeit ohne Trophäe haben
(einmal 3 h 24, zweimal 24 min aus dem Juni 2016 – vermutlich Demos unter dem Titel des Spiels).
Backlog-Kandidaten: 2, keiner mit Spielzeit, keiner mit Liste bei 0 %. **Gelesene Zeilen** gegen die Produktion, vorher →
nachher: `PLATTFORM_SQL` 4 416 → 4 380, `STATUS_SQL` 2 461 → 2 470, `SPIELE_SQL` 1 501 → 1 540,
Zählung von `/api/games` 2 480 → 2 534, `BACKLOG_KANDIDATEN` 2 242 → 2 242. Alle Unterabfragen über
Index-Lookups, `psn_played_title` über `idx_played_release`, die Liste in `NICHT_GESPIELT` über
`idx_trophy_release`, der Wunsch weiter über `idx_plan_release`.

#### f1o – Cross-Gen-Kauf am vorhandenen Release (gebaut, „Weg 1")

**Befund (07.12.2026):** Sony meldet einen Cross-Gen-Kauf je Plattform. Hat das Spiel nur einen PS5-Release, landete
die PS4-Meldung unter „Käufe ohne Spiel" (18t-b), und ihre Übernahme legte einen zweiten Release an. Am 07.12. zwei
solche Fälle (am 29.11. übernommen): je ein PS4-Release mit nur der Kauf-Berechtigung – keine Trophäenliste, keine
Disc, keine Liste –, einer davon mit einem **Beta-Produkt** als `psn_product_id`. Von 7 Spielen mit PS4- und
PS5-Release haben die anderen 5 je Plattform eine eigene Trophäenliste und bleiben getrennt. **Sony führt PS4 und PS5
nie in einer gemeinsamen Trophäenliste** (0 von 432 Listen mit `PS4,PS5`; 4.1) – „eine Trophäenliste" taugt nicht
als Merkmal. Verworfen: Releases mit nur einer Trophäenliste zusammenlegen („Weg 2") – ein Zusammenführen mit
Rückgängig für zwei Fälle.

**Merkmal (gemessen 07.12.2026, lesend):** Beide PS4-Releases tragen als `psn_product_id` ein **PS5-Produkt**
(`PPSA…`), alle 47 übrigen PS4-Einträge in `psn_purchase_open` `CUSA…`. Die beiden anderen PS4-Releases mit `PPSA`
hat der Store-Lauf gesetzt (20j-e), ohne Berechtigung – f1o betrifft sie nicht. „Dieselbe Berechtigungs-Id" schied
aus (eine zugeordnete Kaufmeldung wird nirgends gespeichert), `platforms` ebenso (kennt nur die Store-Action).
**Entschieden** (Nutzer, 07.12.2026): das Präfix der Produkt-Id, keine Beta-Ausnahme, der Vermerk am Kauf des
PS5-Release. Die Regel steht in [7.7](07-7-ps-plus-gegen-kauf.md) – ausdrücklich **als Vermutung, gestützt auf
zwei Fälle**.

**Gebaut:** `istPs5Produkt` (`src/domain/psn-besitz.ts`), die Prüfung in `besitzSchritt` ohne zusätzlichen
D1-Aufruf, `digital_entitlement.auch_plattform` (Migration 0049, nur `ADD COLUMN`; eine Angabe je Kauf, in der
Sicherung, lebt so lange wie der Kauf – `psn_purchase_open` ist abgeleitet und nicht gesichert, an `release` stünde
sie auch ohne Kauf), Ereignis `berechtigung_geaendert` (8.5), die Zeile im Spieldetail (13.1) und `auchps4=` in der
Logzeile. Query-Pläne gegen die Produktion: Protokoll und UPDATE über `sqlite_autoindex_digital_entitlement_1`
(`release_id`, `source`), Release und Spiel über den Primärschlüssel.

**Altbestand:** Die Regel erreicht nur, was danach gelesen wird. Die beiden PS4-Releases (732 und 736) **löscht der
Nutzer nach dem Deploy** in der Anwendung. Danach erscheint unter „Käufe ohne Spiel" nichts wieder: Ihre Zeilen in
`psn_purchase_open` sind schon fort (der Wochenlauf nach der Übernahme fand das PS4-Release und löschte sie;
gemessen 07.12.: 0 Zeilen zeigen auf die beiden), und zum Titelschlüssel gibt es dann kein PS4-Release und genau ein
PS5-Release mit Kauf. **Der Wochenlauf am 13.12.2026 ist der erste Prüflauf:** Erwartet sind `auchps4=` mit zusammen
2, zwei Ereignisse `berechtigung_geaendert` und kein neuer Eintrag mit `PPSA` unter „Käufe ohne Spiel".

**Offen – Zurücknehmen** (CLAUDE.md, „Zuordnungen müssen korrigierbar sein"): Der Vermerk lässt sich in der
Oberfläche nicht zurücknehmen. Ein bloßes Löschen setzte der nächste Lauf wieder; ein haltbares „gilt nicht für
PS4" bräuchte eine Sperre, die der Lauf liest (etwa ein dritter Wert der Spalte oder die PS4-Kennung der Meldung),
eine Route mit Ereignis und ein Rückgängig – die Entscheidung liegt beim Nutzer. Bis dahin hilft ein von Hand
angelegtes PS4-Release: Dann greift die gewöhnliche Zuordnung, der Kauf landet dort, der Vermerk am PS5-Release
bleibt aber stehen.

#### Offen, klein (aus 16.4 übernommen)

- **„Rückgängig" für jeden Listenknopf im Spieldetail** (Entscheidung vom 07.12.2026): Heute hat dort nur das Umhängen aus f1m eines, ein gewöhnliches „Auf eine Liste" nicht. Eigener kleiner Nachtrag mit Bild vor dem Bau.
- [16-4-finale-stufen.md](16-4-finale-stufen.md) (16,0 KB) und [16-4-einstellungen.md](16-4-einstellungen.md) (15,4 KB) liegen über 15 KB und sind aufzuteilen.
