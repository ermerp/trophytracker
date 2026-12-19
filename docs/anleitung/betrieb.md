← [Anleitungen](../../README.md)

# Betrieb

## Deployment

Jeder Push auf `main` löst [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml)
aus. Die Reihenfolge ist der eigentliche Inhalt:

1. `npm ci`, `npm run cf-typegen`, `npm run typecheck`, `npm test`,
   `npm run build`
2. `wrangler d1 export` – **Sicherung vor jeder Schemaänderung**, anschliessend
   geprüft (`scripts/sicherung-pruefen.sh`): `INSERT`-Zeilen je Tabelle im Dump
   gegen `COUNT(*)` der Datenbank. Weicht eine Zahl ab, bricht der Job vor der
   Migration ab. Nur Zahlen im Log
3. `scripts/dump-pruefen.sh` – der Dump darf weder NPSSO noch Refresh- oder
   Access Token im Klartext enthalten
4. `wrangler d1 migrations apply --remote`
5. Datenmigrationen protokollieren ihre Wirkung – `play_status` (0006),
   `review_queue` (0007), Rangformel (0013), To-Do-Positionen (0014),
   Kopplung (0015), `reviewed_progress_pct` (0016) –, jeweils neben der
   Erwartung
6. `wrangler deploy`

Beide Prüfskripte liegen in `scripts/`, weil die Backup-Action dieselben
benutzt. Zwei Kopien derselben Prüfung wären zwei Kopien, die auseinanderlaufen.

Schritt 2 ist der Grund, warum das eine Action ist und kein Klick im Dashboard:
Eine fehlerhafte Migration ist der wahrscheinlichste Weg, Daten zu verlieren,
und der einzige Zeitpunkt, an dem ein frisches Backup zählt, ist die Sekunde
davor.

Migrationen laufen **vor** dem Deployment, damit neuer Code nie auf ein altes
Schema trifft. Umgekehrt müssen sie **abwärtskompatibel** sein, weil in diesem
Moment noch der alte Worker läuft: Spalten hinzufügen ist unkritisch, Spalten
umbenennen braucht zwei Deployments.

