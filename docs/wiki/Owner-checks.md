# Owner checks

Things the assistant could not run: the machine has about 6 GB of RAM and building the Tauri app
or running Cargo from the assistant's session freezes it.

1. Run the Rust tests: `npm run test:rust`. Covered and never executed so far: range updates and
   locks (M04), training sessions (`tests/training.rs`, 8), the engine runner (`tests/engine.rs`,
   3) and solver runs (`tests/solver_runs.rs`, 7). Send the output of any failure.
2. Desktop check of M03 and M04 (issue 9), the accessibility check of the builder controls (issue 8)
   and the lock frame by eye (issue 32).
3. Play a hand, close the app, reopen it and use **Resume saved session**.
4. End to end with a real engine: build `gtoadvisor-engine`, set `GTOADVISOR_ENGINE` to it, open
   Analyze, estimate a small river spot, solve it, save it and open it again.
5. The manual screen reader pass for the trainer keyboard (issue 20).
