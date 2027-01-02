← [Anleitungen](../../README.md)

# Einrichtung

## Einrichtung eines eigenen Kontos

Das Repository ist ohne die Daten vollständig nachvollziehbar. Wer es nachbauen
will, braucht ein eigenes Cloudflare-Konto und ein eigenes NPSSO.

1. **D1-Datenbank anlegen**

   ```bash
   npx wrangler login
   npx wrangler d1 create trophytracker
   ```

   Wrangler trägt das Binding selbst in `wrangler.jsonc` ein – **hängt dabei aber
   einen zusätzlichen Eintrag an, statt einen vorhandenen zu füllen**, und benennt
   das Binding nach der Datenbank. Danach kontrollieren, dass genau ein Eintrag
   unter `d1_databases` steht und das Binding `DB` heißt; der Code greift über
   `env.DB` darauf zu.

   `database_id` und `account_id` sind Bezeichner, keine Zugangsdaten, und dürfen
   im öffentlichen Repository stehen.

   Prüfen lässt sich das Ergebnis ohne Deployment:

   ```bash
   npx wrangler deploy --dry-run   # muss env.DB und env.ASSETS zeigen, sonst nichts
   npx wrangler d1 info trophytracker
   ```

2. **`workers.dev`-Subdomain anlegen.** Einmal Dashboard → Workers & Pages
   öffnen; die Subdomain wird dabei automatisch erzeugt und du wählst ihren
   Namen. Ohne sie hat `wrangler deploy` kein Ziel und die Deploy-Action
   scheitert im letzten Schritt – anlegen kann Wrangler sie in CI nicht, weil
   das eine interaktive Eingabe wäre.

   ```bash
   # Gegenprobe, bevor die Action laeuft:
   curl -sS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
     "https://api.cloudflare.com/client/v4/accounts/<account_id>/workers/subdomain"
   ```

3. **Cloudflare-API-Token erstellen** (My Profile → API Tokens → Custom token),
   bewusst eng geschnitten:

   | Bereich | Berechtigung |
   |---|---|
   | Account → Workers Scripts | Edit |
   | Account → D1 | Edit |
   | Account → Account Settings | Read |

   Keine Zone- und keine Pages-Berechtigung nötig.

