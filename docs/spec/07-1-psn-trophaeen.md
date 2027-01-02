← [Inhaltsverzeichnis](README.md)

### 7.1 PSN-Trophäen

Kein offizielles API. Ablauf: NPSSO-Cookie aus dem eingeloggten Browser → Access Code → Access Token und Refresh Token.

Endpunkt `GET /api/trophy/v1/users/me/trophyTitles`, paginiert. Die v2-Trophy-API deckt PS5, PS4, PS3 und Vita gemeinsam ab.

**Der Refresh Token läuft ab.** Das ist kein Fehlerfall, sondern ein regulärer Zustand und wird als solcher gebaut:

- `psn_credentials.status` wird `abgelaufen`
- Dashboard zeigt einen deutlichen Hinweis
- Einstellungen bieten ein Feld für den neuen NPSSO
- Der Sync bricht sauber ab, vorhandene Daten bleiben unangetastet

#### Den Zugang erneuern (Stufe 19e)

**Der Kopierschritt lässt sich nicht abschaffen, nur kürzen — gemessen am 29.09.2026.** Das NPSSO ist
ein Cookie auf `ca.account.sony.com`. Ein Abruf der Seite `api/v1/ssocookie` **aus der Anwendung
heraus** wurde geprüft, und zwar in einem angemeldeten Browser: Sony spiegelt die fremde Origin
zurück und erlaubt Anmeldedaten (`Access-Control-Allow-Origin`, `…-Credentials: true`), **CORS ist
also offen** — der Abruf kam durch und war lesbar. Er bekam trotzdem `403`, während dieselbe Adresse
im selben Browser direkt aufgerufen den Wert lieferte: Der Browser hängt das Cookie bei einer
Anfrage fremder Herkunft nicht an (`SameSite`). Damit ist der Weg zu, und zwar aus Absicht — gäbe es
ihn, könnte jede besuchte Seite eine fremde PSN-Sitzung mitlesen. Ein neues Tab hilft auch nicht:
Die Same-Origin-Policy verbietet einer Seite, den Inhalt eines Tabs fremder Herkunft zu lesen, egal
wer es geöffnet hat.

**Daraus folgt der Zuschnitt:** Das Web lässt den *Nutzer* Daten über Herkunftsgrenzen tragen, nie
die *Seite*. Jede Abkürzung läuft deshalb über eine Geste — Kopieren. Der Ablauf ist:

1. Knopf **„Zugang erneuern"** öffnet Sonys Seite in einem neuen Tab.
2. Dort kopieren. Auf dem Handy am einfachsten mit einem **langen Tippen auf die Zeichenfolge** –
   die Anführungszeichen begrenzen sie, sie wird also am Stück markiert; „Alles auswählen" geht
   genauso. Sonys Seite gibt rohes JSON aus und stellt es **sehr klein** dar (Rückmeldung des
   Nutzers vom 29.09.2026, am Gerät geprüft) – lesen muss man es nicht, und vergrößern lässt es
   sich nicht: Es ist eine fremde Seite. **Nichts heraussuchen:** Das Feld nimmt den blanken Wert, das
   ganze JSON und die ganze Seite an (`npssoAusText`, `src/domain/npsso.ts`) — gesucht wird der Wert
   selbst, 64 freistehende Zeichen aus Buchstaben und Ziffern. Genau einer muss es sein; bei keinem
   oder mehreren wird abgelehnt statt geraten.
3. Zurück in der Anwendung liest sie die Zwischenablage (`visibilitychange`) und prüft den Zugang
   gegen PSN. Fehlt die Berechtigung oder steht nichts Passendes darin, bleibt der Weg von Hand.

