← [Inhaltsverzeichnis](README.md)

### 7.4 PSN Store-Preise (Stufe 21)

Die zweite Hälfte von Use Case 7: was ein Titel **neu digital** kostet, neben dem Gebrauchtpreis aus Stufe 20. Ohne sie ist die Kaufentscheidung einseitig – bei einem reinen Download-Titel gibt es gar keinen Preis, und bei allen anderen fehlt der Vergleichspunkt, gegen den „ab 12,77 € gebraucht" erst etwas bedeutet.

**Nicht vorziehbar** (Entscheidung des Nutzers vom 27.09.2026): Die Preisermittlung braucht eigene Planung, und der Abruf gehört ins PSN-Fenster – dieselbe Abhängigkeit wie 19b.

#### Welcher Endpunkt (gemessen am 02.10.2026)

Welcher Endpunkt es ist, ist gemessen – und die naheliegende Antwort war die falsche.

**GraphQL ist zu.** `web.np.playstation.com/api/graphql/v1/op` ist unauthentifiziert erreichbar, führt aber eine Allowlist: Ein unbekannter Hash antwortet `400 {"message":"Query … not whitelisted"}`, und ein mitgesendeter Query-Text ebenso. Die Hashes sind Apollo-APQ-Prüfsummen über den Query-Text aus Sonys Bundle und rotieren mit jedem Store-Deploy. Als Grundlage für einen Nachtlauf taugt das nicht.

**Die Produktseite trägt den Preis im HTML.** `store.playstation.com/de-de/product/<id>` liefert ihn serverseitig gerendert mit – ohne Anmeldung, ohne User-Agent. Er steht in einem `<script id="env:…" type="application/json">`-Block mit `{args, overrides, cache, translations}`; im `cache` liegen `Concept:`, `Product:` und `GameCTA:`. Gemessen an fünf Seiten liegt der Block bei Byte 56 975 bis 64 668 von 380 998 bis 1 407 018 – **5 bis 14 % der Seite**, und er selbst ist 3,2 bis 7,1 KB groß.

**Rechtlich ohne Vorbehalt:** Die `robots.txt` des Store sperrt genau zwei Pfade, `/chihiro-api/` und `/event/batch`. Die Produktseite ist nicht darunter – anders als bei rebuy, medimops und Geizhals, wo nach § 44b UrhG genau die Suche gesperrt ist, die man bräuchte (7.3). `web.np.playstation.com` liefert gar keine robots.txt (403 von Akamai).

#### Wie gelesen wird

Die Seite wird als **Strom** gelesen: Jeder vollständige Block wird geprüft, und sobald der richtige da ist, bricht der Leser ab (`reader.cancel()`). Gesucht wird dabei nur im neu angekommenen Teil, behalten nur der unverarbeitete Rest (`BlockStrom`, seit Stufe 18l; 16.2). Gemessen liest er damit **69 292, 81 920 und 69 167 Byte** statt 994 083, 923 747 und 1 407 018 – fünf bis neun Prozent. Die ganze Seite zu parsen wäre gegen die 10-ms-CPU-Grenze unvernünftig; eine Obergrenze von 256 KB fängt den Fall ab, dass Sony das Gerüst umbaut. Ein `Range`-Kopf hilft nicht: Sony beantwortet ihn mit der vollen Seite.

**Keine Rohablage** (Regel in CLAUDE.md): kleiner Abruf, Normalisierung ist Feldkopieren, jede Seite jederzeit wiederholbar – alle drei Merkmale fehlen.

#### Welches Produkt gewählt wird

Die drei Fallen der ersten Fassung, wie aus Concept-Id und Concept-Seite eine Produkt-Id wird und warum das Grundspiel bevorzugt wird: [07-4-store-produktwahl.md](07-4-store-produktwahl.md).

#### PS3 und Vita werden gar nicht erst gefragt

Für diese beiden Plattformen führt der Web-Store keine Produktseiten mehr; erreichbar sind sie nur noch an der Konsole. Der Schritt setzt den Befund deshalb **lokal, ohne einen einzigen Abruf** – weder IGDB noch den Store (`OHNE_WEBSTORE`, Nachtrag 21d). Gemessen am 03.10.2026 auf drei Wegen:

| Messung | Ergebnis |
|---|---|
| 30 reine PS3-Spiele der Sammlung → Concept-Id bei IGDB | 2 von 30 |
| Deren Concept-Seiten → Produkte mit PS3-Präfix | **0** – die Seiten führen nur PS4- und PS5-Fassungen |
| 20 reine Vita-Spiele → Concept-Id, davon mit Vita-Produkt | 2 von 20 → **0** |
| Drei echte PS3-Produkt-Ids direkt abgerufen (`EP9000-NPEA00412_00-MOVEFITBUND00001` u. a.) | **alle 302**, in `de-de` wie `en-us` |

