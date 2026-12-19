← [Anleitungen](../../README.md)

# Bedienung

## Als App installieren

Das Frontend ist seit Stufe 18 eine PWA (`vite-plugin-pwa`): Manifest, eigenes
Symbol (ein Pokal in einem Fortschrittsring – bewusst ohne PlayStation-Marken,
das Repository ist öffentlich) und ein Service Worker. Der Ring ist zu 87 %
geschlossen: Eine Sammlung ist nie ganz fertig.

- **Android, Chrome:** Menü → „App installieren" beziehungsweise „Zum
  Startbildschirm hinzufügen".
- **iPhone, Safari:** Teilen → „Zum Home-Bildschirm".
- **Desktop, Chrome/Edge:** Symbol „Installieren" in der Adressleiste.

Die Anmeldung über Cloudflare Access läuft in der installierten App wie im
Browser; die Kamera des Scanners funktioniert auch im Vollbildmodus.

**Offline** zeigt die App den zuletzt geladenen Stand aller Leseansichten –
Sammlung, Spieldetail, Listen, Cover – mit einem Balken „Offline – du siehst den
zuletzt geladenen Stand". Änderungen sind erst wieder online möglich; eine
Warteschlange gibt es nicht. Wie das mit Access zusammenspielt (Seite und API
Network-First, nichts von einer Weiterleitung im Cache), steht in
[Abschnitt 13](../spec/13-frontend.md).

Die PNG-Symbole entstehen aus `frontend/public/icon.svg`:

```bash
cd frontend && npx pwa-assets-generator     # Konfiguration in pwa-assets.config.ts
```

## Wunschliste und Absichten

Vier Listen auf zwei Achsen – *haben wollen* (Wunsch, Kauf) und *spielen wollen*
(To-Do, Backlog) –, dazu die Lückenansicht. Das Modell, die Übergänge zwischen
den Listen, die Kopplung mit der eigenen Bewertung und der Wunschlisten-Import
stehen in [Abschnitt 5](../spec/05-absichten.md) und
[8.2](../spec/08-2-wunschlisten-import.md).

Für den Betrieb reicht:

- **Jeder Eintrag hängt an einem Release**, also an einer Plattform – „ohne
  Plattform" gibt es nicht. Einzige Ausnahme ist ein Freitext-Eintrag, und der
  trägt in der Liste das Kennzeichen „Freitext".
- **Besitz erfassen erledigt Kauf und Wunsch** ohne Rückfrage; die Antwort nennt,
  was dabei geschlossen wurde.
- **Ein Wunsch auf der Kaufliste ist eine Kopie** – der Wunsch bleibt offen.
- **To-Do heißt „am Spielen", Backlog „pausiert".** Wer die Bewertung ändert,
  ändert damit die Liste, und umgekehrt.
- Eine Liste importieren geht über `/import` (Datei oder Textfeld); Zeilen ohne
  Treffer gehen in die IGDB-Suche, nie in einen Freitext-Eintrag.

## Zuordnung von Trophäenlisten

Warum Trophäenlisten nicht automatisch zugeordnet werden, wie Gruppen entstehen
und wie sich eine Zuordnung zurücknehmen lässt, steht in
[Abschnitt 7.2](../spec/07-2-matching.md). Bedient wird das über `/zuordnung`
(Gruppenvorschläge) und `/pruefen` (Sammlung prüfen).

## Ein Code, der sich nicht zuordnen lässt

Bis Stufe 17d legte der Scanner solche Codes als **offene Scans** ab, und ein
nächtlicher Job holte dazu Titel. Das ist abgeschafft: Ein Barcode ohne seine
Hülle war später nicht mehr zuzuordnen – die Liste erzeugte Arbeit statt Nutzen
(Entscheidung vom 21.09.2026, Begründung in
[Abschnitt 9.3](../spec/09-3-ean-quellen.md#93-es-gibt-keine-offenen-scans-stufe-17d)).

Heute gilt: Der Titel kommt sofort (eBay, sonst upcitemdb), das Spiel lässt sich
im selben Fenster anlegen. Wer gerade nicht zuordnen will, drückt
**Überspringen** – gespeichert wird nichts, die Disc steht im Regal, ein
erneuter Scan holt den Code zurück.

Die frühere Tabelle `unresolved_scan` ist seit Migration 0044 entfernt.

## Export

Die Einstellungen verlinken sieben CSV-Listen und die JSON-Vollsicherung:

```
GET /api/export/sammlung.csv     GET /api/export/kauf.csv
GET /api/export/wunsch.csv       GET /api/export/luecken.csv
GET /api/export/todo.csv         GET /api/export/trophaeen.csv
GET /api/export/backlog.csv      GET /api/export/backup.json
```

CSV mit **Semikolon** als Trennzeichen, **BOM** am Anfang und **CRLF** als
Zeilenende – alles drei wegen Excel im deutschen Gebietsschema: Mit Komma als
Feldtrenner zerfällt „12,99" in zwei Spalten, und ohne BOM wird aus „Ragnarök"
ein „RagnarÃ¶k".

**Ein leeres Feld bedeutet „unbekannt"** – nie „0" und nie „–". Werte, die
tatsächlich *den Wert* „unbekannt" tragen (Disc-Fassung), stehen als Wort da.
Spaltenlisten: [Abschnitt 14.4](../spec/14-backup-export.md#144-csv-export).

CSV ist zum Auswerten und Weitergeben gedacht, **nicht als Sicherung**: Die
Beziehungen zwischen den Tabellen gehen dabei verloren. Dafür ist der Dump da.
