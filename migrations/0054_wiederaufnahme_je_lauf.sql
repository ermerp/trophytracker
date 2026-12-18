-- Migration 0054: Zeitpunkt der Wiederaufnahme je Sync-Lauf (Refactoring o, Abschnitt 10.1)
--
-- Die Normalisierung laesst sich ohne PSN wiederholen (7.1): Ein
-- abgeschlossener Lauf wird dafuer wieder auf 'laufend' gesetzt. Sein
-- started_at und die fetched_at seiner Seiten bleiben dabei stehen - sie
-- sagen, von wann der Stand von Sony ist. Die Haengerpruefung las genau diese
-- Zeitstempel als "letzten Fortschritt" und hielt einen eben wiederaufgenommenen
-- Lauf von gestern deshalb fuer seit Stunden haengend.
--
-- resumed_at haelt fest, wann der Lauf zuletzt wiederaufgenommen wurde. NULL
-- heisst "nie wiederaufgenommen" und ist fuer den Bestand richtig - kein
-- Backfill.
--
-- Abwaertskompatibel: ADD COLUMN ohne Default, der alte Worker laeuft
-- waehrend der Migration weiter und kennt die Spalte einfach nicht. Keine
-- View steht auf psn_sync_run, die Regel aus CLAUDE.md greift hier nicht.

ALTER TABLE psn_sync_run ADD COLUMN resumed_at TEXT;