Der Befund ist `plattform`, und die Oberfläche sagt „unbekannt" mit der Begründung. Das ist hier keine Lücke, sondern die Auskunft (Abschnitt 3). **Die Nachpflegeliste schliesst diese Plattformen zusätzlich aus**, auch wenn an einem Release noch ein `ohne_id` aus einem Lauf vor 21d steht: Eine Arbeitsliste mit unerledigbaren Posten wird nach zwei Wochen ignoriert – die Lehre aus den offenen Scans (9.3).

#### Zuschnitt und Takt

Gefragt wird **nicht die ganze Sammlung**: offene Absichten auf Wunsch- und Kaufliste, Backlog und To-Do **nur ohne eigene Disc** (Nachtrag 20j-f, Entscheidung des Nutzers vom 10.12.2026 – wer die Disc hat, braucht keinen Neupreis; ein gespieltes, aber nicht besessenes oder nur über Plus geliehenes Spiel schon) und Titel mit `physical_release_status = 'nein'`. **Ausgenommen sind Releases mit einer digitalen Berechtigung `source = 'kauf'`** (Entscheidung des Nutzers vom 02.10.2026): Die besitzt er dauerhaft, der Neupreis hilft dort so wenig wie bei einer Lücke. `plus` schließt nicht aus – ein Katalogtitel ist geliehen und kann morgen aus dem Katalog fallen. Gemessen am 02.10.2026 sind das **79 von 490 Releases**; 87 haben eine offene Absicht, acht davon sind gekauft. `physical_release_status = 'nein'` trägt heute **nichts** bei, weil der Wert ausschließlich vom Nutzer gesetzt wird und noch bei keinem Release steht (Abschnitt 3) – die Menge wächst, sobald Block B der Lückenansicht abgearbeitet ist. Bis 20j-f nahm der Code jeden offenen Listeneintrag; am 10.12.2026 fielen mit der Regel **21 Releases** weg (392 → 371 Ziele, alle mit Disc), neue kamen keine dazu – ihr letzter Store-Preis bleibt mit seinem Datum stehen. Ziel geblieben sind 8 Backlog-/To-Do-Releases ohne eigenes Exemplar, 3 davon nur über Plus.

**Takt: täglich**, wie der Gebrauchtpreis seit 20e, und hier mit mehr Grund: Store-Angebote laufen ab. Gemessen standen **18 von 57** Titeln gerade im Angebot, und ein Rabatt, den man zwei Tage später erfährt, ist keiner.

**Seit Stufe 20j läuft der Schritt als GitHub Action** (`.github/workflows/store.yml`) nach dem Muster der Markt-Action (7.3): täglich um **13:47 UTC mit Rückfall um 15:47** (Nachtrag 18r-b, Entscheidung des Nutzers vom 22.11.2026; bis dahin 20:47 / 22:47, Entscheidung vom 22.10.2026, verspätet im PSN-Fenster – [16.2](16-2-betriebswarnungen.md)), dazu `workflow_dispatch`, Service Token `github-store`, keine weiteren Secrets – der Store braucht kein Token, und ein abgelaufenes NPSSO legt die Preise nicht still. **Frist 12 Stunden** (`STORE_FRIST_STUNDEN`, vorher 20). Im Cron kostete ein Aufruf zu zehn Releases 29–103 ms CPU (16.2). **Der Schritt im PSN-Fenster ist seit dem 22.10.2026 abgeschaltet** (20j Teil B, `*/5 3-5`, bis dahin zehn Releases je Aufruf, höchstens vierzig Fremdanfragen), erst nach einem vollständigen, fehlerfreien Probelauf über `workflow_dispatch` (Entscheidung vom 22.10.2026): **um 16:47 UTC 79 geprüft in acht Portionen, 72 s, 76 Anfragen, 65 mit Preis, 14 im Angebot, 18 im Plus-Katalog, 14 ohne Preis, nichts übersprungen, 0 offen**; Stempel 16:47:42–16:48:43, keine Warnung. Mit ihm entfiel der Portions-Knopf in den Einstellungen; der Einzelabruf bleibt.

