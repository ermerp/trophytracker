-- Migration 0048: Ein offener Wunsch beantwortet die Backlog-Frage (Nachtrag f1e-b, Abschnitt 5.4)
--
-- Entscheidung des Nutzers vom 06.12.2026 (Regel "A"): Ein Release mit einem
-- offenen Wunsch AM SELBEN Release ist kein Backlog-Kandidat - der Nutzer hat
-- schon gesagt, was er damit vorhat ("moechte ich noch spielen, soll aber noch
-- nicht ins Backlog"). Anlass: Titel ueber PS Plus, die zugleich auf der
-- Wunschliste stehen. Ein Wunsch fuer eine andere Plattform desselben Spiels
-- zaehlt nicht, ein erledigter oder verworfener auch nicht.
--
-- Eigenes NOT EXISTS ueber idx_plan_release, kein OR mit der Listen-
-- Bedingung (CLAUDE.md, Zeilenlesegrenze). Keine Daten, nur die View:
-- abwaertskompatibel, der alte Worker liest dieselben Spalten. Keine andere
-- View liest v_backlog_kandidaten.
--
-- Views listen ihre Spalten explizit auf.

DROP VIEW v_backlog_kandidaten;

-- Use Case 5b: Kandidaten fuer den Backlog - im Besitz, nie angefasst, ohne
-- Absicht. Die Klammern um das OR sind zwingend: AND bindet staerker, ohne
-- sie wuerde die Bedingung als "physisch ODER (digital UND alles Uebrige)"
-- gelesen.
CREATE VIEW v_backlog_kandidaten AS
SELECT g.id AS game_id, g.title, g.cover_url, g.critic_score, r.id AS release_id, r.platform
FROM release r
JOIN game g ON g.id = r.game_id
WHERE (EXISTS (SELECT 1 FROM physical_copy p WHERE p.release_id = r.id)
    OR EXISTS (SELECT 1 FROM digital_entitlement d WHERE d.release_id = r.id))
AND NOT EXISTS (
  SELECT 1 FROM trophy_progress t WHERE t.release_id = r.id AND t.progress_pct > 0
)
AND COALESCE((SELECT status FROM play_status WHERE release_id = r.id),
             'nicht_gespielt') = 'nicht_gespielt'
-- 'offen' schliesst den uebernommenen Kandidaten aus, 'verworfen' den
-- bewusst abgelehnten ("nicht vorgesehen").
AND r.id NOT IN (SELECT release_id FROM plan_entry
                 WHERE kind IN ('todo','backlog') AND status IN ('offen','verworfen')
                   AND release_id IS NOT NULL)
-- Nachtrag f1e-b: Ein offener Wunsch am selben Release ist die Antwort.
-- Das unaere + an kind und status ist zwingend: Ohne es waehlte die
-- Produktion am 06.12.2026 (EXPLAIN QUERY PLAN) idx_plan_offen (kind, status)
-- und laese je Release ALLE offenen Wuensche; die lokale D1 nahm bei gleichem
-- Schema idx_plan_release. Mit + bleibt nur release_id als Indexterm.
AND NOT EXISTS (
  SELECT 1 FROM plan_entry w
  WHERE w.release_id = r.id AND +w.kind = 'wunsch' AND +w.status = 'offen'
);
