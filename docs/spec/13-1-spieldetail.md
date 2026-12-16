← [Inhaltsverzeichnis](README.md)

## 13.1 Ansichten – Spieldetail

Teil von Abschnitt 13.1 ([13-1-ansichten.md](13-1-ansichten.md)), überarbeitet mit Nachtrag f2l nach dem Prototyp vom 16.12.2026.

### Reihenfolge nach Lage

Was auf der Karte eines Release steht, bestimmt seine Lage (`releaseLage`, `frontend/src/spieldetail/lage.ts`, `test/spieldetail-lage.spec.ts`):

| Lage | Karte |
|---|---|
| gespielt | Trophäen, Status, Spielzeit, Preise zugeklappt |
| gespielt und gewünscht oder auf der Kaufliste | dasselbe, Preise offen |
| nur gewünscht oder auf der Kaufliste | Preise offen und zuoberst, ohne Status und ohne Satz zur Trophäenliste |
| im Besitz, nie gestartet | Status, Preise zugeklappt (gewünscht: offen) |

- **„Gespielt"** heißt Trophäenliste, Spielzeit, ein Status eines begonnenen Spiels oder der Vermerk „Gespielt ohne Besitz"; `unentschieden` zählt nicht.
- **Beim reinen Wunsch** liegt „Zustand ändern" im Release-Menü. Steht das Release auf To-Do oder Backlog oder ist es `unentschieden`, bleibt die Statuszeile.
- **Mehrere Releases** stehen nach Gewicht: gespielt, gewollt, gelistet, im Besitz, nichts davon. Ein Release, das weder gespielt noch gewollt noch gelistet ist, steht neben einem gewichtigeren als **eine Zeile zum Aufklappen**; stehen nur solche da, bleiben die gewichtigsten offen.

### Preise

Ein Block (`PreisBlock`) trägt aktuelle Preise, Diagramm und Alarmfeld. Zugeklappt nennt seine Kopfzeile den aktuellen Gebraucht- und Store-Preis; der Gebrauchtpreis fehlt, wenn die Disc im Regal liegt. Beim reinen Wunsch steht der Gebrauchtpreis groß: **Händler vor Markt, auch wenn der Markt billiger ist**, wie in den Listen (Entscheidung des Nutzers vom 16.12.2026; der Prototyp nahm den günstigsten). Der Verlauf wird erst geladen, wenn der Block offen ist. Diagramm: [Abschnitt 6](06-marktdaten.md), Alarmfeld: [16.2](16-2-preisalarm.md).

### Spalten und Hintergrundbild

Auf dem Handy eine Spalte mit zugeklapptem Verlauf, ab 48 rem zwei (Held, Karten), ab 80 rem drei mit **offenem Verlauf** rechts. Hinter dem Kopf liegt das Hintergrundbild aus IGDB ([7.6](07-6-hintergrundbild.md)); Gestaltung: [13.3](13-3-gestaltung-und-pwa.md).

### Die Teile

