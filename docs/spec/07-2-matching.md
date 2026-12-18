← [Inhaltsverzeichnis](README.md)

### 7.2 Das Matching-Problem

PSN-Trophäentitel lassen sich nicht zuverlässig automatisch auf Releases abbilden: abweichende Editionsnamen, regionale Varianten mit eigener `npCommunicationId`, Cross-Gen-Titel mit geteilter Trophäenliste, Spiele mit mehreren Listen.

**Kein vollautomatisches Matching bauen.** Stattdessen:

1. Vorschlag per normalisiertem Titelvergleich (`src/domain/titel.ts`): Kleinschreibung, Diakritika
   gefaltet, Markenzeichen und Sonderzeichen entfernt, Editions- und Listenzusätze abgeschnitten
2. Eindeutiger Treffer mit hoher Ähnlichkeit → automatisch zuordnen. Konkret: **genau ein** Release,
   dessen Spiel denselben Titelschlüssel trägt und dessen Plattform in der Liste vorkommt, und das
   noch keine Liste trägt. Zwei Kandidaten bedeuten, dass die Entscheidung dem Nutzer gehört
3. Alles andere landet in "nicht zugeordnet"
4. Eigene Oberfläche zum Zuordnen, inklusive Anlegen von Spiel und Release aus dem Trophäeneintrag heraus
5. Einmal gesetzte Zuordnungen sind dauerhaft und werden nie automatisch überschrieben.
   `matched_source` hält fest, ob sie automatisch entstand oder vom Nutzer gesetzt wurde

**Gruppierung.** Trophäenlisten mit gleichem Titelschlüssel werden als *ein* Spiel mit je einem
Release vorgeschlagen – GTA V mit seinen drei Listen wird ein `game` mit drei `release`-Zeilen.
Beanspruchen zwei Listen dieselbe Plattform, werden sie **getrennt** vorgeschlagen: `UNIQUE
(game_id, platform, edition, region)` ließe das nicht zu, und meist sind es tatsächlich
verschiedene Spiele. In den echten Daten trifft es „Call of Duty Modern Warfare" (2019) und
„Call of Duty: Modern Warfare Remastered" (2016), die der Editionsfilter zusammenzieht.

**Geteilte Listen.** 33 der 431 Listen gelten für mehrere Plattformen (`PS3,PSVITA,PS4`). Sony
teilt dort den Fortschritt: Es gibt einen Wert und ein mögliches Platin, und die Antwort verrät
nicht, wo gespielt wurde – eine Plattform je Trophäe liefert Sony auch nicht. Daraus entsteht
**ein** Release, vorausgewählt die neueste Plattform in der Rangfolge PS5, PS4, PS3, Vita
(`neuestePlattform`). Ein Release steht für das eigene Exemplar, die Trophäenliste für Sonys
Zählung; beide Releases anzulegen würde Besitz behaupten, den es vielleicht nicht gibt.

*Die Vorauswahl trifft fast immer* (gemessen 10.12.2026): 28 geteilte Listen nennen PS4, alle
standen auf PS4; 20 davon haben eine zugeordnete PS4-Spielzeit, 8 nicht. Von diesen 8 waren
laut Nutzer 6 auf PS4 gespielt, 1 auf allen drei Plattformen (bleibt PS4) und 1 auf PS3 (OKAMI
HD) – die Vorauswahl lag also bei 27 von 28 richtig. **Fehlende PS4-Spielzeit ist kein
Gegenbeleg:** Sonys Liste der gespielten Titel führt manche auf PS4 gespielten Spiele gar nicht
(Abruf vollständig paginiert, reicht bis 11/2013). Ein Signal geben die Einzeltrophäen nur, wenn
ihr `earned_at` vor dem Erscheinen der jüngeren Fassung liegt (OKAMI HD: Trophäen 04–06/2014,
PS4-Fassung 12/2017). Die Rangfolge stellt PS3 vor die jüngere Vita: Von den drei
`PS3,PSVITA`-Listen waren zwei auf der Vita gespielt; am 10.12.2026 standen zwei auf der Vita und
eine auf PS3. **Die Rangfolge und die automatische Zuordnung bleiben** (Entscheidungen des
Nutzers vom 10.12.2026): Künftig kommen PS3-Spiele dazu, keine für die Vita; kein Altbestand
wird automatisch umgestellt.

**Plattform umstellen per Umzug** (Nachtrag f1z, Entscheidung des Nutzers vom 10.12.2026 –
Weg B): `POST /api/releases/:id/plattform` im Punktmenü des Release, nur bei einer Liste, die
mehrere der vier Plattformen nennt, und nur auf eine davon (`PlattformumzugRepository.plattformUmstellen`).
`release.platform` ändert sich **nie**; stattdessen zieht, was zur Bewertung gehört, auf das
Release der Zielplattform desselben Spiels:

