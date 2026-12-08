# Feature Log

## [2026-12-08] Project foundation
- Repository: gtoadvisor
- Milestone: M00
- Status: COMPLETED
- Description: Tauri + React + TypeScript app, SQLite schema 1 with migrations, database status screen, CI workflow, documentation.
- Files changed: initial repository
- Tests created: src-tauri/tests/database.rs (7), tests/unit (6), tests/acceptance (3), tests/accessibility (2)
- Tests executed: cargo test, clippy, rustfmt, vitest, eslint, tsc, vite build; app launched and window inspected
- Acceptance criteria: launches locally; database opens; tests run; build from lockfiles on a clean copy
- Known limitations: Cargo limited to 2 jobs (low-memory build failures); CI never executed (no remote); installer not built; reference screenshots not reviewed; color contrast not audited by tool
- Next dependency: M01

## [2026-12-08] Low-memory build settings (M00 closing check)
- Repository: gtoadvisor
- Milestone: M00
- Status: BLOCKED (replaces the COMPLETED status above until the Rust tests pass again)
- Description: removed mobile library types, reduced dev debug info, limited Cargo to 1 job.
- Files changed: src-tauri/Cargo.toml, .cargo/config.toml, README.md
- Tests created: none
- Tests executed: not re-run to the end after these changes (compiler ran out of memory)
- Acceptance criteria: `npm run check` must pass
- Known limitations: before these changes the 7 Rust tests, clippy, release build and app launch had succeeded
- Next dependency: run `npm run check` with other programs closed

## [2026-12-08] M00 final verification
- Repository: gtoadvisor
- Milestone: M00
- Status: COMPLETED
- Description: full check passed with the low-memory build settings.
- Files changed: CLAUDE.md, feature-log/FEATURES.md
- Tests created: none
- Tests executed: `npm run check` (lint, typecheck, 11 UI tests, web build, 7 Rust tests), run by the owner
- Acceptance criteria: met
- Known limitations: clippy, release build and app launch were last run before the low-memory build changes; CI never executed
- Next dependency: M01

## [2026-12-08] M01 slice 1: tokens, Button, TextField, navigation shell
- Repository: gtoadvisor
- Milestone: M01
- Status: COMPLETED
- Description: design tokens, two primitives, sidebar with the seven sections; storage status moved to Settings.
- Files changed: src/styles/, src/components/, src/app/, tests/, docs/UI_SPECS.md, docs/ACCESSIBILITY.md, CLAUDE.md
- Tests created: unit (button, text-field, tokens), acceptance (navigation); startup and a11y tests extended
- Tests executed: vitest (32 passed), eslint, tsc, vite build; keyboard navigation checked in a browser
- Acceptance criteria: Button reused by the shell; keyboard navigation works; axe passes
- Known limitations: TextField has no screen using it yet; desktop window not relaunched (Rust unchanged); sections other than Settings are placeholders
- Next dependency: M01 slice 2 (Tabs, Dialog)

## [2026-12-08] M01 slice 2: Tabs and Dialog
- Repository: gtoadvisor
- Milestone: M01
- Status: COMPLETED
- Description: accessible tab set and modal dialog primitives.
- Files changed: src/components/Tabs.tsx, src/components/Dialog.tsx, src/styles/base.css, tests/, docs/UI_SPECS.md, CLAUDE.md
- Tests created: tests/unit/tabs.test.tsx, tests/unit/dialog.test.tsx, one accessibility case
- Tests executed: vitest (48 passed), eslint, tsc, vite build; keyboard behavior checked in a browser with a temporary page
- Acceptance criteria: keyboard operation; axe passes
- Known limitations: no screen uses them yet; jsdom needs a showModal stub, so focus return is verified only manually
- Next dependency: M01 slice 3 (Dropdown, Tooltip)

