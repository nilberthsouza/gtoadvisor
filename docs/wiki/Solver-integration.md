# Solver integration (Analyze)

The app runs the engine as a separate process through the JSON contract 1.x
([API contract](https://github.com/nilberthsouza/gtoadvisor-engine/blob/main/docs/API_CONTRACT.md)).
It never reads the solver's files. The Analyze section is where a postflop spot is configured,
estimated, solved, saved and compared.

## Running the engine
The desktop app finds `gtoadvisor-engine` by itself (`engine::find_engine`): beside the app's
executable, on the PATH, then in the release build of a `gtoadvisor-engine` checkout next to the
app's sources. `GTOADVISOR_ENGINE` overrides the search. It writes the request to stdin and reads one
message per line from stdout. The engine answers when it ends, so there is no live progress yet.
Outside the desktop app (browser, tests) the solver reports that it is unavailable. Bundling the
engine inside the installer is still undecided.

## Starter pack
When the engine is found, a panel offers a configured set of spots (four flops, a turn and a river,
BTN against BB, sample ranges). Nothing runs until **Run starter pack**. The plan is editable and
kept on this computer. Each spot is measured with a dry run and skipped when it exceeds the memory
budget (default 1500 MB, `compact` storage); results are saved runs, and a spot already saved is
not solved again. **Not now** hides the panel; it stays available in Analyze. On the owner's 6 GB
machine the whole pack took under six minutes. Solving from the form while the pack runs starts a
second engine process.

## The form
- **Presets**: sizing (small, standard, large, geometric) by pot type (single-raised, 3-bet,
  4-bet) and a starting depth. They mirror the engine's own presets, button against big blind.
  Pot and stack are those at the start of the board's street.
- **Fields**: board (flop, turn or river), pot, effective stack, rake, bet sizes (% of pot), raise
  sizes (multiples), max aggressions, iterations, seed, target exploitability, memory budget.
- **Ranges**: one for each player from the built-in and saved ranges. A hand's weight is how often
  its range does not fold it.
- **Estimate size** runs the engine's dry run and shows nodes, information sets and memory.
- **Solve** shows progress, can be cancelled, then a result summary: algorithm, iterations, seed,
  exploitability and warnings. It says "converged" only when the engine's `convergence.status`
  does; a partial run is never converged.
- A request with a missing or invalid field is not sent; the form lists what to fix.

- **EV**: a checkbox, on by default, asks for EV at the first decision, after a check and after each
  bet size. With it on, the engine reports only those nodes.

Limits: one size set for every street and both players; BTN against BB only.

## Batches (issue 28)
Solve a list of boards (one per line, up to 200, same street) or sweep the effective stack or the
rake. Each item is stored as its own saved run, with the single request that reproduces it, so any
two can be compared. An item that fails does not stop the rest. Sweeping bet sizes and random boards
by count are not offered yet.

## Checked against the real engine
`tests/integration/engine-real.test.ts` runs a prebuilt `gtoadvisor-engine` (estimate, solve with EV,
a flop preset, batches and a comparison). It is skipped unless `GTOADVISOR_ENGINE` points at the
binary. This covers the TypeScript client and the contract, not the desktop app's Rust runner.

## Saved runs (issue 29, storage part)
Every finished run is stored with its job id, the request, algorithm and version, iterations, seed,
time, convergence, strategies and warnings. It is a solution of origin `local_simulation` and
classification `solver_output`, so it also appears in the Solutions library. Only the engine's
algorithms (`cfr`, `cfr_plus`, `dcfr`) are stored; a mock result is refused. Storing the same
solution again replaces it. Saved runs can be listed, opened without calling the engine, and deleted.

Not done: re-attaching to a job by id, pause, resume and a real cancel. Cancel only stops waiting
for the answer. These need engine M09; the engine does not implement `status`, `pause`, `resume`
or `cancel` yet.

## Comparison (issue 30)
Tick two saved runs and choose **Compare selected**.
- Setup differences: board, pot, stack, rake, bet sizes, range sizes, algorithm, iterations, seed.
- Cautions: partial, not converged and unknown-convergence runs are flagged, and so are runs of
  different spots.
- Strategy distance: on every node both runs reach, mean over shared hands of half the summed
  frequency differences (0 to 100%), hands weighted equally. Nodes with different actions are
  listed without a number.
- EV difference (B minus A) appears only where both runs computed EV; otherwise it says so.

The distance is not an EV loss: it is not weighted by range or reach probability.

## Code map
`src/engine-client/`: `messages.ts` (validation), `client.ts`, `mock.ts`, `tauri.ts`,
`solve-request.ts`, `compare-runs.ts`, `contract/` (copies of the schemas).
`src/features/analyze/AnalyzeView.tsx`, `src/database/solver-runs.ts`,
`src-tauri/src/{engine,solver_runs}.rs`.
