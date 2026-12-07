## 16. Umsetzungsreihenfolge – Einstellungen aufräumen (f1l), Store-Version wählen (20j-c) und höhere Fassung (20j-d)

Teil der finalen Stufe 1 ([16-4-finale-stufen.md](16-4-finale-stufen.md)). Stand 06.12.2026: **f1l deployt am 05.12.2026** (Merge `98f461e`), **20j-c deployt am 06.12.2026** (Merge `a84a8d6`; Produktion geprüft: Far Cry 6 PS5 mit vier Fassungen in 0,9 s, Bild bei 360 px ohne Überstand; CPU der Route am 06.12.2026 an fünf Aufrufen 6, 6, 7, 8 und 12 ms, Standort DUS). **20j-d deployt am 06.12.2026** (Merge `8682017`; Produktion geprüft: Migration 0046 angewendet, Asset-Hash, Demo-Punkt an Resident Evil 2 ausgeblendet). Erster Store-Lauf danach am 06.12. um 21:29 UTC gelesen: 45 von 46 Wechseln wie vorhergesagt, 285 s ([Nacht zum 07.12.](16-2-naechte-5.md)). **20j-e deployt am 07.12.2026** (Merge `abaeb85`, unten).

#### f1l – Einstellungen nach Prototyp (gebaut und deployt am 05.12.2026)

**Anlass (04.12.2026):** Der Nutzer arbeitete die Glocke ab und landete bei IGDB in einer Seite, die
Verbindungen, Automatik, Werkzeuge und Diagnose untereinander mischt – „benutzerfreundlicher und
selbsterklärender". Der Prototyp (statische HTML mit `tokens.css`, echten Summen vom 04.12., fünf Zustände:
heute, IGDB mit Prüffällen, offene Posten, PSN abgelaufen, Store-Nachtrag) liegt beim Nutzer; entschieden am
04.12.2026 (vier Fragen, alle „ja"): Gliederung mit Sprungleiste, eBay als eigene Karte, „Jetzt abrufen" im
Bereich „Trophäen und Spielzeit", eigene Ansicht für die Store-Nachpflege.

**Stand:** Die Seite ist gebaut, wie [13.1](13-1-ansichten-listen-und-werkzeuge.md) sie beschreibt –
Sprungleiste, Verbindungen (PlayStation, IGDB, eBay), Automatik als aufklappbare Bereiche mit Stand und
Zu-tun-Zeile, Sicherung, Werkzeuge in drei Gruppen, Diagnose mit den seltenen Handgriffen als Text statt
gesperrter Knöpfe. Die Store-Nachpflege ist die Ansicht **`/store-nachtragen`** mit dem Link „Im Store
suchen" je Zeile auf **`https://store.playstation.com/de-de/search/<Titel>`** (`storeSuchUrl`, Format am
05.12.2026 geprüft). Jeder Bereich hat einen Anker; die Glocke springt dorthin (`warnungsZiel`). Keine Route
und kein Schreibpfad hat sich geändert. Dateien: `Einstellungen.tsx` (Seite, PlayStation- und eBay-Karte),
`Automatik.tsx`, `Igdb.tsx`, `Sicherung.tsx`, `Werkzeuge.tsx`, `Diagnose.tsx`, `StoreNachtragen.tsx`,
`einstellungsdaten.ts` (lädt einmal für alle Abschnitte), `einstellungstexte.ts` (Anker, Zu-tun- und
Standzeilen, ohne React, mit Test); CSS in `einstellungen.css` und `nachpflege.css`.

**Abweichungen vom Prototyp:** Die Standzeile „Wartung" nennt nur das Fenster – für den letzten
Wartungslauf gibt es keine Quelle außer dem Cron-Verlauf als Text, und den zu zerlegen wäre brüchig.
Einzeltrophäen tragen keine Zu-tun-Zeile (auch nicht im Prototyp; die Nacht hält den Bestand). Die
Sprungleiste besteht aus `.chip` (vorhandenes Element) statt eigener Pillen. Werkzeuge ohne eigene Anfrage
tragen keine Zahl (Trophäenlisten, Prüfliste, Ohne IGDB-Eintrag) – bleibt so, eine Zahl kostete je eine Anfrage
(Entscheidung des Nutzers vom 05.12.2026).

