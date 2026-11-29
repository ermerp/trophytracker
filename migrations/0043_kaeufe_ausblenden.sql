-- Migration 0043: Kaeufe ohne Spiel ausblenden und uebernehmen (Stufe 18t-b, Abschnitt 7.7)
--
-- Stufe 18t merkt PSN-Kaeufe ohne Release in psn_purchase_open (Migration
-- 0040). Gemessen am 29.11.2026: 62 gemerkte Kaeufe, rund zwei Drittel keine
-- Spiele (Apps, Demos, Betas, Beigaben). Diese Stufe baut zwei Wege aus der
-- Liste heraus: Ausblenden (auch mehrere auf einmal) und Uebernehmen per
-- Tipp (Entscheidungen des Nutzers vom 27. und 29.11.2026).
--
-- 1. DIE SPERRLISTE, nach dem Vorbild der verworfenen Angebote (0033).
--
-- Eine eigene Tabelle statt einer Spalte in psn_purchase_open, aus zwei
-- Gruenden: Die Zeilen dort verschwinden, sobald Sony den Kauf nicht mehr
-- nennt (Aufraeumen am Ende eines vollstaendigen Laufs) - eine Spalte ginge
-- mit. Und psn_purchase_open steht nicht in der Sicherung (abgeleitet,
-- NICHT_EXPORTIERT), das Ausblenden ist aber eine Entscheidung des Nutzers.
-- Diese Tabelle steht deshalb in EXPORT_TABELLEN.
--
-- Der Schluessel ist derselbe wie in psn_purchase_open: Sonys Berechtigung
-- zusammen mit der Plattform. Gefiltert wird beim LESEN (die Zeile in
-- psn_purchase_open bleibt, der Wochenlauf schreibt sie weiter fort) - keine
-- zusaetzliche Anweisung im Cron-Schritt `besitz`.
--
-- `title_name` haelt Sonys Rohnamen zum Zeitpunkt des Ausblendens fest. Ohne
-- ihn waere ein ausgeblendeter Kauf, dessen Zeile in psn_purchase_open
-- inzwischen fort ist, in der Liste "Ausgeblendet" nur noch eine Kennung -
-- und "zurueckholen" ohne zu sagen, was zurueckkommt, ist keine Korrektur
-- (dieselbe Begruendung wie `titel` in market_offer_verworfen, 0033).
--
-- Der Primaerschluessel ist der einzige Lookup (Ausblenden, Einblenden, der
-- Filter der Liste); ein weiterer Index waere nur Schreibaufwand. KEIN
-- `WITHOUT ROWID`, damit der Export `ORDER BY rowid` behaelt und
-- EXPORT_ORDNUNG unberuehrt bleibt (src/db/export-tabellen.ts).
CREATE TABLE psn_purchase_hidden (
  entitlement_id TEXT NOT NULL,
  platform       TEXT NOT NULL CHECK (platform IN ('PS3','PS4','PS5','PSVITA')),
  title_name     TEXT NOT NULL,   -- Rohwert von Sony beim Ausblenden
  hidden_at      TEXT NOT NULL,
  PRIMARY KEY (entitlement_id, platform)
);

-- 2. DAS UEBERNEHMEN MERKT SICH SEIN RELEASE.
--
-- Ein uebernommener Kauf wird NICHT geloescht, sondern zeigt auf das Release,
-- das fuer ihn entstand oder ergaenzt wurde. Geloescht kaeme er zurueck: Der
-- Wochenlauf erkennt einen Kauf nur ueber den Titelschluessel (7.7), und ein
-- neues Spiel aus IGDB traegt den IGDB-Namen ("Knack II" gegen Sonys
-- "KNACK(TM) 2") - der naechste Lauf merkte den Kauf dann wieder als offen.
-- Der Upsert des Wochenlaufs setzt nur die Spalten von Sony und laesst
-- release_id stehen; trifft der Schluessel doch, loescht er die Zeile wie
-- bisher.
--
-- ON DELETE SET NULL ist das Rueckgaengig: Wer das Release (oder das neue
-- Spiel) wieder loescht, hat den Kauf wieder offen - ohne eigene Route, nach
-- dem Muster des Scanners (9.1). psn_purchase_open bleibt NICHT_EXPORTIERT:
-- Nach einer Wiederherstellung fehlt die Marke, und ein Kauf mit
-- abweichendem Schluessel steht nach dem naechsten Wochenlauf wieder offen
-- da. Das ist der Preis dafuer, die Tabelle abgeleitet zu lassen.
--
-- Index, weil release_id ein Fremdschluessel ist (CLAUDE.md): Das SET NULL
-- beim Loeschen eines Release sucht sonst die ganze Tabelle ab.
ALTER TABLE psn_purchase_open ADD COLUMN release_id INTEGER REFERENCES release(id) ON DELETE SET NULL;
CREATE INDEX idx_purchase_open_release ON psn_purchase_open(release_id);

-- Rein additiv: neue Tabelle, neue Spalte (NULL fuer alle 62 Zeilen vom
-- 29.11.2026, kein Backfill), keine View. Der alte Worker liest die Spalte
-- nicht und schreibt sie nicht; sein Upsert nennt sie nicht.