## [2026-12-08] M01 slice 3: remaining primitives, shortcuts, focus mode (closes M01)
- Repository: gtoadvisor
- Milestone: M01
- Status: COMPLETED
- Description: Select, Tooltip, Table, Panel, Stack; shortcut manager with context stack; shortcut reference in Settings; focus mode.
- Files changed: src/components/, src/shortcuts/, src/features/settings/, src/app/, src/styles/base.css, tests/, docs/UI_SPECS.md, docs/ACCESSIBILITY.md, CLAUDE.md
- Tests created: unit (select, tooltip, table, layout, shortcuts), acceptance (shortcuts), extra dialog and accessibility cases
- Tests executed: vitest (84 passed), eslint, tsc, vite build; keyboard, tooltip, focus mode and 1024/1920 widths checked in a browser
- Acceptance criteria: components reused by the shell (Button, Tabs, Table, Tooltip, Panel, Stack); keyboard operation; axe passes
- Known limitations: Rust tests not re-run (no Rust change); desktop window not relaunched; Select, TextField and Dialog have no screen yet; most shortcuts are declared but planned; single-key preference in local storage; reference screenshots still missing
- Next dependency: M02

## [2026-12-08] M02 slice 1: solution attributes and provenance rules
- Repository: gtoadvisor
- Milestone: M02
- Status: BLOCKED (waiting for the Rust tests)
- Description: migration 0002 with filter columns and provenance triggers; provenance wording in TypeScript.
- Files changed: src-tauri/migrations/0002_solution_attributes.sql, src-tauri/src/database.rs, src-tauri/tests/, src/core/solutions/provenance.ts, tests/unit/provenance.test.ts, docs/DATA_MODEL.md, docs/BUSINESS_RULES.md, CLAUDE.md
- Tests created: tests/unit/provenance.test.ts (6), src-tauri/tests/solutions_schema.rs (4); one AI row in database.rs now carries generation details
- Tests executed: vitest (90 passed), eslint, tsc, rustfmt; migration SQL checked with a throwaway Python script (SQLite 3.45) before and after
- Acceptance criteria: Rust tests pass
- Known limitations: Rust not compiled or run
- Next dependency: `npm.cmd run test:rust`

## [2026-12-08] M01 full verification
- Repository: gtoadvisor
- Milestone: M01
- Status: COMPLETED
- Description: full check on the M01 code, before the M02 changes.
- Files changed: feature-log/FEATURES.md
- Tests created: none
- Tests executed: `npm run check` run by the owner: lint, typecheck, 84 UI tests, web build, 7 Rust tests; `tauri dev` compiled and launched the app
- Acceptance criteria: met
- Known limitations: does not cover M02
- Next dependency: M02 Rust tests

## [2026-12-08] M02 slice 1 verification
- Repository: gtoadvisor
- Milestone: M02
- Status: COMPLETED
- Description: Rust tests for migration 0002 passed; replaces the BLOCKED status above.
- Files changed: CLAUDE.md, feature-log/FEATURES.md
- Tests created: none
- Tests executed: `npm run test:rust` run by the owner: 11 passed (7 database, 4 solutions_schema); UI checks as in the entry above
- Acceptance criteria: met
- Known limitations: clippy not run; no screen shows solutions yet
- Next dependency: M02 slice 2 (list and favorite queries, sample data)

## [2026-12-08] M02 slice 2: library queries, favorites, sample entries
- Repository: gtoadvisor
- Milestone: M02
- Status: BLOCKED (waiting for the Rust tests)
- Description: filtered and sorted listing, favorites, loadable sample entries, typed client.
- Files changed: src-tauri/src/solutions.rs, src-tauri/src/lib.rs, src-tauri/queries/, src-tauri/samples/, src-tauri/Cargo.toml (serde_json), src/database/solutions.ts, tests/, docs/, CLAUDE.md
- Tests created: src-tauri/tests/solution_queries.rs (7), tests/unit/solutions-client.test.ts (8), tests/fixtures/
- Tests executed: vitest (98 passed), eslint, tsc, vite build, rustfmt; query and sample SQL run with a throwaway Python script
- Acceptance criteria: Rust tests pass
- Known limitations: Rust not compiled or run; no screen yet
- Next dependency: `npm.cmd run test:rust`

