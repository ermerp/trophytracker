← [Inhaltsverzeichnis](README.md)

## 15. Repository, Deployment und Zugriffsschutz (Use Case 14)

### 15.1 Drei Repositories

| Repo | Sichtbarkeit | Inhalt |
|---|---|---|
| `trophytracker` | öffentlich | Worker, Frontend, Migrations, GitHub Actions, README |
| `trophytracker-backup` | **privat** | wöchentlicher SQL-Dump und JSON-Export |
| `trophytracker-private` | **privat** | `CLAUDE.md` und Projekt-Skills (seit 26.12.2026), lokal unter `local/` |

Die Trennung ist nicht optional. Der Dump aus Abschnitt 14 enthält die vollständige Sammlung; im öffentlichen Repo wäre sie für jeden lesbar, und Git-Historie lässt sich nachträglich nur mit Aufwand bereinigen.

Die Backup-Action bekommt einen **Fine-grained Personal Access Token**, dessen Geltungsbereich ausschliesslich das private Repo umfasst. Nicht den Standard-`GITHUB_TOKEN`, der reicht nicht über das eigene Repository hinaus.

Benötigte GitHub Secrets:

| Secret | Wofür | Ab Stufe | Läuft ab |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Deploy- und Backup-Action | 0 | nein |
| `CLOUDFLARE_ACCOUNT_ID` | Deploy- und Backup-Action | 0 | nein |
| `BACKUP_REPO_TOKEN` | Fine-grained PAT, nur auf `trophytracker-backup` | 8 | **nach einem Jahr** |
| `CF_ACCESS_CLIENT_ID` | Service Token `github-backup` (15.3) | 8 | **nach einem Jahr** |
| `CF_ACCESS_CLIENT_SECRET` | Service Token `github-backup` (15.3) | 8 | **nach einem Jahr** |
| `MARKT_ACCESS_CLIENT_ID` | Service Token `github-markt` (15.3), Gebrauchtpreis-Action | 20i | **nach einem Jahr** |
| `MARKT_ACCESS_CLIENT_SECRET` | Service Token `github-markt` (15.3) | 20i | **nach einem Jahr** |
| `STORE_ACCESS_CLIENT_ID` | Service Token `github-store` (15.3), Store-Preis-Action | 20j | **nach einem Jahr** |
| `STORE_ACCESS_CLIENT_SECRET` | Service Token `github-store` (15.3) | 20j | **nach einem Jahr** |
| `EBAY_CLIENT_ID` / `EBAY_CLIENT_SECRET` | Gebrauchtpreis-Action (7.3) | 20i | nein |

**GitHub Secrets sind seit 20i auch für eBay ein Ort** (Entscheidung des Nutzers vom 19.10.2026),
unter einer Bedingung: Die Action, die sie trägt, läuft **nur über `schedule` und
`workflow_dispatch`, nie über `pull_request` oder `pull_request_target`** – sonst könnte Code aus
einem fremden Pull Request sie lesen. `test/markt-action.spec.ts` und `test/store-action.spec.ts` lesen
den Workflow und halten es fest; die Store-Action (`store.yml`, 20j) trägt nur ihr Service Token.

Die drei ablaufenden Werte sind der wahrscheinlichste Grund, aus dem die Sicherung eines Tages unbemerkt ausbleibt. Genau dagegen steht die Altersanzeige aus 14.2.

Dazu Cloudflare Secrets am Worker (nicht GitHub): `NPSSO_KEY` (Stufe 2) sowie `IGDB_CLIENT_ID` und `IGDB_CLIENT_SECRET` (Stufe 9, aus der Twitch-Entwicklerkonsole; laufen nicht ab, das daraus abgeleitete Token erneuert der Worker selbst, siehe 7.6).

**Was im öffentlichen Repo unbedenklich ist:** `account_id` und `database_id` in der Wrangler-Konfiguration. Das sind Bezeichner, keine Zugangsdaten – ohne authentifizierten Kontozugriff nutzlos.

**Was dort niemals hingehört:** NPSSO und PSN-Refresh-Token, IGDB/Twitch-Zugangsdaten, eBay-Cert-ID und Application-Token, das API-Bearer-Token, der Cloudflare-API-Token. Alles davon liegt als Cloudflare Secret beziehungsweise GitHub Secret. `.dev.vars`, `.wrangler/` und `*.sql` gehören in die `.gitignore` – letzteres mit der Ausnahme `!migrations/*.sql`. Ohne diese Ausnahme würden die Migrationen mit ignoriert, und die Deploy-Action liefe gegen ein leeres Verzeichnis.

