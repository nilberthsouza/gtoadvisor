-- Schema version 4: a training decision carries where it was taken and how it scored.
-- Never edit after release; add a new migration instead.

ALTER TABLE training_decisions ADD COLUMN hand_number INTEGER NOT NULL DEFAULT 1
  CHECK (hand_number >= 1);
-- 0 is the first path of a hand; each "try another action" starts a new branch.
ALTER TABLE training_decisions ADD COLUMN branch INTEGER NOT NULL DEFAULT 0 CHECK (branch >= 0);
-- Order of the decision inside its branch, from 0.
ALTER TABLE training_decisions ADD COLUMN sequence INTEGER NOT NULL DEFAULT 0 CHECK (sequence >= 0);
ALTER TABLE training_decisions ADD COLUMN node_path TEXT NOT NULL DEFAULT '';
ALTER TABLE training_decisions ADD COLUMN score REAL CHECK (score IS NULL OR (score >= 0 AND score <= 1));

CREATE INDEX training_decisions_hand ON training_decisions(session_id, hand_number, branch, sequence);

-- Decisions are a record of what happened: they are never rewritten.
CREATE TRIGGER training_decisions_immutable
BEFORE UPDATE ON training_decisions
BEGIN
  SELECT RAISE(ABORT, 'training decisions are immutable');
END;
