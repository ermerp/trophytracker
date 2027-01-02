← [Inhaltsverzeichnis](README.md)

### 7.3 Gebrauchtpreise und Disc-Nachweis aus eBay (Stufe 20)

**Ziel:** Gebrauchtpreise in Lücken und Kaufliste (Use Case 7, Teil 1) und ein automatischer Nachweis, dass es eine Disc gibt.

#### Warum eBay

**rebuy und medimops verkaufen ihren Bestand selbst über eBay** (`rebuy-shop`, `medimops`), und die eBay Browse API läuft seit Stufe 17c live im Worker (5 000 Abfragen am Tag, rund 0,3 s, offizieller Zugang). Dieselben Händler, dieselben Zustandsstufen, dieselben Preise — ohne Affiliate-Vorwand und ohne Ablaufdatum.

**Zwei Abfragen je Release:**

1. `sellers:{rebuy-shop|medimops}` — der gepflegte Händlerpreis.
2. Alle Verkäufer mit `conditionIds:{5000|4000|3000|2750|2500}` — der breite Gebrauchtmarkt als Rückfall.

Angezeigt wird der Händlerpreis zuerst, sonst der Markttreffer (Entscheidung des Nutzers vom 02.10.2026). `market_offer.anbieter` hält fest, wer es ist; daraus entsteht die Beschriftung „ab 12,77 € bei rebuy".

