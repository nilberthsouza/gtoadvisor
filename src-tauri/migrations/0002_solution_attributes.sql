-- Schema version 2: filterable solution attributes and provenance rules.
-- Never edit after release; add a new migration instead.

-- NULL means "not specified", which is different from zero (BR-4).
ALTER TABLE solutions ADD COLUMN game_type TEXT
  CHECK (game_type IN ('cash','mtt','spin','other'));
ALTER TABLE solutions ADD COLUMN table_size INTEGER CHECK (table_size BETWEEN 2 AND 10);
ALTER TABLE solutions ADD COLUMN stack_bb REAL CHECK (stack_bb > 0);
ALTER TABLE solutions ADD COLUMN rake_percent REAL CHECK (rake_percent BETWEEN 0 AND 100);
ALTER TABLE solutions ADD COLUMN rake_cap_bb REAL CHECK (rake_cap_bb >= 0);
ALTER TABLE solutions ADD COLUMN open_size_bb REAL CHECK (open_size_bb > 0);
-- Preflop raise sizes in big blinds; postflop bet sizes in percent of the pot.
ALTER TABLE solutions ADD COLUMN preflop_sizes_json TEXT CHECK (
  preflop_sizes_json IS NULL OR
  CASE WHEN json_valid(preflop_sizes_json) THEN json_type(preflop_sizes_json) = 'array' ELSE 0 END);
ALTER TABLE solutions ADD COLUMN postflop_sizes_json TEXT CHECK (
  postflop_sizes_json IS NULL OR
  CASE WHEN json_valid(postflop_sizes_json) THEN json_type(postflop_sizes_json) = 'array' ELSE 0 END);
ALTER TABLE solutions ADD COLUMN cold_call INTEGER CHECK (cold_call IN (0,1));
ALTER TABLE solutions ADD COLUMN cash_drop INTEGER CHECK (cash_drop IN (0,1));
ALTER TABLE solutions ADD COLUMN is_sample INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0,1));

CREATE INDEX solutions_game ON solutions(game_type, table_size, stack_bb);

-- BR-2, BR-3: "converged" needs a completed solver output with engine diagnostics.
CREATE TRIGGER solutions_converged_insert
BEFORE INSERT ON solutions
WHEN NEW.convergence = 'converged' AND NOT (
  NEW.classification = 'solver_output' AND NEW.status = 'completed'
  AND coalesce(json_type(NEW.metadata_json, '$.convergence_metrics') = 'object', 0)
  AND coalesce(json_extract(NEW.metadata_json, '$.convergence_metrics') <> '{}', 0))
BEGIN
  SELECT RAISE(ABORT, 'converged requires a completed solver output with diagnostics');
END;

CREATE TRIGGER solutions_converged_update
BEFORE UPDATE ON solutions
WHEN NEW.convergence = 'converged' AND NOT (
  NEW.classification = 'solver_output' AND NEW.status = 'completed'
  AND coalesce(json_type(NEW.metadata_json, '$.convergence_metrics') = 'object', 0)
  AND coalesce(json_extract(NEW.metadata_json, '$.convergence_metrics') <> '{}', 0))
BEGIN
  SELECT RAISE(ABORT, 'converged requires a completed solver output with diagnostics');
END;

-- BR-9: AI strategies record when and how they were generated. Model and version are stored
-- under the same object when the provider reports them.
CREATE TRIGGER solutions_ai_details_insert
BEFORE INSERT ON solutions
WHEN NEW.origin = 'ai_generated' AND (
  json_extract(NEW.metadata_json, '$.generation.generated_at') IS NULL
  OR json_extract(NEW.metadata_json, '$.generation.configuration') IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'AI strategies require generation date and configuration');
END;

CREATE TRIGGER solutions_ai_details_update
BEFORE UPDATE ON solutions
WHEN NEW.origin = 'ai_generated' AND (
  json_extract(NEW.metadata_json, '$.generation.generated_at') IS NULL
  OR json_extract(NEW.metadata_json, '$.generation.configuration') IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'AI strategies require generation date and configuration');
END;