**Behoben in 20j-c-b:** In `/store-nachtragen` wurde bei 360 px das Eingabefeld einer Zeile mit zweizeiligem Titel
schmaler und schnitt den Platzhalter ab (Produktion, 05.12.2026) – Ursache unten.

**Nach 20j-b kleiner:** Die 161 Store-Lücken vom 04.12. waren ein Fehler (Concept-Abfrage still auf 50
gekürzt, [7.4](07-4-store-befunde.md)); nach dem ersten Lauf mit 20j-b (05.12.2026) stehen 19 ohne Concept-Id. Die
Nachtrage-Ansicht ist für diese und für künftige da.

#### 20j-c – Store-Fassung im Punktmenü wählen (deployt am 06.12.2026)

Entscheidung des Nutzers vom 04.12.2026 ([7.4](07-4-store-produktwahl.md)): Die Produktwahl nimmt das
Grundspiel; eine andere Fassung wählt der Nutzer im Punktmenü des Releases. Am Prototyp entschieden am
06.12.2026 (`docs/entscheidungen.md`): Variante B, Inhalt immer offen, Preis als Link.

**Gemessen am 06.12.2026** (öffentliche Concept-Seiten, 25 zufällige Concepts des Bestands, lesend): Die
Concept-Seite führt **jede Fassung mit Kaufpreis** – 54 Fassungen, 52 mit Preis (ohne: eine Demo, ein reines
PS-Plus-Produkt), Sale-Preise inklusive (Outcast: 2,99 statt 14,99 €). Die Preise stehen in einem späteren
Block als der Concept-Block, spätestens ab Zeichen **201 525** (Far Cry 6; in Bytes 201 744, und der Block endet erst bei Byte
**268 448**, über der Lesegrenze der Produktseiten von 262 144). Je Fassung trägt `Product.edition.features` **Sonys
Inhaltsliste** (Far Cry 6 GOTY: acht Zeilen) und `edition.type` (`STANDARD`/`PREMIUM`/`OTHER`); bei Concepts
mit mehreren Fassungen haben **22 von 44** eine nicht leere Liste. 13 der 25 Concepts führen mehr als eine
Fassung. Ein Abruf dauert rund 1 s. Ein Bündel steht nur im Concept **eines** Spiels (*Raccoon City Edition*
bei Resident Evil 3, nicht bei 2).

**Stand** – keine Migration, kein Cron, keine Action, keine neue Schreibroute:

1. **`FassungsSammler`** (`src/domain/store.ts`, rein): nimmt die Blöcke einer Concept-Seite auf und führt je
   Produkt Name, Inhaltsliste und Kaufknöpfe aus mehreren Blöcken zusammen (ein Knopf mit Preis schlägt
   denselben ohne). Fassungen sind die Produkte mit dem Präfix der Plattform (`aufPlattform`), ohne
   Probespiele (`probeFilter`, dieselbe Regel wie `produktReihe`; ihre Zahl wird genannt); Kaufpreis über
   `kaufpreisAus`. **Reihenfolge:** das Grundspiel (erstes der `produktReihe`) vorn, dann nach **Grundpreis**
   aufsteigend, ohne Kaufpreis zuletzt – Grundpreis, damit ein Sale nicht umsortiert; `edition.ordering`
   fehlt bei der Hälfte und nennt bei Far Cry 6 die teuerste zuerst. Eine Fassung ohne Kaufknopf bleibt mit
   „kein Kaufpreis" in der Liste.
2. **Store-Client `holeFassungen`:** liest die Concept-Seite als Strom (gemeinsamer Leser `liesSeite`, auch
   unter `ersterBlock`), bis jede Fassung der Plattform einen Kaufpreis hat, sonst bis Seitenende oder
   **`FASSUNGEN_HOECHSTENS_BYTES` = 384 KB** – abweichend vom Plan (256 KB), weil der Preisblock von Far Cry 6
   erst bei 268 448 endet. Zeitgrenze wie bisher.