Die Action fragt den Store in Node (`storeLauf`, `src/sync/store-lauf.ts`); **wie ein Release geprüft wird, steht einmal** (`pruefeZiel`, `src/sync/store.ts`) und gilt auch für den Einzelabruf, der im Worker bleibt (21d). Ein Release kostet beim ersten Mal bis zu vier Anfragen (Concept plus bis zu drei Produktseiten), danach genau eine – in der Action seit 20j-d die Concept-Seite mit allen Fassungen statt der Produktseite, wenn eine Concept-Id da ist ([07-4-store-produktwahl.md](07-4-store-produktwahl.md)). Zum Auflösen wird dieselbe Concept-Seite je Lauf nur einmal geholt – bei einem Cross-Gen-Titel stehen PS4- und PS5-Release beide in der Lage –, die Fassungsliste einmal je Plattform, weil der Leser abbricht, sobald jede Fassung **dieser** Plattform einen Preis hat. Die Datenbank sieht die Action nie: Sie liest die Lage über `GET /api/sync/store/lage` (nur die fälligen Ziele, ein D1-Aufruf, eine Abfrage – keine Sammlung, weil an langsamen Standorten das Umwandeln der D1-Zeilen kostet, 16.2), holt fehlende Concept-Ids über `POST /api/sync/store/concepts`, je 40 Releases ein Aufruf (die IGDB-Zugangsdaten bleiben im Worker, 7.6), schreibt je **`STORE_JE_POST = 10`** über `POST /api/sync/store/ergebnisse` (höchstens 31 Anweisungen, Startwert) und vermerkt Beginn und Ausgang über `POST /api/sync/store/ausgang` (Bereiche `store_begonnen`, `store`, `store_geprueft`; Warnungen in [16-2-betriebswarnungen.md](16-2-betriebswarnungen.md)). Was nicht lesbar war oder nicht antwortete, bleibt ungestempelt und ist beim nächsten Lauf wieder fällig. Das Log der Action ist öffentlich und enthält nur Zahlen.

Der Stand steht je Zeile in `release.store_geprueft_am`, nicht als Marke in `app_setting`. Damit gibt es den Fehlerfall aus 18e hier nicht: Ein abgebrochener Lauf lässt die ungeprüften Releases ungestempelt, Erfolg und Fehler können keine gemeinsame Marke hinterlassen, weil es keine gibt.

**Lesekosten der Action** (gemessen als Route gegen 430 Listen, `test/lesekosten.spec.ts`): seit 20j-f (Bestand mit Backlog und To-Do mit und ohne Disc) Lage 572 Zeilen mit 85 Zielen, im Leerlauf 383; eine Portion zu zehn Preisen 100 in zwei D1-Aufrufen; der Ausgang 804, im Leerlauf 712 – rund 90 Zeilen davon kostet das Entdoppeln der drei `UNION`-Teile. In der Produktion las die Auswahl am 22.10.2026 349 Zeilen für 79 Ziele und 192 im Leerlauf, die Zählung am 10.12.2026 vor 20j-f 997 Zeilen (392 Ziele), danach 1 300 (371 Ziele); Plan über `idx_plan_offen` und `idx_physical_copy_release`. Im Cron las ein Aufruf 791 Zeilen (341 Auswahl, je zwei für Protokoll und Verlauf eines Releases, 430 für den offenen Zähler).

**Die Auswahl kostete erst den Leerlauf** (Nachtrag 21b, Migration 0032). Die erste Fassung fragte `EXISTS (plan_entry …) OR physical_release_status = 'nein'`. Mit Arbeit war das die billigste Form – 90 Zeilen –, im Leerlauf die teuerste: Weil `physical_release_status` keinen Index trägt, musste SQLite jede der 430 Zeilen anfassen, nur um festzustellen, dass keine fällig war. Der Schritt läuft aber in **jedem** der 36 Aufrufe des PSN-Fensters, und damit stieg dessen Leerlauf von 15 auf 445 gelesene Zeilen und die Nacht um rund 15 000 Zeilen – genau die Art Zuwachs, die Stufe 18e klein gemacht hatte.

Die Zielmenge kommt jetzt als CTE aus zwei Index-Lookups: `plan_entry` liefert seine offenen Einträge, ein **Teilindex** `idx_release_nur_digital` die rein digitalen Releases. Der Teilindex passt hier besser als ein gewöhnlicher: Er enthält nur die Zeilen mit `'nein'` – heute keine einzige –, und ein Index über drei Werte bräuchte dieselbe Arbeit. Gemessen:

| Fassung | mit Arbeit | im Leerlauf | je Nacht |
|---|---|---|---|
| `OR` (erste) | 90 | 430 | 12 760 |
| `IN` + `UNION` | 431 | 4 | 3 560 |
| CTE (gebaut) | 341 | 4 | 2 840 |

Der Leerlauf überwiegt: Der Schritt arbeitet an rund acht der 36 Aufrufe, in den übrigen 28 stellt er nur fest, dass nichts zu tun ist. Deshalb misst `test/lesekosten.spec.ts` seit 21b auch den **Leerlauf** jeder Cron-Abfrage, nicht nur die Fassung mit Arbeit ([lehren.md](../lehren.md)).

**Was dasteht, wenn kein Preis zu holen ist** – die sieben Befunde von `store_befund`, die
Nachpflegeliste an der Glocke und die drei dafür geprüften und verworfenen Ersatzquellen –
und **was der Nutzer sieht**: [07-4-store-befunde.md](07-4-store-befunde.md).