**Was erzeugt ist, gehört ebenfalls nicht hinein** (seit 09.10.2026): `worker-configuration.d.ts` entsteht aus `npm run cf-typegen` – 15 392 Zeilen, davon 15 379 Runtime-Typen von workerd. Die eingecheckte Fassung war beim Entfernen bereits veraltet. Die Deploy-Action erzeugt sie in **beiden** Jobs vor Test und Build, die README nennt den Aufruf nach einem frischen Klon. **Erzeugt wird nur die Binding-Hälfte** (`wrangler types --env-interface CfBindings`): `DB` und `ASSETS` aus `wrangler.jsonc`, abgelegt als `CfBindings`. Die fünf Geheimnisse des Workers stehen eingecheckt in `src/env.d.ts` und dort **optional**; `Env` ist `Omit<CfBindings, keyof WorkerGeheimnisse> & WorkerGeheimnisse`. Früher las Wrangler sie aus `.dev.vars`, und das war an zwei Stellen falsch: In der Action fehlt die Datei – `tsc` meldete dort sechs Fehler in `src/index.ts` –, und produktiv sind es Cloudflare Secrets, die Wrangler **nie** sieht. Ein erzeugtes `NPSSO_KEY: string` behauptete also das Gegenteil von dem, was der Code tut, der überall mit Abwesenheit rechnet. Gemessen am 09.10.2026: mit und ohne `.dev.vars` je 0 Fehler, und derselbe ungeprüfte Secret-Zugriff fällt gegen die optionale Typisierung auf (Exit 2), gegen die erzeugte nicht (Exit 0). `CF_ACCESS_CLIENT_ID`/`_SECRET` stehen bewusst **nicht** darin: Zugangsdaten des Betreibers für die Prüfaufrufe (15.3), vom Worker nie gelesen.

**`--include-runtime=false` taugt hier nicht**, obwohl Wrangler es kann (26 statt 15 392 Zeilen): Die Runtime-Typen kommen ausschliesslich aus dieser Datei – `@cloudflare/workers-types` ist nicht installiert –, und ohne sie meldet `tsc` 64 Fehler, angefangen bei `Cannot find name 'D1Database'`.

### 15.2 Automatisches Deployment

**Frontend:** Kein eigenes Hosting. Vite baut das Frontend nach `frontend/dist`, und derselbe Worker liefert es als Static Assets aus (`assets.directory`, `not_found_handling: "single-page-application"`). `run_worker_first: ["/api/*"]` sorgt dafür, dass die API immer den Worker erreicht und alles Übrige auf `index.html` zurückfällt.

Frontend und API teilen sich damit eine Origin: **kein CORS, ein Deploy-Pfad, eine Access-Richtlinie**. Der Preis sind die automatischen PR-Vorschau-URLs, die ein Pages-Projekt mitbrächte; nachrüstbar wären sie über `wrangler versions upload`, dessen Preview-URLs von derselben Access-Richtlinie abgedeckt sind.

**Worker und Datenbank:** GitHub Action, Migrationen und Deploy über `cloudflare/wrangler-action`, ausgelöst durch Push auf `main` – **außer bei Pushes, die nur `docs/**`, `README.md` oder `CLAUDE.md` ändern** (`paths-ignore`, Stufe 22, Vorgabe des Nutzers vom 24.10.2026): Kein Test und kein Build liest diese Dateien (geprüft am 24.10.2026), und jeder Deploy liest für die Sicherung rund 115 000 Zeilen. Ein Push mit auch nur einer anderen Datei deployt wie bisher, samt der Doku darin; zu einem reinen Doku-Commit gibt es keinen Lauf. Die Reihenfolge der Schritte ist wichtiger als das Werkzeug:

0. Im Job davor: `npm ci`, `npm run cf-typegen`, `npm run typecheck`, `npm test`, `npm run build`. Die Typprüfung nimmt `src/` und `test/` und hängt seit dem 09.10.2026 dort – vorher prüfte sie **niemand**: vitest transpiliert mit esbuild ohne Typprüfung, und `npm run build` baut nur das Frontend (dessen `tsc -b` darin steckt)
1. `wrangler d1 export` über `scripts/d1-export.sh` – Sicherung **vor** jeder Schemaänderung. Nicht über `wrangler-action`: `d1 export` nennt einen eine Stunde gültigen Download-Link zum ganzen Dump, und das Log ist öffentlich; das Skript leitet die Ausgabe von Wrangler in eine Datei im Runner-Temp um und meldet im Fehlerfall nur Rückgabewert und API-Fehlercodes (Nachtrag f1v, `test/d1-export.spec.ts`)
2. Sicherung prüfen (`scripts/sicherung-pruefen.sh`): Der Dump schreibt eine `INSERT`-Zeile je Datensatz; die Zahlen werden je Tabelle gegen `COUNT(*)` der Datenbank gehalten. Weicht eine ab, **bricht der Job hier ab**, vor der Migration. Ins Log kommen nur Zahlen, nie Inhalt
3. Dump auf Klartext prüfen (`scripts/dump-pruefen.sh`, 14.5)
4. `wrangler d1 migrations apply --remote`
5. Datenmigrationen protokollieren ihre Wirkung (0006: `play_status`, 0007: `review_queue`, jeweils neben der Erwartung), damit sie sich gegen eine bekannte Zahl halten lässt
6. `wrangler deploy`

Export- und Prüfskripte liegen in `scripts/`, weil die Backup-Action (14.2) dieselben benutzt. Zwei Kopien derselben Prüfung wären zwei Kopien, die auseinanderlaufen.

Schritt 1 ist der Grund, warum das eine Action ist und kein Klick im Dashboard. Eine fehlerhafte Migration ist der wahrscheinlichste Weg, Daten zu verlieren, und der einzige Zeitpunkt, an dem ein frisches Backup wirklich zählt, ist die Sekunde davor. Schritt 2 kam mit der ersten Migration, die Daten schreibt (Stufe 6): Ein Export, den niemand prüft, ist eine Sicherung nur dem Namen nach.

Migrationen laufen **vor** dem Deployment, damit der neue Code nie auf ein altes Schema trifft. Umgekehrt gilt: Migrationen müssen abwärtskompatibel sein, weil der alte Worker in dem Moment noch läuft. Spalten hinzufügen ist unkritisch, Spalten umbenennen nicht – dafür braucht es zwei Deployments.

**Einen Deploy zurücknehmen** (geprobt am 19.12.2026 an einem Wegwerf-Worker mit eigener D1 und dem echten Übergang von Migration 0053 auf 0054; Befehle in [betrieb.md](../anleitung/betrieb.md)):

- **Migration gescheitert:** Jede Datei gelingt ganz oder gar nicht. Im Versuch blieb von drei Anweisungen vor dem Fehler nichts stehen, auch kein `ALTER TABLE`; frühere Dateien desselben Laufs bleiben, spätere laufen nicht. `d1_migrations` nennt nur die gelungenen, und der Job bricht vor dem Deploy ab – der alte Worker läuft weiter. Nach der Korrektur **derselben** Datei setzt der nächste Deploy dort auf.
- **Neue Fassung fehlerhaft:** `wrangler rollback <version-id>` stellt Worker und Assets in fünf Sekunden zurück; das Schema bleibt neu. Die alte Fassung lief damit lesend und schreibend. Das trägt, **weil** Migrationen abwärtskompatibel sind – nach einer, die etwas entfernt, nicht ohne Weiteres.
- **Danach `git revert -m 1 <merge>`**, sonst bringt der nächste Push die fehlerhafte Fassung zurück. Die Migrationsdatei bleibt dabei im Repository: Sie ist angewendet, und ein Schema nimmt nur eine neue Migration zurück.
- **Daten beschädigt:** `wrangler d1 time-travel restore` (30 Tage) – es verwirft alles, was seit dem Zeitpunkt geschrieben wurde. Nicht geprobt.

Benötigte GitHub Secrets: siehe die Tabelle in 15.1. `CLOUDFLARE_API_TOKEN` ist auf Workers Scripts und D1 beschränkt, dazu Account Settings lesend – keine Zone- und keine Pages-Berechtigung.

### 15.3 Zugriffsschutz

Steht in [15-3-zugriffsschutz.md](15-3-zugriffsschutz.md).