3. **`GET /api/sync/store/:releaseId/fassungen`** – schreibt nichts, ein Fremdabruf, eine Leseabfrage (`eines`,
   2 gelesene Zeilen in `test/lesekosten.spec.ts`). `{ liste, gewaehlt }`, oder `{ liste: null, grund }` mit
   `plattform` (PS3/Vita), `ohne_concept` oder `fehlt` (302) – dann bleibt das Adressfeld; Store nicht
   erreichbar oder unlesbar ist `502` mit Meldung. Keine Rohablage (keines der drei Merkmale).
4. **Wählen** über `POST /api/sync/store/:releaseId` mit der Produkt-Id (Quelle `nutzer`, Protokoll, Preis
   sofort); **„automatisch (Grundspiel)"** über den Rücksetzweg (leeren, neu auflösen, `storeAdresseSpeichern`).
5. **Oberfläche:** Im Punktmenü die Zeile „Store-Fassung" mit Name, Preis (im Angebot „statt …") und „ändern";
   ohne Zuordnung „keine Fassung zugeordnet" bzw. „noch nicht im Store gefragt". „ändern" schließt das Menü und
   öffnet die Auswahltafel **in der Karte unter dem Store-Preis** (Muster `ZustandTafel`), nicht neben dem Menü
   wie im Prototyp. Je Fassung Punkt, Name, Preis als Link auf die Produktseite (neuer Tab), „Grundspiel" und
   „statt …" darunter, Inhaltsliste immer offen; darunter „n Probeversionen ausgeblendet", „automatisch
   (Grundspiel)" und leise „Adresse von Hand". Ohne Concept-Id steht im Menü gleich das Feld mit Satz, bei PS3
   und Vita unverändert „Store-Adresse" mit Feld. Dateien: `FassungTafel.tsx`, `fassungen.ts` (Texte, mit
   Test), `ReleaseMenue.tsx`, `PsnProduktId.tsx`; CSS in `spieldetail.css`.
6. **CPU:** Zerlegen bis zum letzten Preisblock in Node, Median über 50 Läufe, Stücke zu 4 KB: nachgebaute
   Seite (14 Blöcke, Preisblock bis 270 KB) **0,9–1,4 ms**, die echte Far-Cry-6-Seite **2,5 ms** (P90 3,1). Nach
   dem Deploy an `workersInvocationsAdaptive` prüfen.

**Bleibt so** (Entscheidung des Nutzers vom 06.12.2026): „Grundspiel" steht in der Menüzeile erst, nachdem die
Liste in dieser Ansicht einmal geholt wurde; die Zeile zeigt den Store-Namen der gewählten Fassung. Die seit 20j-d
gespeicherte Markierung `store_eigen_grundspiel` wird dafür nicht benutzt.

**Verworfen** (06.12.2026): ein Verweis auf Bündel bei beiden Spielen – er bräuchte die Fassungen aller Concepts
gespeichert. **Unverändert:** Wird eine gewählte Fassung unkäuflich, löst der Store-Lauf wie bisher übers Concept
neu auf und nimmt das Grundspiel; die eBay-Suche (7.3) kennt keine Fassung.

#### 20j-d – höhere Fassung, wenn sie gleich viel oder weniger kostet (deployt am 06.12.2026)

Entscheidungen des Nutzers vom 06.12.2026, Regel, Messung und Anzeige in [7.4](07-4-store-produktwahl.md).
**Stand:** Migration 0046 (nur `ADD COLUMN`: `release.store_hoeher_id`, `store_hoeher_name`, `store_eigen_cents`,
`store_eigen_grundspiel`, `price_snapshot.product_id`, `product_name`, `preis_alarm.fassung_name`); Regel
`geltendeFassung` und `ergebnisAusFassungen` (`src/domain/store.ts`); `pruefeZiel` mit Fassungspuffer nur in der
Action; Schreibroute nimmt `hoeher` und `eigenGrundspiel`; Preisalarm fängt das erste Tief ab
([16-2-preisalarm.md](16-2-preisalarm.md)); Store-Punkte vor dem letzten Zuordnungswechsel ausgeblendet
([7.4](07-4-store-befunde.md)); Spieldetail `StoreZeile.tsx` und `hoeherefassung.ts` (Kurzname, mit Test),
Preisverlauf und Glocke nennen die Fassung; CSS `.storezeile` in `spieldetail.css`. Die Menüzeile „Store-Fassung"
zeigt bei einer geltenden höheren Fassung den Preis der **gewählten** (ohne Normalpreis).

