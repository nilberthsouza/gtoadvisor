# Data model

Source of truth: `src-tauri/migrations/`. Timestamps are UTC ISO-8601 text. Foreign keys are
enabled on every connection; writes that span rows use a transaction.

## Schema version 1
| Table | Purpose |
|---|---|
| settings | key / JSON value |
| solutions | origin, classification, status, convergence, metadata JSON |
| favorites | favorite solutions |
| ranges | a strategy for one spot, optionally belonging to a solution |
| range_hands | one row per hand or combo present in a range |
| range_actions | frequency per hand and action, with optional EV |
| drills, tags, drill_tags | drill management |
| training_sessions | immutable configuration snapshot; survives drill deletion |
| training_decisions | one row per decision, with the reference strategy used |
| simulation_jobs, simulation_results | engine jobs and where their results are stored |

## Schema version 2
Adds to `solutions`: game_type, table_size, stack_bb, rake_percent, rake_cap_bb, open_size_bb,
preflop_sizes_json (big blinds), postflop_sizes_json (percent of pot), cold_call, cash_drop and
is_sample. NULL means "not specified".

## Schema version 3
Adds to `ranges`: position (UTG to BB), stack_bb, actions_json (actions in display order) and
metadata_json. AI ranges need generation details, as AI solutions do. NULL position or stack means
"not specified". Rust commands `list_ranges`, `save_range`, `update_range` (user-created ranges
only) and `delete_range`, writes in one transaction; the shape is fixed by
`tests/fixtures/range*.json`. A locked combo is a `range_hands` row with `locked = 1`, which may
have no frequencies; `locks` is left out when nothing is locked.

## Library queries
Rust commands `list_solutions`, `set_solution_favorite`, `load_sample_solutions` and
`remove_sample_solutions`; SQL in `src-tauri/queries/` and `src-tauri/samples/`. The shape shared
with the interface is fixed by `tests/fixtures/solution-*.json`, checked on both sides.

## Invariants enforced by the database
- `origin` and `classification` must be a legal pair:
  ai_generated/heuristic, user_created/custom_strategy, imported/imported_reference,
  benchmark/benchmark_reference, local_simulation/solver_output or statistical_estimate.
- `status` (execution) and `convergence` are independent columns; `converged` is accepted only for
  a completed solver output whose metadata has non-empty `convergence_metrics`.
- AI-generated solutions need `generation.generated_at` and `generation.configuration` in their
  metadata; AI-generated ranges need the same.
- Frequencies are within [0, 1]. A missing row means "no data"; 0 means "never".
- `training_sessions.configuration_snapshot` cannot be updated.
- A database with a newer schema version than the app is refused, not modified.

## Enforced by application code (later milestones)
- Frequencies of one hand sum to 1 within a tolerance (`parseStrategy`, on import and on load).

## Deferred
`PokerGames`, `GameTrees`, `Boards` get tables when the engine integration defines them (M08).
`FeatureFlags` is added with the first flag. `SolutionMetadata` is a JSON column of `solutions`.
Large strategy arrays are stored as files referenced by `simulation_results`, not in rows.

## Drills (M05)
A drill's `configuration_json` is versioned: `{"version":1,"spot":id,"rng":"off|high|low","seed":n|null}`.
`format` holds the spot id and `position` the user's order. Tags are shared by name (case ignored),
so a tag has one color; tags no drill holds are removed. Deleting a drill clears
`training_sessions.drill_id`; the session keeps its own snapshot (BR-8). The export format is
`{"format":"gtoadvisor.drills","version":1,"drills":[...]}`, without ids, history or statistics.

## Backup and restore
`VACUUM INTO` a user-typed path that must not exist. Restore checks `integrity_check`, the schema
version and the tables, copies the current database to `.before-restore`, replaces the file and
applies missing migrations.
