← [Anleitungen](../../README.md)

# Anbindungen: PlayStation, IGDB, Barcodes

## PlayStation-Anbindung

Die Anbindung ist inoffiziell. Der Zugang läuft über das **NPSSO** – ein Cookie
aus dem angemeldeten Browser, kein Passwort:

Seit Stufe 19e führt der Knopf **„Zugang erneuern"** in den Einstellungen durch den
Vorgang:

1. Knopf drücken – Sonys Seite geht in einem neuen Tab auf
2. Dort kopieren – am Handy mit einem langen Tippen auf die Zeichenfolge, die
   damit am Stück markiert ist; „Alles auswählen" geht genauso. Sonys Seite
   stellt das JSON sehr klein dar; lesen muss man es nicht
3. Zurück zu Trophytracker – die App liest die Zwischenablage, prüft den Zugang
   gegen PSN und speichert ihn

Nichts heraussuchen: Das Feld nimmt den blanken Wert, das ganze JSON und die ganze
Seite an. Fehlt die Zwischenablage-Berechtigung, steht der Weg von Hand darunter.

**Automatisch geht es nicht, und das ist gemessen** (29.09.2026): Sony erlaubt den
Abruf von fremder Herkunft zwar (CORS steht offen), aber der Browser hängt das
Cookie dabei nicht an (`SameSite`) – dieselbe Regel, die verhindert, dass eine
beliebige Webseite deine PSN-Sitzung mitliest. Ein neues Tab auslesen darf eine
Seite ebenso wenig. Der Kopierschritt ist deshalb nicht wegzubekommen, nur kurz zu
halten.

**Wie lange ein Zugang hält, zeichnet die App auf** (`psn_zugang`, Migration 0026).
Sony kündigt beim Ausstellen rund 60 Tage an; der Zugang vom 04.09.2026 hielt 25.
Gewarnt wird deshalb nach dem früheren Ende – Sonys Datum oder Eintragung plus die
kürzeste gemessene Lebensdauer –, 14 Tage vorher zur Kenntnis, 3 Tage vorher rot, und
gezählt werden nur abgelehnte Zugänge: Wer früher erneuert, erfährt nie, wie lange seiner
gehalten hätte.

**Ablage.** NPSSO und Refresh-Token liegen AES-GCM-verschlüsselt in D1, der
Schlüssel als Cloudflare Secret. Ein Datenbank-Dump enthält damit keinen
verwertbaren Zugang. Warum nicht als Cloudflare Secret: Ein Worker kann keine
Secrets schreiben, ein Eingabefeld braucht aber eine beschreibbare Ablage –
siehe [Abschnitt 7.1](../spec/07-1-psn-trophaeen.md).

**Keiner dieser Werte erscheint jemals in einer API-Antwort oder im Log**, auch
nicht gekürzt. Durchgesetzt über die Hülle `Geheimnis` in
[`src/domain/secret.ts`](../../src/domain/secret.ts), geprüft von
`test/keine-lecks.spec.ts`.

**Abruf.** Ein Aufruf von `POST /api/sync` holt **eine** Seite à 100 Titel und
merkt sich den nächsten Offset – der Free Tier erlaubt 10 ms CPU je Aufruf, und
Cron Trigger haben dieselbe Grenze. Die Oberfläche ruft so lange erneut auf, bis
der Durchlauf fertig ist. Ein Lauf hat **zwei Phasen**: erst alle Seiten roh
holen, dann zu `trophy_progress` normalisieren. Die Normalisierung fasst PSN
nicht an und lässt sich jederzeit wiederholen:

```
POST /api/sync/normalize     # setzt zurück, danach normalisiert POST /api/sync erneut
```

Das ist der praktische Nutzen der Trennung: Ist die Abbildung falsch, wird sie
korrigiert und erneut ausgeführt, statt die Daten neu von Sony zu holen. Die
gemessenen CPU-Werte je Aufruf, die Portionierung und was am Ende jeder
Normalisierung in die Prüfliste eingereiht wird, stehen in
[Abschnitt 10](../spec/10-sync-protokoll.md) und
[8.1](../spec/08-1-pruefliste.md).

**CPU nachmessen:** GraphQL-Analytics (`workersInvocationsAdaptive`) für
Quantile, Workers-Observability (`telemetry/query`) für die Zuordnung je Route –
nur letztere zeigt, *welcher* Aufruf teuer ist.

