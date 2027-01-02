← [Inhaltsverzeichnis](README.md)

### 15.3 Zugriffsschutz

Die `workers.dev`-Adresse ist öffentlich erreichbar. Ein Bearer-Token im LocalStorage allein ist dafür zu wenig: einmal geleakt, und die Sammlung ist lesbar, ohne dass es auffällt.

**Cloudflare Access** davor löst das. Zero Trust ist für bis zu 50 Nutzer dauerhaft kostenlos. Beim Onboarding verlangt Cloudflare allerdings **doch Zahlungsdaten**, auch für den Free-Plan – die Dokumentation sagt dazu: "If you chose the Zero Trust Free plan, this step is still needed but you will not be charged." Eingerichtet wird:

- eine Access-Richtlinie direkt am Worker (*Protect this Worker behind Access* → **All traffic**), die dessen `workers.dev`-Adresse, Preview-URLs und spätere Custom Domains gemeinsam abdeckt
- eine Richtlinie über die Option **Cloudflare account**: nur Mitglieder des
  eigenen Cloudflare-Kontos dürfen sich anmelden. Bei einer Single-User-Anwendung
  ist das genau eine Person
- Anmeldung über das Cloudflare-Konto. Die Login-Methode folgt aus der
  Richtlinie: *Cloudflare account* meldet gegen das Konto an, ein Einmalcode
  (One-time PIN) oder ein Anbieter wie Google käme erst bei einer
  adress- oder domainbasierten Richtlinie zum Einsatz

Damit ist das Cloudflare-Konto das einzige Tor zur Anwendung – **Zwei-Faktor-
Anmeldung dort ist Teil des Zugriffsschutzes**, nicht optionaler Komfort.

Der Dialog am Worker bietet nur zwei Richtlinien-Optionen: **Cloudflare account**
und **Email domain**. Ein Selector für einzelne Adressen existiert dort nicht –
den gibt es nur in der klassischen, hostnamenbasierten Access-Anwendung.

**Email domain ist hier die falsche Wahl.** Sie lässt jeden mit einer verifizierten
Adresse bei der angegebenen Domain herein; bei einem Freemail-Anbieter wie `web.de`
wären das Millionen Menschen. Nur bei einer eigenen Firmendomain ergibt die Option
Sinn.

Ergebnis: Der Login steht vor der App, nicht darin. Ohne gültige Sitzung erreicht kein Aufruf den Worker, und der Worker muss keine Sitzungsverwaltung enthalten.

**Sitzungsdauer: ein Monat** (Entscheidung des Nutzers vom 02.01.2027, vorher galt die Voreinstellung von 24 Stunden). Der Nutzer hat sie im Dashboard an zwei Stellen gesetzt, global und an der Anwendung; die Richtlinie für Personen übernimmt den Wert der Anwendung. Ein neues Gerät oder ein neuer Browser muss sich weiter anmelden. Preis dafür: Wer ein entsperrtes Gerät in die Hand bekommt, ist bis zu einen Monat lang angemeldet.

**Schutz vor fremden Seiten (CSRF).** Access setzt sein Cookie `CF_Authorization` mit `SameSite=none` (gemessen am 18.12.2026 an einer Sitzung des Service Tokens): Der Browser schickt es auch mit, wenn eine fremde Seite die Anfrage auslöst. Davor steht deshalb für alle schreibenden Anfragen an `/api/*` die Middleware `csrf` von Hono (`src/index.ts`): Verlangt wird `Sec-Fetch-Site: same-origin` oder der eigene `Origin`, sonst `403`. `application/json` ist ausgenommen, weil der Browser dafür erst per Preflight fragt und den niemand beantwortet. Ohne beide Header geht die Anfrage durch – das ist kein Browser, sondern curl oder eine Action. GET prüft die Middleware nicht; ein GET, das schreibt, stünde also ungeschützt da (heute nur „Preisalarm gesehen" beim Öffnen eines Spiels, folgenlos).

**Keine eigene Domain nötig.** Die Richtlinie hängt am Worker selbst, nicht an einem Hostnamen in einer Zone – seit August 2026 deckt sie damit auch die `workers.dev`-Adresse ab. Die Team-Domain `<team>.cloudflareaccess.com` ist dabei nur der Login-Endpunkt und hostet nichts.

Eine dokumentierte Einschränkung: Worker-Level-Access unterstützt keine WebSockets – Upgrade-Anfragen scheitern mit 403. Für dieses Projekt ohne Belang.

**Ausnahmen für Maschinen.** Die GitHub Actions (Feed-Import, Backup-Export) können keinen Browser-Login durchlaufen. Zwei Wege standen zur Wahl:

- Access Service Token für die Action, oder
- diese Pfade von Access ausnehmen und mit einem eigenen Bearer-Token absichern

**Entschieden in Stufe 8: Access Service Token.** Der zweite Weg ist **verworfen**. Ausschlaggebend war nicht die Eleganz, sondern eine Randbedingung: Die Richtlinie hängt am Worker und schützt ihn als Ganzes – einzelne Pfade lassen sich davon nicht ausnehmen. Ein Bearer-Token-Pfad bräuchte deshalb eine hostnamenbasierte Access-Anwendung und damit eine eigene Domain, also genau die Voraussetzung, die 15.3 sonst ausdrücklich nicht hat. Dazu käme ein zweites Geheimnis, das leaken kann, für dieselbe Frage.

Folgen:

- Es gibt ein eigenes Service Token `github-backup` an der Access-Richtlinie, getrennt von dem, mit dem die Produktion nach einem Deploy geprüft wird, seit 20i ein drittes, `github-markt`, für die Gebrauchtpreis-Action, und seit 20j ein viertes, `github-store`, für die Store-Preis-Action. Getrennt, damit sich eines zurückziehen lässt, ohne die anderen zu treffen.
- Die Action sendet `CF-Access-Client-Id` und `CF-Access-Client-Secret` als Header.
- **Der Worker trägt keine eigene Token-Prüfung.** `/api/export/*`, `/api/backup/*` seit 20i `/api/sync/markt/{lage,ergebnisse,ausgang}` und seit 20j `/api/sync/store/{lage,concepts,ergebnisse,ausgang}` sind gewöhnliche Routen; Access steht davor.
- Ein abgelaufenes Service Token äussert sich als `302` auf die Login-Seite, nicht als `401`. Die Action prüft deshalb zusätzlich den Inhalt der Antwort, nicht nur den Status – eine HTML-Loginseite ist kein JSON.

**Falls Access nicht eingerichtet wird**, bleibt das Bearer-Token die Mindestanforderung – aber dann gehört ein Hinweis in die [Einrichtung](../anleitung/einrichtung.md), dass die Anwendung öffentlich erreichbar ist und ihre Sicherheit an einem einzigen Geheimnis hängt.

Kosten und Teilen stehen in [15-4-kosten-und-teilen.md](15-4-kosten-und-teilen.md).
