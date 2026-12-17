-- Schema version 5: a finished solver run keeps its strategies next to the job that made it.
-- Never edit after release; add a new migration instead.

-- Embedded for now; `data_path` is 'embedded' for these rows. Very large postflop solutions will
-- move to files with the engine's checkpoint format (engine issue 76).
ALTER TABLE simulation_results ADD COLUMN strategies_json TEXT CHECK (
  strategies_json IS NULL OR
  CASE WHEN json_valid(strategies_json) THEN json_type(strategies_json) = 'array' ELSE 0 END);
