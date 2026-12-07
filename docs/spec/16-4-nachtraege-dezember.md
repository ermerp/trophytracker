← [Inhaltsverzeichnis](README.md) · [16.4 finale Stufen](16-4-finale-stufen.md)

## 16. Umsetzungsreihenfolge – Nachträge f1m bis f1o (geplant am 07.12.2026)

Teil der finalen Stufe 1 ([16-4-finale-stufen.md](16-4-finale-stufen.md)). Drei Nachträge aus Beobachtungen des
Nutzers vom 07.12.2026, alle entschieden ([entscheidungen.md](../entscheidungen.md), 07.12.2026). **Reihenfolge:**
f1m, f1n, f1o – je ein Branch. Nicht vorab gebaut.

#### f1m – To-Do und Backlog: umhängen statt doppelt (geplant)

**Befund (07.12.2026, Protokoll):** Ein Release stand zugleich auf To-Do und im Backlog – erst To-Do (`am_spielen`),
zwei Minuten später über „Auf eine Liste" ins Backlog (`pausiert`); der To-Do-Eintrag blieb offen, bis der Nutzer ihn
von Hand entfernte. Gegen 5.5: To-Do heißt `am_spielen`, Backlog `pausiert`, beides zugleich gibt es nicht.
**Ursache:** `ListenTafel` (Spieldetail) sperrt nur dieselbe Art, `POST /api/plans` lehnt nur einen doppelten Eintrag
derselben Art ab (`offenerEintrag`, 409). Die Sperre aus Abschnitt 5 („gesperrt, solange ein offener `todo`- oder
`backlog`-Eintrag hängt") galt nur für die älteren Knöpfe. Bestand am 07.12.: **0** Releases mit beiden offenen Einträgen.

**Entschieden: umhängen.** Wer To-Do wählt, während Backlog offen ist (und umgekehrt), hängt den vorhandenen Eintrag
um – Notiz und Favorit bleiben, To-Do ans Ende –, wie es die Bewertung über `listeNachStatus` schon tut (5.5). Die
Route prüft das selbst, nicht nur die Tafel; „Rückgängig" stellt die alte Art samt Position wieder her. Verworfen:
sperren (der Nutzer wollte genau dieses Umhängen und musste es von Hand tun).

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

#### f1o – Cross-Gen-Kauf am vorhandenen Release (geplant, „Weg 1")

**Befund (07.12.2026):** Sony meldet einen Cross-Gen-Kauf je Plattform. Hat das Spiel nur einen PS5-Release, landet
die PS4-Meldung unter „Käufe ohne Spiel" (18t-b), und ihre Übernahme legt einen zweiten Release an. Am 07.12. zwei
solche Fälle (am 29.11. übernommen): je ein PS4-Release mit nur der Kauf-Berechtigung – keine Trophäenliste, keine
Disc, keine Liste –, einer davon mit einem **Beta-Produkt** als `psn_product_id`. Von 7 Spielen mit PS4- und
PS5-Release haben die anderen 5 je Plattform eine eigene Trophäenliste und bleiben getrennt.

**Sony führt PS4 und PS5 nie in einer gemeinsamen Trophäenliste** (0 von 432 Listen mit `PS4,PS5`; Abschnitt 4.1
nennt die gemessenen Kombinationen) – „eine Trophäenliste" taugt deshalb nicht als Merkmal.

**Entschieden: Weg 1.** Eine Kaufmeldung, deren Produkt laut Store beide Plattformen abdeckt (`platforms`, 20j-e) und
deren Spiel auf der anderen Plattform schon einen Release mit Kauf hat, gilt als erfasst: kein Eintrag unter „Käufe
ohne Spiel", kein neuer Release; das Spieldetail nennt beide Plattformen am vorhandenen Release. Das Merkmal für
„derselbe Kauf" (dieselbe Berechtigungs-Id auf beiden Plattformen oder `platforms`) wird **vor** dem Bau gemessen und
als Liste vorgelegt. Den Altbestand räumt der Nutzer in der Anwendung auf (Release löschen); vorher prüfen, ob die
Meldung danach wieder unter „Käufe ohne Spiel" erschiene. Verworfen: Releases mit nur einer Trophäenliste
zusammenlegen („Weg 2") – ein Zusammenführen mit Rückgängig für zwei Fälle.

#### Offen, klein (aus 16.4 übernommen)

- `PlanRepository.anlegen` schreibt das Ereignis in einem zweiten Aufruf nach dem INSERT statt im selben Batch (gegen
  8.5, Befund vom 06.12.2026, betrifft jeden Weg über `POST /api/plans`) – passt zu f1m, das dieselbe Route anfasst.
- [16-4-finale-stufen.md](16-4-finale-stufen.md) (16,0 KB) und [16-4-einstellungen.md](16-4-einstellungen.md) (15,4 KB) liegen über 15 KB und sind aufzuteilen.
