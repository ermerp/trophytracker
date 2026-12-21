# Trophytracker

Single-User-Webanwendung zur Verwaltung einer PlayStation-Spielesammlung (PS3, PS4, PS5, PS Vita).

**Die Spezifikation steht in [`docs/spec/`](docs/spec/README.md) und ist die maßgebliche Quelle.** Lies den Abschnitt, der zu deinem Feature gehört – der Index sagt, welche Datei welche Nummer trägt. Diese Datei enthält nur, was in jeder Sitzung gilt; die Zahlen und Vorfälle hinter den Regeln stehen dort, nicht hier.

Drei Dateien werden **nicht routinemäßig gelesen**, nur wenn eine Frage dorthin zeigt – die eine Ausnahme ist der Kopf des Changelogs beim Session-Start: [`docs/changelog.md`](docs/changelog.md) (eine Zeile je Fassung), [`docs/lehren.md`](docs/lehren.md) (Vorfälle mit Datum und Zahlen, aus denen die Regeln entstanden sind), [`docs/entscheidungen.md`](docs/entscheidungen.md) (Entscheidungen des Nutzers mit Datum).

## Stack

Cloudflare Worker mit Hono (TypeScript) · Cloudflare D1 (SQLite), Migrations über Wrangler · React + Vite + TypeScript als PWA, Static Assets im selben Worker · Cron Triggers für geplante Jobs · GitHub Actions für schwere Importe · Cloudflare Access als Zugriffsschutz.

## Befehle

```bash
npm run dev                                       # Frontend (Vite), proxyt /api auf :8787
npx wrangler dev                                  # Worker + gebaute Assets, mit lokaler D1
npx wrangler dev --test-scheduled                 # dazu: curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=*/5+0-2+*+*+*"
npx wrangler d1 migrations create <db> <name>     # neue Migration
npx wrangler d1 migrations apply <db> --local     # lokal anwenden
npx wrangler d1 export <db> --remote --output=backup.sql
npm run build                                     # Frontend nach frontend/dist
npm test                                          # Vitest
npm run typecheck                                 # tsc --noEmit fuer src/ und test/ (Frontend: in npm run build)
MESSWERTE=1 npm test                              # dazu die Lesekosten-Messwerte (sonst still)
node scripts/nacht.mjs 2026-11-01 [--liste]       # Nachtauswertung der Cron-Fenster (Token in der Umgebung); Ablauf: Skill nachtauswertung
```

Migrationen **niemals** von Hand gegen `--remote` anwenden. Das macht ausschließlich der Deploy-Job.

---

## Regeln, die nicht verhandelbar sind

Wenn eine Änderung sie verletzen würde, weise darauf hin, statt sie zu umgehen. Jede ist in der Spezifikation begründet; was es gekostet hat, sie zu lernen, steht in [`docs/lehren.md`](docs/lehren.md).

### Fremddaten und eigene Bewertung nie vermischen

- `trophy_progress` kommt von Sony und wird bei jedem Sync überschrieben, `play_status` ist die Bewertung des Nutzers.
- Der Sync ändert `play_status` **nur** beim allerersten Import eines Titels (100 % → `komplettiert`, >0 % → `am_spielen`). Steht dort schon etwas anderes als `nicht_gespielt`, wandert jede Änderung in `review_queue`.
- Ein gesetztes `trophy_progress.release_id` überschreibt kein automatischer Prozess.
- **Eine Änderung an einer Auswahlregel erreicht nur, was danach frisch aufgelöst wird.** Wer eine korrigiert, sagt dazu, dass Altbestand sie nicht sieht, und baut einen Weg, sie zurückzunehmen.
- **To-Do und Backlog sind mit `play_status` gekoppelt** (5.5) – jeder Schreibpfad läuft über `src/db/kopplung.ts`, der Sync nie. Wer einen neuen Weg auf eine der Listen oder zum Status baut, koppelt dort mit.
- **Besitz erfassen erledigt Kauf und Wunsch** ohne Rückfrage (`absichtenErledigen`, `src/api/ownership.ts`, Abschnitt 5). Jeder neue Weg zu `physical_copy` oder `digital_entitlement` läuft dort durch.
- **Je Release genau eine Disc:** Beide Wege fragen `hatExemplar` und antworten sonst `409`; der Scanner setzt das EAN-Mapping trotzdem. Trägt die vorhandene Disc keinen Code, hängt der Scanner den gescannten an sie, statt `409` zu antworten – „ohne Code" ist kein Mangel. Das Schema erzwingt es nicht – ein Test hält die Regel.
- Ein Wunsch auf der Kaufliste ist eine **Kopie** (`origin='wunsch'`, der Wunsch bleibt offen) – die eine Stelle, an der ein Übergang kein Feld-Update ist.

### Jeder Schreibpfad protokolliert

- Geschrieben wird **ausschließlich in `src/db/`**: Jede Repository-Methode, die Bewertung, Listen, Besitz, Zuordnung, IGDB-Entscheidung oder Release ändert, hängt `EventRepository.statement(…)` in **denselben Batch** – nie eine Route, nie ein zweiter Aufruf danach (8.5).
- Set-basierte Schreiber protokollieren per `events.insertSelect` mit **derselben Bedingung wie das UPDATE, davor im Batch**; ein Ereignis zu einem Löschen läuft **vor** dem DELETE. Für „alt → neu" den alten Wert per Primärschlüssel lesen und bei Gleichheit **kein** Ereignis schreiben. `meta.changes` kommt nur von der eigentlichen Änderung, nie als Summe über den Batch – sonst zählen die Protokollzeilen mit.
- **Die Nebenwirkung gehört an den Schritt, nicht an seinen Auslöser** – ein zweiter Weg zum Schritt erbt sie sonst nicht.
- Die Quelle (`nutzer` / `sync` / `igdb` / `import` / `feed`, `migration` reserviert) wird aus vorhandenen Feldern abgeleitet (`quelleAusHerkunft`, `quelleAusMatch`), nicht durch die Routen gereicht; `feed` heißt **eBay-Marktdaten** mit `detail='ebay'`, nicht Händlerfeed. Der Satz für die Oberfläche entsteht zur Lesezeit in `src/domain/ereignis.ts` und wird nie gespeichert – eine neue Ereignisart kommt in `EREIGNIS_ARTEN` und bekommt einen Satz (Test hält das fest).
- Der Sync protokolliert nur Erkanntes, IGDB nur Entscheidungen und Statuswechsel, nichts bei unverändertem Stand. Der Store-Preis protokolliert nur seine **Zuordnung** (`release_geaendert`, Quelle `sync`, `detail='store'`), nie den Preis. **Kein Ereignis je Preis und keines je Trophäe:** Preise haben mit `price_snapshot` ihre eigene Historie, und bei einer erspielten Trophäe hat niemand etwas geschrieben.
- **Nicht jede Zeile im Dashboard-Feed ist ein Ereignis.** Der Feed liest aus zwei Quellen; das Änderungsprotokoll behält seine **eine** Quelle und sein Keyset über `id`. Wer den Feed erweitert, erweitert nicht das Protokoll.

