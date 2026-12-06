-- Migration 0046: hoehere Store-Fassung, wenn sie gleich viel oder weniger kostet (Nachtrag 20j-d, Abschnitt 7.4)
--
-- Entscheidung des Nutzers vom 06.12.2026: Der Store-Lauf nimmt fuer den
-- PREIS die guenstigste Fassung aus der eigenen (release.psn_product_id) und
-- allen Fassungen derselben Plattform mit strikt hoeherem regulaerem Preis.
-- `psn_product_id` aendert sich dadurch nie - die Wahl des Nutzers bleibt,
-- jeder Lauf entscheidet neu.
--
-- `store_price_cents`, `store_base_price_cents` und `store_is_sale` bleiben
-- der GELTENDE Preis: Listen, Kaufliste, Luecken und Preisalarm lesen ihn
-- ohne Umbau. Was die Anzeige im Spieldetail zusaetzlich braucht, steht in
-- den neuen Spalten - alle NULL, solange die eigene Fassung gilt.
--
-- Nur ADD COLUMN, keine Daten: abwaertskompatibel, der alte Worker liest die
-- Spalten nicht. Keine View liest `release.*`, `price_snapshot.*` oder
-- `preis_alarm.*` (Views zaehlen ihre Spalten auf, test/migration.spec.ts).
-- Der Export nimmt neue Spalten bestehender Tabellen von selbst mit
-- (`SELECT *` in src/db/export.ts); keine neue Tabelle, kein Index.

-- Die hoehere Fassung, deren Preis gerade gilt, und ihr Name (Sonys Name,
-- ungekuerzt). NULL: Es gilt die eigene Fassung.
ALTER TABLE release ADD COLUMN store_hoeher_id TEXT;
ALTER TABLE release ADD COLUMN store_hoeher_name TEXT;
-- Der aktuelle Preis der EIGENEN Fassung, nur wenn eine hoehere gilt - fuer
-- "guenstiger als Grundversion 79,99 EUR".
ALTER TABLE release ADD COLUMN store_eigen_cents INTEGER;
-- Ist die eigene Fassung das automatische Grundspiel (erstes der
-- produktReihe)? 1/0, NULL: unbekannt (Produktseite statt Concept-Seite).
-- Dreiwertig, nicht zu einem Boolean vereinfacht (Abschnitt 3).
ALTER TABLE release ADD COLUMN store_eigen_grundspiel INTEGER;

-- Die Herkunft jedes neuen Store-Punkts: die Produkt-Id der Fassung, deren
-- Preis er ist. Alte Punkte bleiben NULL - daran erkennt der Preisalarm den
-- ersten Lauf nach dem Deploy (src/domain/preisalarm.ts).
ALTER TABLE price_snapshot ADD COLUMN product_id TEXT;
-- Der Name nur bei einer hoeheren Fassung - fuer das Diagramm beim Antippen.
ALTER TABLE price_snapshot ADD COLUMN product_name TEXT;

-- Eine Meldung zu einer hoeheren Fassung nennt deren Namen; sonst NULL.
ALTER TABLE preis_alarm ADD COLUMN fassung_name TEXT;
