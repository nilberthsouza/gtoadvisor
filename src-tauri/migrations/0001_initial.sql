-- Schema version 1. Never edit after release; add a new migration instead.

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL CHECK (json_valid(value))
);

CREATE TABLE solutions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  origin TEXT NOT NULL,
  classification TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','running','partial','paused','completed','failed','cancelled')),
  convergence TEXT NOT NULL DEFAULT 'unknown'
    CHECK (convergence IN ('converged','not_converged','unknown')),
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (origin || '/' || classification IN (
    'ai_generated/heuristic',
    'user_created/custom_strategy',
    'imported/imported_reference',
    'benchmark/benchmark_reference',
    'local_simulation/solver_output',
    'local_simulation/statistical_estimate'))
);

CREATE TABLE favorites (
  solution_id TEXT PRIMARY KEY REFERENCES solutions(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE ranges (
  id TEXT PRIMARY KEY,
  solution_id TEXT REFERENCES solutions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  origin TEXT NOT NULL,
  classification TEXT NOT NULL,
  spot_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(spot_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (origin || '/' || classification IN (
    'ai_generated/heuristic',
    'user_created/custom_strategy',
    'imported/imported_reference',
    'benchmark/benchmark_reference',
    'local_simulation/solver_output',
    'local_simulation/statistical_estimate'))
);
CREATE INDEX ranges_solution ON ranges(solution_id);

CREATE TABLE range_hands (
  range_id TEXT NOT NULL REFERENCES ranges(id) ON DELETE CASCADE,
  hand TEXT NOT NULL,
  locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0,1)),
  PRIMARY KEY (range_id, hand)
);

CREATE TABLE range_actions (
  range_id TEXT NOT NULL,
  hand TEXT NOT NULL,
  action TEXT NOT NULL,
  frequency REAL NOT NULL CHECK (frequency >= 0 AND frequency <= 1),
  ev REAL,
  PRIMARY KEY (range_id, hand, action),
  FOREIGN KEY (range_id, hand) REFERENCES range_hands(range_id, hand) ON DELETE CASCADE
);

CREATE TABLE drills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL,
  configuration_json TEXT NOT NULL CHECK (json_valid(configuration_json)),
  position INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  color TEXT NOT NULL
);

CREATE TABLE drill_tags (
  drill_id TEXT NOT NULL REFERENCES drills(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (drill_id, tag_id)
);
CREATE INDEX drill_tags_tag ON drill_tags(tag_id);

CREATE TABLE training_sessions (
  id TEXT PRIMARY KEY,
  drill_id TEXT REFERENCES drills(id) ON DELETE SET NULL,
  started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT,
  configuration_snapshot TEXT NOT NULL CHECK (json_valid(configuration_snapshot)),
  total_hands INTEGER NOT NULL DEFAULT 0 CHECK (total_hands >= 0)
);
CREATE INDEX training_sessions_drill ON training_sessions(drill_id);

CREATE TRIGGER training_sessions_snapshot_immutable
BEFORE UPDATE OF configuration_snapshot ON training_sessions
BEGIN
  SELECT RAISE(ABORT, 'configuration snapshot is immutable');
END;

CREATE TABLE training_decisions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
  hand TEXT NOT NULL,
  position TEXT NOT NULL,
  street TEXT NOT NULL CHECK (street IN ('preflop','flop','turn','river')),
  board TEXT NOT NULL DEFAULT '',
  selected_action TEXT NOT NULL,
  reference_strategy TEXT NOT NULL CHECK (json_valid(reference_strategy)),
  correctness TEXT NOT NULL,
  decision_metadata TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(decision_metadata)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX training_decisions_session ON training_decisions(session_id);

CREATE TABLE simulation_jobs (
  id TEXT PRIMARY KEY,
  solution_id TEXT REFERENCES solutions(id) ON DELETE SET NULL,
  status TEXT NOT NULL
    CHECK (status IN ('created','validating','queued','running','paused','checkpointed','completed','cancelled','failed')),
  request_json TEXT NOT NULL CHECK (json_valid(request_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE simulation_results (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES simulation_jobs(id) ON DELETE CASCADE,
  complete INTEGER NOT NULL CHECK (complete IN (0,1)),
  metadata_json TEXT NOT NULL CHECK (json_valid(metadata_json)),
  data_path TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX simulation_results_job ON simulation_results(job_id);
