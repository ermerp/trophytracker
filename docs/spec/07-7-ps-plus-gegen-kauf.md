← [Inhaltsverzeichnis](README.md)

## 7.7 PSN jenseits der Trophäen – gekauft oder PS+

Fortsetzung von [7.7](07-7-psn-weitere-daten.md) (Messung, Umfang, Grenzen).

### Gekauft oder PS+ – wie damit umzugehen ist (Entscheidungen des Nutzers vom 22.09.2026)

**Nur zwei Zustände, und `kauf` schlägt `plus`.** Liefert PSN einen Titel sowohl als Kauf (`NONE`) als auch über das Abo (`PS_PLUS`), gilt `kauf`: Gekauftes bleibt, da ist das Abo gleichgültig. Ob ein PS+-Titel **dauerhaft** eingesammelt wurde (Monatsspiel) oder nur **zeitweise** im Katalog liegt, wird bewusst **nicht** unterschieden – für die Frage „kann ich das gerade spielen, ohne es zu kaufen" ist der Unterschied ohne Belang, und PSN benennt ihn im Datensatz ohnehin nicht.

**PS+ ist eine Momentaufnahme, kein Besitz.** Der Katalog wechselt monatlich; ein Titel, der heute `plus` ist, kann nächsten Monat fehlen. Deshalb gilt für die PSN-erkannten Einträge:

| Art | Verhalten |
|---|---|
| `kauf` (PSN erkannt) | einmal erkannt, **bleibt** – ein Kauf verfällt nicht |
| `plus` (PSN erkannt) | **wird bei jedem vollständigen Lauf als Ganzes ersetzt** – was PSN nicht mehr nennt, verschwindet |
| beliebig (vom Nutzer erfasst) | **nie angefasst**, weder ergänzt noch entfernt (Herkunftsspalte) |

Das Ersetzen greift **nur nach einem vollständigen Lauf**: Alle Seiten geholt, Gesamtzahl plausibel. Bricht der Abruf ab oder antwortet PSN unvollständig, bleibt der alte Stand stehen – lieber ein veralteter Eintrag als ein fälschlich gelöschter. Ein Teil-Ergebnis darf nie zu einem Löschen führen.

**Rohdaten werden hier nicht abgelegt** (Entscheidung des Nutzers vom 22.09.2026), mit derselben Begründung wie bei IGDB: Beide Abrufe sind klein (zusammen rund 17 Anfragen), jederzeit neu abrufbar, und der Cron holt sie ohnehin regelmäßig. Die Normalisierung ist ein Feldkopieren plus Titelabgleich; wird sie später verbessert, genügt der nächste Lauf. **Das war hier bis zum 01.10.2026 als „die eine Ausnahme von der Regel aus 7.1“ ausgewiesen – falsch beschrieben, nicht falsch entschieden:** Mit derselben Begründung liegen seit 19b auch die Einzeltrophäen ohne Rohablage, und damit ist es kein Ausnahmenpaar mehr, sondern ein Maßstab mit drei Merkmalen (teurer Abruf, komplexe Normalisierung, einzige Aufzeichnung). Er trifft auf genau einen Abruf zu: die Trophäenseiten des Syncs.

**Ein erkannter Kauf erledigt einen Wunsch nur bei „nur digital"** (Entscheidung des Nutzers vom 22.09.2026). Wer von Hand Besitz erfasst, weiß, was er getan hat – dort schließt der Eintrag Kauf und Wunsch ohne Rückfrage (Abschnitt 5). Meldet dagegen PSN einen digitalen Kauf, könnte der Wunsch der **Disc** gelten. Deshalb greift das Erledigen ausschließlich, wenn `release.physical_release_status = 'nein'` ist; bei `ja` oder `unbekannt` bleibt der Eintrag offen. Beim Bau am 22.09.2026 traf das auf **kein einziges** Release zu – die Regel wird erst mit einem von Hand gesetzten `nein` wirksam – automatische Quellen setzen nie `nein` (Abschnitt 3) –, und genau deshalb steht sie schon jetzt fest.