### Keine PlayStation-Marken in der Gestaltung

- Keine PlayStation-Logos, -Symbole (Dreieck/Kreis/Kreuz/Quadrat, PS-Monogramm) oder -Schriftzüge in Icons, Grafiken oder Gestaltungselementen – auch nicht angedeutet (Abschnitt 13). Geschützte Marken, das Repository ist öffentlich.
- Plattform- und Dienstnamen als **Text** sind Daten („PS4", „PS Plus", in enger Zeile „PS+" neben dem Wolkenzeichen); ein *gezeichnetes* „PS+" wäre ein Monogramm. Dasselbe gilt für Schrift: **keine an PlayStation angelehnte Hausschrift** – Sonys SST ist lizenziert, Saira steht stattdessen da.
- Das App-Symbol ist ein eigener Pokal in einem Fortschrittsring (`frontend/public/icon.svg`).

### Gestaltung kommt aus Tokens

- Farben, Abstände, Radien und Schriften stehen in `frontend/src/tokens.css` und werden nur als `var(--…)` benutzt. Kein Literalwert in `frontend/src/css/`, keine Systemfarbe wie `Canvas`. **Ein Farbton trägt die Bedeutung, die `tokens.css` ihm gibt** – ein neues Element bekommt den Ton seiner Bedeutung, nicht einen, der gerade frei ist.
- Die Anwendung ist **nur dunkel**; ein zweiter Tokensatz ist eine Entscheidung des Nutzers, keine Ergänzung nebenbei.
- **Ein Klassenname ist eine Zusage über seinen Kontext.** Die Regeln liegen in `frontend/src/css/`, eine Datei je Ansicht; `App.css` ist nur die `@import`-Liste, und **ihre Reihenfolge ist die Kaskade** (13.3). Vor jedem neuen Namen über **alle** Dateien greppen – zehn Selektoren kommen in mehreren vor; wer eine bestehende Klasse mitbenutzt, prüft ihre Regeln ganz, nicht nur die Farbe. Ein neuer Abschnitt kommt in die Datei seiner Ansicht, nicht in `basis.css` oder `textbausteine.css`: Die beiden sind global.
- **Ein neues Bedienelement ist fast immer schon da:** verankertes Menü (`.menueanker` + `.menuetafel`), Chip mit Tafel (`Chips`), Auswahltafel (`ZustandTafel`, `QuellenTafel`), Sortierung (`Sortierung.tsx`). Native Felder bleiben richtig, wo sie ein **Formular** bedienen.

### Nur PS3, PS4, PS5 und PS Vita

- Spiele anderer Plattformen dürfen nirgends auftauchen – nicht in Suche, Kandidaten, Listen oder Zuordnung.
- Ein IGDB-Eintrag ist nur ein Treffer, wenn er eine der vier Plattformen **nennt**; fehlende Angabe ist kein „vielleicht" (7.6). Jede neue Datenquelle bekommt dieselbe Prüfung und wird gegen die echten Verknüpfungen gemessen, bevor sie live geht.

### Dreiwertige Felder nicht zu Booleans vereinfachen

- `release.physical_release_status` ist `ja` / `nein` / `unbekannt`. Fehlende Daten sind `unbekannt`, niemals `nein`.
- Ein `nein` setzt ausschließlich der Nutzer von Hand; automatische Quellen setzen **nur** `unbekannt → ja` und fassen weder ein `nein` noch ein bestehendes `ja` an. `physical_source` sagt, wer es war (Abschnitt 3).
- **Für `nein` gibt es keine Quelle, und das ist kein Mangel an Recherche:** „nur digital" ist keine stabile Tatsache, drei Quellen sind gemessen und verworfen (7.3). Was geht, ist eine begründete Abwesenheit als Hinweis, nicht als Wert in der Spalte.
- In der Oberfläche heißen fehlende Werte **„unbekannt"**, nie „0", „–" oder „nicht verfügbar"; im CSV-Export ist das **leere Feld** die Entsprechung (14.4). Was eine Quelle für eine Plattform gar nicht erhebt (Spielzeit bei PS3 und Vita), steht **gar nicht** da.
- **Beim Sortieren in beide Richtungen:** Ein umgekehrter Vergleicher stellt „unbekannt" nach vorn – die Richtung gehört **in** den Vergleicher hinein, nicht um ihn herum (5.2).
- Ein freiwilliges Eingabefeld bleibt **leer**, statt vorbelegt zu werden. Zwei Ausnahmen: die Plattform eines Wunsches (`neuestePlattform`, Abschnitt 5) – als **konkreter Wert** im Feld („PS4"), nie als Platzhalter, und änderbar – und „Preisalarm unter", das den automatischen Wert **anzeigt**, aber nie speichert (16.2). **„Ohne Plattform" ist dabei keine Wahl:** Ein Wunsch hängt immer an einem Release, weil erst die Plattform über Lücke, Kauf und Preis entscheidet.
- **Fehlenden Schlüssel und ausdrückliches `null` auseinanderhalten:** Im JSON sind das `undefined` und `null`, und ein `?? "standard"` behandelt beide gleich – es schreibt still einen Wert, wo der Aufrufer „keiner" gesagt hat. Je ein Test für beide Fälle.

### Kein vollautomatisches Matching

- PSN-Trophäentitel und IGDB-Treffer werden **vorgeschlagen**. Nur ein eindeutiger Treffer mit hoher Ähnlichkeit darf automatisch zugeordnet werden; alles andere landet in einer Zuordnungsansicht.
- Beim Wunschlisten-Import gibt es keinen Freitext-Fallback – Zeilen ohne Treffer gehen in die IGDB-Suche, und ein Eintrag ohne Zuordnung entsteht nur auf ausdrückliche Anweisung.
- Vorschlagslisten sind **geordnet**, nicht in der Lieferreihenfolge der Quelle: Schlüsseltreffer, dann Hauptspiel-artige Typen vor DLC, dann die Plattform des Spiels (`ordneKandidaten`, 7.6).

### Zuordnungen müssen korrigierbar sein

- Was halb- oder vollautomatisch entsteht, muss sich in der Oberfläche zurücknehmen lassen: umbenennen, auftrennen, einzeln statt als Gruppe übernehmen.
- Das gilt auch für Zwischenentscheidungen: Ein „überspringen" ist eine Entscheidung und darf ein Neuladen überstehen. Und ein „Rückgängig" stellt den Stand **vor** der Aktion vollständig her, auch das, was der Schreibpfad nebenbei entfernt hat, und auch die Stelle in der Liste.

### Berechnetes nicht speichern

- Sortierungen (Favorit, Kritikerwertung, Erscheinungsdatum) werden bei der Abfrage aus gespeicherten Bestandteilen gebildet, nie als Rang abgelegt – die frühere Rangformel ist seit Migration 0013 weg (5.2).
- „Nur digital gespielt" und „Lücke" sind Views, keine Spalten.
- **Eine bewusste Ausnahme:** „Trophäen je Jahr" wird nachts gerechnet und abgelegt (7.7) – gespeichert ist dort eine Summe über unveränderliche Geschichte, kein Rang, und der Zwischenspeicher ist eine Beschleunigung, keine Quelle.

### CPU-Grenze respektieren

Der Free Tier erlaubt **10 ms CPU** pro Aufruf. Die **Wartezeit** auf D1 und Netz zählt nicht mit – **jeder D1-Aufruf selbst aber schon**, und meist mehr als das eigene Rechnen (10.1).

- **Cron Trigger helfen nicht** – dieselbe 10-ms-Grenze, die 30 Sekunden gibt es erst im Bezahlplan. Der Schutz kommt aus dem Entwurf: Arbeit pro Aufruf begrenzen, Fortschritt in der Datenbank halten (`cronSchritt`, `src/sync/cron.ts`, 10.1) – genau **eine** schwere Arbeit je Aufruf.
- **Gezählt wird nicht die Arbeit, sondern die D1-Aufrufe je Cron-Aufruf.** In dieser Rangfolge: gleichartige Abfragen zusammenfassen (`IN`, Join), unabhängige in einen Batch, nacheinander nur, was vom Ergebnis davor abhängt. Ziel ist **ein Lese- und ein Schreib-Batch je Aufruf** – im Cron gebaut als Lage-Batch (`src/db/cron-lage.ts`) und Ausgang; eine Auswahl, die auch ein Knopf braucht, ist ein **Baustein** (`src/db/baustein.ts`), damit beide Wege dieselbe Definition haben. Ein Batch ist eine Transaktion – zusammen nur, was gemeinsam gelingen oder scheitern soll; was vor der Arbeit stehen muss (Marke, Hänger), gehört in den Lese-Batch. **Wer Schreibzugriffe in einen Batch legt, legt ihre Reihenfolge fest und schreibt dazu, was geschieht, wenn eine Anweisung scheitert** – auch, was dann stillsteht. D1 dokumentiert **50 Abfragen je Aufruf** auf dem Free Tier, jede Anweisung eines Batches zählt; durchgesetzt wird das bisher nicht, verlassen darf man sich darauf nicht. Budget im Leerlauf: **Median um 5 ms, P99 unter 10 ms**; arbeitende Aufrufe: **Median ≤ 8 ms, P90 ≤ 10 ms, keiner über 15 ms** – Maßstab für neue Schritte; die Abweichung der bestehenden Nachtläufe ist hingenommen, geändert wird erst bei einem Abbruch (16.2).
- **Was die Laufzeit duldet, ist keine Einhaltung.** Cloudflare lässt seltene Überschreitungen durch und bricht erst bei dauerhaften ab. CPU-Zeit wird deshalb an `workersInvocationsAdaptive` je Minute gemessen (mit Standort; `workersInvocationsScheduled` bleibt oft leer), welcher Schritt lief an den Ereignissen der Telemetry-API (`cpuTimeMs` und Logzeile je Aufruf, rund sieben Tage, lückenhaft – 10.1) – nie aus dem Ausbleiben von Fehlern geschlossen und nie geschätzt. **Nächte nur je Standort vergleichen** (`coloCode`): Der Standort des Crons wechselt ohne Zutun und verschiebt jeden Schritt stärker als ein einzelner Nachtrag (10.1).
- **Zwei Cron-Einträge:** PSN `*/5 0-2` (36 Aufrufe) und Wartung `*/5 3-4` (24), weil ein Fenster die Arbeit nicht mehr trug; die Nacht endet um 05:00 UTC. Wer etwas hinzufügt, hängt es in das Fenster, in das es gehört, und rechnet gegen **dessen** Aufrufe – nie zwei Arbeiten in einen Aufruf.
- **Ein Schritt, der ruht, sagt warum.** Erfolg und Fehler dürfen nie dieselbe Marke hinterlassen (`{fertigAm}` gegen `{fehlerAm}`), sonst legt ein gescheiterter Lauf sich selbst still. Und der Ausgang wird **aufgeschrieben**, nicht nur zurückgegeben – eine Meldung, die nur im Browser stand, ist nach dem Neuladen fort. Ein Abbruch durch die Laufzeit erreicht kein `catch`: Was ihn überleben soll, wird **vor** der Arbeit geschrieben (Marke „begonnen", 10.1). Ob ein leerer Lauf in Ordnung ist, prüft eine Warnung **nicht mit derselben Auswahl, die die Arbeit findet** – sonst schweigt sie, wenn die Auswahl kaputt ist (16.2).
- Schwere Importe laufen in einer GitHub Action – und was **auch mit der kleinsten Portion** über dem Budget bliebe, wie der Marktabgleich (7.3). Die Action schreibt **nur über Routen des Workers**, nie direkt in D1. Maßstab für alles andere ist die **Blockierdauer der Quelle, nicht das Wort „extern"**: Deshalb läuft die eBay Browse API beim Scannen live im Worker (0,3 s, 5 000/Tag, `src/ebay/client.ts`) und upcitemdb als Rückfall (`src/ean/upcitemdb.ts`), das hart drosselt, aber nie wirft – ein Fehler heißt „kein Titel".
- Abgleiche bereiten den Bestand **einmal** vor, nicht je Eingabe: 430 Spieltitel × 56 offene Scans wären 24 000 Zerlegungen in einem Aufruf (`vorbereiten` in `src/domain/scan-titel.ts`). Rohantworten seitenweise speichern, nicht am Stück parsen.
- **Ein Aufruf darf höchstens 50 Fremdanfragen machen** (Free Tier; Paid: 10 000). Eine Wall-Clock-Grenze gibt es nicht, solange der Client verbunden bleibt – portioniert wird wegen dieser Zahl.
- **Nicht immer die Obergrenze entscheidet, sondern die Dauer:** Eine Portion, die 50 Anfragen gerade einhält, kann zehn Sekunden in **einer** Anfrage sein. Jeder lange Abruf trägt `AbortSignal.timeout(…)` – `fetch` wartet von sich aus unbegrenzt, und ein Hänger wird sonst nie zu einem Fehler.
- **D1 erlaubt höchstens fünf Terme in einem zusammengesetzten SELECT** – sechs `UNION ALL`-Teile antworten mit `too many terms in compound SELECT` (SQLITE_ERROR 7500), auch lokal. Stattdessen `SUM(bedingung)` und `GROUP BY` in einem Batch (`src/db/stats.ts`).
- **D1 erlaubt 100 gebundene Werte je Statement.** Ein `INSERT … VALUES (…), …` über eine ganze Seite passt nicht; in Stücke teilen. Dasselbe gilt für `IN (?,…)` – `/api/games` kappt `limit` deshalb auf 100.

### Zeilenlese- und Schreibgrenze respektieren

D1 zählt **gelesene Zeilen** (Scans, nicht Ergebniszeilen); der Free Tier erlaubt 5 Millionen am Tag, danach antwortet jede Abfrage bis Mitternacht UTC mit `D1_ERROR`. **Die Schreibgrenze von 100 000 Zeilen am Tag ist die engere**, sobald eine Stufe den Bestand einmal durchschreibt – Index-Schreibungen zählen mit.

- **Jeder Fremdschlüssel hat einen Index – und jede Spalte, über die in einer Schleife gesucht wird**, auch wenn sie keiner ist. Wer eine Tabelle mit `REFERENCES` anlegt, legt den Index in derselben Migration an.
- **Korrelierte Unterabfragen nur über indizierte Spalten.** Als Tabellenscan multipliziert sich der Unterselect mit der Zeilenzahl. **Welchen Index sie nimmt, sagt nur `EXPLAIN QUERY PLAN` gegen die Produktion** – die lokale D1 kann bei gleichem Schema einen anderen wählen, und dann sieht die Lesekosten-Messung den Ausweg nicht; Abhilfe ist das unäre `+` an der Spalte, die kein Indexterm sein soll.
- **Kein `OR` über zwei Spalten in einer Unterabfrage**, auch wenn beide indiziert sind – SQLite weicht aus und liest alle Einträge der Art je Zeile. Stattdessen zwei Unterabfragen (`NOT EXISTS … AND NOT EXISTS …`, `COALESCE((…), (…))`), eine `UNION` zweier Index-Lookups mit den Filtern **innerhalb** der Teilabfragen, oder eine CTE aus zwei Lookups plus Teilindex (7.4).
- **Keyset statt `(? IS NULL OR id < ?)`:** Eine optionale Bedingung gehört als eigener Text ins Statement.
- **Kein Bind in `datetime('now', ?)`** – der Modifier gehört als Text ins Statement, die Zahl aus einer Konstanten. Das ist **Stil, keine Erklärung eines Ausfalls**: Die Begründung dafür war eine Vermutung, die sich als falsch erwies.
- `test/lesekosten.spec.ts` misst gegen einen Bestand in Produktionsgröße über `meta.rows_read`. Neue Listenabfragen kommen dort dazu, bevor sie deployt werden – **Schreibschritte genauso**, und bei Cron-Abfragen auch der **Leerlauf**: Ein Schritt, der nur feststellt, dass nichts zu tun ist, läuft 36-mal je Nacht mit.
- **Gemessen wird die Route, nicht die Abfrage** – und **in dem Zustand, in dem sie in der Produktion läuft** (mit PSN-Zugang, mit den Ständen von heute), sonst fällt ein Zweig still weg. Wer eine Route misst, zählt **alles**, was sie tut; eine Frage nach „ist etwas offen?" beantwortet die kleine Tabelle, nicht die große. Die Messung nimmt die Abfrage **aus dem Code** (exportierte Bedingung), nie eine Abschrift – die läuft still auseinander.
- `npx wrangler d1 info trophytracker` zeigt `rows_read_24h` – ein **rollierendes 24-Stunden-Fenster, kein Tageszähler**; über einer Million ohne Import stimmt etwas nicht. Zerlegt wird es mit `d1AnalyticsAdaptiveGroups` je Stunde, das sich damit deckt; **`d1QueriesAdaptiveGroups` ist eine Stichprobe** und taugt nur für Anteile je Abfrage – Zeilen je Aufruf werden mit `meta.rows_read` gegen die Produktion gelesen.

### Geheimnisse sind im Typ gekapselt

- NPSSO, Refresh- und Access Token wandern ausschließlich als `Geheimnis` (`src/domain/secret.ts`) durch den Code: `toString()` und `toJSON()` redigieren, der Klartext ist nur über `.offenlegen()` erreichbar.
- Sie dürfen **nie** in einer API-Antwort, einer Fehlermeldung oder im Log erscheinen, auch nicht gekürzt – `observability.logs` ist eingeschaltet, was einmal drin steht, bleibt liegen. Daraus folgt: Die Antwort des PSN-Token-Endpunkts wird nie in `psn_raw_response` geschrieben, dort landen ausschließlich Trophäen-Seiten. `test/keine-lecks.spec.ts` prüft das über alle Routen, auch in den Fehlerpfaden.
- IGDB-Client-Secret, Twitch-Token, eBay-Cert-ID und Application-Token nehmen denselben Weg und leben nur im Speicher der Worker-Instanz, nie in D1 (7.6). **Der zweite Ort sind GitHub Secrets** (eBay und Service Token `github-markt` für die Gebrauchtpreis-Action, 15): Eine Action mit Secrets läuft **nur über `schedule` und `workflow_dispatch`, nie über `pull_request` oder `pull_request_target`**, und ihr Log ist öffentlich – es enthält nur Zahlen, auch nichts, was ein Werkzeug von sich aus ausgibt (`wrangler d1 export` nennt einen Download-Link zum Dump): Solche Ausgaben gehen in eine Datei, nicht ins Log (`scripts/d1-export.sh`). Fehlende IGDB-Secrets oder ein Ratenlimit betreffen ausschließlich die IGDB-Routen (503), nie die übrige Anwendung.
- **Maschinen-Endpunkte tragen keine eigene Token-Prüfung:** `/api/export/*` und `/api/backup/*` laufen über ein Access Service Token, und Access steht vor dem ganzen Worker. Kein Bearer-Token im Code (15.3).

### Rohablage nur, wo der Abruf die einzige Aufzeichnung ist

- `psn_raw_response` gilt für **einen** Abruf, die Trophäenseiten des Syncs. Dort treffen drei Merkmale zusammen: Der Abruf ist teuer, die Normalisierung komplex, und die Antwort ist die **einzige** Aufzeichnung dessen, was Sony an diesem Tag gesagt hat.
- Deshalb hat der Sync zwei Phasen (`psn_sync_run.phase`): erst `abruf`, dann `normalisierung`, beide mit begrenzter Arbeit je Aufruf; `POST /api/sync/normalize` wiederholt die zweite ohne PSN.
- **Fehlt eines der drei Merkmale, wird nicht roh abgelegt** – die Daten wären kein Beweisstück, sondern Ballast in jeder wöchentlichen Sicherung. Ohne Rohablage liegen IGDB, eBay-Marktdaten, Spielzeit, Kaufliste, Einzeltrophäen und Store-Preise. **Wer eine neue Quelle anbindet, prüft die drei Merkmale, statt der Liste einen Namen hinzuzufügen.**

### Titelnormalisierung ist geteilte Logik

- `src/domain/titel.ts` hält `titelSchluessel` (aggressiv, nur zum Vergleichen) und `anzeigeTitel` (zurückhaltend, für `game.title`). Beide werden für Sync, IGDB, Import, Barcode und Store gebraucht – Änderungen wirken auf alle Abgleiche.
- `trophy_progress.title_name` bleibt immer der Rohwert von Sony. `game.title` eines Spiels **mit** Trophäenliste bleibt der daraus normalisierte Titel; ohne Trophäenliste übernimmt es beim Verknüpfen den IGDB-Namen, nur dann, nie beim Auffrischen – was der Nutzer umbenennt, bleibt (7.6).
- **`game.sort_title` ist abgeleitet und veraltet still.** Nach jeder Änderung an der Normalisierung `POST /api/games/schluessel-neu-berechnen` aufrufen, sonst findet die automatische Zuordnung falsche oder gar keine Kandidaten. Wo der Titel ohnehin vorliegt, den Schlüssel frisch berechnen statt `sort_title` zu lesen – die Spalte ist nur für SQL-Lookups da.

### Keine echten PSN-Daten als Testdaten

- Die Rohantworten in der Produktionsdatenbank enthalten die vollständige Spielhistorie des Nutzers, und dieses Repository ist öffentlich. Testdaten werden nachgebaut (`test/trophy-fixtures.ts`, `scripts/testdaten.mjs`), nie kopiert.
- Dasselbe gilt für die Wunschlisten in `wunschlisten/` (per `.gitignore` ausgeschlossen) und für Messskripte, die **Nutzerdaten** lesen: Sie bleiben im Scratchpad, ins Repository kommen nur Zahlen. Ein Skript, das nur **Betriebszahlen** liest (CPU-Zeit, Standort, Zeilenzähler, Logzeilen ohne Inhalt), gehört dagegen ins Repository (`scripts/nacht.mjs`).

### Datenbankzugriff kapseln

Kein `env.DB.prepare()` direkt in Route-Handlern – alle Zugriffe laufen über die Repository-Schicht in `src/db/`. Das hält einen späteren Wechsel zu Turso, Postgres oder lokalem SQLite auf wenige Dateien begrenzt.

---

## Sicherheit

- Niemals committen: NPSSO, PSN-Refresh-Token, IGDB/Twitch-Zugangsdaten, eBay-Cert-ID, API-Bearer-Token, Cloudflare-API-Token.
- Lokale Geheimnisse gehören in `.dev.vars`, produktive in Cloudflare Secrets – oder, für eine Action, in GitHub Secrets (Bedingung oben). In der `.gitignore` müssen stehen: `.dev.vars`, `.wrangler/`, `*.sql`.
- Das Repository ist öffentlich, das Backup-Repository privat – ein Datenbank-Dump darf unter keinen Umständen hier landen. `account_id` und `database_id` sind dagegen Bezeichner, keine Zugangsdaten, und dürfen in der Konfiguration stehen.

---

## Arbeitsweise

- **Eine Stufe aus Abschnitt 16 pro Branch**, Name `stufe-<n>-<kurzbeschreibung>`, Merge nach `main` immer mit `--no-ff` – dann nimmt `git revert -m 1 <merge>` eine ganze Stufe zurück. **Nach dem Merge steht man auf `main`**: Der nächste Branch wird angelegt, *bevor* die erste Datei angefasst wird. Nachträge beginnen bei `b` und gehören in die Spezifikation, nicht nur in den Branch-Namen. **Gebaut wird, wenn ausgeliefert werden darf** – nichts auf einem Branch parken, das auf ein späteres Ereignis wartet.
- **Dokumentation gehört zur Aufgabe.** Fünf Orte, jeder mit genau einer Aufgabe:
  - [`docs/spec/`](docs/spec/README.md) – der **aktuelle Stand**. Der betroffene Abschnitt wird **ersetzt, nicht ergänzt**: Was heute gilt, steht da, nicht wie es dazu kam. Messwerte und Begründungen, die eine Entscheidung tragen, bleiben – **beim Kürzen wird gegen die alte Fassung geprüft, welche Zahlen und Datumsangaben dabei verschwinden**, und was verschwindet, steht im Bericht. Offene Entscheidungen bleiben ausdrücklich als offen markiert. Keine Datei über rund 15 KB.
  - [`docs/changelog.md`](docs/changelog.md) – **eine Zeile je Stufe oder Nachtrag**, kein Fließtext in einem Dateikopf.
  - [`docs/lehren.md`](docs/lehren.md) – Vorfälle mit Datum und Zahlen, aus denen eine Regel entstanden ist. Die Regel steht hier und verweist dorthin.
  - [`docs/entscheidungen.md`](docs/entscheidungen.md) – Entscheidungen des Nutzers: Datum, Entscheidung, Abschnitt.
  - `README.md` (das Schaufenster: was die Anwendung kann) und [`docs/anleitung/`](docs/anleitung/README.md) (Einrichtung, Betrieb, Bedienung); `README.en.md` ist die Übersetzung und wird mitgeändert – nur ändern, wenn sich **Einrichtung, Betrieb oder Funktionsumfang** ändern.

  **Jede Tatsache steht an genau einer Stelle**, andere Stellen verweisen. Abschnittsnummern sind im Code verankert (322 Verweise): aufteilen ja, umnumerieren nein.
- **Nutzerdaten ändert nur der Nutzer, in der Anwendung.** Ergebnisse einer Messung oder eines Skripts werden nie über die API oder `d1 execute --remote` eingetragen – auch nicht nach Freigabe im Chat. Fehlt der Weg in der Oberfläche, wird er gebaut. **Auch ein GET kann schreiben:** vor dem Prüfen in den Code sehen und mit Wegwerf-Daten arbeiten, nie mit echten. Gemessen wird in einem **eigenen Worker ohne Produktionsbindungen und Secrets** (bei Bedarf mit einer Wegwerf-D1), nie in einer Fassung des Produktions-Workers – auch nicht als Vorschau-Version; danach wird beides gelöscht und das bestätigt. Erlaubt bleibt der Prüfaufruf nach dem Deploy, der seine Testzeile selbst wieder löscht.
- **Vor größeren Aufgaben einen Plan vorlegen**, insbesondere bei allem, was Migrationen oder externe Schnittstellen berührt. Schlägt er eine Regel, Frist oder Schwelle vor, nennt er die Stelle der Spezifikation, die dasselbe heute regelt – oder dass es keine gibt.
- **Migrationen abwärtskompatibel halten** – sie laufen vor dem Deployment, der alte Worker läuft noch. Spalten hinzufügen ist unkritisch, Umbenennen braucht zwei Deployments. Eine neue Tabelle gehört zugleich in `EXPORT_TABELLEN` oder `NICHT_EXPORTIERT` (`src/db/export.ts`) und braucht einen Blick auf `EXPORT_ORDNUNG` – eine `WITHOUT ROWID`-Tabelle hat kein `rowid`.
- **Datenmigrationen weisen ihre Wirkung nach.** Schreibt oder löscht eine Migration Zeilen, prüft der Deploy-Job vorher die Sicherung (INSERT-Zeilen im Dump gegen `COUNT(*)`, Abbruch bei Abweichung) und protokolliert danach die betroffene Zeilenzahl neben der Erwartung. **Die Erwartung muss beim Deploy noch gelten:** Wächst der Bestand zwischen Planung und Deploy, wird die Beziehung geprüft – etwa, dass jede Zeile getroffen ist –, nicht die Zahl von damals; die steht dann mit ihrem Datum daneben. Nur Zahlen ins Log, nie Inhalt – und die Zahlen gehören in den Bericht an den Nutzer.
- **Views mit ihren Basistabellen zusammen ändern.** Fasst eine Migration eine Tabelle an, auf der eine View steht, wird die View in **derselben** Migration gedroppt und neu angelegt: Ein Tabellen-Neuaufbau und `DROP COLUMN` scheitern sonst mit `error in view …`, und in der Pipeline wäre das ein roter Deploy mit halb angewendeter Migration.
- **Views listen ihre Spalten explizit auf, nie `SELECT *`** – SQLite greift hier still daneben: Die Ergebnismenge wächst nach einem `ADD COLUMN` lautlos mit, während die Definition in `sqlite_master` unverändert bleibt (`test/migration.spec.ts` hält die Regel). **Ebenso still ist eine nackte Spalte neben einem Aggregat:** Ihr Wert stammt nur dann aus der Zeile mit dem Extremwert, wenn genau **ein** `MIN`/`MAX` in der Abfrage steht – ein zweites Aggregat hebt die Zusage auf, ohne dass etwas scheitert (`test/preise-repo.spec.ts`). Und **Seeds immer als `INSERT OR IGNORE`**, nicht wegen Idempotenz, sondern damit ein erneuter Lauf einen vom Nutzer angepassten Wert nie zurücksetzt; kein `CREATE TABLE IF NOT EXISTS`, das verdeckt ein abweichendes Schema.
- **Nach jedem Deploy die Produktion selbst prüfen** (Ablauf: Skill `produktion-pruefen`). Ein grüner Action-Lauf beweist nur, dass die Schritte durchliefen, und **der Asset-Hash nur, dass die Fassung ankommt, nicht dass sie wirkt** – und direkt danach antworten noch Instanzen der **alten** Fassung: Ein abweichendes Ergebnis gilt erst als Befund, wenn die Telemetry (`scriptVersion`) zeigt, welche es lieferte – bei einer Gestaltungsänderung gehört das **Bild** zur Prüfung, mit den Access-Headern **nur an die eigene Domain** (sonst lädt die Schrift nicht, und das Bild misst Ersatzbreiten) – und die Überstände, als Zahlen gemessen (Seitenbreite, Element über seinem Block): Erfundene Daten haben andere Stellenzahlen als echte. Die betroffenen Routen und den Asset-Hash über den Access Service Token abrufen (`CF-Access-Client-Id` / `-Secret`, Werte in `.dev.vars`) und das Ergebnis berichten, statt den Nutzer nachsehen zu lassen.
- **Den Workflow-Lauf über den Commit suchen, nie über „der neueste".** Direkt nach dem Push hat GitHub den neuen Lauf oft noch nicht angelegt, und `gh run list --limit 1` liefert den vorherigen. Richtig: `gh run list --json databaseId,headSha` und die Zeile nehmen, deren `headSha` zu `git rev-parse HEAD` passt – ein Push, der nur `docs/`, `README.md` oder `CLAUDE.md` ändert, hat keinen Lauf (`paths-ignore`). Logs über `gh api repos/ermerp/trophytracker/actions/jobs/<job-id>/logs` – `gh run view --log` liefert in Version 2.46 stillschweigend nichts.
- **Was berichtet oder zur Entscheidung vorgelegt wird, kommt aus der Sache selbst, nicht aus einem Ersatz.** Testausgabe nicht filtern (`npm test | tail -3` schneidet die Fehlschläge weg – auf `Test Files`/`Tests` greppen oder ungefiltert lesen), wer berichtet, was ein Schritt tun wird, führt **dessen** Abfrage aus, statt sie nachzubauen, wer einen bestehenden Ablauf ersetzt, übernimmt ihn aus seiner Vorlage statt aus der Erinnerung – und was die Vorlage einschränkt, fällt nur weg, wenn das ausdrücklich gesagt ist –, und eine Zahl, auf der eine Entscheidung des Nutzers ruhen soll, wird **vor** der Frage gemessen statt geschätzt. **Und wer dem Nutzer sagt, wo er etwas ansehen soll, nennt die Stelle, nicht ihre Beschreibung – nachgesehen, nicht aus dem Fall geschlossen, und eine, die er erreicht: Unter WSL ist `/tmp` für ihn unsichtbar, Bilder und Prototypen kommen in einen Windows-Ordner.** **Eine Ausgangszahl wird gegen den unberührten Stand gemessen** – ein eigener `git worktree` –, nie in einer Arbeitskopie, die schon Änderungen trägt. Und **ein grüner Test belegt nicht, dass er prüft**: Wer einen Test repariert, baut den Defekt, vor dem er schützt, absichtlich ein, zeigt den Fehlschlag und baut zurück – **in einem eigenen `git worktree`**, nie mit `git checkout` im Arbeitsbaum, der nimmt die eigenen Änderungen an derselben Datei mit. Liegt die Probe am falschen Pfad, bleibt alles grün und nichts ist bewiesen.
- **Testen, was Logik ist, nicht was Glue ist – auch im Frontend.** **Ein Test zu einer Regel nimmt den Fall, in dem nur diese Regel greift** – nicht einen, den eine andere schon erledigt. Lohnend und ohne Datenbank testbar: Titel-Normalisierung und Matching, Trophäen-Normalisierung aus Roh-JSON, Wunschlisten-Parser, die Vergleicher der Listen. Logik in einer React-Datei erreicht kein Test; sie steht deshalb in einer eigenen `.ts`-Datei ohne React (`frontend/src/vergleich.ts`, `bestaetigung.ts`). Set-basierte Regeln über den ganzen Bestand sind dagegen bewusst SQL (CPU-Grenze) und werden im Repository-Test gegen die lokale D1 geprüft, mit nachgebauten Zeilen.
- **Abgleichlogik gegen die echten Daten prüfen, bevor sie gebaut wird.** Die Produktivdatenbank ist lesend verfügbar (`wrangler d1 execute --remote --json`), und ein Domain-Modul lässt sich mit `npx esbuild <datei> --format=esm` transpilieren und in Node gegen den echten Bestand laufen lassen – ohne echte Daten ins Repository zu holen.
- **Ein automatischer Schreibpfad wird vor dem ersten Lauf Zeile für Zeile angesehen, nicht nur gezählt.** Wer einen Schritt baut, der Nutzerdaten ohne Rückfrage ändert, legt die **vollständige Liste des ersten Laufs** vor – dem Nutzer, und sich selbst. **Im Aggregat sieht man die Wirkung, nicht die Ursache**, und eine Stichprobe trifft die Fehlgriffe nur zufällig. **Umgekehrt ist jede Korrektur von Hand ein Befund:** Nimmt der Nutzer zweimal dieselbe vor, wird gemessen, ob ein Muster dahintersteht, statt sie als Einzelfall abzulegen.
- **Was als Vermutung gebaut wurde, wird auch als Vermutung aufgeschrieben.** Werden mehrere Maßnahmen gegen einen Fehler zugleich ausgeliefert, ist hinterher keine davon belegt.
- **Oberfläche wird angesehen, nicht nur gebaut.** Vor dem Deploy die geänderten Ansichten rendern: headless Chrome (`~/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome --headless=new --window-size=390,844 --screenshot=…`) gegen `wrangler dev`, die lokale D1 mit **erfundenen** Zeilen gefüllt. **Was erst nach einem Klick da ist – ein Menü, eine Tafel, ein aufgeklappter Block –, erreicht `--screenshot` nicht:** Dann fährt `scripts/bilder.mjs` den Browser über das DevTools-Protokoll, und jeder Handgriff ist ein eigener Aufruf mit Pause dazwischen – aufklappen, scrollen und klicken können nicht in einem Ausdruck stehen. **Immer drei Breiten: 360×800, 390×844 und 1280×900**, auch für die README auf GitHub, dort hell und dunkel – 360 ist das Gerät des Nutzers, und was bei 390 *gerade eben* passt, schneidet dort ab. Eine Layout-Entscheidung am Desktop wird zusätzlich in **seiner** Fensterbreite vorgelegt (Erinnerung „Gerät des Nutzers"), nicht nur bei 1280. Dass etwas genau passt, ist kein Bestand. Ab 48 rem ist das Layout ein anderes; die Desktop-Fassung wird mitgeprüft. **Höchstens ein `wrangler dev` und ein Chrome zugleich**, auch über mehrere Agenten – sie teilen Port 8787 und 9222; Vitest, Build und Bilder dürfen daneben laufen, zwei Testläufe gleichzeitig auch, dann je rund 40 % langsamer. Beendet wird über Prozess-Ids aus `ps -eo pid,comm,args`, nie mit `pkill -f <muster>`: Das trifft die eigene Shell, und der Browser läuft weiter.
- **Eine neue Ansicht bekommt vorher einen Prototyp:** statische HTML mit `frontend/src/tokens.css` und echten Summen, dem Nutzer geöffnet, entschieden, bevor Code entsteht – die tragenden Entscheidungen entstehen im Bild.
- **Ein gemeldeter Fehler wird erst belegt, dann behoben – auf dem Gerät und an der Stelle (Ansicht, Glocke, Liste), an der er auftrat; beides wird gefragt, nicht angenommen**, und **`env(safe-area-inset-*)` ist headless null, auf dem Handy nicht** – was daran hängt, ist auf dem Entwicklungsrechner nicht nachstellbar. Die echten Werte zeigt der Block „Anzeige" in den Einstellungen; nachstellen lässt sich die Geometrie, indem die `env()`-Regeln im Browser durch feste Pixelwerte ersetzt werden – **das ergibt einen Verdacht, keinen Befund**, ebenso was nur die erfundenen Testdaten zeigen: Beides wird am Gerät bzw. lesend an den echten Daten belegt, bevor es dem Nutzer zur Entscheidung vorgelegt wird.
- **Deutsche Bezeichner in Daten und Oberfläche** (Statuswerte, Anzeigetexte), englische im Code. **Bei Unklarheiten in der Spezifikation nachfragen**, statt eine Annahme zu treffen und weiterzubauen – auch, wenn auf eine Entweder-oder-Frage nur „gut" kommt, ohne eine der Möglichkeiten zu nennen. **Uhrzeiten stehen in UTC:** Die Oberfläche rechnet die Ortszeit des Geräts (`frontend/src/ortszeit.ts`), die Dokumentation nennt MEZ und MESZ beide – eine feste Ortszeit ist nach der nächsten Umstellung falsch.

## Session-Start

Gilt für `/catchup` vor dessen allgemeinen Schritten. **Es gibt kein `plan.md` und kein `findings.md`** – nicht suchen, nicht anlegen.

- **Stand und nächste Schritte** stehen in `docs/spec/16-5-nachbesserungen.md` (Projekt abgeschlossen, Einstieg für Nachbesserungen) – daraus die Punkte, um die es gehen soll, **auch die, auf die dort nur verlinkt wird**, nicht alle verlinkten Dateien ganz. Sitzungsstand, der in wenigen Tagen erledigt ist (anstehende Beobachtungen), steht in der Erinnerung „Projektstand" (über `MEMORY.md` verlinkt).
- Dazu die **ersten fünf Tabellenzeilen** von `docs/changelog.md` (neueste zuerst – nicht `tail`) und `git log --oneline -10`.
- **Nicht** gelesen werden die übrige Spezifikation, `lehren.md` und `entscheidungen.md`.
- Zu `git log`/`git status` gehört der Branch: Wer nicht auf `main` steht oder einen ungemergten `stufe-*`-Branch findet, hat eine halbe Stufe vor sich und sagt das.
- Unstimmigkeiten heißen hier: „gebaut" in der Spezifikation ohne Merge, ein Merge ohne Zeile im Changelog, oder ein Projektstand, der hinter `git log` zurückliegt. Steht eine Nachtauswertung an, wird sie genannt, nicht begonnen. Was an eine Uhrzeit gebunden ist, wird gegen `date -u` gelesen, bevor es als machbar gilt.

## Session-Abschluss

Gilt für `/wrapup` vor dessen allgemeinen Schritten. **Nur echte Abweichungen, Entscheidungen und neue Konventionen, keine Umformulierungen** – ist nichts zu ändern, wird das gesagt. Die Rolle von Plan und Erkenntnissen übernehmen die fünf Orte aus „Arbeitsweise", mit deren Regeln:

- **Stand der Stufe, offene Punkte, verworfene Ansätze mit Grund** → ihr Abschnitt in `docs/spec/`, ersetzt statt ergänzt (16.2 für Offenes, offene Entscheidungen bleiben offen markiert); hat sich die Spezifikation geändert, eine Zeile in `docs/changelog.md`.
- **Entscheidungen des Nutzers** → `docs/entscheidungen.md`. **Wo der Nutzer korrigieren musste** → der Vorfall in `docs/lehren.md`.
- **CLAUDE.md** nur, wenn eine Regel fehlte oder unklar war: die bestehende Regel schärfen, keinen Absatz und kein Beispiel anhängen, kein Datum, keine Zahlen aus dem Vorfall. README und `docs/anleitung/` nur bei Einrichtung, Betrieb oder Funktionsumfang.
- **Wo die Session steht und anstehende Beobachtungen** → die Erinnerung „Projektstand" und ihre Zeile in `MEMORY.md`, mit Datum – nur, was in wenigen Tagen erledigt ist, und Erledigtes wird aus der Erinnerung gestrichen; Dauerhaftes gehört nach 16.2.
- **Ohne Zwischenhalt bis zum Merge:** Der Wrap-up schreibt, committet, mergt und pusht selbständig (Branch-Regel oben) und meldet sich erst, wenn alles erledigt ist – danach bleibt dem Nutzer nur `/clear`. Was sich an einer Regel, einer Entscheidung oder am Plan geändert hat, steht im Abschlussbericht als knapper Diff mit dem Merge-Commit, damit `git revert -m 1` es zurücknimmt. Halbfertiger Code bleibt auf seinem Branch und wird nicht gemergt, ein Push auf `main` deployt. Keine Nutzerdaten in die Dokumentation – das Repository ist öffentlich.

## Kontext

Die PSN-Anbindung ist inoffiziell und kann jederzeit brechen. Fehler beim Sync dürfen die Anwendung nie unbenutzbar machen: vorhandene Daten bleiben stehen, der Zustand wird angezeigt, der Nutzer kann ein neues NPSSO eintragen.