**Nach dem Deploy prüfen:** Der erste Store-Lauf schreibt je Release mit Preis einen Punkt mit Produkt-Id (auch bei
gleichem Preis) – erwartet rund so viele neue Punkte wie Releases mit Preis; kein Allzeittief zu einer höheren
Fassung; Dauer gegen 105–153 s vorher (gemessen hochgerechnet 205 s für die Concept-Seiten). Der Prüfwert für das
Ausblenden: genau ein Punkt (Resident Evil 2, PS4, 0,25 €).

**Einzelabruf und erste Auflösung** lesen weiter nur die Produktseite (CPU: die Concept-Seite kostete die
Fassungs-Route 6–12 ms, oben); eine höhere Fassung gilt dort erst ab dem nächsten Lauf der Action.

#### 20j-e – Plattform aus `platforms` statt aus dem Präfix (deployt am 07.12.2026, Merge `abaeb85`; Entscheidung vom 06.12.2026)

Anlass: 8 von 11 `fremd` waren Cross-Gen-Käufe (gesehen an Resident Evil 2 PS4, vom Nutzer selbst so zugeordnet);
Regel, Zahlen und Lesemenge in [7.4](07-4-store-produktwahl.md). `aufPlattform` nimmt `platforms`, Präfix nur als
Rückfall; `plattformenSammeln` liest sie aus jedem Block – in `holeConcept` bis jedes Produkt welche hat (höchstens
384 KB), in `FassungsSammler` als Bedingung von `vollstaendig()`. Die Gegenprobe der Region liest nur den
Concept-Block. **Altbestand:** Die 7 PS4-Releases haben keine Produkt-Id und lösen sich im nächsten Store-Lauf neu
auf – die vorgelegte Liste (07.12.: je das Cross-Gen-Grundspiel) gegen den Lauf lesen. **Produktion (07.12.):**
Fassungsroute *Resident Evil 7* (PS4) zeigt Grundspiel und Gold Edition statt nur der Demo; CPU der Route an 10 Aufrufen
5–7 ms, je einmal 12 und 14, **ein Ausreißer 46 ms** (vorher 6–12 ms). **Offen:** die CPU der ersten Auflösung im
Einzelabruf (liest jetzt über den Concept-Block hinaus, vorher höchstens 256 KB) – nicht nachstellbar ohne
Nutzerdaten zu schreiben; gemessen wird am ersten Einzelabruf des Nutzers.

#### 20j-c-b – Im Store suchen und Nicht im Store (deployt am 06.12.2026, Merge `0e50f7e`)

**Anlass (06.12.2026):** Beim Abarbeiten von `/store-nachtragen` (19 Einträge, `store_befund = 'ohne_id'`) fand der
Nutzer *Dark Souls Trilogy* (PS4) nicht im Store – vermutlich ein reines Disc-Bündel, digital gibt es die Spiele
einzeln. Es gab keinen Weg, das festzuhalten; der Posten bliebe dauerhaft in Liste und Glocke. Außerdem fehlte im
Spieldetail der Link „Im Store suchen", den die Nachpflegeliste hat. **Vor 20j-e gezogen** (Entscheidung des
Nutzers vom 06.12.2026).

- **Eigene Spalte, kein Befund:** `release.store_nicht_im_store_am` (Migration 0047, `NULL` = nicht vermerkt,
  Teilindex `idx_release_nicht_im_store`). `store_befund` ist der Fremdbefund, den der Store-Lauf alle 12 h
  überschreibt; der Vermerk ist eine Aussage des Nutzers, beides wird nicht vermischt. **Der Store-Lauf ist
  unverändert** und fasst die Spalte nicht an (Test).