**Rhythmus:** Die ganze Kaufliste sind rund 15 Abfragen (730 Einträge à 50). Das ist so wenig, dass es keinen eigenen Zeitplan braucht – ein Durchlauf je Woche im Cron genügt und kostet den Bruchteil einer Nacht. Ein monatlicher Sonderweg wäre mehr Verwaltung als Gewinn und würde den Katalogwechsel trotzdem nur zufällig treffen.

**Käufe ohne Spiel werden gemerkt, nicht verworfen (Stufe 18t, Entscheidungen des Nutzers vom 27.11.2026).** Bis 18t fiel jeder Eintrag ohne eindeutiges Release still weg – auch ein neu gekauftes Spiel, dessen Trophäenliste noch in der Zuordnung wartete (Anlass: Grand Theft Auto VI, 27.11.2026; Befund vom 15.11. in 16.4). Seitdem merkt der Schritt jeden **Kauf** (`NONE`, nie PS Plus) ohne Treffer in `psn_purchase_open` – Sonys Kennung und Plattform als Schlüssel, Rohname, `productId`, `conceptId`, `titleId`, zuerst und zuletzt gesehen –, im Schreib-Batch der Seite, ohne zusätzlichen D1-Aufruf. Ein Treffer löscht die Zeile, der Abschluss eines vollständigen Laufs löscht, was Sony nicht mehr nennt. Kein Ereignis (es ändert keine Nutzerdaten), keine Rohablage (ausgewählte Felder). Die Glocke zeigt „n Käufe ohne Spiel in der Sammlung" zur Kenntnis, die Einstellungen die Liste. **Ausblenden und Übernehmen (Stufe 18t-b, 29.11.2026).** Die Concept-Id liefert die Kaufliste nicht (erster Lauf: 0 von 62), und über die Produkt-Id findet IGDB nichts – der Weg über Quelle 36 ist verworfen ([16.2](16-2-kaeufe-ohne-spiel.md)). Stattdessen lässt sich ein Kauf **ausblenden**, auch mehrere auf einmal: eine Sperrliste `psn_purchase_hidden` (Kennung, Plattform, Rohtitel, Zeitpunkt; Migration 0043), in der Sicherung, protokolliert als `kauf_ausgeblendet` (8.5); gefiltert wird beim Lesen, der Wochenlauf bleibt unverändert. **Übernehmen** legt in einem Lese- und einem Schreib-Batch an: das Release der Sony-Plattform zu einem vorhandenen Spiel mit gleichem Titelschlüssel („ergänzen") oder Spiel und Release neu mit IGDB-Verknüpfung (Auswahl wie in der Zuordnung, `kandidatenSuchen`, eindeutiger Treffer vorgewählt) bzw. ausdrücklich ohne IGDB – dann mit `igdb_declined_at`, der Nachtlauf sucht nicht. Dazu die Berechtigung `kauf` mit Herkunft `psn` (Sony hat den Kauf genannt), `psn_product_id` aus dem Kauf, erledigte Absichten (`absichtenErledigen`) und eine wartende Trophäenliste gleichen Schlüssels und gleicher Plattform, nur wenn es genau eine ist. **Der übernommene Kauf wird markiert, nicht gelöscht** (`psn_purchase_open.release_id`, `ON DELETE SET NULL`): Der Wochenlauf erkennt Käufe am Titelschlüssel, ein Spiel unter IGDB-Namen („KNACK™ 2" gegen „Knack II") würde sonst jede Woche neu gemerkt; ein echter Schlüsseltreffer löscht die Zeile wie bisher. Rückgängig ist das Löschen von Spiel oder Release nach dem Muster des Scanners (9.1), der Kauf ist danach per Fremdschlüssel wieder offen. **Grenze:** `psn_purchase_open` steht nicht in der Sicherung; nach einer Wiederherstellung fehlt die Marke, und ein Kauf mit abweichendem Schlüssel steht nach dem nächsten Wochenlauf wieder offen da – er zählt auch weiter in `offen=` der Logzeile. **Zweifel:** Hat der eindeutige IGDB-Treffer eine andere Id als jedes vorhandene Spiel gleichen Schlüssels (*Dishonored: Definitive Edition* gegen *Dishonored* auf PS3), wird „als eigenes Spiel" der Hauptknopf. Die Logzeile nennt `offen=` und `konzept=` je Lauf (`konzept=` als Wächter, falls Sony die Id später liefert). **Ungemessen:** ob `entitlementId` immer kommt – fehlt sie, wird der Kauf nur nicht gemerkt.

