# Engine integration

The contract is owned by `gtoadvisor-engine`: `docs/API_CONTRACT.md` and `contract/v1/*.json`.
This app will keep a copy of the schemas under `src/engine-client/contract/` at M08 and test
that example payloads validate. Contract version in use: **1.0** (the engine implements preflop and postflop solves and the dry run).

Rules for this side:
- Talk to the engine only through the contract; never read solver internal files.
- Reject a response whose major schema version differs.
- A result is "converged" only if `convergence.status` says so.
- Persist job id, configuration, algorithm, version, seed and iterations with every result.
- Until M08 the app works with fixtures, manual ranges and provisional strategies.

## Finding the engine
`GTOADVISOR_ENGINE`, else beside the app executable, on the PATH, or in a neighbouring
`gtoadvisor-engine/target/release` (up to four folders above the app). The command `engine_locate`
reports what was found; the starter pack (`src/engine-client/starter-pack.ts`) is offered then.

## What exists in the app (M08 slice a, 2026-12-16)
- `src/engine-client/contract/`: copies of the two schemas. Re-copy them when the engine changes the
  contract; `tests/fixtures/engine/` holds the engine's example payloads.
- `messages.ts`: `parseMessage` validates every line (major version, type, result parts,
  `convergence.status`, frequencies summing to 1 within 1e-6 and matching the actions).
- `client.ts`: `createEngineClient(transport)` with `solve` and `estimate`; `isConverged` is true
  only for a completed result whose `convergence.status` is `converged`. A batch keeps going when
  one item fails.
- `mock.ts`: scripted engine for tests and screens; every result says it is a mock.
- `tauri.ts` and `src-tauri/src/engine.rs`: the command `engine_run` starts the engine process
  (`GTOADVISOR_ENGINE`, else `gtoadvisor-engine` on the PATH), writes the request to stdin and
  returns stdout lines. Not streamed, matching the engine until jobs (engine M09).
- `solve-request.ts` and the Analyze section (issue 27): the form builds the request, estimates and solves.
- Saved runs (issue 29): `src/database/solver-runs.ts` and `src-tauri/src/solver_runs.rs` store the request, result metadata and strategies; mocks are never stored.
- Batches and EV nodes (issue 28): boards list or stack/rake sweep; `tests/integration/engine-real.test.ts` checks the client against a real binary.
- Not done yet: jobs, progress while running, cancel and history with
  persisted results (issue 29), comparison (issue 30), bundling the engine as a sidecar.
