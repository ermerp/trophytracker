← [Inhaltsverzeichnis](README.md) · [16.4 finale Stufen](16-4-finale-stufen.md)

## 16. Umsetzungsreihenfolge – Nachträge f1m bis f1p (geplant am 07.12.2026)

Teil der finalen Stufe 1 ([16-4-sammlung-finalisieren.md](16-4-sammlung-finalisieren.md)). Drei Nachträge aus Beobachtungen des
Nutzers vom 07.12.2026, alle entschieden ([entscheidungen.md](../entscheidungen.md), 07.12.2026). **Reihenfolge:**
f1m, f1n, f1o – je ein Branch, alle drei **deployt am 07.12.2026** und in der Produktion geprüft (Abschnitte unten). Dazu f1p, gebaut auf `stufe-f1p-wunsch-erfuellt`, noch nicht gemergt.

#### f1m – To-Do und Backlog: umhängen statt doppelt (deployt am 07.12.2026)

**Deployt** mit Merge `c005ff4`: Asset-Hash geprüft, Listen antworten (To-Do 4 auf Positionen 1–4, Backlog 33), 0 Releases mit beiden offenen Einträgen. Umhängen selbst in der Produktion nicht ausgelöst (schriebe Nutzerdaten).

**Befund (07.12.2026, Protokoll):** Ein Release stand zugleich auf To-Do und im Backlog – erst To-Do (`am_spielen`),
zwei Minuten später über „Auf eine Liste" ins Backlog (`pausiert`); der To-Do-Eintrag blieb offen, bis der Nutzer ihn
von Hand entfernte. **Ursache:** `ListenTafel` sperrte nur dieselbe Art, `POST /api/plans` lehnte nur einen doppelten
Eintrag derselben Art ab (`offenerEintrag`, 409). Bestand am 07.12.: **0** Releases mit beiden offenen Einträgen.

**Entschieden und gebaut: umhängen** (5.5) – in der Route, mit „Rückgängig" auf alte Art und Position (`PATCH` mit
`position`); im Spieldetail steht „Rückgängig" seither an der Meldung nach dem Umhängen. Verworfen: sperren (der
Nutzer wollte genau dieses Umhängen und musste es von Hand tun). Mitgebaut: `PlanRepository.anlegen` schreibt sein
Ereignis im selben Batch wie das INSERT (8.5, Befund vom 06.12.2026). Offen bleibt der Status beim Rückgängig eines nie
gestarteten Releases (5.5).

#### f1n – Ungespielte PS-Plus-Releases nicht in der Sammlung (deployt am 07.12.2026)

**Deployt** mit Merge `fcdfa8d`: `/api/stats` 451 Spiele, 465 Releases (PS4 267, PS5 67), `nicht_gespielt` 12; Backlog-Kandidaten 2 – wie vor dem Deploy gemessen.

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

#### f1o – Cross-Gen-Kauf am vorhandenen Release (deployt am 07.12.2026, „Weg 1")