**Wie lange ein Zugang hält, wird aufgezeichnet statt geschätzt** (Migration 0026, Frage des Nutzers
vom 29.09.2026). Sony nennt beim Ausstellen ein `expires_in` — gemessen **5 182 926 Sekunden, rund
60 Tage**. Gehalten hat der Zugang vom 04.09.2026 aber nur **25 Tage**. Angekündigt und tatsächlich
fallen also auseinander, und ein Messpunkt sagt nicht, ob das die Regel war. `psn_zugang` hält
deshalb je Zugang fest, wann er eingetragen wurde, was angekündigt war, bis wann er nachweislich
lief und wie er endete. **Zwei Ausgänge, und nur einer ist eine Messung:** `gestorben_am` (von PSN
abgelehnt) zählt, `ersetzt_am` (der Nutzer hat früher erneuert) nicht — wie lange dieser Zugang
gehalten hätte, erfährt niemand. Deshalb lässt der Nutzer den Zugang vom 29.09.2026 bewusst auslaufen
(Entscheidung vom 20.10.2026): Gemessen wird die echte Lebensdauer, und die Warnung „Zugang
abgelaufen" erscheint einmal echt; erneuert wird, sobald sie steht. **Sonys Datum war der
28.11.2026, 17:58 UTC – die Kette hält darüber hinaus.** Der Zugang lief am 21.11. seit 53 Tagen, doppelt so
lange wie der erste – das Modell „kürzeste Lebensdauer" ist für ihn widerlegt, die Warnung steht seit dem
21.10. auf rot. **Widerlegt am 04.12.2026** ist auch die Vermutung, Sonys Datum gelte für die ganze Kette,
auch bei nächtlich rollendem Refresh-Token: Der Sync lief in allen Nächten zum 29.11. bis 04.12., jede
Anmeldung über den Refresh-Token, und in der Nacht zum 03.12. verschob Sony dessen Frist auf den 13.12.
(unten). Warum der erste Zugang nach 25 Tagen endete, bleibt offen; der Nutzer erinnert sich an keinen
Anlass. Die Beobachtung ist damit beendet, der Zugang läuft weiter bewusst aus; die Vorhersage des Endes
ist mit 18m-c entfallen (unten).
Die Tabelle enthält ausschließlich Zeitpunkte und steht deshalb in
`EXPORT_TABELLEN`; die Zeitreihe ist ihr ganzer Zweck und nach einem Verlust nicht
wiederherstellbar.

**Das Ende des Zugangs wird nicht vorhergesagt** (Nachtrag 18m-c, Entscheidung des Nutzers vom
04.12.2026). Bis dahin warnte `zugang_endet` nach dem früheren von Sonys Ankündigung und „eingetragen +
kürzeste gemessene Lebensdauer" (25 Tage), zur Kenntnis ab 14, rot ab 3 Kalendertagen (Entscheidungen vom
18. und 19.10.2026). Beide Grundlagen sind widerlegt: Der Zugang vom 29.09. lebte am 04.12. seit 66 Tagen,
und Sonys Datum beendet die Kette nicht (oben). Wann Sony die Refresh-Frist verschiebt, ist offen (unten) –
eine Schwelle darauf ruhte auf drei Messpunkten. Den echten Ablauf meldet `zugang_abgelaufen`, sofort rot;
ein ausgefallener Abruf kostet keine Daten, die erste Nacht mit neuem NPSSO holt nach. Die Einstellungen
sagen, was ist: Liegt Sonys Datum zurück, steht dort „Sony nannte den … – der Zugang hält darüber hinaus,
solange die nächtliche Erneuerung gelingt (zuletzt bis …)" (`zugangHaeltWeiter`,
`frontend/src/zugangsatz.ts`), und die Zeile „Sony nennt als Frist" entfällt. `psn_zugang` misst weiter.

**Was nicht gebaut wird, und warum** (Entscheidung des Nutzers vom 29.09.2026, nach Abwägung): Sonys
Anmeldung nachzubauen — Passwort und 2FA-Geheimnis hinterlegen, Headless-Browser gegen Akamais
Bot-Abwehr (`_abck`, `bm_sz` in der Antwort) — wäre ein Rückschritt für die Sicherheit (ein
Passwort statt eines Cookies mit Frist) und ein dauernder Wettlauf. Ein dauerhaft angemeldetes
Browserprofil auf einer eigenen Maschine verschiebt die Anmeldung nur und braucht ein Teil, das
dieses Projekt bewusst nicht hat. Eine Browser-Erweiterung dürfte das Cookie lesen, gibt es auf
Android-Chrome aber nicht — und dort passiert es.

**Sync-Ablauf:** `psn_sync_run` anlegen → alle Seiten abrufen und roh in `psn_raw_response` schreiben → daraus `trophy_progress` per UPSERT normalisieren → `release_id` und `play_status` unangetastet lassen → Status setzen. Die Trennung von Abruf und Normalisierung erlaubt beliebiges Wiederholen ohne PSN-Zugriff und liefert echte Testdaten. Die Rohablage ist deshalb **kein Archiv**: Seit Stufe 18d behält sie die Seiten der jüngsten drei Läufe und alles noch nicht Normalisierte, den Rest räumt der Cron als letzten Schritt der Nacht weg (10.1).

Seit Stufe 18 stößt ein Cron Trigger den Lauf **nachts einmal** von allein an – über dieselben Pfade wie der Knopf „Jetzt abrufen", deshalb protokolliert er ohne Zusatzcode mit Quelle `sync` (8.5). `psn_sync_run.started_by` (`nutzer` / `cron`, Migration 0021) sagt, wer es war. Ein fehlgeschlagener Nachtlauf wird in derselben Nacht nicht wiederholt; bei `status = 'abgelaufen'` legt der Cron gar keinen Lauf an, bis ein neues NPSSO eingetragen ist (10.1).