- **zieht um:** alle Trophäenlisten des Release, `play_status`, To-Do- und Backlog-Einträge
  (offen wie erledigt, Position unverändert), `review_queue`, `ohne_besitz_vermerk` und die
  digitalen Berechtigungen **von Hand** (`herkunft='nutzer'`). Status und Listeneintrag ziehen gemeinsam – die Kopplung (5.5) bleibt
  gewahrt, ohne über `kopplung.ts` zu laufen.
- **bleibt am alten Release**, weil es für dessen Plattform gilt: offener Wunsch und Kauf
  (`plan_entry` `wunsch`/`kauf`), `market_offer`, `market_offer_verworfen`, `price_snapshot`,
  `preis_alarm`, Store-Spalten, Disc-Fassung, `ean_mapping`, `disc_hinweis`, die **von PSN
  erkannten Berechtigungen** (`herkunft='psn'` – Sony meldet sie für diese Plattform, und der
  Wochenlauf ordnet nach Titel und Plattform zu; Entscheidung vom 10.12.2026), Sonys Spielzeit
  (`psn_played_title`), `psn_purchase_open`, `wishlist_import_line` und der Verlauf.
- **Ziel-Release:** das der Plattform mit gleicher Edition und Region; trägt es schon Liste,
  Status, Prüfliste, Vermerk, einen offenen To-Do-/Backlog-Eintrag oder eine Berechtigung
  derselben Quelle wie eine umziehende, antwortet die Route `409`. Fehlt es, entsteht es im selben Batch
  (`unbekannt`, Ereignis `release_angelegt` „durch Umstellen").
- **Abgelehnt** (`409`): ein altes Release mit Disc – sie gilt für seine Plattform – und eine
  Plattform, die Sony für die Liste nicht nennt; `400` für die eigene oder eine fremde Plattform.
- Das alte Release wird **nicht** gelöscht, auch nicht als Waise (f1p); das tut der Nutzer mit
  dem Löschknopf. Meldet Sony dort Spielzeit, bleibt es als gespielt in der Sammlung (3).
- **Rückgängig** (`POST /api/releases/:id/plattform/rueckgaengig`) zieht genau die Zeilen
  zurück, die die Antwort des Umzugs nennt, und löscht ein durch den Umzug angelegtes Ziel, wenn
  es danach nichts mehr trägt – belegt durch sein Ereignis, nicht durch eine Angabe des Aufrufers.
- **Hinweis an der Wahl:** nur, was Sony meldet („Sony meldet 7,4 h auf PS4",
  `frontend/src/plattformumzug.ts`); meldet Sony nichts, steht nichts da, für PS3 und Vita
  ohnehin nicht (7.7).

**Getrennte Listen sind unabhängig.** Hotline Miami 2 hat eine PS5-Liste bei 82 % und eine
`PS3,PSVITA,PS4`-Liste bei 3 %. Mehrfaches Platin ist damit möglich und wird getrennt geführt.

**Die Trophäenstruktur ist ein Signal, kein Beweis.** Ein portiertes Spiel behält seine Liste, ein
Remake bekommt eine neue. Gemessen an der Sammlung trennt das zuverlässig: Shadow of the Colossus
PS3 18/6/6/1 gegen PS4 25/7/5/1, Uncharted PS3 36/8/3/1 gegen PS4 41/8/4/1 — jeweils verschiedene
Spiele. Aber GTA V hat PS3 47/8/3/1 und PS4/PS5 59/15/3/1, weil die neueren Fassungen
Online-Trophäen brachten, und ist trotzdem ein Spiel. Abweichungen erzeugen deshalb einen
**Hinweis**, keine Trennung.

**„Remastered" und „Remake" werden nicht abgeschnitten**, Editionszusätze schon. Grund aus den
Daten: 20 Titel tragen „Remastered" und sind eigenständige Spiele mit eigener Liste. Dagegen haben
„BioShock Infinite" (PS3) und „BioShock Infinite: The Complete Edition" (PS4) exakt dieselbe
Struktur 55/24/1/1 — dasselbe Spiel mit DLC.

**Zuordnungen sind korrigierbar.** `PATCH /api/games/:id` benennt um,
`POST /api/games/release/:id/abtrennen` löst ein Release in ein neues Spiel heraus. Das sind die
einzigen Stellen, die eine bestehende Zuordnung verändern — auf ausdrückliche Anweisung des
Nutzers. Die Regel, dass **kein automatischer Prozess** eine Zuordnung überschreibt, bleibt
unberührt.

Dieselbe Regel gilt für `market_offer` → `release`.