**Die Plattform kommt aus eBays strukturiertem Aspekt**, nicht aus dem Titel: `aspect_filter=categoryId:139973,Plattform:{Sony PlayStation 4}`. rebuy und medimops nennen die Plattform im Titel gar nicht („Bloodborne [Game Of The Year Edition]"); der erste Messlauf fand deshalb 0 von 90 Händlerangeboten. Der Aspekt kennt auch „Keine Angabe" — ein Angebot ohne Plattformangabe fällt heraus, genau wie 7.6 es für jede Fremdquelle verlangt.

**Drei Fallstricke, alle gemessen und im Code beantwortet:**

- Der `filter`-Parameter wird von eBay **stillschweigend ignoriert**, wenn die Klammern nicht URL-kodiert sind — gleiche Trefferzahl, kein Eintrag in `warnings`. Der Client baut die Parameter deshalb über `URLSearchParams`.
- Der Plattform-Aspekt ist **verkäufergepflegt und manchmal falsch** (eine PS3-Disc unter dem PS4-Aspekt). Nennt der Angebotstitel eine *andere* PlayStation-Plattform und nicht auch die eigene, wird er verworfen.
- Ein **unbekannter Verkäufername** ergibt 0 Treffer, keinen Fehler und keine Warnung. Gemeint ist der Verkäufername, nicht der Shopname: Mit `medimops_shop` kam bis zum 26.12.2026 kein einziger Preis von medimops. Gemessen am 26.12.2026 mit fünf Suchworten: `medimops_shop` 0 Angebote, `medimops` 661, davon mit Plattform-Aspekt 231 (PS3 135, PS4 78, PS5 12, Vita 6).

#### Der Titelabgleich ist Pflicht

eBays Relevanzsortierung ist **keine** Zuordnung. Gemessen am 02.10.2026 über alle 490 Releases: Ohne Abgleich wäre der roh günstigste Markttreffer in **21 %** der Fälle ein anderes Spiel gewesen — „Blue Prince" → *Prince of Persia: The Lost Crown*, „Borderlands 2" → *Borderlands: The Handsome Collection*, „Brothers" → *Brothers in Arms*.

Ein Angebot zählt nur, wenn alle sieben Bedingungen zusammenkommen (`guenstigstesGeprueft`, `src/domain/markt.ts`). **Davor steht seit Stufe 20h die Sperrliste des Releases** — als erste Prüfung, weil sie die billigste ist: ein Lookup in einer Menge. Das nächste gültige Angebot wird damit von selbst das günstigste, es braucht keine Sonderlogik; ein Angebot **ohne** Kennung bleibt wählbar.

1. `sammlungstreffer` aus 17c findet **genau dieses** Spiel und ist eindeutig — der Abgleich läuft von der Sammlung aus, nicht vom Angebotstext.
2. Kein Plattform-Widerspruch im Titel — weder eine der eigenen vier noch eine **fremde** wie PS2, Xbox oder Switch. Eine Mehrfachangabe („PS4 / PS5“) enthält die gesuchte Fassung und gilt – mit **einer Ausnahme** (Nachtrag f1t, Entscheidung des Nutzers vom 10.12.2026): Für ein **PS5**-Release ist ein Titel, der auch PS4 nennt, ein Widerspruch; meist ist das eine PS4-Disc mit PS5-Upgrade. Er zählt dann weder als Preis noch als Beleg. Für PS4, PS3 und Vita bleibt die Mehrfachangabe gültig – „PS3 PS4“ ist umgekehrt gelagert (PS3 nur als Code in der Box, die Disc ist die neuere). Am 10.12.2026 nannte keiner der 201 PS5-Gebrauchtpreise PS4, die Regel ist vorbeugend ([Befund 8](16-4-pruefbericht.md)).
3. Das Angebot ist überhaupt ein **Datenträger**: kein Konto, keine Dienstleistung („Freischaltung“), keine Hülle und kein Heft allein („Box Case“, „Innenheft“, „Spielhülle“). „mit Anleitung und Spielhülle“ ist ein vollständiges Angebot und gilt.
4. Bei ein- und zweiwortigen Titeln steht unser Wort **vorn**.
5. Kein fremdes Wort ist eine **blanke Ziffer**, solange unser Titel keine trägt.
6. Höchstens `max(1, n−1)` Worte, die im eigenen Titel nicht vorkommen (`n` = Inhaltsworte des eigenen Titels).
7. Das Angebot nennt keinen **verwechselbaren Teil der Reihe** aus der Liste `VERWECHSELBAR` – „Resident Evil“ nimmt kein „Revelations“. Ein Eintrag gilt nur für seine Reihe und nie, wenn der eigene Titel den Namen selbst trägt.

**Ein loser Datenträger ist ein Beleg, aber kein Preis** (Stufe 20h-b, Entscheidung des
Nutzers vom 11.10.2026). „Nur Disc", „NUR MODUL", „ohne Hülle" – solche Angebote bestehen
den Abgleich, taugen aber nicht als Vergleichspreis, während sie die Disc-Fassung *besonders
gut* belegen. Seit dem 02.01.2027 zählen auch „Disc only“ und „Data Disk only“ dazu. `guenstigstesGeprueft` gibt deshalb **zwei** Antworten aus einem Durchlauf:
`preis` (das günstigste vollständige Angebot, es allein kommt in `market_offer` und in den
Verlauf) und `beleg` (das günstigste geprüfte überhaupt, es allein entscheidet über
`unbekannt → ja`). Das ist der Unterschied zu `KEIN_DATENTRAEGER`: Ein Konto belegt gar
nichts.

Anlass waren zwei Angebote zu *11-11: Memories Retold*, die der Nutzer am 11.10.2026
nacheinander von Hand verworfen hat (6,98 und 8,37 €, beide „Nur Disc"). Gemessen über die
355 damals vorliegenden Angebote trifft das Muster **9 (2,5 %)**, alle im Marktkanal, keines
bei rebuy oder medimops; alle neun gehören zu Releases, die schon `ja` sind. Die Füllworte in
`UNVOLLSTAENDIG` sind gemessen („NUR PAL DISC"), und `ohne` zählt **nur mit einem
Verpackungswort dahinter** – sonst fiele „Miles Morales (ohne Spiderman remastered)" mit
heraus, wo nicht die Hülle fehlt, sondern das zweite Spiel des Bündels.

**Die Bedingungen 2 bis 5 stammen aus der Durchsicht der 79 Statuswechsel selbst** (02.10.2026) – fünf Fehlgriffe, von denen keiner in einer Kennzahl sichtbar war ([lehren.md](../lehren.md)):

| Release | Angebot | Ursache |
|---|---|---|
| Journey (PS4) | „Robinson: The Journey" | Einwort-Titel geht in einem längeren auf |
| SteamWorld Dig (PS4) | „SteamWorld Dig 2" | Nachfolger, die Ziffer ist das einzige fremde Wort |
| Metal Gear Solid 2 (PS3) | „Metal Gear Solid 3 PlayStation 2 Ps2" | PS2-Angebot; die Prüfung kannte nur die eigenen vier Plattformen |
| Genshin Impact (PS4) | „Genshin Impact Account", 261 € | kein Datenträger |
| Yakuza Kiwami 2 (PS5) | „… Platinum Trophy Service", 226 € | kein Datenträger |

Die vier Regeln beseitigen alle fünf und kosten dabei **einen** belegten und **vier** unbekannte Treffer (214 → 213 und 79 → 75). Bei Metal Gear Solid 2 wird aus dem Fehlgriff sogar ein Treffer: Nach dem Wegfallen des PS2-Angebots bleibt die HD Collection, auf der das Spiel tatsächlich ist.

Der Preis steht seit Stufe 20e in **Lücken, Kaufliste und am offenen Wunsch** und ist ein **Link auf das Angebot** (`market_offer.url`, in den Views seit Migration 0029). Der Link kann ins Leere führen – ein eBay-Angebot verschwindet, wenn es verkauft ist, und gefragt wird einmal am Tag –, und das `title` des Links sagt es, damit niemand einen Fehler vermutet. Sortiert wird nach ihm mit `sort=preis`, **ohne Preis ans Ende** (5.2); in der Lückenansicht nur für die obere Liste, denn im zweiten Block ist „eBay kennt kein Angebot" die Reihenfolge, die ihn abarbeitbar macht. In den Kacheln von Kauf- und Wunschliste erscheint die Angabe **nur, wenn es einen Preis gibt** – „Gebraucht unbekannt" an jedem der rund 350 Wünsche wäre Lärm. Wo der Preis eine Spalte ist, in der Lückenansicht, steht „unbekannt" ausgeschrieben.

#### Ein untaugliches Angebot verwerfen (Stufe 20h)

Was der Abgleich nicht sieht, sieht der Mensch: „Nur Disc", eine Leerhülle, ein Bündel. Das
Verwerfen steht deshalb **in allen vier Ansichten** (Entscheidung des Nutzers vom 11.10.2026): in
Wunschliste, Kaufliste und Lücken im Menü „⋯" der Zeile, im Spieldetail im „⋯" am Preis – gleiche
Wörter (`angebotEintraege`, `frontend/src/preisliste.ts`), gleiches Verhalten.

- **„Gebrauchtangebot verwerfen"** verwirft das gezeigte Angebot **direkt** (Entscheidung des Nutzers
  vom 14.12.2026, Nachtrag f2j; vorher öffnete „Gebrauchtangebot prüfen …" eine Tafel, deren Zweck
  unklar war und die nur Escape oder Scrollen schloss). Angesehen wird es vorher über den verlinkten
  Preis. Keine Rückfrage: Danach steht „Angebot verworfen" mit „Rückgängig", und das stellt den Stand
  davor über `POST /api/sync/markt/verwerfen/ruecknahme` her. Gab eBay keinen neuen Preis, nennt die
  Meldung den Grund; die Entscheidung gilt trotzdem. Ohne eBay-Kennung fehlt der Eintrag.
- **„Verworfene Angebote (n)"** steht nur da, wenn es welche gibt, auch neben dem Verwerfen, und
  öffnet die Liste mit Titel und Preis zum Zurücknehmen. Sie schließt wie das Menü selbst: Tipp
  daneben, Escape, in den Listen auch Zurück.

Die **Anzahl** steht in den Listen (`v_luecken`, `PLAN_AUSWAHL`) — sonst
sähe „Gebraucht: unbekannt" aus wie „eBay kennt nichts". Die **Titel** holt erst die
aufgeklappte Liste; sie in jede Zeile von vier Ansichten zu legen wären Lesekosten für etwas,
das fast nie zu sehen ist. Ein Angebot **ohne Kennung** ist gültig, nur nicht verwerfbar.

Nach jeder Entscheidung fragt der **Worker** dieses eine Release neu ab (`einesPruefen`,
`src/sync/markt.ts`), mit **denselben Bausteinen wie die Action** – `angeboteFuer` für Abfrage und
Abgleich, dieselben Anweisungen beim Schreiben –, nicht mit einem zweiten Pfad; sonst erbte er die
Nebenwirkungen nicht. Er bleibt im Worker (Entscheidung des Nutzers vom 19.10.2026), obwohl ein
Release dort rund 11–20 ms CPU kostet: selten und vom Nutzer ausgelöst.

Entwurf und Grenzen der Sperrliste stehen in [6](06-marktdaten.md), die Routen in
[12](12-api-routen-extern-und-sync.md), das Ereignis in [8.5](08-5-aenderungsprotokoll.md).

Was bleibt, sind **Bündel**, die das Spiel enthalten („Goat Simulator The Bundle", „Syberia Collection"). Dort ist `ja` richtig — eine Disc existiert —, der Preis gilt aber fürs ganze Paket. Das ist die Asymmetrie aus Abschnitt 6: Ein Bündel belegt die Disc und taugt nicht als Preis.

Die dritte Bedingung ist an fünf Varianten gegen den echten Bestand gemessen. Eine flache Grenze von drei Zusatzworten ließ zwei Fehlgriffe stehen, beide vom selben Muster: Ein kurzer Titel geht in einem längeren fremden auf. „Disc Jam" schrumpft dabei auf ein einziges Wort, weil `disc` in `BALLAST` steht, und passt auf „Monster Jam Steel Titans". Mit der skalierten Grenze bleibt kein bekannter Fehlgriff; sie kostet 7 von 221 belegten und 21 von 100 unbekannten Treffern. Begründung wie in `scan-titel.ts`: lieber kein Vorschlag als ein falscher (Entscheidung des Nutzers vom 02.10.2026).

**Bedingung 7 und die Worte vom 02.01.2027** (Entscheidung des Nutzers) stammen aus einer Durchsicht aller 678 gespeicherten Angebote nach ihrem Titel: 15 von 436 angezeigten Preisen (3,4 %) waren falsch, 8 davon ein anderes Spiel, 7 kein vollständiges. Der neue Abgleich lehnt alle 19 Fehlgriffe ab, die der alte noch durchließ, und keines der 635 richtigen und 22 zweifelhaften Angebote. **Verworfen ist eine allgemeine Regel für kurze Titel** (jedes unbekannte Zusatzwort lehnt ab): Sie hätte 10 richtige angezeigte Preise gekostet. Der Preis dafür: Die Liste ist aus diesen Fällen gebildet, eine neue Verwechslung fängt sie erst, wenn sie eingetragen ist. Zu Unrecht abgelehnte Angebote misst das nicht, gespeichert ist je Release und Kanal nur der Sieger.

**Was eine neue Auswahlregel nicht zurücknimmt:** Der falsche Preis verschwindet beim nächsten Lauf (`in_stock = 0` oder das nächste Angebot), sein Punkt im Preisverlauf und ein `ja` bei der Disc-Fassung bleiben. Den Punkt nimmt nur das Verwerfen des Angebots heraus, solange es angezeigt wird, das `ja` ändert der Nutzer am Release.

#### Ableitung von `physical_release_status`

Ein geprüfter Treffer setzt `unbekannt → ja`, `physical_source='ebay'` – maßgeblich ist der **Beleg**, nicht der angezeigte Preis (20h-b). Niemals ein `nein`, niemals ein bestehendes `ja` oder `nein` angefasst (Abschnitt 3). Protokolliert wird mit der reservierten Quelle `feed` und `detail='ebay'` (8.5).

**Das Ausbleiben ist der Hinweis für die Gegenrichtung.** Gemessen: Von 235 durch IGDB belegten Discs findet eBay **224 (95 %)**, und nur **8 (3 %)** haben gar kein Angebot in der Plattform-Kategorie. „eBay kennt hier nichts" ist damit ein belastbarer Hinweis auf eine reine Download-Fassung — und betrifft 125 der 255 unbekannten Releases. Er steht in Block B der Lückenansicht (5.3) neben den Ja/Nein-Knöpfen und sortiert ihn; **geschrieben wird `nein` weiterhin nur vom Nutzer.**

#### Die Sortierung in der Oberfläche (Stufe 20e)

Der Gebrauchtpreis ist in allen fünf sortierbaren Listen ein Kriterium; **ohne Preis ans Ende, nie
als 0**. Die Lückenansicht hat dafür überhaupt erst eine Sortierung bekommen. Bedienelement,
Richtung und die Regel „unbekannt bleibt in beiden Richtungen am Ende" stehen in
[5.2](05-1-favorit-und-sortierung.md).

#### Preise, nicht Werte

eBays **verkaufte** Preise sind nicht zu bekommen: `findCompletedItems` ist seit 2020 beschränkt, die Finding API am 05.02.2025 abgeschaltet, und die Marketplace Insights API ist „restricted and not open to new users". Bezahlte Alternativen wurden geprüft und verworfen: PriceCharting (49 $/Monat), Keepa (49 €/Monat), Amazon PA-API (Affiliate-Freigabe **plus** drei Verkäufe in 180 Tagen).

Scrapen ist kein Ausweg, und zwar nicht nur aus Höflichkeit: Nach § 44b UrhG wirkt ein Nutzungsvorbehalt, wenn er maschinenlesbar ist, und die `robots.txt` ist dafür das etablierte Mittel. rebuy sperrt `/kaufen/suchen`, jedes `?q=`/`?query=` und `*/api`; medimops sperrt `?condition=`, `fcIsSearch=` und `FatSearch`; Geizhals sperrt `/games/` ausdrücklich. Gesperrt ist also genau die Suche, die man bräuchte.

Was bleibt, ist eine **Forderung** — „so viel verlangt dieser Anbieter gerade". Die Oberfläche beschriftet sie als „ab X € bei rebuy" bzw. „bei eBay", nie als Wert, und zeigt „unbekannt" statt einer Null (Abschnitt 6 und die Risikozeile zum Händlerpreis).

#### Umfang, Takt und Betrieb

Wie der Schritt seit 20i als GitHub Action läuft, wie oft er fragt, was er liest und welche Wege
verworfen sind, steht in [07-3-ebay-betrieb.md](07-3-ebay-betrieb.md).
