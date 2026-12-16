← [Inhaltsverzeichnis](README.md)

### 8.5 Änderungsprotokoll je Spiel (Stufe 16)

Jede Zeile in `game_event` sagt, **wer** wann **was** geschrieben hat. Die Quelle je Zeile macht das Prinzip „Fremddaten und eigene Bewertung nie vermischen" erstmals sichtbar: Ein Status von `sync` ist eine Vorbelegung, einer von `nutzer` eine Entscheidung. Alles, was ab Stufe 17 schreibt – Scanner, Cron-Sync, Feed –, wird von Anfang an protokolliert statt nachgerüstet (Reihenfolge-Entscheidung des Nutzers vom 16.09.2026).

```sql
CREATE TABLE game_event (
  id          INTEGER PRIMARY KEY,
  occurred_at TEXT NOT NULL DEFAULT (datetime('now')),
  source      TEXT NOT NULL CHECK (source IN ('nutzer','sync','igdb','import','feed','migration')),
  game_id     INTEGER REFERENCES game(id) ON DELETE SET NULL,
  release_id  INTEGER REFERENCES release(id) ON DELETE SET NULL,
  label       TEXT NOT NULL,   -- Titel (und Plattform) zum Zeitpunkt des Ereignisses
  kind        TEXT NOT NULL,   -- Ereignisart, Liste in src/domain/ereignis.ts
  field       TEXT,            -- betroffenes Feld, z. B. 'status', 'physical_release_status', 'kind'
  old_value   TEXT,
  new_value   TEXT,
  detail      TEXT             -- Zusatz: Prüflisten-Detail, Anlass eines Listeneintrags, Slug
);
-- idx_event_game (game_id, id), idx_event_release (release_id), idx_event_source (source, id)
```

**Vier Entscheidungen des Nutzers vom 16.09.2026:**

1. **Der Sync protokolliert nur Erkanntes.** Trophäenliste erstmals gesehen (`liste_neu`, noch ohne Spiel, Label = Sony-Titel), automatische Zuordnung (`zugeordnet`; seit 18o-b auch die lokale Zuordnung gespielter Titel mit `detail='spielzeit'`, Label = Spiel und Plattform, Sonys Name im Satz – Spitze und Volllauf der Spielzeit protokollieren ihre Zuordnung bisher nicht, offen in [16.2](16-2-bewertung-02-11.md)), Vorbelegung (`status_vorbelegt`), Prüflisten-Einträge (`pruefliste_eingereiht` mit dem Vorher-Nachher-Text) und seit f1p der Kauf- oder Wunscheintrag, den eine neu erkannte Berechtigung erfüllt (`liste_eintrag_erledigt`, Anlass `psn`, Abschnitt 5; bis dahin mit Quelle `nutzer`) – **einmalig**: Ein offener Eintrag, dessen Detail beim nächsten Sync nur aktualisiert wird, ist kein neues Ereignis. Keine Einzeltrophäen, nichts bei unverändertem Stand (Zeilenlese-Grenze).
2. **IGDB protokolliert nur Entscheidungen und Statuswechsel.** Verknüpft / gelöst / abgelehnt, Titel aus IGDB übernommen (`spiel_umbenannt`, Quelle `igdb`), Disc-Fassung `unbekannt → ja` (`disc_fassung_belegt`), `angekuendigt → erschienen` (`erschienen`). Nicht Cover, Kritikerwertung und Datum beim täglichen Auffrischen – das wäre Rauschen.
3. **Aufbewahrung unbegrenzt**, die Tabelle steht in `EXPORT_TABELLEN` (14.2). Bei der Nutzung des Nutzers sind das grob einige tausend Zeilen im Jahr; die Ansichten lesen seitenweise per Keyset (`vor=<id>`), nie per OFFSET.
4. **Start bei null.** Migration 0019 legt nur die Tabelle an. Vorhandene Stempel (`matched_at`, `reviewed_at`, `updated_at`) sagen „wann", nicht „was" – eine Rückrechnung wäre geraten.

