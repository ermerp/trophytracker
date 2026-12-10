-- Migration 0051: Vermerk "Gespielt ohne Besitz" (Nachtrag f1u, Abschnitt 3 und 13.1)
--
-- Releases mit Trophaeenliste oder Spielzeit, aber ohne Disc und ohne
-- digitale Berechtigung: ausgeliehen, frueheres PS Plus, ein fremdes Konto
-- auf der Konsole, als zweiter Spieler. Gemessen am 10.12.2026 (lesend):
-- 50 Releases auf PS4/PS5 (36 PS4, 14 PS5). Der Vermerk sagt "das stimmt
-- so" - eine Aussage ueber den Besitz, OHNE Grund (Entscheidung des Nutzers
-- vom 10.12.2026: ein Ueberbegriff).
--
-- Getrennt von den Absichten: Wunsch, Kauf, Luecken und Backlog bleiben
-- unberuehrt. Keine Automatik setzt oder loescht ihn, der Sync fasst ihn nie
-- an. Er wird beim LESEN ausgeblendet, sobald Besitz da ist (Disc oder
-- Berechtigung) - kein Erfassungsweg muss von ihm wissen, und nach dem
-- Entfernen des Besitzes steht er wieder da.
--
-- Eine eigene Tabelle statt einer Spalte am Release: Die Spalte zoege bei
-- einem Tabellen-Neuaufbau von `release` die Views mit (CLAUDE.md), und der
-- Vermerk ist eine Entscheidung des Nutzers, die in die Sicherung gehoert
-- (EXPORT_TABELLEN) - wie psn_purchase_hidden (0043).
--
-- `release_id` ist der Primaerschluessel (INTEGER PRIMARY KEY = rowid): Er
-- deckt den Fremdschluessel und jeden Lookup (Ansicht, Spieldetail,
-- Vermerken, Entfernen); ein weiterer Index waere nur Schreibaufwand. Kein
-- `WITHOUT ROWID` - der Export behaelt `ORDER BY rowid`, das hier
-- `release_id` ist; EXPORT_ORDNUNG bleibt unberuehrt.
--
-- Rein additiv: neue Tabelle, keine View, kein Backfill. Der alte Worker
-- kennt sie nicht.
CREATE TABLE ohne_besitz_vermerk (
  release_id  INTEGER PRIMARY KEY REFERENCES release(id) ON DELETE CASCADE,
  vermerkt_am TEXT NOT NULL
);