Kopfzeile mit Zurück-Pfeil, Punktmenü und Zahnrad – **ohne Titel**, denn er steht gross im Heldenblock darunter. Die Leiste bleibt, weil sie klebt: Zurück und das Menü sollen auch weit unten erreichbar sein. Darunter der **Heldenblock**: Cover im Hochformat, der Titel als Überschrift mit einem **Stift** daneben, die Wertungen „Spieler 79/100" vor „Kritiker 86/100" (seit 20k, Entscheidung des Nutzers vom 22.10.2026; auf dem Handy untereinander, ab 48 rem in einer Zeile, fehlender Wert „unbekannt"), darunter `2023 · IGDB` mit Link auf den Eintrag, und die offenen Listeneinträge als Pillen – **alle vier Arten** (Wunsch, Kauf, To-Do, Backlog), das × nur an Wunsch und Kauf: Ein offener To-Do- oder Backlog-Eintrag verschwindet wie in den Listen (B25) nur über den Status (Entscheidung des Nutzers vom 16.12.2026) –, und ein „+ Auf eine Liste", das immer an einem **Release** anlegt, nie am Spiel.

Dann **eine Karte je Release**: In **einer Zeile** das Plattform-Kennzeichen (in der grossen Fassung – hier ist es die Überschrift der Karte, nicht eine Nebenangabe wie in einer Kachel), **der Besitz als zwei Knöpfe** (Disc, digital) und das Punktmenü. Gesetzt ist hell und trägt nur das Wort; fehlend steht gestrichelt da – die Disc fragt vor dem Anlegen nach, der digitale Knopf öffnet eine **Wahl der Quelle** (Kauf, PS Plus, Testversion, Sonstiges) **ohne Vorauswahl**. Das ist kein Komfortdetail: Ein Auswahlfeld mit „Kauf" als erstem Eintrag hat in der Produktion **acht falsche Einträge** erzeugt – alle am Anfang des Alphabets, alle „Kauf", obwohl es PS-Plus-Titel waren (gemessen am 27.09.2026). Ein freiwilliges Feld bleibt leer, statt mit einem plausiblen Wert vorbelegt zu werden (Abschnitt 3); von PSN Erkanntes ist Anzeige und kein Knopf (7.7).

Deckt der Kauf eine weitere Plattform ab (Cross-Gen-Kauf, Nachtrag f1o), steht unter der Kopfzeile still „Der Kauf schließt PS4 ein – von PSN erkannt." mit dem leisen Knopf „gilt nicht für PS4" – an dem Release, das den Kauf trägt, statt eines zweiten Release; die Plattform kommt aus dem Vermerk. Der Knopf merkt die Ablehnung, die Zeile verschwindet, und die Meldung oben trägt „Rückgängig", das beide Werte von vorher wiederherstellt.

**Je Release genau eine Disc** (Entscheidung des Nutzers vom 27.09.2026): Der Knopf trägt nie eine Stückzahl, und mehrere Exemplare desselben Release werden nicht geführt – in der Produktion gibt es auch keines (0 von 53 erfassten Discs). Die Nebenzeile eines gesetzten Knopfes entfällt, weil neben dem Kennzeichen je rund 50 px für das Wort bleiben; die Herkunft steht im `title` und im Menü.

Darunter Prozentwert in der Zustandsfarbe, Fortschrittsbalken, **der eigene Zustand als Punkt und Wort mit „ändern"**, die vier Trophäenstufen absteigend in ihren Metalltönen, und eine Fusszeile mit **zwei festen Zeilen** – „zuletzt gespielt …" und „Spielzeit …" (bei PS3 und Vita fehlt die zweite); nebeneinander mit „·" läge der Umbruch je nach Datumslänge woanders. Unter 360 px (22,4 rem) rücken die beiden Besitzknöpfe unter das Kennzeichen: Bei 320 px blieben ihnen je 84 px, und „erfassen" schnitt ab (gemessen 27.09.2026). Ab 19b klappt darunter die Trophäenliste mit erspielt/offen auf (7.7).

Zuletzt der zugeklappte Block **„Verlauf"** (seit Stufe 16, 8.5): die letzten 20 Ereignisse mit Zeit, Quelle als Pille und Satz, „ältere anzeigen". Ab 80 rem steht er offen in der dritten Spalte (unten).

**Zwei Punktmenüs** tragen alles Seltene: am Release die Disc-Fassung ja/nein/unbekannt mit Quelle (die Meldung danach nennt, was `nein` an Kauf und Wunsch erledigt hat, f1p), die **Store-Fassung** mit Name und Preis und „ändern", das eine Auswahltafel der Fassungen unter dem Store-Preis öffnet (20j-c, [16-4](16-4-einstellungen.md); bei PS3 und Vita und ohne Concept-Id das Feld für die Store-Adresse, außer bei PS3 und Vita darunter „Im Store suchen" und „Nicht im Store", vermerkt stattdessen „Nicht im Store – von dir vermerkt" mit „zurücknehmen", 20j-c-b), die **Schnittfassung** („vermerken“/„zurücknehmen“ mit Rückgängig; gesetzt steht unter dem Kopf der Karte die Marke „geschnitten“ im Warnton, ohne Vermerk nichts, f2f, Abschnitt 3), der Rohtitel von Sony mit `np_communication_id` (er weicht bei 132 der 431 Listen ab und wäre auf der Karte jedes dritte Mal eine zweite Zeile), das Entfernen einzelner Exemplare und von Hand angelegter Berechtigungen, und „Release löschen"; in der Kopfzeile die IGDB-Angaben und -Aktionen („Anderen Eintrag wählen", „Verknüpfung lösen", Suche, „Gibt es bei IGDB nicht"), „+ Release" je freier Plattform und „Spiel löschen".

**Neun Felder zeigt die Ansicht nicht mehr** (Entscheidung des Nutzers vom 27.09.2026, gemessen gegen die Produktion): Note, Notiz, Begonnen, Beendet (0 von 431 gesetzt), Zustand, Kaufdatum, Kaufpreis (0 von 53), Edition, Region (0 von 489). Sie bleiben in Schema, API und Export – die Oberfläche gab nur ihren meisten Platz an Felder, die nie jemand gefüllt hat. Trophäenfortschritt und eigene Bewertung stehen weiter nebeneinander und werden nie verrechnet; die Bewertung zieht seit 5.5 To-Do und Backlog nach.
