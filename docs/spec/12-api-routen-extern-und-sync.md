← [Inhaltsverzeichnis](README.md)

## 12. API-Routen – externe Quellen, Import, Export und Scan

```
GET    /api/igdb/search?q=&plattformen=  Eingebaute Suche mit Rückfällen und Ordnung (7.6), für Spieldetail, Prüfansicht, Import und Nachpflege
GET    /api/igdb/status               { zugangsdaten, gesamt, verknuepft, zurPruefung, ungeprueft, abgelehnt, letzteAktualisierung, discBelegt, discOffen }
GET    /api/igdb/offen                Prüfansicht: Spiele ohne eindeutigen Treffer mit Kandidaten (limit, offset)
POST   /api/igdb/abgleich             ein Schritt: acht Spiele; { geprueft, verknuepft, vorgeschlagen, ohneTreffer, nochOffen, weiter }
POST   /api/igdb/auffrischen          ein Schritt eines Durchgangs: {seit?} – ohne seit beginnt er; 50 seit `seit` nicht aufgefrischte Spiele in einer IGDB-Anfrage; Antwort mit seit, nochOffen (18n-b); vorweg angekuendigt → erschienen bei verstrichenem Datum, Antwort erschienen (8.4, Stufe 15)
POST   /api/igdb/physisch             ein Schritt: Disc-Fassung aus external_games für 50 Spiele; { angefragt, gesetzt, nochOffen, weiter } (7.6, Stufe 14)
POST   /api/igdb/erneut-suchen        alle Spiele zur Prüfung zurück in den Abgleich; { zurueckgesetzt }
GET    /api/unmatched?abgelehnte=1    v_ohne_igdb mit zustand; abgelehnte nur mit Parameter (Stufe 11)
POST   /api/unmatched/:quelle/:id/link  Body: { igdbId, plattform? } – Quelle 'spiel' seit Stufe 9, 'plan_wunsch|todo|backlog|kauf' seit Stufe 11 (Freitext → Spiel; plattform wie bei POST /api/plans)
DELETE /api/unmatched/spiel/:id/link  Verknüpfung lösen; nimmt alles zurück, was von IGDB kam
POST   /api/unmatched/spiel/:id/ablehnen  "Gibt es bei IGDB nicht" – gespeicherte Entscheidung
POST   /api/unmatched/spiel/:id/suchen    Ablehnung zurücknehmen; der nächste Abgleich sucht erneut

GET    /api/imports/wishlist          Läufe mit Zählern (gesamt, ungeprueft, klar, mehrdeutig, ohneTreffer, uebernommen, uebersprungen, schonVorhanden)
POST   /api/imports/wishlist          Body: { text, dateiname?, jahr? } → parst, legt Lauf und Zeilen an; { id, form, zeilen, ueberschriften, zusammengefuehrt }
GET    /api/imports/wishlist/:id      Lauf mit Zählern; ?gruppe=klar|unklar|uebersprungen|uebernommen&limit&offset → Zeilen mit Kandidaten
DELETE /api/imports/wishlist/:id      Lauf verwerfen; übernommene plan_entry bleiben
POST   /api/imports/wishlist/:id/abgleich     ein Schritt: acht Zeilen; { status, geprueft, sammlung, eindeutig, mehrdeutig, ohneTreffer, nochOffen, weiter }
POST   /api/imports/wishlist/:id/uebernehmen  ein Schritt: 25 klare Zeilen, eine IGDB-Anfrage; { uebernommen, spieleAngelegt, nochOffen, weiter }
POST   /api/imports/wishlist/:id/zeilen/:zeileId/entscheiden
                                      Body: { aktion: 'igdb', igdbId, plattform? } | { aktion: 'freitext' } | { aktion: 'ueberspringen' } | { aktion: 'zuruecknehmen' }
                                      igdb/freitext schreiben plan_entry sofort (201), 409 bei offenem Duplikat; zuruecknehmen löscht ihn wieder
PATCH  /api/imports/wishlist/:id/zeilen/:zeileId            Body: { titel } – umbenennen, Abgleich der Zeile zurücksetzen
POST   /api/imports/wishlist/:id/zeilen/:zeileId/aufteilen  Body: { titel: string[] } – Sammelzeile trennen

GET    /api/export/:liste.csv         sammlung|wunsch|todo|backlog|kauf|luecken|trophaeen; Semikolon und BOM (14.4)
GET    /api/export/backup.json        Vollsicherung: die 19 Fachtabellen, ohne Rohantworten und Zugangsdaten (14.2)
GET    /api/backup/status             { letzterErfolgAm, letzterCommit, tageSeit }
GET    /api/betrieb/warnungen         { warnungen[]: art, stufe (rot|kenntnis), text, ziel?, zielText? } – ein D1-Aufruf (Stufe 18m; `zugangsende` entfällt seit 18m-c, 16.2)
GET    /api/preisalarme               { alarme[]: id, releaseId, gameId, titel, plattform, kanal, art (tief|median|grenze), reihe, preisCents, vorherCents, aktualisiertAm } – offene Meldungen mit offener Absicht (Stufe 20g, 16.2)
POST   /api/preisalarme/:id/quittieren  der Haken an der Meldung; 404, wenn sie nicht mehr offen ist (20g)
POST   /api/preisalarme/:id/zuruecknehmen  nimmt den Haken zurück; 409, wenn es zu Release und Kanal eine neuere offene gibt
POST   /api/backup/vermerk            Body: { zeitpunkt (ISO), commit? } – die Backup-Action meldet ihren Lauf

GET    /api/upcoming                  { anzahl, eintraege[] } aus v_erscheint_bald: planId, art, spielId, releaseId, titel, bild, plattform, erscheinungsdatum, favorit (Stufe 15)

GET    /api/events?quelle=&limit=50&vor=<id>   { quelle, limit, weiter, ereignisse[] } aus game_event, neueste zuerst (8.5, Stufe 16): id, zeitpunkt, quelle, spielId, releaseId, titel, art, feld, alt, neu, detail, text (zur Lesezeit gebildet); vor = id der letzten gezeigten Zeile (Keyset)
GET    /api/games/:id/events?limit=20&vor=<id> dasselbe für ein Spiel (idx_event_game); 404 ohne Spiel

GET    /api/gaps?verworfene=1&unbekannte=1  { anzahl, verworfen, unbekannt, luecken[], moeglich[] } aus v_luecken, je Zeile seit 20e-b `kritik` und `erscheinungsdatum` aus `game`; verworfene und unbekannte nur mit Parameter
                                      je Zeile seit Stufe 20 gebrauchtpreisAnbieter, marktGeprueftAm und
                                      marktRohangebote (0 = eBay kennt nichts, null = ungeprueft) und
                                      gebrauchtpreisUrl (Stufe 20e), je Zeile planId des verworfenen Kaufeintrags und
                                      aufKaufliste (f2m: id des offenen Kaufeintrags oder null, wie bei den Plänen)
POST   /api/gaps/:releaseId/verwerfen „physisch nicht gewünscht": plan_entry kauf/luecke/verworfen (5.3); 409 bei vorhandenem Kaufeintrag; Rückgängig über DELETE /api/plans/:id
GET    /api/backlog-candidates        { anzahl, abgelehnt, kandidaten[] } aus v_backlog_kandidaten, je Kandidat nurPlus (5.4)

POST   /api/scan                      Body: { ean } – 400 bei Form oder Prüfziffer; speichert seit Stufe 17d nichts (scans: 0); { ean, treffer: mapping|angebot|keiner, release? { releaseId, spielId, titel, plattform, bild, exemplare },
                                      angebot? { titel, plattform }, scans }
GET    /api/scan/:ean/online          eBay live (Stufe 17c): { ean, quelle, angebote, titel, eindeutig, zielSpielId, kandidaten[] };
                                      liest nur, schreibt nichts und ordnet nichts zu; 503 ohne Zugangsdaten oder bei erschöpftem Kontingent
POST   /api/scan/:ean/assign          Body: { releaseId } oder { spielId, plattform } (Release entsteht bei Bedarf), seit f1h auch { ziele: [...] } (eine Hülle, höchstens 6, 409 an einem Ziel schreibt nichts, 3) – legt Disc mit EAN und Mapping an, erledigt Kauf/Wunsch;
                                      201 wie POST /api/physical-copies plus ean, spiel { spielId, titel, plattform }; ein vorhandenes Mapping wird überschrieben
                                      seit f1j: Ziel auch { igdbId, plattform } (legt an, 503/502 bei IGDB), `anhaengen: true` lässt das
                                      Mapping stehen, je Disc `spielNeu`; ein Batch, über 50 Anweisungen 400 (9.1)
DELETE /api/scan/:ean                 Mapping lösen (Rückgängig: erst DELETE /api/physical-copies/:id); die Disc bleibt; 404 ohne Mapping

```

Sync, Feed, Preisverlauf, Trophäen und Kennzahlen: [12-api-routen-sync-und-kennzahlen.md](12-api-routen-sync-und-kennzahlen.md).
