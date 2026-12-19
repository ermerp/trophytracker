← [Anleitungen](../../README.md)

# Sicherung und Wiederherstellung

## Sicherung

Time Travel und `d1 export` liegen beim selben Anbieter wie die Datenbank.
Gegen einen Bedienfehler helfen sie, gegen ein verlorenes Cloudflare-Konto
nicht. Deshalb legt [`.github/workflows/backup.yml`](../../.github/workflows/backup.yml)
eine Kopie **ausserhalb** ab: im privaten Repository `trophytracker-backup`.

**Wann.** Sonntags um 03:17 UTC – bewusst nicht zur vollen Stunde, dort staut
GitHub die Cron-Jobs aller Repositories. Von Hand startbar über Actions →
„Sicherung" → *Run workflow*.

**Was der Lauf tut**

1. `wrangler d1 export --remote` → `backup.sql`
2. `scripts/json-aus-dump.mjs` baut `backup.json` aus dem Dump, ohne den
   Worker – **scheitert das, läuft der Lauf weiter**: Der Dump ist die Sicherung, die
   sich einspielen lässt
3. `scripts/sicherung-pruefen.sh`: `INSERT`-Zeilen je Tabelle gegen `COUNT(*)`
4. `scripts/dump-pruefen.sh`: kein NPSSO, kein Refresh- oder Access Token im
   Klartext – scheitert 3 oder 4, endet der Lauf **vor** jedem Schreiben
