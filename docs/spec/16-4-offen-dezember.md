← [Inhaltsverzeichnis](README.md) · [16.4 Nachträge f1m bis f1q](16-4-nachtraege-dezember.md)

## 16. Umsetzungsreihenfolge – offene Punkte aus den Dezember-Nachträgen

Aus [16-4-nachtraege-dezember.md](16-4-nachtraege-dezember.md) abgeteilt am 10.12.2026 (Datei über 15 KB); Inhalt unverändert bis auf f1z.

#### Durchsicht der Wünsche gegen neuere Fassungen (07.12.2026, nur gelesen)

Einmalig, kein Bau (Wunsch des Nutzers): 304 offene Wünsche gegen IGDB (Plattformen des Spiels, `remakes`, `remasters`, `ports`) und für die Treffer gegen eBay mit dem Abgleich des Marktlaufs (`angeboteFuer`, Plattform PS5 und PS4). Gegen den eigenen Bestand: 0 Wünsche, deren Spiel auf einem anderen Release besessen wird, 0 Spiele mit zwei Wünschen. IGDB: 21 Wünsche, deren Spiel IGDB auch auf einer höheren Plattform führt (meist Upgrade, keine eigene Disc), 7 mit Remaster oder Remake auf höherer Plattform. Der Nutzer hat in der Anwendung umgestellt oder verworfen. Eine Abfrage der IGDB-Beziehungen im Prüfbericht ist damit nicht nötig, solange keine neuen Wünsche dazukommen.

- **Befund „PS4/PS5":** erledigt mit Nachtrag f1t am 10.12.2026 – für PS5 zählt eine Doppelangabe mit PS4 weder als Preis noch als Beleg ([7.3](07-3-ebay.md), [Befund 8](16-4-pruefbericht.md)).
- **„Kein Angebot" ist kein „nur digital":** Drei Wünsche ohne jedes Angebot in beiden Plattformen – einer davon hat eine seltene PS4-Disc (vom Nutzer auf `ja` gesetzt), zwei führt der Store nur für PS4. Die zwei sind Kandidaten für `nein` in der Prüfphase; die Sammelaktion für Block B muss das Herausnehmen leicht machen.

#### Offen, klein (aus 16.4 übernommen)

- **„Rückgängig" für jeden Listenknopf im Spieldetail** (Entscheidung vom 07.12.2026): Heute hat dort nur das Umhängen aus f1m eines, ein gewöhnliches „Auf eine Liste" nicht. Eigener kleiner Nachtrag mit Bild vor dem Bau.
- **Suche in Lücken** – gebaut als Nachtrag f1s am 10.12.2026 ([13.1](13-1-ansichten.md)).
- **Nachtrag f1z – Plattform umstellen per Umzug** – gebaut, deployt und in der Produktion geprüft am 10.12.2026 (Merge `1c28d81`), Regel und Zahlen in [7.2](07-2-matching.md). OKAMI HD ist am selben Abend vom Nutzer umgestellt, das leere PS4-Release danach von Hand gelöscht; ein Löschangebot nach dem Umzug bleibt bewusst weg (Entscheidung vom 10.12.2026). Gezählt am 10.12.2026: 31 Listen nennen mehrere Plattformen; 28 (nicht 23) nennen PS4 und stehen alle auf PS4, 20 mit zugeordneter PS4-Spielzeit, 8 ohne – die Abweichung zur früheren Zählung 23/15 ist nicht erklärt. Fehlende Spielzeit ist kein Gegenbeleg: von den 8 laut Nutzer 6 auf PS4, 1 auf allen dreien, nur OKAMI HD auf PS3. Lesekosten im Testbestand: Umzug 69 Zeilen gelesen / 27 geschrieben, Rückgängig 78 / 30, je zwei D1-Aufrufe.
- **Nachtrag 20j-g – kein Soundtrack als Store-Produkt** – gebaut, deployt und in der Produktion geprüft am 11.12.2026 (Merge `8b32cdc`): `BEIGABE_WOERTER` (soundtrack, ost) schließen wie die Probespiele aus; Regel, Anlass und Messung in [7.4 Falle 3](07-4-store-produktwahl.md). Probe: Die Fassungsliste von RESOGUN (PS4) nennt nur noch das Spiel (7 von 8 Abrufen; der eine mit Soundtrack kam laut Telemetry von der alten Fassung). **Altbestand erledigt:** Der Nutzer ordnete um 10:58 UTC das Spiel von Hand zu – der sofortige Einzelabruf lief noch auf dem alten Code, fand am Spiel keinen Kaufknopf und hängte im Rückfall wieder den Soundtrack an (Ereignis `sync`); nach dem Deploy um 11:27 UTC geleert, Ergebnis `ohne_kauf`, keine Produkt-Id, kein Preis, kein Eintrag in `/store-nachtragen`.
- **Veralteter Produktname nach einem Befund ohne Preis** (11.12.2026, ein Fall): Ein Lauf, der nur einen Befund schreibt, räumt `store_produkt_name` nicht ab – an RESOGUN steht weiter „Original-Soundtrack". Sichtbar nur im Fehlertext der Fassungstafel („Gewählt bleibt …", `FassungTafel.tsx`); die Store-Zeile erscheint ohne Preis nicht. Nicht gezählt, wie viele Releases es betrifft.
- **Spielzeit unter abweichendem Namen nicht zugeordnet** (10.12.2026, ein Fall, nicht gezählt): Eine geteilte PS4-Liste ohne zugeordnete Spielzeit hat bei Sony PS4-Spielzeit unter einem anderen Namen; die automatische Zuordnung (7.7) findet sie nicht.
- **Code an eine Disc ohne Code hängen** – gebaut als Nachtrag f2a am 11.12.2026 ([16.4 Nachträge](16-4-nachtraege-dezember.md)).
- **Lesekosten-Messung wackelt:** `test/lesekosten.spec.ts` (Feed Handy gegen Desktop) las am 10.12.2026 einmal in der vollen Suite 926 statt 940 Zeilen; allein und im zweiten Lauf grün. Ursache offen.
- [16-4-einstellungen.md](16-4-einstellungen.md) (15,4 KB) liegt über 15 KB und ist aufzuteilen; `16-4-finale-stufen.md` ist am 10.12.2026 aufgeteilt ([16-4-sammlung-finalisieren.md](16-4-sammlung-finalisieren.md)).
