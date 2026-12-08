-- A NULL parameter does not restrict. Values within a parameter are alternatives; parameters
-- combine. A solution with an unspecified attribute never matches a filter on it (BR-4).
-- The ORDER BY clause is appended by src/solutions.rs.
SELECT s.id, s.name, s.origin, s.classification, s.status, s.convergence,
       s.game_type, s.table_size, s.stack_bb, s.rake_percent, s.rake_cap_bb, s.open_size_bb,
       s.preflop_sizes_json, s.postflop_sizes_json, s.cold_call, s.cash_drop, s.is_sample,
       f.solution_id IS NOT NULL AS is_favorite, s.created_at
FROM solutions s
LEFT JOIN favorites f ON f.solution_id = s.id
WHERE (:search = '' OR instr(lower(s.name), lower(:search)) > 0)
  AND (:game_types IS NULL OR s.game_type IN (SELECT value FROM json_each(:game_types)))
  AND (:table_sizes IS NULL OR s.table_size IN (SELECT value FROM json_each(:table_sizes)))
  AND (:stack_bb IS NULL OR s.stack_bb IN (SELECT value FROM json_each(:stack_bb)))
  AND (:rake_percent IS NULL OR s.rake_percent IN (SELECT value FROM json_each(:rake_percent)))
  AND (:open_size_bb IS NULL OR s.open_size_bb IN (SELECT value FROM json_each(:open_size_bb)))
  AND (:preflop_sizes IS NULL OR EXISTS (
        SELECT 1 FROM json_each(s.preflop_sizes_json) AS size
        WHERE size.value IN (SELECT value FROM json_each(:preflop_sizes))))
  AND (:postflop_sizes IS NULL OR EXISTS (
        SELECT 1 FROM json_each(s.postflop_sizes_json) AS size
        WHERE size.value IN (SELECT value FROM json_each(:postflop_sizes))))
  AND (:statuses IS NULL OR s.status IN (SELECT value FROM json_each(:statuses)))
  AND (:origins IS NULL OR s.origin IN (SELECT value FROM json_each(:origins)))
  AND (:cold_call IS NULL OR s.cold_call = :cold_call)
  AND (:cash_drop IS NULL OR s.cash_drop = :cash_drop)
  AND (NOT :favorites_only OR f.solution_id IS NOT NULL)