**Ablage der Zugangsdaten.** „Tokens liegen als Cloudflare Secret, nicht in D1" und ein Eingabefeld
für ein neues NPSSO schließen sich aus: Ein Worker kann keine Cloudflare Secrets schreiben, und
Secrets-Store-Bindings sind zur Laufzeit ausschließlich lesbar – ein Eingabefeld braucht aber eine
zur Laufzeit beschreibbare Ablage.

Deshalb: **NPSSO und Refresh-Token liegen AES-GCM-verschlüsselt in `psn_credentials`**, der
Schlüssel als Cloudflare Secret `NPSSO_KEY`. Damit bleibt die Eingabe über die Oberfläche möglich –
auch vom Handy –, und ein Datenbank-Dump enthält keinen verwertbaren Zugang. Der Sinn der
ursprünglichen Regel ist erfüllt, ihr Wortlaut nicht.

**Ohne brauchbaren Schlüssel fällt nur PSN aus** (Nachtrag f4b, 19.12.2026): Alle übrigen Routen laufen. Das Eintragen
eines NPSSO antwortet mit 503 und einem Satz, bevor Sony gefragt wird. Fehlt das Secret, überspringt der Cron das
PSN-Fenster, die Wartung läuft. Passt der Schlüssel nicht zum gespeicherten Zugang, endet der Sync sofort mit „… lässt sich
nicht entschlüsseln – bitte das NPSSO neu eintragen"; `gestorben_am` bleibt leer, weil Sony nichts abgelehnt hat.

Der Refresh-Token nimmt denselben Weg, weil er rotiert und damit genau das Problem hat, an dem die
Secret-Lösung scheitert.

**Reihenfolge beim Anmelden** (`psnSitzung`, `src/sync/run.ts`):

0. Gespeichertes Access Token, das noch mindestens zehn Minuten gilt (`ACCESS_RESTZEIT_MS`) → wiederverwenden
1. Refresh-Token vorhanden und `refresh_expires_at` in der Zukunft → damit einen Access Token holen
2. Schlägt das fehl oder fehlt der Token → aus dem NPSSO neu ableiten, frischen Refresh-Token ablegen
3. Scheitert auch das → `status = 'abgelaufen'`, vorhandene Daten bleiben unangetastet

Jede Erneuerung legt Refresh- **und** Access Token in einer Anweisung ab, verschlüsselt wie das NPSSO
(Migration 0038), und zwar **vor** der Arbeit – das Refresh-Token rotiert. **Seit Nachtrag 18q
(12.11.2026)** wird das Access Token wiederverwendet: Vorher erneuerte jeder arbeitende PSN-Aufruf
des Crons, rund 28-mal je Nacht für ein Token, das eine Stunde gilt (Entscheidung des Nutzers vom
08.11.2026). **Lehnt Sony ein wiederverwendetes Token ab (401), wird genau einmal erneuert und der
Abruf wiederholt**; ohne das setzte ein 401 im Sync den Zugang auf `abgelaufen`, und die PSN-Automatik
stünde still, obwohl der Refresh-Token lebt. Die Ablehnung eines frisch geholten Tokens bleibt, was sie
war: `abgelaufen`. Ein Refresh-Token, das allein abgelegt wird, verwirft das gespeicherte Access Token.

**Jeder Abruf bei Sony hat eine Zeitgrenze von zehn Sekunden**, das Lesen der Antwort eingeschlossen
(Refactoring p, `mitZeitgrenze` in `src/psn/client.ts`). Eine Überschreitung ist ein `PsnAbrufError`,
auch am Token-Endpunkt: kein NPSSO-Rückfall, kein `abgelaufen`, weitere Anläufe wie bei einem 503 (10.1).

Der normale Sync fasst das NPSSO damit gar nicht an – schonend gegenüber einer inoffiziellen
Schnittstelle.

**Der Refresh-Token hält zehn Tage ab einer Erneuerung, aber nicht jede setzt die Frist neu** (Befund vom
24.11.2026, ergänzt am 27.11.). In der Nacht zum 24.11. steht `access_expires_at` auf 01:55:46.419, erneuert wurde also
zuletzt gegen 00:55:46; `refresh_expires_at` aus derselben Anweisung ist der **04.12. 00:00:47.419**, zehn
Tage nach dem **ersten** Aufruf der Nacht. Sonys `refresh_token_expires_in` zählte dort auf einen festen
Punkt herunter.

