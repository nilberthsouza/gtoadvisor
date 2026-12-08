-- Schema version 3: stored ranges carry their spot and their actions.
-- Never edit after release; add a new migration instead.

-- NULL means "not specified" (BR-4).
ALTER TABLE ranges ADD COLUMN position TEXT
  CHECK (position IN ('UTG','UTG+1','UTG+2','LJ','HJ','CO','BTN','SB','BB'));
ALTER TABLE ranges ADD COLUMN stack_bb REAL CHECK (stack_bb > 0);
-- The actions in display order: [{"id", "kind", "sizeBb"?}].
ALTER TABLE ranges ADD COLUMN actions_json TEXT NOT NULL DEFAULT '[]' CHECK (
  CASE WHEN json_valid(actions_json) THEN json_type(actions_json) = 'array' ELSE 0 END);
ALTER TABLE ranges ADD COLUMN metadata_json TEXT NOT NULL DEFAULT '{}'
  CHECK (json_valid(metadata_json));

-- BR-9, as for solutions.
CREATE TRIGGER ranges_ai_details_insert
BEFORE INSERT ON ranges
WHEN NEW.origin = 'ai_generated' AND (
  json_extract(NEW.metadata_json, '$.generation.generated_at') IS NULL
  OR json_extract(NEW.metadata_json, '$.generation.configuration') IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'AI strategies require generation date and configuration');
END;

CREATE TRIGGER ranges_ai_details_update
BEFORE UPDATE ON ranges
WHEN NEW.origin = 'ai_generated' AND (
  json_extract(NEW.metadata_json, '$.generation.generated_at') IS NULL
  OR json_extract(NEW.metadata_json, '$.generation.configuration') IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'AI strategies require generation date and configuration');
END;
