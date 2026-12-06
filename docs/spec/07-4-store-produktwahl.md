← [Inhaltsverzeichnis](README.md)

### 7.4 PSN Store-Preise – Produktwahl

Teil von 7.4; Endpunkt, Zuschnitt und Takt stehen in [07-4-store-preise.md](07-4-store-preise.md), Befunde und Anzeige in [07-4-store-befunde.md](07-4-store-befunde.md).

#### Drei Fallen, die erst das Lesen der Zeilen fand

Drei Regeln, die aus dem Lesen der 79 Zeilen entstanden sind – keine davon war in einer Summe zu sehen ([lehren.md](../lehren.md)).

1. **`activeCtaId` ist nicht der Kaufknopf.** Bei Abo-Titeln zeigt er auf die PS-Plus-Werbung. Baldur's Gate 3 kam so mit **0,00 €** heraus, während der Kauf 48,99 € statt 69,99 € kostet – 17 von 57 Titeln waren betroffen. Genommen wird der Knopf mit einem Kauftyp (`ADD_TO_CART`, `BUY_NOW`, `PRE_ORDER`) und `serviceBranding: ["NONE"]`.
2. **Eine Seite trägt zwölf bis vierzehn Blöcke**, einen je Oberflächenbaustein, und mehrere davon einen `ADD_TO_CART` **ohne** Preis. Bei Horizon Forbidden West hat der Block bei 50 111 den Knopf ohne, der bei 62 420 denselben mit Preis. Gesucht wird deshalb der Block, der einen Knopf **mit** Preis **zu diesem Produkt** führt – die Knopf-Kennung enthält die Produkt-Id, und weiter unten auf derselben Seite stehen die anderen Fassungen samt ihren Preisen.
3. **Ein Probespiel ist nie der Preis.** Ungebremst nahm der Rückfall für „Resident Evil 7: Biohazard" „Kitchen [demo]" für **0,25 €**; seither muss ein Kandidat *verwandt* sein (ein `titelSchluessel` steckt im anderen). Das reicht nicht, wo der Titel im Demo-Namen steckt: An **Resident Evil 2** (PS4) steht seit dem ersten Lauf „RESIDENT EVIL 2 R.P.D. Demo" für 0,25 € (am 04.12.2026 der einzige Demo-Name unter 107 Produktnamen), und 20j-b hätte „Resident Evil 3: Raccoon City Demo" an Resident Evil 3 gehängt. Deshalb fällt **vor** jeder Stufe heraus, wessen Name ein Wort aus `PROBE_WOERTER` trägt (demo, trial, testversion, probeversion, beta, prologue, prolog; ganzes Wort, auch in Klammern), außer der Spieltitel trägt es selbst. Die gespeicherte Demo an Resident Evil 2 erreicht die Regel nicht (gespeicherte Ids werden nicht neu aufgelöst); der Nutzer hat die Store-Adresse am 05.12.2026 geleert, aufgelöst wird im nächsten Lauf nach der Frist.

**Das PS-Plus-Zeichen hängt am Knopftyp, nicht am Feld.** Nur `UPSELL_PS_PLUS_GAME_CATALOG` heißt „im Katalog"; ein Probespiel (`UPSELL_PS_PLUS_TRIAL`, `UPSELL_PS_PLUS_FULL_GAME_TRIAL`) ist keine Mitgliedschaft. `isTiedToSubscription` taugt dafür nicht – bei Mass Effect: Andromeda stand es am Probe-Knopf auf `false`.

#### Die Produkt-Id löst sich selbst auf

`release.psn_product_id` war bei **0 von 490** Releases gefüllt und las sich wie eine Sperre für diese Stufe. Gemessen ist sie keine: Die Id entsteht aus IGDBs Concept-Id und der Concept-Seite des Store.

**IGDB nennt eine Concept-Id.** In `external_games` mit `external_game_source = 36` steht die Id der Store-Seite (`uid`), für **66 von 79** Releases des Zuschnitts. Sie ist regionsunabhängig: IGDB nennt die Adresse mit `/en-us/`, dieselbe Id beantwortet `/de-de/` mit Preisen in Euro. (IGDBs alte Spalte `category` ist abgekündigt und kommt nicht mehr zurück – gefragt wird `external_game_source`.)

**Die Concept-Seite trennt die Plattformen.** Sie listet alle Fassungen eines Spiels mit ihrer Produkt-Id, und die trägt Sonys Titel-Id in der Mitte: `EP9000-`**`CUSA13323_00`**`-GHOSTSHIP0000000`. Das Präfix sagt die Plattform (`CUSA` = PS4, `PPSA` = PS5, `BLES`/`NPEB`/… = PS3, `PCSB`/… = Vita) – der einzige verlässliche Weg, denn die Nebenprodukte tragen im Cache nur `id` und `name`. Horizon Forbidden West hat ein Concept und zwei Preise: PS5 59,99 €, PS4 49,99 €.

