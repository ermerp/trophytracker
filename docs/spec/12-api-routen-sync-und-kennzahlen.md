← [Inhaltsverzeichnis](README.md)

## 12. API-Routen – Sync, Feed, Preisverlauf und Kennzahlen

Fortsetzung von [12](12-api-routen-extern-und-sync.md).

```
POST   /api/sync/markt                eine Portion Gebrauchtpreise (20 Releases, Stufe 20); 503 ohne
                                      eBay-Zugangsdaten, 502 bei Ratenlimit; { status, geprueft, mitPreis,
                                      discBelegt, ohneAngebot, nochOffen, weiter }
GET    /api/sync/markt                { zugangsdaten, mitPreis, geprueft, ohneAngebot, offen }
POST   /api/sync/markt/verwerfen      Body: { releaseId, itemId } – das Angebot kommt auf die Sperrliste des
                                      Releases (Stufe 20h), danach derselbe Neuabruf wie im Cron.
                                      { verworfene[], preis } – 409, wenn der Nachtlauf das Angebot inzwischen
                                      ersetzt hat (statt stillschweigend das falsche zu verwerfen), 400 bei
                                      unbrauchbarer Kennung, 503 ohne eBay-Zugangsdaten.
                                      SCHEITERT DER NEUABRUF, FEHLT `preis` GANZ und `meldung` sagt warum –
                                      das ist nicht `preis: null` ("kein Angebot"); verworfen ist trotzdem
POST   /api/sync/markt/verwerfen/ruecknahme
                                      Body: { releaseId, itemId } – Zeile aus der Sperrliste, derselbe
                                      Neuabruf; 404, wenn dort nichts steht. Der Preis kommt zurueck, sofern
                                      eBay das Angebot noch fuehrt (6)
GET    /api/sync/markt/verwerfen/:releaseId
                                      { verworfene[] } mit itemId, titel, preisCents, verworfenAm – fuer die
                                      Tafel am Preis; die Listen tragen nur die Anzahl
GET    /api/sync/store                { mitPreis, imAngebot, imPlusKatalog, geprueft, ohneId, ohneWebstore }
POST   /api/sync/store/:releaseId     EIN Release jetzt pruefen, ohne Frist (Stufe 21d); Koerper optional
                                      { adresse } – kopierte Store-Adresse (Produkt oder Concept) oder blosse
                                      Id, 400 wenn unlesbar. Speichert und holt den Preis im selben Aufruf
GET    /api/sync/store/:releaseId/fassungen
                                      Fassungen zur Wahl, schreibt nichts (20j-c, 16.4)
GET    /api/sync/store/offen          { eintraege, vermerkt } – eintraege: wo Nachpflege etwas bringt
                                      (`ohne_id`, ohne PS3/Vita, ohne Vermerk; zaehlt die Glocke), vermerkt:
                                      als "nicht im Store" vermerkte (20j-c-b, 16.4)
POST   /api/sync/store/:id/nicht-im-store   Vermerk setzen; DELETE nimmt ihn zurueck. 400 PS3/Vita, 404
GET    /api/sync/store/lage           { ziele[] } – alle faelligen Releases fuer die Store-Action (Stufe 20j),
                                      ein D1-Aufruf mit einer Abfrage, nichts sonst
POST   /api/sync/store/concepts       Body: { releaseIds } – Concept-Ids aus IGDB fuer die, denen eine fehlt;
                                      die Route liest selbst, wer eine braucht. { concepts: [{ gameId,
                                      conceptId }] }, 503 ohne IGDB, 502 bei einem Ausfall (die Action
                                      macht dann ohne weiter)
POST   /api/sync/store/ergebnisse     Body: { ergebnisse: [{ releaseId, preis } | { releaseId, befund,
                                      nurKatalog }] }, 1 bis STORE_JE_POST (10); ein Lese- und ein
                                      Schreib-Batch. Produkt-Id, Preis und Befund streng geprueft (400),
                                      unbekannte Id uebergangen und gezaehlt. { geprueft, mitPreis,
                                      imAngebot, imPlusKatalog, zugeordnet, ohneTreffer, unbekannt,
                                      preisalarme, alarmeEntfallen } – seit 20g mit den Meldungen im selben Schreib-Batch
                                      preis traegt seit 20j-d optional hoeher { produktId, produktName,
                                      eigenCents } und eigenGrundspiel; fehlend und null heissen beide
                                      "die eigene Fassung gilt" bzw. "unbekannt"
POST   /api/sync/store/ausgang        Body: { art: 'begonnen' } oder { art: 'ende', sechs Zahlen, fehler? }
                                      – Beginn unter `store_begonnen`, Ausgang unter `store` mit
                                      Verlaufszeile; `store_geprueft`, wenn geprueft > 0 oder ohne Meldung
                                      nichts mehr faellig ist. Die Meldung ist ein Code, Fremdtext 400
POST   /api/sync                      ein Schritt; ein neuer Lauf trägt started_by = 'nutzer'
POST   /api/sync/besitz               eine Seite der Kaufliste, von Hand (Stufe 18e); überspringt die Sieben-Tage-Frist, nicht die Blätterung;
                                      Antwort wie der Cron-Schritt ({ status, geholt, kauf, plus, entfallen, erledigt, weiter, meldung }), 502 bei Fehler
POST   /api/sync/trophaeen            eine Portion Einzeltrophäen (vier Listen, Stufe 19b); höchstens ein
                                      vollständiger Durchlauf je Tag – wegen der Schreibgrenze, nicht wegen PSN
GET    /api/sync/trophaeen            wie weit die Erstbefüllung ist, dazu das Trophäen-Level
GET    /api/feed                      Dashboard-Feed aus ZWEI Quellen (Stufe 19b): game_event und die
                                      erspielten Trophäen, zur Lesezeit nach Zeit gemischt; ?anzahl= (8, höchstens 20, 8.5),
                                      kein Blättern. Trophäenzeilen erst, wenn die Erstbefüllung durch ist
GET    /api/releases/:id/trophaeen    die Trophäen EINES Release mit ihren Gruppen (Stufe 19b);
                                      je Release, nicht je Spiel – zwei Fassungen haben zwei Listen
GET    /api/releases/:id/preise       der Preisverlauf EINES Release fürs Diagramm (Stufe 20f): { bis, punkte[], reihen[], gemeldetCents } – `reihen` vor dem Verdichten (f2l, 6)
                                      mit reihe (haendler|markt|store), stand, preisCents und quelle. Die EINZIGE
                                      lesende Route auf price_snapshot. Verdichtet beim Lesen (Tag bis 90 Tage,
                                      davor Woche), ohne die Punkte verworfener Angebote (20h); `bis` ist der
                                      Stand des SERVERS. Unbekannte Id: leere Liste, kein 404
GET    /api/stats/jahre               Trophäen je Jahr (Stufe 19b). Eigene Route, weil die Auswertung
                                      18 060 Zeilen liest: vergangene Jahre aus app_setting, das
                                      laufende live
GET    /api/sync/status               zugang, trophaeen, letzterLauf und letzterAutomatischerLauf (je mit ausloeser; seit Stufe 18),
                                      cronVerlauf und besitz { fertigAm, fehlerAm, laeuft } (Stufe 18e);
                                      zugaenge[] mit eingetragenAm, angekuendigtBis, letzterErfolgAm, ausgang und endeAm (Stufe 19e)
POST   /api/settings/npsso            nimmt den GANZEN eingefuegten Text (Wert, JSON oder ganze Seite, Stufe 19e);
                                      400, wenn darin nicht genau ein 64-Zeichen-Wert steht

GET    /api/stats                     Kennzahlen fuers Dashboard (Stufe 19a): { spiele, releases, plattformen[], status, trophaeen, listen, letztesPlatin, letzteTrophaee }
                                      plattformen[] in der Reihenfolge PS5, PS4, PS3, PSVITA, je mit nurPlus (Stufe 24): digital nur ueber PS Plus.
                                      letzteTrophaee: zuletzt erspielte Trophaee jeder Stufe, mit symbol (PSN, Stufe 24b); ohne Zuordnung mit spielId null.
                                      Liest gegen die Produktion rund 486 Zeilen mehr als vorher (Plattformabfrage 3 831 statt 3 345, 07.11.2026).
                                      plattformen je PS3/PS4/PS5/PSVITA mit releases, spiele, mitListe, platin, platinMoeglich, disc, digital – immer alle vier, fehlende als 0;
                                      status als Record ueber die sieben play_status-Werte (ein Release ohne Zeile zaehlt als nicht_gespielt);
                                      trophaeen mit listen, ohneZuordnung, erspielt, definiert, platinErspielt, platinMoeglich und stufen[] (Platin, Gold, Silber, Bronze – in dieser Reihenfolge);
                                      letztesPlatin ist das zuletzt **gespielte** Spiel mit Platin, nicht das zuletzt erspielte (7.7), oder null.
                                      Gezaehlt wird dieselbe Sammlung wie bei /api/games: Releases ausserhalb der Sammlung (Abschnitt 3) bleiben aussen vor
```