- **Schreibpfad** `StoreRepository.nichtImStoreSetzen`: alter Wert per Primärschlüssel, bei Gleichheit nichts;
  sonst ein Batch aus Ereignis (`release_geaendert`, Feld `store_nicht_im_store_am`, Quelle `nutzer`) und UPDATE.
  Routen `POST`/`DELETE /api/sync/store/:releaseId/nicht-im-store`, `400` für PS3 und Vita, `404` unbekannt.
- **Eintragen löscht den Vermerk** – am Schritt, nicht an der Route: `releaseAendern` mit einer Produkt-Id
  (Adressfeld, Fassungswahl, `PATCH`) und `conceptVonHand` (nur am eingetragenen Release, die andere Plattform
  kann trotzdem fehlen), Ereignis mit `detail='adresse'`. Zurücksetzen (`psnProductId: null`) lässt ihn stehen.
- **`/store-nachtragen`:** je Zeile „Nicht im Store" neben „Im Store suchen"; Reiter **„Offen / Nicht im
  Store"** in der Adresse (`?reiter=nicht-im-store`), der vermerkte Eintrag steht bis zum Verlassen als
  Platzhalter mit Rückgängig an seiner Stelle (Muster „Käufe ohne Spiel", Logik in `storenachtragen.ts`). Im
  zweiten Reiter „zurücknehmen". `GET /api/sync/store/offen` liefert `{ eintraege, vermerkt }` in einem
  D1-Aufruf; Glocke und Einstellungen zählen nur `eintraege`.
- **Spieldetail** (Punktmenü ohne Concept-Id, Auswahltafel ohne Liste, `OhneStoreSeite.tsx`): unter dem
  Adressfeld „Im Store suchen" und „Nicht im Store", vermerkt „Nicht im Store – von dir vermerkt" mit
  „zurücknehmen"; nicht bei PS3/Vita. Die Karte sagt „Digital: nicht im Store (von dir vermerkt)" nur statt
  eines Befunds ohne Aussage (7.4, Entscheidung des Nutzers vom 06.12.2026).
- **Lesekosten** (161 `ohne_id`, Produktionszahl vor 20j-b): Route vorher **812** Zeilen, nachher **814** ohne
  Vermerk (zweite Anweisung über den Teilindex), mit 20 Vermerken 832; Vermerken und Zurücknehmen je 8 Zeilen in
  zwei D1-Aufrufen.
- **Nebenbei behoben:** Die Titelzeile zog als überspannendes Grid-Element die Knopfspalte auf ihre Breite
  (schmales Feld bei 360 px, „Offen, klein" oben). `.menuetafel` rechnete die Höchstbreite ohne Polsterung und
  Kartenabstand: Eine so breite Tafel ragte bei 360 px **33 px** links hinaus (06.12.2026). Jetzt `border-box`,
  `min-width: 17rem`; vom Nutzer am 06.12.2026 bestätigt, Sortierung 268 → 272 px.

#### Befunde aus dem Aufräumen der Käufe ohne Spiel (04.12.2026)

- **Titelschlüssel und Zählweise:** Mehrere Käufe fanden ihr Spiel nicht, weil Sony „2" schreibt, IGDB „II"
  (*Knack*), oder einen deutschen Namen führt (*Die Zwerge*). Zweimal dieselbe Korrektur → **messen**, ob ein
  Muster dahintersteht (CLAUDE.md, „jede Korrektur von Hand ist ein Befund"), bevor `titelSchluessel` sich ändert
  – die Änderung wirkt auf alle Abgleiche.
- **Ausgeblendet, obwohl in der Sammlung:** Unter den 40 ausgeblendeten Käufen sind rund ein Dutzend echte
  Spiele (Hinweis an den Nutzer am 04.12.); ob er sie wieder einblendet, entscheidet er in der Ansicht.