Gewählt wird, ohne Probespiele (Falle 3), in drei Stufen: **Titelschlüssel** (42 von 57 Treffern; er trägt Editionszusätze bereits weg; verglichen wird seit 20j-b ohne Plattform-Wörter und Leerzeichen, unten), dann **Sonys `defaultProduct`** (15 weitere, auch bei übersetzten Namen wie „Mittelerde: Schatten des Krieges"), dann ein **Rückfall nur bei verwandtem Namen**. Höchstens drei Produktseiten je Release – Sonys Standardprodukt ist nicht immer käuflich, bei Mass Effect: Andromeda antwortet es mit `UNAVAILABLE`.

**Das Grundspiel wird bevorzugt, nicht das günstigste Produkt** (Entscheidung des Nutzers vom 04.12.2026: Ein Sale soll das Produkt nicht wechseln; eine andere Edition wählt der Nutzer im Punktmenü, Nachtrag 20j-c, [16-4-einstellungen.md](16-4-einstellungen.md)). Innerhalb der Treffergruppe gewinnt deshalb der kürzeste Name, nicht Sonys Standardprodukt (21c) – erzwungen von *Outcast: Second Contact*: „Outcast - Second Contact" für **14,99 €** neben der „Deluxe Edition" für **49,99 €**, Sonys `defaultProduct` ist die Deluxe, und `titelSchluessel` trägt „deluxe edition" weg, also teilen beide den Schlüssel. Außerhalb der Gruppe bleibt der Standard die beste Auskunft, weil es dort keinen Titelbeleg gibt. Gemessen am 03.10.2026 über alle 57 Treffer: genau ein Fall; „SnowRunner - 5-Year Anniversary Edition" landete gar nicht erst in der Gruppe, weil der Zusatz nicht in der Abkürzungsliste steht.

**Verglichen wird mit einem eigenen Schlüssel** (`vergleichsSchluessel`, Nachtrag 20j-b): `titelSchluessel` ohne die Plattform-Wörter ps3/ps4/ps5 und ohne Leerzeichen, und die Länge in der Gruppe misst den Namen ohne „Standard Edition", ™/® und Plattformangabe (`namensKern`). `titelSchluessel` selbst bleibt unberührt, es gilt für alle Abgleiche. Der Anlass waren drei Ursachen, aus denen der erste Lauf nach 20j-b in 7 von 142 Concepts eine Edition statt des Grundspiels nahm:

| Ursache | Fälle | vorher gewählt → Grundspiel (Preise vom 04.12.2026) |
|---|---|---|
| Plattformzusatz „(PS4 & PS5)" – Schlüssel „atomic heart ps4" | Atomic Heart, Atomfall, Expeditions, Darkest Dungeon II | Ultimate 109,99 → 69,99 · Complete 89,99 → 29,99 · Supreme 79,99 → 49,99 · Oblivion 44,99 → 38,99 |
| Fehlendes Leerzeichen („FARCRY 6", „Borderlands®4") | Far Cry 6, Borderlands 4 | GOTY 119,99 → 69,99 · Deluxe **32,99** (Sale) → 79,99 |
| „Standard Edition" länger als „Deluxe Edition" | Forza Horizon 5 | Deluxe **35,99** (Sale) → 69,99 |

Dazu Doom Eternal (PS4): Vorn steht jetzt die Deluxe statt des Mehrspielermodus „BATTLEMODE"; gewählt war sie schon vorher. Alle anderen Reihen blieben gleich. „für" bleibt im Schlüssel: Ohne es zöge Marvel's Midnight Suns die „Digital+ Edition für PS5™" in die Gruppe.

Das Ergebnis landet in `release.psn_product_id` und ist **von Hand korrigierbar** – die Regel „Zuordnungen müssen korrigierbar sein" gilt hier wie überall. Seit 20j-c im Punktmenü des Releases als **Wahl der Store-Fassung**: Die Concept-Seite liefert alle Fassungen der Plattform mit Kaufpreis und Inhaltsliste (`FassungsSammler`, `GET /api/sync/store/:releaseId/fassungen`, schreibt nichts), das Grundspiel ist dieselbe erste Wahl wie hier (`produktReihe`) und steht vorn, Probespiele fallen nach derselben Regel heraus. Gewählt wird über den Einzelabruf mit der Produkt-Id (Quelle `nutzer`), „automatisch (Grundspiel)" leert und löst neu auf. Ohne Concept-Id und bei PS3 und Vita bleibt das Feld für die kopierte Store-Adresse. Der Weg dorthin steht in `game.store_concept_id`; `game.store_concept_am` ist der Stempel „schon gefragt", damit die dreizehn Spiele ohne Store-Eintrag nicht jede Nacht erneut gefragt werden. Nach 30 Tagen wird die Frage wiederholt – IGDB wächst. **Gestempelt wird nur, was in der IGDB-Anfrage stand**, in Portionen zu 40 (Nachtrag 20j-b, Regel und Vorfall in [07-4-store-befunde.md](07-4-store-befunde.md)).
