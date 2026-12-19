← [Anleitungen](../../README.md)

# Entwicklung

## Lokale Entwicklung

```bash
npm ci
npm run cf-typegen   # erzeugt worker-configuration.d.ts (nicht eingecheckt)
npm run build        # Frontend nach frontend/dist

# Zwei Terminals:
npx wrangler dev     # Worker + Assets + lokale D1 auf :8787
npm run dev          # Vite mit HMR auf :5173, proxyt /api auf :8787
```

Für die Arbeit am Frontend ist `npm run dev` der richtige Einstieg. Um zu prüfen,
was produktiv tatsächlich ausgeliefert wird, `npm run build` und dann
`npx wrangler dev` allein aufrufen.

Die lokale Entwicklung läuft gegen eine **lokale** D1 in `.wrangler/`, nicht gegen
die produktive Datenbank. Nur Befehle mit `--remote` fassen die echten Daten an.

`worker-configuration.d.ts` ist erzeugt und steht in der `.gitignore` – 15 392
Zeilen, davon 15 379 Runtime-Typen von workerd. **Nach einem frischen Klon
einmal `npm run cf-typegen` aufrufen**, sonst findet `tsc` die Worker-Typen
nicht.

Erzeugt wird daraus nur die **Binding**-Hälfte aus `wrangler.jsonc` – `DB` und
`ASSETS`, abgelegt als `CfBindings`. Die **Geheimnis**-Hälfte steht von Hand in
[`src/env.d.ts`](../../src/env.d.ts) und ist dort **optional** getypt, weil die Werte
produktiv Cloudflare Secrets sind, die Wrangler nie sieht; jeder Lesepfad im
Code prüft deshalb auf Abwesenheit. Das hat zwei Folgen: `.dev.vars` ist kein
Eingang für Typen mehr (die GitHub Action braucht die Datei nicht), und ein
Zugriff auf ein Secret ohne Prüfung ist ein Typfehler. Gemessen am 09.10.2026:
mit und ohne `.dev.vars` je 0 Fehler, und derselbe ungeprüfte Zugriff fällt mit
der optionalen Typisierung auf, mit der erzeugten nicht.

Geprüft wird mit `npm run typecheck` – `typecheck:worker` für `src/`,
`typecheck:test` für `test/` (dort liegen auch die Tests der Frontend-Module).
Das Frontend selbst prüft sich über `tsc -b` in seinem eigenen `npm run build`.

**Testdaten für die lokale D1:**

```bash
node scripts/testdaten.mjs > /tmp/testdaten.sql
npx wrangler d1 execute trophytracker --local --file=/tmp/testdaten.sql
```

Das erzeugt rund 430 erfundene Trophäenlisten über die vier Plattformen – die
Größenordnung der echten Sammlung, aber Phantasietitel. Gebraucht wird das, um
Ansichten vor dem Deploy anzusehen (headless Chrome gegen `wrangler dev`) und
nicht nur zu bauen. **Echte PSN-Daten kommen dafür nie in Frage:** Die
Rohantworten in der Produktion enthalten die vollständige Spielhistorie, und
dieses Repository ist öffentlich. Das Skript beginnt mit `DELETE` über alle
Fachtabellen und gehört deshalb niemals an `--remote`.

**Demo-Bestand und Bilder für die Startseite:**

```bash
node scripts/demobilder.mjs
```

Das baut das Frontend, legt in `.wrangler/demo` eine eigene D1 mit dem Bestand
aus `scripts/demodaten.mjs` an und schreibt alle Bilder neu nach
`docs/bilder/`. Die Spiele, ihre Cover und die Trophäenliste des Vorzeigespiels
sind echt, Besitz, Spielstand, Preise und eigene Bewertungen erfunden.
`wrangler dev` und Chrome startet und beendet das Skript selbst, die Ports 8787
und 9222 müssen dafür frei sein. Es braucht keine Zugangsdaten, aber Netz für
Cover, Trophäensymbole und Schrift. Im Scannerbild liegt ein echtes Kamerabild
(`scripts/demo/scanner-kamera.webp`) im Rahmen, weil Chrome ohne Fenster keine
Kamera hat; dafür entfernt das Skript zuletzt die Disc des Vorzeigespiels aus
der Demo-D1. Jedes Bild bekommt einen neutralen Rahmen mit durchsichtigem
Außen; mit `width="72%"` für das Desktop- und `width="25%"` für das Handybild
stehen beide gleich hoch nebeneinander. Wer nur durch den Demo-Bestand klicken will, ruft danach `npx wrangler dev --persist-to
.wrangler/demo --env-file /dev/null` auf.