## [2026-12-08] M02 slice 2 verification
- Repository: gtoadvisor
- Milestone: M02
- Status: COMPLETED
- Description: Rust tests for the library queries passed; replaces the BLOCKED status above.
- Files changed: CLAUDE.md, feature-log/FEATURES.md
- Tests created: none
- Tests executed: `npm run test:rust` run by the owner: 18 passed (7 database, 7 solution_queries, 4 solutions_schema); UI checks as in the entry above
- Acceptance criteria: met
- Known limitations: clippy not run; no screen yet
- Next dependency: M02 slice 3 (library screen)

## [2026-12-08] M02 slice 3: solution library screen
- Repository: gtoadvisor
- Milestone: M02
- Status: COMPLETED
- Description: filters, search, sort, list with provenance, details, favorites, sample data load and confirmed removal.
- Files changed: src/features/solution-library/, src/components/ (ChoiceGroup, Table), src/database/solutions.ts, src/app/App.tsx, src/shortcuts/commands.ts, src/styles/base.css, tests/, docs/UI_SPECS.md, docs/ACCEPTANCE_TESTS.md, CLAUDE.md
- Tests created: tests/acceptance/solution-library.test.tsx (13), tests/solution-fixtures.ts
- Tests executed: vitest (111 passed), eslint, tsc, vite build; layout and keyboard checked in a browser at 1366 and 1024 px with temporary data
- Acceptance criteria: A3, A4 (with the Rust query tests)
- Known limitations: not yet run inside the desktop app; one value per filter; no pagination
- Next dependency: owner check in the app, then M03

## [2026-12-08] M02 closed
- Repository: gtoadvisor
- Milestone: M02
- Status: COMPLETED
- Description: owner confirmed the solution library works in the desktop app.
- Files changed: CLAUDE.md, feature-log/FEATURES.md
- Tests created: none
- Tests executed: manual check by the owner; automated results as in the entries above
- Acceptance criteria: met (A3, A4)
- Known limitations: clippy not run on M02 code; one value per filter; no pagination
- Next dependency: M03

## [2026-12-08] M03 slice 1: hand model and strategy validation
- Repository: gtoadvisor
- Milestone: M03
- Status: COMPLETED
- Description: 169 classes and 1326 combos, matrix layout, strategy parsing with normalization, hand and range summaries.
- Files changed: src/core/ranges/, tests/unit/hands.test.ts, tests/unit/strategy.test.ts, docs/BUSINESS_RULES.md, CLAUDE.md
- Tests created: hands (6), strategy (21)
- Tests executed: vitest (138 passed), eslint, tsc, vite build
- Acceptance criteria: 169 classes and 1326 combos; invalid data rejected
- Known limitations: no screen; board card removal not handled yet; StrategyProvider comes with the matrix
- Next dependency: M03 slice 2

## [2026-12-08] M03 slice 2: range matrix and hand detail
- Repository: gtoadvisor
- Milestone: M03
- Status: COMPLETED
- Description: accessible 13x13 grid in Study, range summary, per-combo detail, manual StrategyProvider with two illustrative sample ranges.
- Files changed: src/features/range-viewer/, src/services/, src/app/App.tsx, src/shortcuts/commands.ts, src/styles/, tests/, docs/, CLAUDE.md
- Tests created: tests/acceptance/range-viewer.test.tsx (15), tests/unit/strategy-provider.test.ts (3)
- Tests executed: vitest (156 passed), eslint, tsc, vite build; layout and keyboard checked in a browser at 1366x768 and 1024x700
- Acceptance criteria: A5, A6, A7
- Known limitations: not yet opened in the desktop app; one selected hand at a time; no position or stack selection (strategies are not tied to spots yet); ranges are not stored in the database
- Next dependency: M03 slice 3

