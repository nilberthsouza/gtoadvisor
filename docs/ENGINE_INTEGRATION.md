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

## Bundled engine (2026-12-21)
The installer carries one engine, pinned in `engine.ref` (a full commit of `gtoadvisor-engine`). The
engine stays its own repository and app; the app only says which version it ships. `npm run tauri:build`
runs `scripts/prepare-engine.mjs` (clones that commit into `.engine-cache/`, builds `engine-cli`, writes
`src-tauri/binaries/gtoadvisor-engine-<triple>`), then builds with `src-tauri/tauri.bundle.conf.json`,
which adds the sidecar. Tauri puts it beside the app executable, the first place `find_engine` looks.
To ship a newer engine: change `engine.ref` and re-copy the schemas. To try an unpinned checkout:
`npm run engine:prepare -- --dir ../gtoadvisor-engine`. Plain `tauri dev`, CI and `cargo test` do not
need the binary, because the sidecar is declared only in the bundle config.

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
  persisted results (issue 29), comparison (issue 30).

## Bundled value net (2026-12-28)
The installer also carries the poker value net, checkpoint v0.4 (per-combo network, river only), as the
resource `value-net/` (`model.onnx`, `model.onnx.sha256`, `model_card.json`). The weights are not in git:
`npm run valuenet:prepare` copies them from `../poker-value-net` (or `--dir`) after checking the sha256 of
the checkpoint; `npm run tauri:build` runs it. `src-tauri/src/value_net.rs` runs the model with ONNX Runtime
(`ort`), refuses a file that does not match its `.sha256`, and builds the input exactly as
`export/infer.py` does. Commands: `value_net_status` (path and sha256, does not load) and
`value_net_predict` (one river spot, returns `cfv_oop` and `cfv_ip` in fractions of the pot per combo).
`GTOADVISOR_VALUE_NET` overrides the model path. It approximates solver output (92.5% same decision as the
engine on 600 turn spots, 0.10% of pot EV lost); it is not GTO and the UI must not present it as such.
In the app: Analyze has the panel "River value net (approximate)" (`src/engine-client/value-net.ts`, `AnalyzeView.tsx`). It takes the river board, pot, stack, bet sizes and the two chosen ranges, expands hand classes to the 1326 combos (board cards removed), and shows the range-weighted average value and the best and worst hand classes per player, in percent of the pot, always labelled approximate. Not done: turn and flop are not covered by this checkpoint; results are not saved.