**Deployt** mit Merge `d1e6a76`: Sicherung vor Migration 0049 vollständig (36 995 INSERT-Zeilen), 0049 angewendet, beide Spalten an allen 254 Berechtigungen leer. Die Releases 732 und 736 hat der Nutzer am 07.12. gelöscht; ihre Spiele haben je nur den PS5-Release mit Kauf, 0 offene PS4-Käufe mit `PPSA`. **Prüflauf:** Wochenlauf am 13.12.2026, auszuwerten am 14.12. (`auchplattform=2`, zwei Ereignisse `berechtigung_geaendert`, nichts Neues unter „Käufe ohne Spiel").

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
**Entschieden** (Nutzer, 07.12.2026): das Präfix der Produkt-Id, für **jede Kombination** von Plattformen, mit einer
Präfixtabelle nur aus Gemessenem (`CUSA`, `PPSA`; PS3 und Vita offen), streng „genau ein Release auf der
Produktplattform, und der trägt den Kauf", keine Beta-Ausnahme, der Vermerk am Kauf, zurücknehmbar per Knopf. Die
Regel steht in [7.7](07-7-ps-plus-gegen-kauf.md) – ausdrücklich **als Vermutung, gestützt auf zwei Fälle**.

**Gebaut:** `plattformDesProdukts` (`src/domain/psn-besitz.ts`), die Prüfung in `besitzSchritt` ohne zusätzlichen
D1-Aufruf, `digital_entitlement.auch_plattform` und `auch_plattform_nein` (Migration 0049, nur `ADD COLUMN`, ohne
CHECK – gemessen, Abschnitt 3; eine Angabe je Kauf, in der Sicherung, lebt so lange wie der Kauf –
`psn_purchase_open` ist abgeleitet und nicht gesichert, an `release` stünde sie auch ohne Kauf), Ereignis
`berechtigung_geaendert` (8.5), die Zeile mit „gilt nicht für …" und „Rückgängig" im Spieldetail (13.1),
`PUT /api/digital-entitlements/:id/auch-plattform` (12) und `auchplattform=` in der Logzeile.

**Altbestand:** Die Regel erreicht nur, was danach gelesen wird. Die beiden PS4-Releases (732 und 736) **löscht der
Nutzer nach dem Deploy** in der Anwendung. Danach erscheint unter „Käufe ohne Spiel" nichts wieder: Ihre Zeilen in
`psn_purchase_open` sind schon fort (der Wochenlauf nach der Übernahme fand das PS4-Release und löschte sie;
gemessen 07.12.: 0 Zeilen zeigen auf die beiden), und zum Titelschlüssel gibt es dann kein PS4-Release und genau ein
PS5-Release mit Kauf. **Der Wochenlauf am 13.12.2026 ist der erste Prüflauf:** Erwartet sind `auchplattform=` mit
zusammen 2, zwei Ereignisse `berechtigung_geaendert` und kein neuer Eintrag mit `PPSA` unter „Käufe ohne Spiel".

**Offen, klein:** Nach dem Neuladen zeigt das Spieldetail eine Ablehnung nicht mehr an – „Rückgängig" gibt es nur an
der Meldung direkt danach. Wer sie später aufheben will, hat heute keinen Weg in der Oberfläche.

#### f1p – Wunsch erfüllt nur durch Disc oder sicher digital; leere Releases (deployt am 07.12.2026)

**Deployt** mit Merge `129eef2` (keine Migration, Sicherung geprüft): Produktion danach 462 statt 464 Releases in der Sammlung (PS3 106, PS5 66), 6 offene Käufe, 304 offene Wünsche, nichts von der neuen Regel erledigt. Die beiden leeren Releases hat der Nutzer am 07.12. gelöscht.

Zwei Entscheidungen des Nutzers vom 07.12.2026 ([entscheidungen.md](../entscheidungen.md)):

**A. Wann Wunsch und Kauf erfüllt sind** – die Regel steht in Abschnitt 5: Disc immer, digital nur bei Disc-Fassung `nein` mit Kauf oder mit PS Plus an einem gespielten Release. Anlass: `absichtenErledigen` erledigte bei **jeder** Berechtigung, auch PS Plus, und widersprach damit 5 und 7.7. Die Regel ist SQL in `src/db/erfuellt.ts` (`ERFUELLT_DURCH`, `DIGITAL_ERFUELLT`), jeder Weg zu „erfüllt" nimmt sie von dort. Vor dem Bau lesend gemessen: 6 erledigte Wünsche und 2 erledigte Käufe, alle durch eine Disc; **kein** Release auf `nein`, also erledigt der erste Sync-Lauf nichts (Liste leer). Der Sync legt das Erledigen in den Schreib-Batch der Kaufliste-Seite – ein D1-Aufruf weniger, Zahlen in 7.7.

**B. Leere Releases** – zwei Ursachen, zwei Korrekturen:

1. `AUSSER_SAMMLUNG` ließ einen Release ohne Berechtigung in der Sammlung, solange kein Wunsch daran hing. Jetzt fällt auch der **leere** Release heraus (Abschnitt 3). Lesend gemessen: Sammlung 464 → 462 Releases (PS3 107 → 106, PS5 67 → 66), heraus fallen genau 702 und 751, `PLATTFORM_SQL` liest unverändert 4 372 Zeilen. Lesekosten im Testbestand (59 leere Releases statt 2): Sammlung nach Wertung 4 928 → 5 037 (Grenze 5 000 → 5 300), Dashboard-Zählungen ±20.
2. `waiseAufraeumen` hielt einen Release mit jedem gesetzten Physisch-Status, auch einem `ja` von IGDB (Befund: Release 702, IGDB-`ja` am 28.11., Wunsch gelöscht am 07.12.). Jetzt hält nur `physical_source = 'manuell'` (Abschnitt 5). Die beiden Releases bleiben im Bestand; löschen kann der Nutzer sie im Spieldetail (Punktmenü des Release → „Release löschen", oder Kopf → „Spiel löschen"), erreichbar über „Änderungen" in den Werkzeugen.

**Entschieden, nicht gebaut** (Entscheidungen des Nutzers vom 07.12.2026):

- **Später gespielt** – bleibt so: Bekommt ein Release mit PS Plus und `nein` erst danach eine Trophäenliste (Normalisierung, Zuordnung) oder Spielzeit, erledigt das nichts. Im Cron kostete es zwei Anweisungen mehr in jedem Schreib-Batch der Normalisierung und der Spielzeit (36 Aufrufe je Nacht) für einen Fall, den es heute nicht gibt (kein Release auf `nein`); der Wunsch wird erledigt, sobald der Nutzer `nein` setzt oder ihn von Hand erledigt. Ein Bau ginge über `PlanRepository.erfuelltAnweisungen` mit `DIGITAL_ERFUELLT`.
- **Cross-Gen-Vermerk** – zählt nicht: Ein Kauf mit `auch_plattform` (f1o) erfüllt keinen Wunsch am Release der anderen Plattform; es zählt nur die `kauf`-Zeile am Release selbst.
- **„übernehmen" in „Käufe ohne Spiel"** – bestätigt: Der neue Release steht auf `unbekannt`, deshalb erledigt das Übernehmen keinen Wunsch, bis der Nutzer `nein` setzt.

**Offen, nicht geplant:**

- **Erinnerung an unbelegte Disc-Fassung** (Idee des Nutzers vom 07.12.2026): Die Glocke erinnert an Releases, deren Disc-Fassung seit über 30 Tagen nicht belegt ist. Eine ähnliche Frist kennt nur der IGDB-Schritt (7.6: `unbekannt` wird nach 30 Tagen erneut geprüft, `physical_checked_at`); die Betriebswarnungen (16.2) rechnen in Stunden (30 h für Markt und Store), nicht in Tagen. Nicht entschieden, nicht geplant.

#### f1q – verworfener Wunsch nimmt PS-Plus-Release aus den Backlog-Kandidaten (deployt am 07.12.2026)

**Anlass** (ein Fall am 07.12.2026): Ein nur über PS Plus besessener, nie gespielter Release fiel seit f1e-b wegen seines offenen Wunsches aus den Kandidaten; nach dem Verwerfen stand er in der Glocke. **Regel** (Entscheidung des Nutzers vom 07.12.2026, steht in 5.4): Ein verworfener Wunsch am selben Release nimmt ihn heraus, solange `nur_plus` gilt; Disc oder Kauf machen ihn wieder zum Kandidaten. Nur `BACKLOG_KANDIDATEN`, keine Migration. **Lesekosten** (Testbestand um 5 Plus- und 5 Disc-Releases mit verworfenem Wunsch erweitert): Route 2 364 Zeilen, ohne f1q 2 359, vorher im alten Bestand 2 339 (Grenzen 3 000/3 200 unverändert).

#### Durchsicht der Wünsche gegen neuere Fassungen (07.12.2026, nur gelesen)

Einmalig, kein Bau (Wunsch des Nutzers): 304 offene Wünsche gegen IGDB (Plattformen des Spiels, `remakes`, `remasters`, `ports`) und für die Treffer gegen eBay mit dem Abgleich des Marktlaufs (`angeboteFuer`, Plattform PS5 und PS4). Gegen den eigenen Bestand: 0 Wünsche, deren Spiel auf einem anderen Release besessen wird, 0 Spiele mit zwei Wünschen. IGDB: 21 Wünsche, deren Spiel IGDB auch auf einer höheren Plattform führt (meist Upgrade, keine eigene Disc), 7 mit Remaster oder Remake auf höherer Plattform. Der Nutzer hat in der Anwendung umgestellt oder verworfen. Eine Abfrage der IGDB-Beziehungen im Prüfbericht ist damit nicht nötig, solange keine neuen Wünsche dazukommen.

- **Befund „PS4/PS5":** erledigt mit Nachtrag f1t am 10.12.2026 – für PS5 zählt eine Doppelangabe mit PS4 weder als Preis noch als Beleg ([7.3](07-3-ebay.md), [Befund 8](16-4-pruefbericht.md)).
- **„Kein Angebot" ist kein „nur digital":** Drei Wünsche ohne jedes Angebot in beiden Plattformen – einer davon hat eine seltene PS4-Disc (vom Nutzer auf `ja` gesetzt), zwei führt der Store nur für PS4. Die zwei sind Kandidaten für `nein` in der Prüfphase; die Sammelaktion für Block B muss das Herausnehmen leicht machen.

#### Offen, klein (aus 16.4 übernommen)

- **„Rückgängig" für jeden Listenknopf im Spieldetail** (Entscheidung vom 07.12.2026): Heute hat dort nur das Umhängen aus f1m eines, ein gewöhnliches „Auf eine Liste" nicht. Eigener kleiner Nachtrag mit Bild vor dem Bau.
- **Suche in Lücken** – gebaut als Nachtrag f1s am 10.12.2026 ([13.1](13-1-ansichten.md)).
- **Nachtrag f1z – Plattform eines Release umstellen** (Reihenfolge vom 10.12.2026: nach f1y) bei geteilter Trophäenliste, nur auf eine Plattform, die Sony für die Liste nennt, Status und Verlauf bleiben (Befund vom 10.12.2026, [7.2](07-2-matching.md)); heute nur über Löschen, das den Status mitnimmt. Gezählt am 10.12.2026: 31 Trophäenlisten nennen mehrere Plattformen; die 23, die PS4 nennen, stehen alle auf PS4, 15 davon mit Spielzeit (also auf PS4 gespielt), 8 ohne. Belegt falsch ist eine: zuletzt gespielt 06/2014, die PS4-Fassung erschien 12/2017. Vor dem Bau die vollständige Liste vorlegen; eine Regel daraus ist nicht entschieden.
- **Code an eine Disc ohne Code hängen** (Reihenfolge vom 10.12.2026: nach f1z): Der Scanner sperrt ein Release mit Disc („steht schon im Regal"), auch wenn die Disc keinen Code trägt – so am 10.12.2026 bei der Doppelbox aus f1x, gelöst durch Löschen und Neuscannen. Am 10.12.2026 trugen 11 Discs keinen Code, 5 davon seit dem Scanner (28.11.).
- **Lesekosten-Messung wackelt:** `test/lesekosten.spec.ts` (Feed Handy gegen Desktop) las am 10.12.2026 einmal in der vollen Suite 926 statt 940 Zeilen; allein und im zweiten Lauf grün. Ursache offen.
- [16-4-einstellungen.md](16-4-einstellungen.md) (15,4 KB) liegt über 15 KB und ist aufzuteilen; `16-4-finale-stufen.md` ist am 10.12.2026 aufgeteilt ([16-4-sammlung-finalisieren.md](16-4-sammlung-finalisieren.md)).