## [2026-12-08] M03 slice 3: range text and comparison
- Repository: gtoadvisor
- Milestone: M03
- Status: COMPLETED
- Description: export and import of strategies as text, comparison of two strategies.
- Files changed: src/core/ranges/ (range-text, compare), src/services/imported-strategy.ts, src/components/TextArea.tsx, src/features/range-viewer/, src/app/App.tsx, src/styles/base.css, tests/, docs/, CLAUDE.md
- Tests created: tests/unit/range-text.test.ts, tests/unit/compare.test.ts, tests/acceptance/range-exchange.test.tsx
- Tests executed: vitest (191 passed), eslint, tsc, vite build; comparison, export and import dialogs and focus return checked in a browser
- Acceptance criteria: AT-R2-4; invalid data rejected
- Known limitations: imported ranges are not stored; compatibility with other tools' text not verified, and a range without action names is rejected; online reference page R2 not re-read; not yet opened in the desktop app; clipboard copy only tested with a stub
- Next dependency: owner check in the app, then M03 slice 4

## [2026-12-08] M03 slice 4: saved ranges, position and stack
- Repository: gtoadvisor
- Milestone: M03
- Status: BLOCKED (waiting for the Rust tests in CI)
- Description: migration 0003; list, save and delete ranges; position and stack filters; delete with confirmation.
- Files changed: src-tauri/ (migrations/0003, src/ranges.rs, lib.rs, database.rs), src/core/ranges/spot.ts, src/database/ranges.ts, src/features/range-viewer/, src/services/, src/app/App.tsx, src/styles/base.css, tests/, docs/, CLAUDE.md
- Tests created: src-tauri/tests/ranges.rs, tests/unit/ranges-client.test.ts, tests/acceptance/range-spots.test.tsx
- Tests executed: vitest (212 passed), eslint, tsc, vite build, rustfmt; migration SQL checked with a throwaway Python script; layout checked in a browser at 1366x768
- Acceptance criteria: Rust tests pass
- Known limitations: Rust not compiled locally; saving and deleting not tried in the desktop app; manual and AI providers cannot save ranges
- Next dependency: CI result, then owner check

## [2026-12-08] M03 slice 4 verification
- Repository: gtoadvisor
- Milestone: M03
- Status: COMPLETED
- Description: CI passed on the pushed code; replaces the BLOCKED status above. First CI runs of the project.
- Files changed: CLAUDE.md, feature-log/FEATURES.md
- Tests created: none
- Tests executed: GitHub Actions on Windows: lint, typecheck, UI tests, web build, rustfmt, clippy, cargo test
- Acceptance criteria: met
- Known limitations: saving and deleting not yet tried in the desktop app
- Next dependency: owner check, then M04

## [2026-12-08] M04 slice 1: range edit model
- Repository: gtoadvisor
- Milestone: M04
- Status: COMPLETED
- Description: immutable edit history with painting, erasing, clearing, locks, undo/redo, preflop categories and suit filter.
- Files changed: src/core/ranges/editor.ts, tests/unit/range-editor.test.ts, docs/, CLAUDE.md
- Tests created: tests/unit/range-editor.test.ts (27)
- Tests executed: vitest (239 passed, one worker), eslint, tsc, vite build
- Acceptance criteria: AT-R2-1, AT-R2-2 (model level)
- Known limitations: no screen yet; built ranges cannot be saved (only imported ones); no score; M03 desktop check by the owner not recorded; Rust not touched
- Next dependency: M04 slice 2 (builder screen, keyboard painting)

## [2026-12-08] Repository housekeeping
- Repository: gtoadvisor
- Milestone: none
- Status: COMPLETED
- Description: GitHub milestones M00-M09 created (M00-M02 closed); CLAUDE.md no longer tracked; screenshots in the README.
- Files changed: .gitignore, README.md, docs/screenshots/, docs/IMPLEMENTATION_PLAN.md
- Tests created: none
- Tests executed: vitest from the parent folder with `--prefix` (239 passed)
- Acceptance criteria: not applicable
- Known limitations: screenshots show the web interface with sample data, not the desktop window; CLAUDE.md stays in the Git history
- Next dependency: M04 slice 2
