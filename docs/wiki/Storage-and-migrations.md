# Storage and migrations

SQLite is touched only from Rust (`rusqlite`). The interface calls typed clients, which call Tauri
commands. Migrations are numbered, applied in one transaction, and **never edited after release**.

| Version | File | Adds |
|---|---|---|
| 1 | 0001_initial | settings, solutions, ranges, drills, training sessions and decisions, jobs and results |
| 2 | 0002_solution_attributes | filterable solution attributes, provenance rules, converged-needs-diagnostics triggers |
| 3 | 0003_range_spots | position, stack, actions and metadata on ranges |
| 4 | 0004_training_decisions | hand number, branch, sequence, node path and score on decisions; decisions immutable |
| 5 | 0005_solver_runs | embedded strategies on results of solver runs |

## Rust commands
Solutions: `list_solutions`, `set_solution_favorite`, `load_sample_solutions`,
`remove_sample_solutions`. Ranges: `list_ranges`, `save_range`, `update_range`, `delete_range`.
Training: `start_training_session`, `record_training_decision`, `finish_training_session`,
`open_training_session`. Engine: `engine_run`. Solver runs: `save_solver_run`, `list_solver_runs`,
`load_solver_run`, `delete_solver_run`.

## Rules in the database
- A training session's configuration snapshot cannot be updated (BR-8); decisions are never
  rewritten.
- `converged` needs a completed `solver_output` with convergence diagnostics (BR-2, BR-3).
- A stored solver run is `completed` or `partial`; a partial run is never converged. Its job is
  stored as `cancelled` when partial.
- Strategies of solver runs are embedded in the result row (`data_path` is `embedded`); very large
  postflop solutions will move to files with the engine's checkpoint format.
