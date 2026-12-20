---
name: produktion-pruefen
description: Nach einem Push auf main den Deploy-Lauf finden, seine Logs lesen und die Produktion selbst prüfen (Routen per Access-Service-Token, Fassung über scriptVersion, Bilder mit Saira). Nutzen nach jedem Merge, der deployt, und wenn eine Abweichung in der Produktion zu belegen ist.
---

# Produktion prüfen

Die Regel steht in CLAUDE.md unter „Nach jedem Deploy die Produktion selbst prüfen“ und „Den Workflow-Lauf über den Commit suchen“. Hier steht nur der Ablauf. Das Ergebnis berichtest du selbst, statt den Nutzer nachsehen zu lassen.

## 1. Den Lauf zum Commit finden

```bash
SHA=$(git rev-parse HEAD)
gh run list --workflow deploy.yml --json databaseId,headSha,status,conclusion --limit 10 \
  | node -e 'const r=JSON.parse(require("fs").readFileSync(0)).find(x=>x.headSha===process.argv[1]);console.log(r??"noch kein Lauf")' "$SHA"
```

- `jq` gibt es lokal nicht (nur in der Action): `gh … --jq '…'` oder `node` nehmen, sonst läuft eine Warteschleife ins Leere.
- Nie „den neuesten“ nehmen. Direkt nach dem Push fehlt der neue Lauf oft noch, dann wartest du mit Monitor statt zu raten.
- Ein Push, der nur `docs/`, `README.md` oder `CLAUDE.md` ändert, hat keinen Lauf (`paths-ignore`).
- Logs holst du so: `gh run view <id> --json jobs` für die Job-Id, dann `gh api repos/ermerp/trophytracker/actions/jobs/<job-id>/logs`. `gh run view --log` liefert hier still nichts.
- **Bei einer Migration mit Datenwirkung:** Im Log stehen die Prüfung der Sicherung (Dump gegen `COUNT(*)`) und die betroffene Zeilenzahl neben der Erwartung. Beide Zahlen gehören in den Bericht.

## 2. Routen abrufen (nur GET)

Parameter und Antwortform vorher in der Route nachsehen (`src/api/…`), nicht raten – ein 400 ist sonst kein Befund.

```bash
set -a; . ./.dev.vars; set +a
B=https://trophytracker.philipp-ermer-bvb.workers.dev
curl -s -H "CF-Access-Client-Id: $CF_ACCESS_CLIENT_ID" -H "CF-Access-Client-Secret: $CF_ACCESS_CLIENT_SECRET" "$B/api/…"
```

- Die Werte des Tokens nie ausgeben, auch nicht gekürzt. Ein 302 auf die Login-Seite heißt: Die Access-Richtlinie hängt nicht mehr an der Anwendung.
- **Asset-Hash:** `curl … "$B/" | grep -o 'assets/index-[^"]*\.js'` gegen `frontend/dist/index.html` des gebauten Commits. Er beweist nur, dass die Fassung ankommt, nicht dass sie wirkt. Ändert der Merge kein Frontend, bleibt er gleich (f1n, 07.12.2026) – dann belegt erst eine Route mit neuem Verhalten oder die Telemetry die Fassung. **Umgekehrt kann der Name abweichen, obwohl der Inhalt gleich ist** (19.12.2026, Build in der Action gegen lokal): dann die Datei laden und Byte für Byte vergleichen (`cmp`) oder den Namen im Log des Deploy-Laufs nachsehen.
- Nur GET. Ein Prüfaufruf, der schreibt, ist nur erlaubt, wenn er seine Testzeile selbst wieder löscht. Auch ein GET kann schreiben, also vorher in den Code sehen.
- Keine Nutzerdaten in Dateien im Repository. Titel nennst du dem Nutzer im Chat, wo nötig.

## 3. Welche Fassung hat geantwortet?

Direkt nach dem Deploy antworten noch Instanzen der alten Fassung. Ein abweichendes Ergebnis gilt erst als Befund, wenn die Telemetry die Fassung zeigt. Das Muster der Abfrage steht in `scripts/nacht.mjs` (Telemetry `view: events`). Dort filterst du auf die URL der Route und liest die Fassung des Workers mit, und wo es darum geht, auch `cpuTimeMs`. Den Feldnamen der Fassung siehst du vorher an einem Ereignis nach (`docs/lehren.md`, Vorfall vom 07.12.2026: `scriptVersion`).

## 4. Bilder (bei jeder Gestaltungsänderung)

- `prodbilder.mjs` neben dieser Datei macht sie: drei Breiten, Access-Header **nur an die eigene Domain** (sonst lädt Saira nicht, und die Bilder messen Ersatzbreiten), alles außer GET gesperrt. `scripts/bilder.mjs` ist für `wrangler dev` mit erfundenen Zeilen.

  ```bash
  node .claude/skills/produktion-pruefen/prodbilder.mjs <scratchpad>/prod '[["spiel","/spiel/<id>",["(()=>{const b=document.querySelector(\".preiskopf\");if(b?.getAttribute(\"aria-expanded\")===\"false\")b.click();return !!b})()"]]]'
  ```

  Jeder Handgriff ist ein eigener Schritt. `GESPERRT POST …/hintergrund/suchen` im Spieldetail ist normal.
- Vor jeder Aussage zur Breite: `document.fonts.check('600 1.2rem Saira')`.
- Den Überstand der Seite und die Schrift gibt das Skript aus; den des betroffenen Blocks misst du als Schritt dazu (`scrollWidth` gegen `clientWidth`), nicht nach Augenmaß.
- Bilder aus der Produktion zeigen Nutzerdaten. Sie bleiben im Scratchpad oder in `C:\Users\phili\Downloads\<thema>` (`/mnt/c/Users/phili/Downloads/<thema>/`) und kommen nie ins Repository.

## 5. Berichten

Lauf-Id und Ergebnis, Zahlen der Migration, Asset-Hash, die geprüften Routen mit ihrem Ergebnis, die Fassung laut Telemetry bei Abweichungen und die Pfade der Bilder. Was nicht geprüft wurde, steht ausdrücklich da.
