# GTOAdvisor

Local-first desktop poker study platform (Tauri, React, TypeScript, SQLite). The solver lives in
the separate `gtoadvisor-engine` repository.

**State:** in development. Working: solution library and a 13x13 range viewer with text
export/import and comparison, a 6-max
preflop line and flop in Study (sample ranges; the flop can be solved with the engine), and a range builder (painting with mixed frequencies, raise sizes,
locks, undo/redo, save/load, export, evaluation against a reference by frequency similarity,
Ctrl+S) and a practice table that plays a sample hand against a labelled sample tree
(flop and turn). Statistics are not built yet. The bundled ranges are
illustrative samples, not solver output.

## Screenshots
Taken from the web interface running with illustrative sample data, not from the desktop window.
Regenerate them with `npm run screenshots` (needs Microsoft Edge).

**Study: preflop line of every seat, with the range of whoever acts (illustrative samples)**
![Action line with a card per seat, the range matrix, summary and hand detail](docs/screenshots/study.png)

**Study: the flop, with a button to solve the spot in the desktop app**
![Action line continued on an ace, jack, nine flop with check and bet actions](docs/screenshots/study-flop.png)

**Range builder: mixed frequencies, locks, undo and redo, evaluation against a reference**
![Range builder with a mixed range, locked combos, and an evaluation against a sample reference showing frequency similarity](docs/screenshots/builder.png)

**Practice: the table, played against an illustrative sample tree (not solver output)**
![Practice table with six seats, board, pot and the hero's actions](docs/screenshots/practice.png)

**Practice: hand result with the reference score, street badges and review**
![Hand result panel with score ring, street badges and the decision review](docs/screenshots/practice-result.png)

**Comparing two strategies**
![Two sample strategies compared action by action and hand by hand](docs/screenshots/compare.png)

**Analyze: postflop spot, bet sizes, ranges, batch and run settings for the solver**
![Analyze form with a single-raised pot preset, bet sizes, range pickers and run settings](docs/screenshots/analyze.png)

**Drills: saved training configurations with tags, filters and export (sample data)**
![Two saved drills with colored tags, tag filters and play, edit, duplicate and export buttons](docs/screenshots/drills.png)

**Starter pack: once the engine is found, a set of postflop spots ready to run (sample data)**
![Starter pack panel with its spots, ranges and memory limit open for editing](docs/screenshots/starter-pack.png)

**Solution library**
![Solution list with filters, favorites and provenance](docs/screenshots/solutions.png)

## Requirements
Node 24, Rust (version in `rust-toolchain.toml`), MSVC build tools and WebView2 on Windows.

## Build parallelism
`.cargo/config.toml` limits Cargo to 1 job to fit low-memory machines. If a build fails with
"memory allocation failed", "invalid metadata" or "metadata stub" errors, close other programs, run `cargo clean` in `src-tauri` and retry.

## Commands
    npm ci
    npm run tauri dev      # run the desktop app
    npm run check          # lint, typecheck, tests, web build, Rust tests
    npm run tauri build    # installer

## Releasing
1. Set the new version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (and its entry in
   `src-tauri/Cargo.lock`) and `package.json` (`npm version <x.y.z> --no-git-tag-version`), then
   merge to `main`.
2. Tag that commit and push the tag:

        git tag v<x.y.z>
        git push origin v<x.y.z>

3. The Release workflow builds the `.msi` and `.exe` installers on Windows and attaches them to a
   draft release. Test the installers, edit the notes and publish the draft on GitHub.

Running the workflow by hand from a branch (Actions > Release > Run workflow) only builds: the
installers are kept as a workflow artifact and no release is created. The installers are not
code-signed, so Windows SmartScreen warns on first run. The solver is not included.