4. **GitHub Secrets** hinterlegen (Settings → Secrets and variables → Actions):

   | Secret | Wofür | Ab Stufe | Läuft ab |
   |---|---|---|---|
   | `CLOUDFLARE_API_TOKEN` | Deploy- und Backup-Action | 0 | nein |
   | `CLOUDFLARE_ACCOUNT_ID` | Deploy- und Backup-Action | 0 | nein |
   | `BACKUP_REPO_TOKEN` | Fine-grained PAT, nur auf das private Backup-Repo | 8 | **nach einem Jahr** |
   | `CF_ACCESS_CLIENT_ID` | Service Token `github-backup` für die Backup-Action | 8 | **nach einem Jahr** |
   | `CF_ACCESS_CLIENT_SECRET` | dasselbe Token, Secret-Teil | 8 | **nach einem Jahr** |
   | `MARKT_ACCESS_CLIENT_ID` | Service Token `github-markt` für die Gebrauchtpreis-Action | 20i | **nach einem Jahr** |
   | `MARKT_ACCESS_CLIENT_SECRET` | dasselbe Token, Secret-Teil | 20i | **nach einem Jahr** |
   | `STORE_ACCESS_CLIENT_ID` | Service Token `github-store` für die Store-Preis-Action | 20j | **nach einem Jahr** |
   | `STORE_ACCESS_CLIENT_SECRET` | dasselbe Token, Secret-Teil | 20j | **nach einem Jahr** |
   | `EBAY_CLIENT_ID` | eBay App ID für die Gebrauchtpreis-Action | 20i | nein |
   | `EBAY_CLIENT_SECRET` | eBay Cert ID, dasselbe Keyset | 20i | nein |

   Die eBay-Werte und `github-markt` liegen nur in der Action
   `.github/workflows/markt.yml`, und die läuft **nur über `schedule` und
   `workflow_dispatch`, nie über `pull_request` oder `pull_request_target`** –
   die Secrets dürfen keinem fremden Code begegnen
   (`test/markt-action.spec.ts` hält das fest). Dasselbe gilt für `github-store`
   und `.github/workflows/store.yml`, die Store-Preis-Action (13:47 / 15:47 UTC,
   `test/store-action.spec.ts`).

   Die ablaufenden Werte der Sicherung (`BACKUP_REPO_TOKEN`, `CF_ACCESS_*`) sind der wahrscheinlichste Grund, aus dem die
   Sicherung eines Tages unbemerkt ausbleibt. `BACKUP_REPO_TOKEN` ist ein
   Fine-grained PAT mit **Contents: Read and write** ausschliesslich auf
   `trophytracker-backup`; der Standard-`GITHUB_TOKEN` reicht nicht über das
   eigene Repository hinaus. Gegen das Vergessen steht die Altersanzeige in den
   Einstellungen – siehe [Sicherung](sicherung.md#sicherung).

   Dazu **Cloudflare Secrets** (nicht GitHub):

   | Secret | Wofür | Ab Stufe |
   |---|---|---|
   | `NPSSO_KEY` | Schlüssel für die Verschlüsselung von NPSSO und Refresh-Token in D1 | 2 |
   | `IGDB_CLIENT_ID` | Twitch-Anwendung für IGDB, siehe [IGDB-Anbindung](anbindungen.md#igdb-anbindung) | 9 |
   | `IGDB_CLIENT_SECRET` | dieselbe Anwendung, Secret-Teil | 9 |

   ```bash
   openssl rand -base64 32              # 32 Byte, Base64
   npx wrangler secret put NPSSO_KEY    # produktiv
   npx wrangler secret put IGDB_CLIENT_ID
   npx wrangler secret put IGDB_CLIENT_SECRET
   ```

   Lokal gehören dieselben Werte in `.dev.vars` (siehe `.dev.vars.example`), für
   `NPSSO_KEY` genügt ein eigener Schlüssel. Fehlt er, fällt nur PSN aus.
   Fehlen die IGDB-Werte, läuft die Anwendung trotzdem – nur die IGDB-Routen
   antworten mit 503, und die Einstellungen zeigen den Hinweis.

5. **Zugriffsschutz einrichten** – siehe [unten](#zugriffsschutz).

6. **Geheimnisse für die externen Anbindungen** kommen als Cloudflare Secrets
   dazu, sobald die jeweilige Stufe erreicht ist (NPSSO und PSN-Refresh-Token ab
   Stufe 2, IGDB/Twitch ab Stufe 9 – siehe oben –, eBay ab Stufe 17c; dieselben
   eBay-Zugangsdaten tragen seit Stufe 20 die Gebrauchtpreise).
   Lokal gehören sie in `.dev.vars`, niemals ins Repository.

## Zugriffsschutz

Die `workers.dev`-Adresse ist öffentlich erreichbar, deshalb steht
**Cloudflare Access** davor. Zero Trust ist für bis zu 50 Nutzer kostenlos –
beim Onboarding verlangt Cloudflare trotzdem Zahlungsdaten. Laut Dokumentation:
*"If you chose the Zero Trust Free plan, this step is still needed but you will
not be charged."* Siehe [Kosten](betrieb.md#kosten).

1. Dashboard → Zero Trust → Team-Namen wählen (ergibt
   `<team>.cloudflareaccess.com`, den Login-Endpunkt). Die Team-Domain hostet
   nichts, sie führt nur die Anmeldung durch.
2. Login-Methode. **Welche greift, hängt von der Richtlinie ab** (Schritt 4):

   | Richtlinie | Anmeldung läuft über |
   |---|---|
   | *Cloudflare account* | das Cloudflare-Konto selbst – kein Code, keine Einrichtung nötig |
   | *Email domain* | einen Identitätsanbieter, z. B. One-time PIN mit Code per E-Mail |

   Bei *Cloudflare account* ist hier also **nichts zu tun**. Ein separat unter
   Zero Trust → *Integrations → Identity providers* eingerichteter One-time-PIN-
   Anbieter bleibt dann ungenutzt.

   Weil damit das Cloudflare-Konto das einzige Tor zur Anwendung ist, gehört dort
   **Zwei-Faktor-Anmeldung** aktiviert.

   Prüfen lässt sich der Stand ohne Dashboard:

   ```bash
   curl -sS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
     "https://api.cloudflare.com/client/v4/accounts/<account_id>/access/identity_providers"
   ```
3. Nach dem ersten erfolgreichen Deploy: Workers & Pages → `trophytracker` →
   Tab **Access** → *Protect this Worker behind Access* → **All traffic**.
4. Im selben Dialog unter **Authentication policy** die Option
   **Cloudflare account** wählen: nur Mitglieder des eigenen Cloudflare-Kontos
   dürfen sich anmelden – bei einer Single-User-Anwendung genau eine Person.

   > **Nicht "Email domain" wählen.** Die Option lässt jeden mit einer
   > verifizierten Adresse bei der angegebenen Domain herein. Bei einem
   > Freemail-Anbieter wie `web.de` wären das Millionen Menschen. Sie ergibt nur
   > bei einer eigenen Firmendomain Sinn.

   Einen Selector für einzelne E-Mail-Adressen gibt es in diesem Dialog nicht;
   den bietet nur die klassische, hostnamenbasierte Access-Anwendung. Für eine
   feinere Richtlinie – mehrere Anbieter, Service Tokens, Gerätevorgaben – lässt
   sich die Anwendung nachträglich in Zero Trust bearbeiten.

5. Sitzungsdauer, sonst verlangt Access alle 24 Stunden eine neue Anmeldung:
   Zero Trust → *Access controls → Access settings → Set your global session
   duration* und *Access controls → Applications →* `trophytracker` *→ Edit →
   Session Duration*. Die Richtlinie bleibt auf *Same as application session
   timeout*. Welcher Wert hier gilt und warum:
   [Abschnitt 15.3](../spec/15-3-zugriffsschutz.md).

Die Richtlinie hängt am Worker, nicht an einem Hostnamen – deshalb ist **keine
eigene Domain nötig**, und sie deckt `workers.dev`-Adresse, Preview-URLs und
spätere Custom Domains gemeinsam ab. Einschränkung: WebSockets werden hinter
Worker-Level-Access nicht unterstützt (403 beim Upgrade); die Anwendung nutzt
keine.

Prüfen, dass es greift. Die Basisadresse steht einmal als Variable – **bei
eigenem Konto die eigene `workers.dev`-Subdomain einsetzen**, alle folgenden
Beispiele benutzen `$BASIS`:

```bash
BASIS=https://trophytracker.philipp-ermer-bvb.workers.dev

curl -sS -o /dev/null -w '%{http_code}\n' "$BASIS/api/health"
# 302 (auf cloudflareaccess.com) oder 403 – niemals 200
```

### Maschinen-Endpunkte

`POST /api/backup/vermerk` wird von der Sicherungs-Action aufgerufen, die
keinen Browser-Login durchlaufen kann; `GET /api/export/backup.json` liegt
hinter demselben Schutz (seit dem 02.11.2026 nur noch für den Download von
Hand, die Action baut die Datei aus dem Dump).

**Entschieden in Stufe 8: Access Service Token.** Der Alternativweg – diese
Pfade von Access ausnehmen und mit einem eigenen Bearer-Token absichern – ist
**verworfen**. Ausschlaggebend war eine Randbedingung, keine Geschmacksfrage:
Die Richtlinie hängt am Worker und schützt ihn als Ganzes, einzelne Pfade
lassen sich davon nicht ausnehmen. Der Bearer-Weg bräuchte deshalb eine
hostnamenbasierte Access-Anwendung und damit eine eigene Domain – genau die
Voraussetzung, die dieses Projekt sonst nicht hat. Dazu käme ein zweites
Geheimnis, das leaken kann, für dieselbe Frage.

**Folge: Der Worker trägt keine eigene Token-Prüfung.** `/api/export/*` und
`/api/backup/*` sind gewöhnliche Routen; Access steht davor. Siehe
[Abschnitt 15.3](../spec/15-repository-deployment.md#153-zugriffsschutz).

**Eingerichtet sind vier Access Service Tokens** (Zero Trust → Access →
Service Auth → Service Tokens). Sie hängen an einer eigenen Richtlinie der
Anwendung mit der Aktion *Service Auth*; Aufrufe senden `CF-Access-Client-Id`
und `CF-Access-Client-Secret` als Header und umgehen damit den Browser-Login,
ohne die Richtlinie für Personen aufzuweichen. Je Zweck eines, damit sich
eines zurückziehen lässt, ohne die anderen zu treffen.

| Token | Wofür | Werte liegen |
|---|---|---|
| `claude-code` | Prüfungen gegen die Produktion nach einem Deploy | `.dev.vars` (lokal, gitignored) |
| `github-backup` | Backup-Action ab Stufe 8 | GitHub Secrets `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` |
| `github-markt` | Gebrauchtpreis-Action ab Stufe 20i | GitHub Secrets `MARKT_ACCESS_CLIENT_ID` / `MARKT_ACCESS_CLIENT_SECRET` |
| `github-store` | Store-Preis-Action ab Stufe 20j | GitHub Secrets `STORE_ACCESS_CLIENT_ID` / `STORE_ACCESS_CLIENT_SECRET` |

Dazu ein **GitHub**-Token, der mit Cloudflare nichts zu tun hat:

| Token | Wofür | Geltungsbereich | Liegt |
|---|---|---|---|
| `claude-code-actions` | Workflow-Läufe und Logs lesen, Workflows auslösen | Fine-grained PAT, nur `ermerp/trophytracker`, **Actions: Read and write** + Metadata | `~/.config/gh/hosts.yml` (lokal, via `gh auth login`) |

Bewusst **ohne** Zugriff auf `trophytracker-backup`: Dort liegt die vollständige
Sammlung, und zum Lesen von Workflow-Logs braucht es sie nicht. Läuft im
September 2027 ab.

> `gh run view --log` liefert in gh 2.46 nichts (bekannter Fehler beim
> Entpacken des Log-Archivs, stiller Exit 0). Der API-Weg funktioniert:
> `gh api repos/ermerp/trophytracker/actions/jobs/<job-id>/logs`

Ein Service-Token-Secret beginnt mit `cfast_` und wird nur beim Anlegen
angezeigt. Läuft es ab (Voreinstellung ein Jahr), scheitern die Aufrufe mit
einer **302 auf die Login-Seite – nicht mit 401**.

Beispielaufruf gegen die Produktion:

```bash
curl -sS -H "CF-Access-Client-Id: $CF_ACCESS_CLIENT_ID" \
        -H "CF-Access-Client-Secret: $CF_ACCESS_CLIENT_SECRET" \
  "$BASIS/api/backup/status"
```

## Was niemals ins Repository gehört

NPSSO und PSN-Refresh-Token, IGDB/Twitch-Zugangsdaten, eBay-Zugangsdaten,
API-Bearer-Token, der Cloudflare-API-Token – und
unter keinen Umständen ein Datenbank-Dump. `.dev.vars`, `.wrangler/` und `*.sql`
stehen in der `.gitignore`; `migrations/*.sql` ist davon ausgenommen, weil die
Migrationen eingecheckt sein müssen.
