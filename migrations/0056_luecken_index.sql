-- v_luecken: verworfene Kaeufe ueber den Release-Index (Nachbesserung 26.12.2026).
--
-- Die Produktion nahm fuer die Spalte `verworfen` idx_plan_offen (kind, status)
-- und las je Luecke ALLE verworfenen Kaeufe. Bei 214 Luecken und 70 verworfenen
-- Kaeufen waren das am 26.12.2026 15 679 gelesene Zeilen je Lueckenliste, mit
-- dem + sind es 2 921 bei gleichem Ergebnis (beides lesend in der Produktion
-- gemessen). Mit + bleibt nur release_id als Indexterm. Die lokale D1 waehlt
-- idx_plan_release auch ohne +, deshalb prueft test/lesekosten.spec.ts den Plan
-- mit erzwungenem idx_plan_offen.
--
-- Nur Views, keine Tabelle und keine Zeile. Spalten und Ergebnis von v_luecken
-- bleiben gleich, der noch laufende Worker liest sie unveraendert weiter.
--
-- v_kaufkandidaten faellt weg und kommt nicht wieder: Seit f2m (17.12.2026)
-- liest sie niemand mehr. Sie steht auf v_luecken und geht deshalb zuerst.
DROP VIEW v_kaufkandidaten;
DROP VIEW v_luecken;

CREATE VIEW v_luecken AS
SELECT
  g.id AS game_id, g.title, g.cover_url,
  r.id AS release_id, r.platform, r.physical_release_region,
  r.physical_release_status AS disc_fassung,
  r.physical_source AS disc_quelle,
  t.progress_pct,
  (t.defined_platinum > 0 AND t.earned_platinum > 0) AS hat_platin,
  ps.status AS eigener_status,
  -- Absicht statt Tatsache: Die Luecke bleibt bestehen, ist aber als bewusst
  -- abgelehnt gekennzeichnet (5.3). Die Ansicht blendet sie standardmaessig aus.
  -- Das unaere + an kind und status ist zwingend, siehe Kopf der Migration.
  EXISTS (SELECT 1 FROM plan_entry pe WHERE pe.release_id = r.id
            AND +pe.kind = 'kauf' AND +pe.status = 'verworfen') AS verworfen,
  -- Haendlerpreis zuerst, breiter Markt als Rueckfall. Zwei LEFT JOINs statt
  -- korrelierter Unterabfragen: Der UNIQUE-Index (release_id, kanal) erlaubt
  -- je Kanal hoechstens eine Zeile, also vervielfacht der Join nichts, und
  -- Preis, Anbieter, Link und Kennung kommen aus DEMSELBEN Lookup
  -- (Messung in 0028).
  COALESCE(mh.price_cents, mm.price_cents) AS bester_gebrauchtpreis_cents,
  COALESCE(mh.anbieter, mm.anbieter) AS gebrauchtpreis_anbieter,
  COALESCE(mh.url, mm.url) AS gebrauchtpreis_url,
  COALESCE(mh.ebay_item_id, mm.ebay_item_id) AS gebrauchtpreis_item_id,
  -- Wie viele Angebote fuer dieses Release verworfen sind. Ein korrelierter
  -- COUNT ueber den Primaerschluessel der Sperrliste, nicht ueber einen
  -- Tabellenscan. Er steht hier, damit die Liste sagen kann, WARUM der Preis
  -- fehlt oder hoeher ist - "Gebraucht: unbekannt" ohne Hinweis sieht aus
  -- wie "eBay kennt nichts" und waere genau die Verwechslung, vor der
  -- Abschnitt 3 warnt.
  (SELECT COUNT(*) FROM market_offer_verworfen v WHERE v.release_id = r.id) AS gebrauchtpreis_verworfen,
  r.markt_geprueft_am,
  r.markt_rohangebote
FROM trophy_progress t
JOIN release r ON r.id = t.release_id
JOIN game g ON g.id = r.game_id
LEFT JOIN play_status ps ON ps.release_id = r.id
LEFT JOIN market_offer mh ON mh.release_id = r.id AND mh.kanal = 'haendler' AND mh.in_stock = 1
LEFT JOIN market_offer mm ON mm.release_id = r.id AND mm.kanal = 'markt' AND mm.in_stock = 1
WHERE t.progress_pct > 0
  AND r.physical_release_status IN ('ja', 'unbekannt')
  AND NOT EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = r.id);