Läuft das NPSSO ab, ist das kein Fehlerfall, sondern ein regulärer Zustand:
`status` wird `abgelaufen`, vorhandene Daten bleiben stehen, und in den
Einstellungen lässt sich ein neues eintragen. Das Dashboard meldet es rot – „der nächtliche Abruf steht still".

## IGDB-Anbindung

Cover, Kritikerwertungen, Erscheinungsdaten und der Disc-Nachweis kommen von
IGDB. Wie gesucht und zugeordnet wird, welche Rückfälle es gibt und warum ein
Eintrag ohne genannte PlayStation-Plattform nie ein Treffer ist, steht in
[Abschnitt 7.6](../spec/07-6-igdb.md).

**Zugang einrichten.** IGDB läuft über eine Twitch-Anwendung:

1. Unter https://dev.twitch.tv/console/apps eine Anwendung anlegen (Kategorie
   „Application Integration", OAuth-Redirect `http://localhost`)
2. Client-ID und ein Client-Secret erzeugen
3. Beide als Cloudflare Secrets setzen (siehe [Einrichtung](einrichtung.md#einrichtung-eines-eigenen-kontos)):
   `IGDB_CLIENT_ID` und `IGDB_CLIENT_SECRET`, lokal dieselben Namen in `.dev.vars`

Ohne die beiden Werte antworten **nur** die IGDB-Routen mit `503`; die übrige
Anwendung läuft weiter. Das Twitch-Token holt der Worker selbst und hält es im
Speicher, nie in der Datenbank.

**Bedienen.** In den Einstellungen steht unter „Verbindungen" die Karte „IGDB"
mit den Zählern und, wenn Spiele noch nicht gesucht sind, „Jetzt suchen" (acht
Spiele je Schritt, mit Fortschritt). „Metadaten auffrischen" (50 Spiele je
Anfrage), „Offene erneut suchen" und „Disc-Fassungen prüfen" liegen unter
„Diagnose" → „Seltene Handgriffe" und erscheinen als Knopf, sobald es etwas zu
tun gibt. Mehrdeutiges geht nach `/igdb`, Spiele ohne
Eintrag nach `/ohne-zuordnung`. Im Spieldetail zeigt das Punktmenü der Kopfzeile
„Anderen Eintrag wählen", „Verknüpfung lösen" und „Gibt es bei IGDB nicht".

**Alte Wunschlisten** gehören als Textdateien in `wunschlisten/` (lokal,
`.gitignore`) und werden über `/import` eingelesen.

## EAN-Quellen und Zugangsdaten

Titel zu Barcodes kommen aus zwei Quellen, in dieser Reihenfolge:

| Quelle | Wo | Kontingent | Wofür |
|---|---|---|---|
| **eBay Browse API** | im Worker, live beim Scannen | 5 000/Tag, keine Drosselung | der Normalfall seit Stufe 17c |
| **upcitemdb** | im Worker, als Rückfall | 100/Tag, 90 s Pause nach je 6 | für Codes, die eBay nicht kennt; braucht keine Zugangsdaten |

Beide laufen **live im Worker, im Moment des Scannens** – upcitemdb drosselt hart,
wird aber nur selten gefragt, und ein Fehler dort heißt schlicht „kein Titel".

Die eBay-Zugangsdaten (App ID und Cert ID aus einem **Production**-Keyset unter
https://developer.ebay.com/my/keys) liegen an drei getrennten Orten – dieselben
zwei Werte, drei eigene Ablagen. Die dritte trägt seit Stufe 20i die
Gebrauchtpreise, die als GitHub Action laufen (siehe [Einrichtung](einrichtung.md#einrichtung-eines-eigenen-kontos)):

```bash
# 1. lokal, für `wrangler dev` – in .dev.vars, niemals ins Repository
EBAY_CLIENT_ID=…
EBAY_CLIENT_SECRET=…

# 2. für den laufenden Worker (Produktion): Scanner und Neuabruf eines Angebots
npx wrangler secret put EBAY_CLIENT_ID
npx wrangler secret put EBAY_CLIENT_SECRET

# 3. für die Gebrauchtpreis-Action: GitHub Secrets
gh secret set EBAY_CLIENT_ID
gh secret set EBAY_CLIENT_SECRET
```

Fehlen sie, antwortet nur `GET /api/scan/:ean/online` mit `503`; Scanner und
Anwendung laufen unverändert weiter. Beim Anlegen des Keysets verlangt eBay
einmalig eine Angabe zu „Marketplace Account Deletion" – da die Anwendung keine
eBay-Nutzerdaten speichert, ist dort die Ausnahme („Exempt") richtig.
