-- Migration 0055: dritte Art der Preisalarm-Meldung (Nachtrag 20g-b, Abschnitt 16.2)
--
-- Entscheidung des Nutzers vom 19.12.2026: Ein Preis meldet auch, wenn er
-- mindestens 25 % und mindestens 5 EUR unter dem ueblichen Preis seiner Reihe
-- liegt (art 'median', src/domain/preisalarm.ts). `vorher_cents` traegt dann
-- diesen ueblichen Preis.
--
-- Der CHECK auf `art` erlaubt bisher nur 'tief' und 'grenze', und SQLite
-- aendert einen CHECK nur ueber einen Neuaufbau der Tabelle. Die Zeilen werden
-- umkopiert, Spalte fuer Spalte genannt und mit ihrer Id: `/api/preisalarme/:id`
-- zeigt darauf, und die Reihenfolge der Ids entscheidet, welche Meldung eines
-- Kanals die juengste ist. Der Deploy-Job haelt die Zeilenzahl vorher und
-- nachher gegeneinander, erwartet wird Gleichheit (22 Zeilen am 19.12.2026).
--
-- Keine View, kein Trigger und kein Fremdschluessel zeigt auf preis_alarm
-- (geprueft in test/migration.spec.ts); der Neuaufbau braucht deshalb kein
-- Drop daneben.
--
-- Abwaertskompatibel: gleiche Spalten in gleicher Reihenfolge, gleiche Indizes,
-- und 'median' schreibt erst der neue Worker.

CREATE TABLE preis_alarm_neu (
  id              INTEGER PRIMARY KEY,
  release_id      INTEGER NOT NULL REFERENCES release(id) ON DELETE CASCADE,
  kanal           TEXT NOT NULL CHECK (kanal IN ('gebraucht','store')),
  art             TEXT NOT NULL CHECK (art IN ('tief','grenze','median')),
  reihe           TEXT NOT NULL CHECK (reihe IN ('haendler','markt','store')),
  preis_cents     INTEGER NOT NULL,
  -- Das bisherige Tief ('tief'), die Grenze ('grenze') oder der uebliche
  -- Preis, der zeitgewichtete 30-Tage-Median der Reihe ('median').
  vorher_cents    INTEGER NOT NULL,
  ebay_item_id    TEXT,
  erstellt_am     TEXT NOT NULL,
  aktualisiert_am TEXT NOT NULL,
  quittiert_am    TEXT,
  entfallen_am    TEXT,
  -- Name der hoeheren Store-Fassung, deren Preis gemeldet ist (0046), sonst NULL.
  fassung_name    TEXT
);

INSERT INTO preis_alarm_neu
  (id, release_id, kanal, art, reihe, preis_cents, vorher_cents, ebay_item_id,
   erstellt_am, aktualisiert_am, quittiert_am, entfallen_am, fassung_name)
SELECT id, release_id, kanal, art, reihe, preis_cents, vorher_cents, ebay_item_id,
       erstellt_am, aktualisiert_am, quittiert_am, entfallen_am, fassung_name
FROM preis_alarm;

DROP TABLE preis_alarm;
ALTER TABLE preis_alarm_neu RENAME TO preis_alarm;

-- Beide Indizes wie in 0037 - sie sind mit der alten Tabelle gefallen.
CREATE INDEX idx_preis_alarm_release ON preis_alarm(release_id);
CREATE UNIQUE INDEX idx_preis_alarm_offen ON preis_alarm(release_id, kanal)
  WHERE quittiert_am IS NULL AND entfallen_am IS NULL;