**Wer schreibt, und wie.** Ausschließlich die Repository-Schicht (`src/db/`), nie eine Route. `EventRepository.statement` liefert das INSERT, das der jeweilige Schreibpfad in **denselben Batch** wie seine Änderung hängt – Änderung und Protokoll kommen zusammen an oder bleiben zusammen aus. Set-basierte Schreiber (Vorbelegung, Einreihung, Disc-Fassung aus IGDB, `erschieneneFreigeben`, Kopplung, seit f1p das Erledigen erfüllter Einträge – `PlanRepository.erfuelltAnweisungen`, Anlass `nur_digital` beim Wechsel der Disc-Fassung auf `nein`) protokollieren per `INSERT … SELECT` mit **derselben Bedingung wie das UPDATE, davor im Batch** – so steht der alte Wert noch. Ein Ereignis, das ein Löschen festhält, läuft vor dem DELETE; `game_id` und `release_id` fallen danach per `ON DELETE SET NULL` weg, das Label bleibt. Wo ein Wert „alt → neu" nötig ist, liest der Schreibpfad den alten Wert per Primärschlüssel und schreibt bei Gleichheit **kein** Ereignis.

Der Scanner (Stufe 17) schreibt nichts Eigenes: Er ruft `addPhysicalCopy` mit Anlass `scan` auf – „Disc erfasst (per Barcode)" – und bei einem neuen Release `releaseFuerPlattform` mit demselben Detail; das Mapping in `ean_mapping` bekommt kein Ereignis, weil es dieselbe Entscheidung ist. Die Quelle wird aus vorhandenen Feldern abgeleitet, nicht durch alle Routen gereicht: `plan_entry.origin = 'import'` → `import`, sonst `nutzer`; `matched_source = 'automatisch'` → `sync` (7.2) beziehungsweise `igdb` (7.6), `manuell` → `nutzer`. Der Wunschlisten-Import gibt `import` an die Spiel- und Release-Anlage weiter (`zielAusKandidat`). Die Kopplung (5.5) und das Erledigen beim Erfassen (5) bleiben die einzigen Kopplungspfade; sie tragen nur ein `detail` (`kopplung`, `besitz`, `kauf`), keinen neuen Weg.

**Ereignisarten** (`EREIGNIS_ARTEN`, kein CHECK in der Datenbank, weil Stufe 17, 18 und 20 neue anhängen): `liste_neu`, `zugeordnet`, `zuordnung_geloest`, `spiel_angelegt`, `spiel_umbenannt`, `spiel_geloescht`, `release_angelegt`, `release_abgetrennt`, `release_geloescht`, `release_geaendert` (Disc-Fassung, PSN-Produkt-Id, Grenze des Preisalarms – in Cent gespeichert, als Euro gelesen –, `geschnitten` mit `0`/`1`, f2f), `disc_fassung_belegt`, `status_geaendert`, `bewertung_geaendert` (je Feld), `status_vorbelegt`, `pruefliste_eingereiht`, `pruefliste_entschieden`, `liste_eintrag_angelegt` / `_geaendert` (umgehängt, Status, Favorit, Notiz, Ziel) / `_erledigt` / `_geloescht`, `exemplar_angelegt` / `_geaendert` / `_geloescht`, `berechtigung_angelegt` / `_geloescht` / `_geaendert` (Cross-Gen-Vermerk eines Kaufs, f1o), `igdb_verknuepft`, `igdb_geloest`, `igdb_abgelehnt`, `erschienen`, `angebot_verworfen`, `kauf_ausgeblendet`, `ohne_besitz_vermerkt` / `_entfernt` (f1u), `plattform_umgestellt` (f1z, je eines an altem und Ziel-Release, Werte die Plattformen; 7.2), `hintergrund_geaendert` (f2l, Werte die Wahl, die `image_id` im `detail`; [7.6](07-6-hintergrundbild.md)).