Der Dump aus Schritt 2 wird bewusst **nicht** als Workflow-Artifact hochgeladen –
Artifacts eines öffentlichen Repositories sind über den Run-Link herunterladbar.
Er sichert diesen einen Lauf ab. Die dauerhafte Sicherung ins private Repository
`trophytracker-backup` ist ein eigener Workflow, siehe [Sicherung](sicherung.md#sicherung).

Pull Requests durchlaufen Tests und Build, deployen aber nicht.

**Nach einem Deploy genügt ein normales Neuladen.** Seit Stufe 18 liefert der
Service Worker die Seite selbst Network-First und aktualisiert sich still
(`autoUpdate`); nur die gehashten Assets liegen im Precache. Ob die neue Fassung
ausgeliefert wird, lässt sich am Asset-Hash prüfen – der Name von
`/assets/index-*.js` in der ausgelieferten Seite muss dem in `frontend/dist`
entsprechen. Die Ausgabe von `wrangler deploy` nennt außerdem den Cron
(`schedule: */5 0-2 * * *` und `*/5 3-4 * * *`); ob er läuft, zeigt am Folgemorgen
`GET /api/sync/status` → `letzterAutomatischerLauf`.

## Einen Deploy zurücknehmen

Was dabei mit Schema und Daten geschieht, steht in [15.2](../spec/15-repository-deployment.md).

```bash
npx wrangler versions list                  # die Fassung vor der fehlerhaften suchen
npx wrangler rollback <version-id>          # Worker und Assets, sofort; das Schema bleibt
git revert -m 1 <merge-commit>              # sonst kommt die Fassung mit dem nächsten Push zurück
```

**Migrationsdateien nicht mit zurücknehmen:** Sie sind angewendet. Scheiterte dagegen die Migration selbst, ist von
ihrer Datei nichts geschehen und der alte Worker läuft weiter – Datei korrigieren und erneut pushen.

## Automatik

Nachts laufen zwei Cron-Fenster, je Aufruf **genau ein** Schritt – die 10 ms CPU
des Free Tier tragen nicht mehr. Welche Schritte es sind, in welcher Reihenfolge
und mit welchen Fristen, steht in [Abschnitt 10.1](../spec/10-1-cron.md).

| Fenster | Ausdruck | Aufrufe | Was dort läuft |
|---|---|---|---|
| PSN | `*/5 0-2 * * *` (00:00–02:55 UTC) | 36 | hängende Läufe abbrechen, Trophäen-Sync (ein Lauf je Nacht), Spielzeit, Kaufliste, Einzeltrophäen, Trophäen-Level |
| Wartung | `*/5 3-4 * * *` (03:00–04:55 UTC) | 24 | erschienene Titel freigeben, IGDB auffrischen, Disc-Fassungen, Trophäen je Jahr, Rohantworten aufräumen |

Gebraucht- und Store-Preise holen zwei GitHub Actions am Nachmittag, nicht der Cron.

**Nachsehen, ob die Nacht gelaufen ist:** Einstellungen → „Automatik" zeigt je
Lauf eine Zeile mit Stand (aufklappbar: Fenster, letzter Abruf, Knopf von Hand),
Einstellungen → „Diagnose" → „Letzte Cron-Aufrufe" den **Verlauf der letzten
zwanzig Aufrufe**; gleichartige Arbeit ist zu einer Zeile verdichtet, der
Fortschritt als Spanne (`sync ×5 offset=100→400`). Eine ganze Nacht sind
normalerweise sieben Zeilen. **Was davon zählt, meldet das Dashboard selbst**
(Betriebswarnungen, [16.2](../spec/16-2-betriebswarnungen.md)): rot, wenn ein Fenster
über 26 Stunden still war, der Zugang abgelaufen ist oder bald endet, der Sync zwei
Nächte hintereinander scheiterte oder die Sicherung zu alt ist; zur Kenntnis hinter
der Glocke, was nachts schiefging, ohne dass etwas stillsteht.

**Von Hand anstoßen** geht für jeden Schritt: „Jetzt synchronisieren",
„Kaufliste jetzt abrufen", „Trophäen holen" (Portionsknopf), „Marktpreise
jetzt abrufen", „Store-Preise jetzt abrufen". Das überspringt die Frist, nicht
die Portionierung.

**Örtlich prüfen:** mit `npx wrangler dev --test-scheduled`, siehe
[Entwicklung](entwicklung.md#lokale-entwicklung).

## Wenn die Anwendung mit 500 antwortet

Häufigste Ursache ist das Tageslimit des D1-Free-Tier: 5 Millionen **gelesene**
Zeilen (gescannte, nicht zurückgegebene). Prüfen:

```bash
npx wrangler d1 info trophytracker    # rows_read_24h - rollierendes 24-h-Fenster,
                                      # nicht der Tageszähler
npx wrangler d1 execute trophytracker --remote --command "SELECT 1"
```

Meldet die zweite Abfrage `code: 7500`, ist das Limit erreicht. Es wird um
**Mitternacht UTC** zurückgesetzt; abgewiesene Abfragen werden nicht nachgeholt,
die gespeicherten Daten bleiben unberührt. Bis dahin ist auch kein Deploy
möglich, weil die Sicherungsprüfung selbst liest.
**Ein Deploy kostet rund 250 000 gelesene Zeilen** (gemessen am 01.10.2026):
`d1 export` liest die ganze Datenbank, und die ist mit den Einzeltrophäen von
1,79 auf 8,3 MB gewachsen. An einem knappen Tag ist das der größte einzelne
Posten — vor dem Pushen lohnt der Blick auf `rows_read_24h`.

Vorbeugung ist Sache des Entwurfs: Jeder Fremdschlüssel hat einen Index
(Migration 0008), und `test/lesekosten.spec.ts` misst die heißen Abfragen gegen
einen Bestand in Produktionsgröße. Zum Vergleich: Eine Sammlungsseite liest rund
2 000 Zeilen, ein Prüflisten-Eintrag rund 3 000; ein kompletter Durchgang durch
430 Einträge kostete rund eine Million.

## Kosten

Alles läuft im **Free Tier**: Worker-Anfragen, D1-Speicher und die gelesenen
Zeilen liegen Größenordnungen unter den Grenzen. Die **60 Cron-Aufrufe je Nacht**
(zwei Einträge von fünf erlaubten) zählen als Anfragen; eine Nacht mit Arbeit liegt bei gut 200 000 von fünf
Millionen. **Knapp ist dagegen die CPU:** Arbeitende Cron-Schritte liegen teils über den
10 ms je Aufruf, die der Free Tier erlaubt, und seit dem 10.10.2026 bricht Cloudflare solche
Aufrufe zeitweise ab ([Abschnitt 10.1](../spec/10-1-cron.md)). **Die engere Grenze ist das Schreiben** – 100 000 Zeilen am Tag,
sobald eine Stufe den Bestand einmal durchschreibt. Ein Zahlungsmittel ist nicht
hinterlegt; Cloudflare kann den Free Tier nicht automatisch verlassen.
Einzelheiten und Messwerte: [Abschnitt 15.4](../spec/15-repository-deployment.md).
