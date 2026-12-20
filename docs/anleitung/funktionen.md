← [Anleitungen](../../README.md)

# Funktionen im Überblick

Was die Anwendung kann, je Zeile mit dem Abschnitt der Spezifikation, der es beschreibt.

| Funktion | Umfang | Abschnitt |
|---|---|---|
| Deployment | GitHub Action baut und deployt bei Push auf `main`, Migrationen davor; reine Doku-Pushes (`docs/`, `README.md`, `CLAUDE.md`) deployen nicht | [15.2](../spec/15-repository-deployment.md) |
| Sicherung vor Migration | Dump gegen die Zeilenzahlen der Datenbank, Abbruch bei Abweichung; Datenmigrationen protokollieren ihre Wirkung | [14.2](../spec/14-backup-export.md) |
| Zugriffsschutz | Cloudflare Access vor dem ganzen Worker, ein Access Service Token für Maschinen-Endpunkte | [15.3](../spec/15-repository-deployment.md) |
| Schema | 31 Tabellen, 54 Migrationen, sieben Views (19.12.2026); Zugriff nur über `src/db/` | [3](../spec/03-sammlung.md), [11](../spec/11-sichten.md) |
| PSN-Anbindung | NPSSO einfügen, Token-Kette mit Rückfall, Zustand dreistufig mit Frühwarnung vor dem erwarteten Ende | [7.1](../spec/07-1-psn-trophaeen.md) |
| Trophäen-Sync | Zwei Phasen (Abruf, Normalisierung), begrenzte Arbeit je Aufruf, Rohantworten der jüngsten drei Läufe | [10](../spec/10-sync-protokoll.md) |
| Zuordnung | Trophäenlisten als Gruppenvorschläge, einzeln korrigierbar, auftrennbar | [7.2](../spec/07-2-matching.md) |
| Sammlung | Kacheln oder Zeilen (je Liste gemerkt), Chip-Filter, Suche hinter der Lupe, Seiten à 100 | [13](../spec/13-1-ansichten.md) |
| Spieldetail | Heldenblock, eine Karte je Release, Besitz als zwei Knöpfe, Trophäenliste, Verlauf | [13](../spec/13-1-ansichten.md) |
| Besitz | Disc **je Release genau eine** oder digitale Berechtigung mit Quelle; Erfassen erledigt Kauf und Wunsch | [3](../spec/03-sammlung.md), [5](../spec/05-absichten.md) |
| Navigation | Vier Symbole in der Leiste unten (Handy) bzw. Seitenleiste mit Text (Desktop), Filter in der URL | [13](../spec/13-2-darstellungsregeln.md) |
| Bewertung | Fünf Werte, nie vom Sync überschrieben; zieht To-Do und Backlog nach | [4.2](../spec/04-fortschritt.md), [5.5](../spec/05-4-todo-und-kopplung.md) |
| Abweichungen | Wo Trophäenstand und eigene Bewertung auseinandergehen, mit Link ins Spiel | [11](../spec/11-sichten.md) |
| Prüfliste | Ein Spiel pro Bildschirm, sechs Aktionen mit Tastenkürzeln; Einträge für Erstimport, neue Trophäen, DLC | [8.1](../spec/08-1-pruefliste.md) |
| Nur PlayStation | PS3, PS4, PS5, Vita – sonst nichts. Ein IGDB-Eintrag ohne genannte Plattform ist nirgends ein Treffer | [7.6](../spec/07-6-igdb.md) |
| IGDB | Cover, Kritikerwertung, Erscheinungsdatum, Disc-Nachweis; nächtliches Auffrischen mit 7-Tage-Frist | [7.6](../spec/07-6-igdb.md) |
| IGDB-Titel | Ein Spiel ohne Trophäenliste übernimmt beim Verknüpfen den IGDB-Namen, änderbar im Spieldetail | [7.6](../spec/07-6-igdb.md) |
| Ohne Zuordnung | Freitext-Einträge und Spiele ohne IGDB-Eintrag listenübergreifend, abgelehnte hinter einem Umschalter | [8.3](../spec/08-3-metadaten.md) |
| Wunschliste | Preisliste in Zeilen (gebraucht und digital), Favoriten zuerst, Filter, Menü je Zeile; erledigt wird durch Erfassen. Jeder Wunsch hängt an einem Release | [5](../spec/05-absichten.md) |
| Wunschlisten-Import | Datei oder Textfeld, Jahres- und Plattformlisten, Abgleich in Schritten, Durchsicht je Zeile | [8.2](../spec/08-2-wunschlisten-import.md) |
| To-Do | Eigene Reihenfolge, die **ganze Karte** zieht (Finger, Maus, Tastatur), sofort gespeichert; heißt „am Spielen" | [5.4](../spec/05-4-todo-und-kopplung.md) |
| Backlog | Sortiert und gefiltert wie die Wunschliste, Kandidaten aus dem Besitz; heißt „pausiert" | [5.4](../spec/05-4-todo-und-kopplung.md) |
| Lücken | Digital gespielt, Disc belegt, mit „auf die Kaufliste"; Umschalter zu „Disc unklar" mit **zwei** Knöpfen (gibt es / gibt es nicht) | [5.3](../spec/05-3-luecke-verwerfen.md) |
| Kaufliste | Gespeist aus Lücken und Wünschen (ein Wunsch kommt als **Kopie**, der Wunsch bleibt offen); „Disc erfassen" erledigt Kauf und Wunsch | [5](../spec/05-absichten.md) |
| Erscheint bald | Unveröffentlichte Titel, `angekuendigt → erschienen` täglich im Cron | [8.4](../spec/08-4-unveroeffentlicht.md) |
| Gebrauchtpreise | Zwei eBay-Suchen je Release (Händler, Markt), Titelabgleich Pflicht, als Link aufs Angebot, sortierbar; ein untaugliches Angebot lässt sich verwerfen und zurücknehmen | [7.3](../spec/07-3-ebay.md) |
| Preisverlauf | Diagramm je Release im Spieldetail: eine Treppe je Kanal (Händler, Markt, Store), verdichtet beim Lesen, verworfene Angebote bleiben draußen | [6](../spec/06-marktdaten.md) |
| Store-Preise | Neupreis der digitalen Fassung aus der gerenderten Produktseite, „im PS-Plus-Katalog", Angebote mit Grundpreis | [7.4](../spec/07-4-store-preise.md) |
| Spielzeit und digitaler Besitz | Aus PSN ergänzt, nie importiert; `kauf` schlägt `plus`, PS+ ist eine Momentaufnahme | [7.7](../spec/07-7-psn-weitere-daten.md), [PS+](../spec/07-7-ps-plus-gegen-kauf.md) |
| Einzeltrophäen | Jede Trophäe mit Seltenheit, Stufe und Fortschrittszähler; Liste je Release, Level und Jahre im Dashboard | [7.7](../spec/07-7-einzeltrophaeen.md) |
| Dashboard | Kennzahlen je Plattform, Trophäen je Stufe, Feed aus zwei Quellen; Betriebswarnungen rot, „zur Kenntnis" und Zählendes an der Glocke | [13](../spec/13-1-ansichten.md) |
| Preisalarm | Die Glocke meldet ein Allzeittief, einen Preis deutlich unter dem üblichen (25 % und mindestens 5 €) oder unter der eigenen Grenze, je Release mit offener Absicht; Kanal nach Disc-Fassung, quittiert über den Haken | [16.2](../spec/16-2-preisalarm.md) |
| Spiel anlegen | Aus der Sammlung oder beim Scannen, mit IGDB-Suche oder ohne IGDB-Eintrag | [9.2](../spec/09-barcode.md) |
| Scannen | Kamera (Handy, Webcam), EAN-13/UPC-A/EAN-8, zwei Lesungen zur Bestätigung (UPC-A drei); „Überspringen" speichert nichts | [9](../spec/09-barcode.md) |
| EAN-Auflösung | `ean_mapping` → `market_offer` → **eBay live** → upcitemdb als Rückfall, alles im Moment des Scannens | [9.2](../spec/09-barcode.md) |
| Änderungen | `/aenderungen`: wer wann was geschrieben hat, nach Quelle filterbar, Keyset-Blätterung; im Spieldetail als Block | [8.5](../spec/08-5-aenderungsprotokoll.md) |
| Automatik | Zwei Cron-Fenster (PSN 00–03 UTC mit 36 Aufrufen, Wartung 03–05 UTC mit 24), je Aufruf **ein** Schritt, Verlauf verdichtet | [10.1](../spec/10-1-cron.md) |
| App | Installierbar (PWA) mit eigenem Pokal-Symbol; offline alle Leseansichten, Balken „Offline" | [13](../spec/13-3-gestaltung-und-pwa.md) |
| Gestaltung | Linie „Vitrine", nur dunkel, alle Werte aus `frontend/src/tokens.css`, Saira, eigener Zeichensatz | [13](../spec/13-3-gestaltung-und-pwa.md) |
| Lesekosten | `test/lesekosten.spec.ts` misst die heißen Abfragen gegen Produktionsgröße, Leseansichten und Schreibschritte | [2](../spec/02-stack.md) |
| Sicherung | Wöchentliche GitHub Action ins private Repo, zwei Formate, Warnung ab acht Tagen Alter | [14.2](../spec/14-backup-export.md) |
| Wiederherstellung | Geprobt am 14.09. und 19.12.2026 – der Dump wird vorher geordnet (`scripts/dump-ordnen.mjs`), sonst scheitert er | [14.3](../spec/14-3-wiederherstellung.md) |
| Export | CSV je Liste und `backup.json` mit 21 Fachtabellen, beides über den Access Service Token | [14.4](../spec/14-backup-export.md) |