**`angebot_verworfen` trägt beide Richtungen** (Stufe 20h): Quelle `nutzer` – es ist seine
Entscheidung, nicht ein Befund des Feeds –, `detail='ebay'`, und die Richtung steht in den
Werten. Das Verwerfen nennt das Angebot als `new_value` („Titel (6,98 €)"), die Rücknahme als
`old_value`; dieselbe Form wie bei jedem Übergang, nur dass die eine Seite leer ist. Eine Art
statt zweier, weil es **eine** Entscheidung mit zwei Richtungen ist. Die Rücknahme ist ein
set-basierter Schreiber und protokolliert per `INSERT … SELECT` **vor** dem DELETE – danach
wäre der alte Wert fort.

**`kauf_ausgeblendet` ebenso** (Stufe 18t-b, 7.7): beide Richtungen in einer Art, Quelle `nutzer`, ohne Spiel (`game_id` leer, Label „Rohtitel (Plattform)"); Ausblenden setzt `new_value='ausgeblendet'`, Zurückholen `old_value`. Übernehmen schreibt nur die Ereignisse der benutzten Schreibpfade, Anlass `psn_kauf` („aus einem PSN-Kauf"); das Zurücknehmen eines Vermerks (18t-c) schreibt `berechtigung_geloescht` mit Quelle `nutzer` an einer `psn`-Zeile, Anlass `psn_kauf_zurueck`, und ein Vermerk an einem Release mit schon vorhandenem `kauf` schreibt kein Ereignis.

**`ohne_besitz_vermerkt` / `ohne_besitz_entfernt`** (Nachtrag f1u, Abschnitt 3): zwei Arten statt einer mit Richtung (Vorgabe des Nutzers), Quelle `nutzer`, Label „Titel (Plattform)"; `new_value` bzw. `old_value` ist der Zeitpunkt `vermerkt_am`, damit ein Rückgängig ihn wiederherstellt. Beide per `INSERT … SELECT` vor INSERT bzw. DELETE im selben Batch, mit derselben Bedingung (frei und ohne Besitz bzw. vorhanden) – kein Ereignis, wenn nichts geschieht.

**`berechtigung_geaendert`** (Nachtrag f1o, 7.7): der Cross-Gen-Vermerk eines Kaufs, Richtung in den Werten wie bei `angebot_verworfen`. Feld `auch_plattform` („Kauf gilt auch für PS5 (von PSN erkannt)", zurück „Kauf gilt nicht mehr auch für PS5"), Feld `auch_plattform_nein` nur, wenn sich `auch_plattform` dabei nicht ändert („Kauf gilt nicht für PS4", zurück „Ablehnung … zurückgenommen") – ein Handgriff, ein Satz. Der Wochenlauf schreibt Quelle `sync`, Anlass `psn`, per `INSERT … SELECT` mit derselben Bedingung wie das UPDATE davor (`auch_plattform IS NULL`, die Plattform nicht abgelehnt) – ein gesetzter Vermerk schreibt kein zweites Ereignis. „gilt nicht für …" und sein Rückgängig schreiben Quelle `nutzer`, den alten Wert aus der Zeile im selben Batch, bei Gleichheit nichts.

**Bewusst nicht protokolliert:** die To-Do-Reihenfolge (`neuOrdnen`), die Neuberechnung der Sortierschlüssel (abgeleitet), IGDB-Kandidaten und Suchstempel (Arbeitszustand), das Auffrischen von Cover, Wertung und Datum, die Zeilen eines Wunschlisten-Imports (Arbeitszustand – erst die Übernahme als `plan_entry` zählt) und die Sync-Läufe selbst (`psn_sync_run` ist deren Protokoll).

**Lesen.** Der Satz für die Oberfläche („Status: am Spielen → durchgespielt (aus der Prüfliste)") entsteht zur Lesezeit in `beschreibeEreignis` (`src/domain/ereignis.ts`) und wird nie gespeichert (5.2); fehlende Werte heißen „leer", ein fehlender Code einer Disc „ohne Code" (Nachtrag f2i). `GET /api/games/:id/events` liefert den Verlauf eines Spiels, `GET /api/events` alles mit Quellenfilter; beide neueste zuerst, `weiter` sagt, ob es ältere gibt. Gemessen in `test/lesekosten.spec.ts` bei 4 000 Ereignissen: 11 Zeilen für den Verlauf eines Spiels, 51 je Seite der Gesamtansicht – auch auf der zweiten Seite, weil `vor` als eigene Bedingung im Text steht und nicht als `(? IS NULL OR id < ?)` (damit las SQLite 2 052). Die Protokollzeilen der Vorbelegung lesen den Bestand ein zweites Mal (1 708 Zeilen bei 430 Listen), die der Einreihung 430.

**Ein Vorgang, eine Zeile (Nachtrag f1c, Wunsch des Nutzers vom 27.11.2026).** Gespeichert wird weiter jeder Schritt einzeln – jeder Schreibpfad protokolliert sich selbst. **Die Anzeige** fasst zusammen, was zu einem Vorgang gehört (`buendele`, `beschreibeBuendel` in `src/domain/ereignis.ts`): aufeinanderfolgende Ereignisse desselben Spiels und derselben Quelle, höchstens **eine Sekunde** auseinander, ohne ein anderes Spiel dazwischen. Gemessen am 27.11.2026 an den letzten 200 Ereignissen des Nutzers: von 109 benachbarten Paaren desselben Spiels 85 in derselben Sekunde, 6 eine Sekunde auseinander, ab zwei Sekunden einzelne Handgriffe. Der erste Entwurf mit zehn Sekunden verschluckte ein „Rückgängig" im Vorgang davor; eine Regel „gleiche Art beginnt neu" trennte dagegen ein Rückgängig, das Wunsch und Kauf zugleich wieder öffnet – beide verworfen. Die Zeile trägt den wichtigsten Satz (Erfassen und Entfernen von Disc und Berechtigung, dann Listen, Status, Bewertung; Release, IGDB-Verknüpfung und „Spiel angelegt" zuletzt), dahinter leiser die übrigen Schritte („Auf Wunschliste gesetzt (von Hand) · neu angelegt aus IGDB" statt vier Zeilen), den Titel mit Plattform aus einem Schritt, der sie kennt. Gilt für Änderungen, Spielverlauf und Feed. **Das Keyset bleibt heil:** `limit` zählt Ereignisse, die Seite holt 20 darüber hinaus in derselben Abfrage und endet hinter einem Bündel an der Grenze; eine Zeile trägt die **kleinste** Id ihres Bündels, auf die `vor` ansetzt. Der Feed liest viermal so viele Ereignisse wie Zeilen, höchstens 80. **Nur der Feed bündelt auch Käufe ohne Spiel** (Option `kaeufe`, Entscheidung des Nutzers vom 29.11.2026): `kauf_ausgeblendet` gleicher Richtung und Quelle, höchstens eine Sekunde auseinander, wird zu „40 Käufe ohne Spiel ausgeblendet"; das Änderungsprotokoll behält jede Zeile. Mehr als 80 auf einmal zählt die Zeile nur, soweit sie im Lesefenster liegen.

**Der Dashboard-Feed hat ab Stufe 19b zwei Quellen, das Protokoll behält eine** (Entscheidung des
Nutzers vom 01.10.2026). Eine erspielte Trophäe ist **kein** `game_event`: Niemand hat etwas
geschrieben, und 11 168 Zeilen Fremddaten ins Protokoll zu kippen widerspräche „der Sync
protokolliert nur Erkanntes". Der Feed liest sie deshalb **direkt aus `trophy`** und mischt sie zur
Lesezeit unter die Ereignisse – dieselbe Haltung wie „Berechnetes nicht speichern" (5.2). Daraus
folgt die Arbeitsteilung:

| | Quelle | Sortierung |
|---|---|---|
| „Neu" auf dem Dashboard (`GET /api/feed`) | `game_event` **und** `trophy` | nach Zeit, gemischt |
| Änderungen (`GET /api/events`) | nur `game_event` | Keyset über `id` |
| Verlauf eines Spiels (`GET /api/games/:id/events`) | nur `game_event` | Keyset über `id` |

Die Trennung ist keine Bequemlichkeit, sondern hält das Keyset der beiden Protokollansichten
heil: Zwei Quellen mit zwei Zeitachsen lassen sich nicht über eine Id blättern. Der Feed braucht
das nicht – er zeigt eine Handvoll Zeilen und verlinkt auf die Ansichten. **Wie viele, sagt der Aufrufer** (`anzahl`, Stufe f2d, 15.11.2026): ohne Parameter acht (Handy), höchstens `FEED_HOECHSTENS = 20` (Desktop); ein ungültiger Wert wird gekappt. Gemessen über die ganze Route mit Bestand in Produktionsgröße: 853 gelesene Zeilen ohne Parameter wie vorher, 865 mit 20 – die Trophäen lesen ihr 30-Tage-Fenster ohnehin ganz, linear wachsen nur Protokoll und Platin.

**Verdichtung (Entscheidung des Nutzers vom 01.10.2026).** Je **Spiel und Tag** eine Zeile:
„12 Trophäen, davon 1 Gold". **Platin steht immer für sich**, mit seinem eigenen Zeitpunkt, und
zählt in der Sammelzeile nicht mit – ein Platin ist der Abschluss, keine Position in einer Liste.
Der Zeitpunkt einer Sammelzeile ist das **späteste** `earned_at` ihres Tages, damit sie sich
richtig zwischen die Ereignisse einsortiert. Die Sätze entstehen zur Lesezeit wie alle anderen,
in `src/domain/ereignis.ts`, aber in einer **eigenen** Liste neben `EREIGNIS_ARTEN`: Was nie in
`game_event` geschrieben wird, gehört nicht in die Liste dessen, was dort stehen darf. Die Quelle
der Zeile ist `sync` – die Trophäe kommt von Sony.

**Zwei Dinge halten die Erstbefüllung aus dem Feed heraus**, und es braucht beide:

1. **Das Zeitfenster zählt das Erspielt-Datum, nicht den Abrufzeitpunkt.** Sonst stünden beim
   ersten Füllen 11 168 Trophäen aus fünfzehn Jahren als „neu" im Feed. Mit dem Fenster sind es
   die des letzten Monats – also das, was tatsächlich neu ist.
2. **Solange die Erstbefüllung läuft, zeigt der Feed gar keine Trophäenzeilen.** Das Fenster
   allein genügt nicht: Die Erstbefüllung geht Liste für Liste, nicht nach Datum, und so
   erschiene drei Wochen lang jede Nacht eine Handvoll Zeilen mit **rückdatiertem** Zeitpunkt –
   ein Feed, der nach hinten wächst. Erst wenn der Bestand vollständig ist, stimmt die Zeitachse.

**Die Lesekosten entscheidet ein Index, nicht die Abfrage.** Der Feed ist die erste Seite nach
jedem Start der App (Abschnitt 2); ein `WHERE earned_at >= …` ohne Index liest bei jedem Aufruf
alle 18 355 Trophäen. `trophy` bekommt deshalb einen Teilindex auf dem Erspielt-Datum, und die
Abfrage liest nur das Fenster. Das kostet beim Schreiben: Die Erstbefüllung steigt von rund
18 400 auf **rund 29 500 geschriebene Zeilen** (eine je Trophäe, plus eine je *erspielter*
Trophäe im Teilindex) – von 100 000 am Tag (15.4).
