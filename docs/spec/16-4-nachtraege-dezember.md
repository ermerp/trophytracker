← [Inhaltsverzeichnis](README.md) · [16.4 finale Stufen](16-4-finale-stufen.md)

## 16. Umsetzungsreihenfolge – Nachträge f1m bis f1o (geplant am 07.12.2026)

Teil der finalen Stufe 1 ([16-4-finale-stufen.md](16-4-finale-stufen.md)). Drei Nachträge aus Beobachtungen des
Nutzers vom 07.12.2026, alle entschieden ([entscheidungen.md](../entscheidungen.md), 07.12.2026). **Reihenfolge:**
f1m, f1n, f1o – je ein Branch. Nicht vorab gebaut.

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

#### f1n – Ungespielte PS-Plus-Releases nicht in der Sammlung (geplant)

**Entschieden:** Ein Release zählt in der Sammlung nicht mit (wie heute ein Release, der nur einen Wunsch trägt, 12),
wenn er **nur PS Plus** ist (keine Disc, keine Berechtigung außer `plus`) und **nicht gespielt**. **Gespielt** heißt:
Spielzeit über 0 (`psn_played_title.play_duration_s`) **oder** eine Trophäenliste. Ohne Wunsch-Bedingung.
Die Definition steht an **einer** Stelle und gilt auch für die Backlog-Kandidaten (5.4): Dort kommt die Spielzeit
als Ausschluss dazu, der offene Wunsch schließt weiter aus (Regel „A", f1e-b).

**Gemessen am 07.12.2026** (lesend): 162 Releases nur PS Plus, davon 147 gespielt nach dieser Definition, **15
ausgeblendet** (4 PS4, 11 PS5; alle mit offenem Wunsch, jeweils der einzige Release des Spiels). Spielzeit allein
reicht nicht: 20 gespielte Releases haben eine Trophäenliste, aber keine Spielzeit (18 PS4, 1 PS5, 1 PS3 – PS3 und
Vita erhebt Sony gar nicht, 7.7). 3 Releases bleiben trotz offenem Wunsch, weil sie Spielzeit ohne Trophäe haben
(einmal 3 h 24, zweimal 24 min aus dem Juni 2016 – vermutlich Demos unter dem Titel des Spiels). Backlog-Kandidaten
am 07.12.: 2, keiner mit Spielzeit – die Regel ändert dort heute nichts.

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

- **„Rückgängig" für jeden Listenknopf im Spieldetail** (Entscheidung vom 07.12.2026): Heute hat dort nur das Umhängen aus f1m eines, ein gewöhnliches „Auf eine Liste" nicht. Eigener kleiner Nachtrag mit Bild vor dem Bau.
- [16-4-finale-stufen.md](16-4-finale-stufen.md) (16,0 KB) und [16-4-einstellungen.md](16-4-einstellungen.md) (15,4 KB) liegen über 15 KB und sind aufzuteilen.
