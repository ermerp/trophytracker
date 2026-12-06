-- Migration 0047: "Nicht im Store" als Vermerk des Nutzers (Nachtrag 20j-c-b, Abschnitt 7.4)
--
-- Entscheidung des Nutzers vom 06.12.2026: In /store-nachtragen und im
-- Spieldetail laesst sich festhalten, dass es ein Release im Store nicht gibt
-- (Disc-Buendel wie Dark Souls Trilogy). Es faellt dann aus der Arbeitsliste
-- und aus der Glocke und steht im Reiter "Nicht im Store".
--
-- **Eigene Spalte, kein neuer Befund:** `store_befund` ist der Fremdbefund
-- des Store-Laufs und wird alle zwoelf Stunden ueberschrieben. Der Vermerk ist
-- eine Aussage des Nutzers; beides wird nicht vermischt. Der Lauf liest und
-- schreibt die Spalte nicht. NULL: nicht vermerkt, sonst der Zeitpunkt (UTC).
--
-- Nur ADD COLUMN und ein Teilindex, keine Daten: abwaertskompatibel, der alte
-- Worker liest die Spalte nicht. Keine View liest `release.*` (Views zaehlen
-- ihre Spalten auf, test/migration.spec.ts). Der Export nimmt neue Spalten
-- bestehender Tabellen von selbst mit (`SELECT *` in src/db/export.ts).
ALTER TABLE release ADD COLUMN store_nicht_im_store_am TEXT;

-- Der Reiter "Nicht im Store" liest nur die vermerkten Releases - ueber den
-- Teilindex sind das so viele Zeilen wie Vermerke, nicht der ganze Bestand.
-- Indexschreibungen fallen nur beim Vermerken und Zuruecknehmen an.
CREATE INDEX idx_release_nicht_im_store ON release(store_nicht_im_store_am) WHERE store_nicht_im_store_am IS NOT NULL;