5. `scripts/sicherung-ablegen.sh`: `backup.sql` immer, `backup.json` nur nach
   gelungenem Schritt 2, dazu eine kurze `README.md` ins private Repo, **Commit
   nur bei Änderung** (ohne neues JSON heisst er „nur backup.sql")
6. `POST /api/backup/vermerk` – auch bei einem Lauf ohne Änderung
7. war Schritt 2 gescheitert, endet der Lauf jetzt **rot**

Der erste manuelle Lauf ist zugleich der Verbindungstest für Repo, PAT und
Service Token. Ein eigener Testworkflow erübrigt sich: Stimmt der PAT nicht,
scheitert der Klon in Schritt 5, bevor etwas geschrieben wird; stimmt das
Service Token nicht, scheitert der Vermerk in Schritt 6: Die Sicherung ist dann
abgelegt, der Lauf endet trotzdem rot.

**Erster Lauf am 14.09.2026**, 26 Sekunden: `backup.sql` 910.717 Byte mit 1.762
`INSERT`-Zeilen, `backup.json` 569.884 Byte mit 14 Tabellen, Schemastand
`0009`. Zeilenabgleich und Klartext-Prüfung bestanden, Commit `e0b8569`.

**Inhalt des Backup-Repos**

| Datei | Inhalt |
|---|---|
| `backup.sql` | vollständiger D1-Dump, zum Wiedereinspielen |
| `backup.json` | die 21 Fachtabellen als lesbare Zweitform – ohne `psn_credentials`, `psn_raw_response` und `d1_migrations` |

Zwei Formate mit Absicht: Der Dump ist die technisch exakte Sicherung, das JSON
bleibt auswertbar, auch wenn es dieses Projekt eines Tages nicht mehr gibt.

`backup.sql` lässt sich **nicht unverändert** einspielen — warum und was
stattdessen zu tun ist, steht unter [Wiederherstellung](#wiederherstellung).

**Ob es läuft.** Die Einstellungen zeigen „Letzte Sicherung: … (Commit …)".
Bleibt sie länger als acht Tage aus oder gab es nie eine, steht eine rote Warnung
auf dem Dashboard. Acht statt sieben Tage, weil der Lauf wöchentlich
ist – ein Tag Luft verhindert eine Warnung, die sonst jede Woche von allein
erscheint. Der wahrscheinlichste Grund für ein stilles Ausbleiben sind die drei
Secrets, die nach einem Jahr ablaufen (siehe [Secrets](einrichtung.md#einrichtung-eines-eigenen-kontos)).

Der zweite: **GitHub deaktiviert geplante Workflows nach 60 Tagen ohne
Repo-Aktivität** und schickt dir eine E-Mail. Wieder anschalten ist ein Klick
unter Actions. Das trifft zu, sobald am Projekt nicht mehr gearbeitet wird –
also genau dann, wenn die Sicherung am wichtigsten ist.

**Kein NPSSO im Dump.** Der Dump landet dauerhaft in einem Git-Verlauf, deshalb
drei Schichten statt einer:

| Schicht | Wo | Was sie prüft |
|---|---|---|
| Test mit Markierung | `test/keine-lecks.spec.ts` | speichert ein markiertes NPSSO, fährt einen Sync und liest danach **jede** Tabelle aus `sqlite_master` – inhaltlich dasselbe wie ein `d1 export` |
| Skript gegen den Dump | `scripts/dump-pruefen.sh`, in Backup- **und** Deploy-Job | verbotene Bezeichner in `INSERT`-Zeilen; jeder Wert in `psn_credentials` ist Zeitstempel, Statuswort oder Base64 – und **nie 64 Zeichen lang**, der Länge eines NPSSO |
| Menschliche Gegenprobe | einmal, von Hand | im privaten Repo nach den ersten Zeichen des eigenen NPSSO suchen. Null Treffer ist der einzige Beweis, den kein Skript führen kann |

Die Längenprüfung ist die eigentliche: Ein NPSSO besteht aus Buchstaben und
Ziffern, ist also selbst gültiges Base64 und dekodiert zu 48 Byte, die wie
Zufall aussehen – eine Prüfung auf druckbare Zeichen läuft daran vorbei
(gemessen, nicht vermutet). Die Länge nicht: Chiffrat sind 108 Zeichen, ein IV 16.

**Am 14.09.2026 durchgeführt, alle drei Schichten.** Die Suche im privaten Repo
nach den ersten Zeichen des NPSSO ergab `backup.sql:0` und `backup.json:0`.

Als wiederholbare Zugabe eine Prüfung, die *ohne* Kenntnis des Wertes auskommt:
Ein NPSSO ist 64 alphanumerische Zeichen — im gesamten Dump gibt es keine
solche Zeichenkette. Die eine 64-Zeichen-Kette, die es gibt, steht in
`psn_raw_response`, enthält Leerzeichen und Satzzeichen und ist ein Spieltitel
aus einer Sony-Antwort.

## Wiederherstellung

**Der Dump lässt sich nicht unverändert einspielen**, ein Skript ordnet ihn vorher. Warum, und was die Proben
vom 14.09. und 19.12.2026 ergaben, steht in [14.3](../spec/14-3-wiederherstellung.md).

### Ablauf

**1. Dump holen** — beliebiger Commit, Git hat jeden Wochenstand. Der Dump trägt die vollständige Sammlung:
Ordner außerhalb dieses Repositories nehmen.

```bash
git clone git@github.com:ermerp/trophytracker-backup.git ../trophytracker-backup
```

**2. Datenbank anlegen und Dump vorbereiten.** Das Skript gibt nur Zahlen aus und schreibt `restore-1.sql`,
`restore-2.sql` … – so viele Teile, dass jeder in die Schreibgrenze eines Tages passt:

```bash
npx wrangler d1 create trophytracker-restore
node scripts/wiederherstellung-vorbereiten.mjs \
  ../trophytracker-backup/backup.sql ../trophytracker-backup/restore.sql
```

**3. Einspielen, je UTC-Tag ein Teil, in dieser Reihenfolge.** Der Free Tier erlaubt 100 000 geschriebene Zeilen
am Tag für das ganze Konto:

```bash
npx wrangler d1 execute trophytracker-restore --remote --file=../trophytracker-backup/restore-1.sql
# am nächsten Tag (ab 00:00 UTC), ebenso jeden weiteren Teil:
npx wrangler d1 execute trophytracker-restore --remote --file=../trophytracker-backup/restore-2.sql
```

Teil 1 trägt jede deiner Entscheidungen. **Soll die Anwendung schon danach wieder laufen**, zuerst Schritt 5
ausführen, aber vorher die Actions abschalten: Die Preisläufe rechneten sonst ohne Vorgeschichte, und die Sicherung
legte einen unvollständigen Dump ab.

```bash
gh workflow disable markt.yml && gh workflow disable store.yml && gh workflow disable backup.yml
# nach dem letzten Teil wieder einschalten:
gh workflow enable markt.yml && gh workflow enable store.yml && gh workflow enable backup.yml
```

Bis zum letzten Teil fehlen Einzeltrophäen und Preisverlauf in der Anzeige. Solange keine Releases löschen, umziehen
oder zusammenführen und kein Angebot verwerfen.

**4. Nach dem letzten Teil prüfen — das gehört zum Ablauf, nicht dahinter.** Ob der Bestand stimmt, sagt erst
dieser Schritt. `foreign_key_check` muss leer bleiben, und
`sicherung-pruefen.sh` hält die Zeilen je Tabelle gegen den Dump; lief die Anwendung schon, weicht ab, was sie
seither schrieb (braucht `jq`, `CLOUDFLARE_API_TOKEN` und
`CLOUDFLARE_ACCOUNT_ID`):

```bash
npx wrangler d1 execute trophytracker-restore --remote --command "PRAGMA foreign_key_check"
scripts/sicherung-pruefen.sh ../trophytracker-backup/backup.sql trophytracker-restore
npx wrangler d1 execute trophytracker-restore --remote --command \
  "SELECT type, COUNT(*) AS n FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' GROUP BY type"
```

Am 19.12.2026 waren es 31 Tabellen, 7 Views und 40 Indizes.

**5. Im Ernstfall** die `database_id` in `wrangler.jsonc` auf die neue Datenbank umstellen (`database_name` bleibt
`trophytracker`) und über `main` deployen. Lebt der Worker noch, behält er seine Secrets. **Ist er oder das Konto weg**, fehlen sie alle und
müssen neu gesetzt werden: `NPSSO_KEY`, `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`, `EBAY_CLIENT_ID`,
`EBAY_CLIENT_SECRET` (siehe [Einrichtung](einrichtung.md#einrichtung-eines-eigenen-kontos)), dazu Access und die GitHub Secrets
([15.1](../spec/15-repository-deployment.md)). Ist der alte `NPSSO_KEY` verloren, genügt ein neuer: danach in
den Einstellungen ein neues NPSSO eintragen.

**Bei der bloßen Probe** stattdessen aufräumen, auch die Dateien:

```bash
npx wrangler d1 delete trophytracker-restore
rm -rf ../trophytracker-backup
```

> ⚠️ Den Namen zweimal lesen. Ein Tippfehler trifft hier die echte Datenbank.

## Daten auf einen Zeitpunkt zurückstellen

Zusätzlich bietet Cloudflare `wrangler d1 time-travel` zum Zurückstellen auf
einen Zeitpunkt. Das hilft gegen Bedienfehler, aber nicht gegen ein verlorenes
Konto — dafür ist der wöchentliche Export in das private Repository zuständig.