**Offen: wann und wodurch der feste Punkt springt.** Zehn Tage ab Lauf sind für den 09.10. (auf den
19.10. 03:05), den 20.11. (auf den 30.11. 03:00:40) und den 24.11. belegt. Nach den Nächten zum 21., 22.
und 23.11. stand der Wert unbewegt; am 24.11. sprang er **sechs Tage vor Ablauf**. „Alle rund zehn Tage
aus dem NPSSO" (Vermutung vom 23.11.) trifft also nicht zu. Zwei Erklärungen, keine belegt: Der
Token-Endpunkt lehnte den Refresh-Token ab, und der Cron leitete aus dem NPSSO neu ab (Schritt 2; jede
Antwort außer 2xx führt dorthin, auch eine vorübergehende Störung), oder Sony gab bei der Erneuerung
eine neue Frist. Beides sieht in der Datenbank gleich aus: Der Rückfall schreibt nichts nach
`psn_zugang`. **Seit Nachtrag 18q-c (24.11.2026) steht der Weg in der Cron-Zeile**, nur wenn sich der
Aufruf bei Sony angemeldet hat: `anmeldung=refresh`, `anmeldung=npsso grund=…` oder
`anmeldung=gescheitert grund=…`. Der Grund sagt, warum die Erneuerung nicht ging: HTTP-Status des
Token-Endpunkts, `ohne` (kein gültiger Refresh-Token), `leer` (2xx ohne Token) oder `fehler` (Netz,
nur bei `gescheitert`). Gemeldet wird in `sitzungHolen` (`src/sync/run.ts`), alle Cron-Schritte erben es;
Knopfläufe schreiben keine Cron-Zeile. Stirbt der Aufruf vor der Zeile, fehlt die Angabe.

**Nacht zum 25.11.:** beide Anmeldungen (00:00 und 00:55) `refresh`, kein Rückfall; der Punkt steht auf
04.12. 00:00:47.918 (eine halbe Sekunde weiter). Wodurch er am 24.11. sprang, bleibt offen – 18q-c lief da noch nicht.

**Nächte zum 26. und 27.11.:** alle vier Anmeldungen `refresh`, kein Rückfall – und am 27.11. um 13:13 UTC steht
der Punkt auf **07.12. 00:55:45.822**, zehn Tage nach der **zweiten** Anmeldung der Nacht zum 27.11.
(00:55). **Dieser Sprung kam also aus einer Erneuerung mit dem Refresh-Token**, nicht aus dem NPSSO: Sony
gibt dabei manchmal eine neue Frist. Ob er schon am 26.11. einmal sprang, ist nicht zu sehen – die
Datenbank hält nur den letzten Wert. Wann Sony die Frist neu setzt, bleibt offen.

**Nach dem NPSSO-Ende (28.11. 17:58 UTC):** In den Nächten zum 29.11. bis 04.12. alle 13 Anmeldungen
`refresh`, kein Rückfall. Bis zum 29.11. stand der Punkt auf dem 07.12.; am 04.12. um 09:20 UTC steht er auf
**13.12. 00:55:46.826**, zehn Tage nach der Anmeldung um 00:55 in der Nacht zum 03.12. – **der Sprung kam ohne
gültiges NPSSO**, wieder aus einer Erneuerung mit dem Refresh-Token ([Nächte](16-2-naechte-4.md)). Ob er
am 30.11., 01. oder 02.12. schon einmal sprang, ist nicht zu sehen. Am 06.12. um 08:50 UTC stand er auf
**16.12. 01:45:45.777**, zehn Tage nach der Anmeldung um 01:45 in der Nacht zum 06.12. – der dritte beobachtete
Sprung ohne gültiges NPSSO. Der vierte kam am 16.12. um 00:55, 50 Minuten vor Ablauf: Die Frist steht seither auf
26.12. 00:55:45.802 (gelesen am 16.12.). Der fünfte kam am 19.12. um 00:55, sieben Tage vor Ablauf, auf
**29.12. 00:55:46.650** (gelesen am 19.12.), der sechste am 26.12. um 00:00, drei Tage vor Ablauf, auf
**05.01.2027 00:00:46.852** (gelesen am 26.12.), der siebte am 01.01. um 00:00, vier Tage vor Ablauf, auf
**11.01.2027 00:00:47.062** (gelesen am 02.01.2027). Wann Sony die Frist neu setzt, bleibt offen.
Bleibt der Lauf länger als zehn Tage aus oder lehnt Sony eine Erneuerung ab, fällt der nächste Aufruf auf
Schritt 2 zurück – ob das NPSSO nach Sonys Datum noch angenommen wird, ist nicht geprüft.

**Weder NPSSO noch Refresh- oder Access Token dürfen jemals in einer API-Antwort oder im Log
erscheinen, auch nicht gekürzt.** Durchgesetzt wird das über eine Hülle `Geheimnis`, deren
`toString()` und `toJSON()` redigieren; der Klartext ist nur über einen ausdrücklichen Aufruf
erreichbar. Daraus folgt außerdem: Die Antwort des Token-Endpunkts wird **nie** in
`psn_raw_response` geschrieben – sie enthält den Refresh-Token und stünde sonst in jedem Dump.