**Die Kaufliste läuft zusätzlich nach einer neuen Trophäenliste ohne Release** (Entscheidung vom 27.11.2026, 10.1 Schritt 5) – statt einer nächtlichen ersten Seite, weil die Reihenfolge der Kaufliste nicht gemessen ist und sich nicht vorgeben lässt (feste Abfrage-Kennung). Ein Kauf ohne Trophäe kommt weiter mit dem Wochenlauf.
**Der Ausfall in der Produktion und was ihn verdeckte (27.09.2026, Stufe 18e).** Von diesem Weg
stand in der Produktion **nichts**: `digital_entitlement` hielt 8 Zeilen, alle `herkunft='nutzer'`.
Gemessen am 27.09.2026 gegen das echte Konto, rein lesend: Die Kaufliste **antwortet einwandfrei** –
Status 200, 730 Einträge, 50 je Seite, `subscriptionService` mit `PS_PLUS`/`NONE`. Auch Zugang und
Titelabgleich sind in Ordnung. **Was den Fehler vier Tage verdeckte, ist belegt: Erfolg und Fehler
schrieben dieselbe Marke** – `{"fertigAm":"2026-09-23"}` entstand nach einem vollständigen Durchlauf
wie nach einer gescheiterten Seite, und weil eine erfolgreiche erste Seite `{start:50,…}`
hinterlassen hätte, kann die Marke nur heißen: Der erste Durchlauf überhaupt scheiterte auf seiner
**ersten** Seite und legte den Schritt für sieben Tage still. Stufe 18e behebt das mit `{fehlerAm}`
statt `{fertigAm}`, dem Statuscode in der Meldung und `POST /api/sync/besitz` für den Handlauf.
**Warum die Nacht zum 23.09.2026 scheiterte, bleibt unerklärt** – die Egress-Vermutung ist widerlegt
(derselbe Worker erreicht denselben Endpunkt), und der Verlauf war längst überschrieben. Die Stufe
hat nicht die Ursache behoben, sondern die Blindheit ([lehren.md](../lehren.md)).

**Gemessen auf Release-Ebene am 22.09.2026, beim Bau – das ist die Erwartung, nicht das Ergebnis:** Von den 379 gelieferten Einträgen sind 303 Spiele – die übrigen 76 sind Streaming-Apps und Unbestimmtes und fallen heraus, bevor etwas gespeichert wird. **236 davon bekommen ein Release**, 67 bleiben ohne Zuordnung liegen (die Plattform muss mitpassen, deshalb weniger als die 284 des Titelabgleichs). Die Kaufliste ergibt **56 Kauf- und 160 PS+-Einträge**; 514 Einträge betreffen Spiele, die die Sammlung nicht kennt.

**Der Handlauf am 27.09.2026 ist durchgelaufen** und hat die Frage zur Hälfte beantwortet: **54 `kauf`- und 156 `plus`-Einträge** (erwartet waren 56 und 160; die Differenz ist der Katalogwechsel) mit `herkunft='psn'`, 210 Zeilen `berechtigung_angelegt` mit Quelle `sync`, Stand `{"fertigAm":"2026-09-27"}`. Kein `plan_entry` wurde dabei erledigt, wie vorhergesagt: Kein Release steht auf `physical_release_status = 'nein'`.

- Jeder dieser Schreiber protokolliert mit Quelle `sync` (8.5).