**Scanner lokal testen:** Kamerazugriff braucht einen sicheren Kontext –
`http://localhost:5173` und `http://localhost:8787` sind einer, eine Adresse im
LAN vom Handy aus nicht. Am Laptop läuft der Scanner also unter `npm run dev`
mit der Webcam (Firefox und Desktop-Chrome nehmen den Polyfill-Pfad, sichtbar
an der Pille „Fallback"); das Handy testet gegen die Produktion, die per
`workers.dev` ohnehin HTTPS hat. Die ZXing-WASM-Datei (rund 1 MB) liegt nach
`npm run build` unter `frontend/dist/assets/` und kommt vom eigenen Worker,
nicht von einem CDN. Ohne Kamera lässt sich jeder Weg über das Textfeld
„EAN eintippen" durchspielen; eine gültige Test-EAN ist `4006381333931`.

**Cron lokal auslösen:** `npx wrangler dev --test-scheduled` startet den Worker
mit einem Testeinstieg für den Cron; ein Aufruf entspricht einem nächtlichen
Schritt:

```bash
curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=*/5+0-2+*+*+*"   # PSN-Fenster
curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=*/5+3-4+*+*+*"   # Wartungsfenster
curl "http://localhost:8787/cdn-cgi/handler/scheduled"                      # ohne Ausdruck: beides
```

Der Pfad `/cdn-cgi/` läuft am Asset-Fallback vorbei; das ältere `/__scheduled`
liefert nur die `index.html`. Das Ergebnis steht als Zeile `cron: …` im
Terminal des Workers, ohne hinterlegtes NPSSO bleibt es beim IGDB-Teil.

**In der Produktion gibt es diesen Weg nicht.** Cloudflare dokumentiert keine
Möglichkeit, den `scheduled`-Einstieg eines deployten Workers von aussen zu
rufen; anstossen lassen sich dort nur die Handrouten, und die schreiben keine
Verlaufszeile, kennen keinen Bereich und wiederholen nichts. Wer den Cron prüfen
will, wartet die Nacht ab – oder spielt sie lokal durch.

**Und „Jetzt abrufen" ersetzt den Nachtlauf.** Ein erfolgreicher Handabruf vom
selben Tag lässt den Cron den Sync überspringen (10.1, Schritt 3). Wer am Abend
auf den Knopf drückt, hat am nächsten Morgen keine Cron-Sync-Zeilen im Verlauf.

```bash
npm test             # Vitest
```

## Aufbau

```
migrations/    nummerierte SQL-Dateien, laufen genau einmal
scripts/       Prüfskripte für Deploy und Backup, dazu die Wiederherstellung
src/index.ts   Hono-App, hängt Repositories je Anfrage ein; dazu der Cron-Einstieg `scheduled`
src/api/       Route-Module
src/db/        Repository-Schicht – der einzige Ort mit D1-Zugriff
src/domain/    reine Logik ohne Datenbank, z. B. Titelnormalisierung, IGDB-Abgleichregel
src/psn/       PSN-Client (inoffiziell), src/igdb/ der IGDB-Client (Twitch-Token)
src/sync/      Trophäen-Sync und IGDB-Abgleich in begrenzten Schritten; cron.ts ordnet sie für die Nacht
frontend/      React + Vite als PWA (vite-plugin-pwa), wird als Static Assets mit dem Worker ausgeliefert
```

**Route-Handler rufen niemals `env.DB.prepare()` auf.** Sie greifen über
`c.var.repos` zu. Das hält einen späteren Wechsel zu Turso, Postgres oder
lokalem SQLite auf `src/db/` begrenzt.

Getestet wird, was Logik ist, nicht was Glue ist: Die Views werden gegen
eingespielte Daten geprüft, der Wunschlisten-Parser ohne Datenbank. Die Tests
laufen gegen dasselbe Schema wie Produktion – `vitest.config.mts` liest die
Migrationen aus `migrations/` ein und wendet sie je Testlauf an.

```bash
npx wrangler d1 migrations apply trophytracker --local   # Schema lokal anlegen
npm test
```
