-- Migration 0053: Hintergrundbild im Spieldetail (Nachtrag f2l, Abschnitt 7.6 und 16.4)
--
-- Drei Spalten an `game`:
--   hintergrund_bild        - IGDB-`image_id` (nie eine Adresse); NULL heisst
--                             "keins": noch nicht gesucht, nichts gefunden
--                             oder abgeschaltet - was davon, sagen die beiden
--                             anderen Spalten.
--   hintergrund_wahl        - 'automatisch' (der Worker sucht aus), 'nutzer'
--                             (von Hand gewaehlt) oder 'keines' (abgeschaltet).
--   hintergrund_gesucht_am  - Zeitpunkt der letzten automatischen Suche; NULL
--                             heisst "noch suchen". Ein Fehler von IGDB setzt
--                             ihn nicht.
--
-- Die Wahl ist eine Entscheidung des Nutzers: Das Auffrischen fasst die drei
-- Spalten nicht an, nur eine andere IGDB-Zuordnung setzt sie zurueck
-- (src/db/hintergrund.ts).
--
-- **Kein CHECK** an `hintergrund_wahl`, aus demselben Grund wie in 0052 -
-- gemessen an 0049 (Abschnitt 3). Die Werte haelt der Code.
--
-- Nur ADD COLUMN mit Standardwert, keine Daten: abwaertskompatibel, der alte
-- Worker liest und schreibt die Spalten nicht. Keine View liest `game.*`,
-- keine muss neu angelegt werden. Die Sicherung nimmt die Spalten von selbst
-- mit (`SELECT *` in src/db/export.ts, und der SQL-Dump).
ALTER TABLE game ADD COLUMN hintergrund_bild TEXT;
ALTER TABLE game ADD COLUMN hintergrund_wahl TEXT NOT NULL DEFAULT 'automatisch';
ALTER TABLE game ADD COLUMN hintergrund_gesucht_am TEXT;
