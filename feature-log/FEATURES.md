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

## [2026-12-10] M04 slice 2: range builder screen
- Repository: gtoadvisor
- Milestone: M04
- Status: COMPLETED
- Description: Range Builder section with brush, paint/lock/unlock tools, suit filter, category buttons, undo/redo, confirmed clear, status announcements, lock markers in the matrix.
- Files changed: src/features/range-builder/, src/features/range-viewer/RangeMatrix.tsx, src/app/App.tsx, src/shortcuts/ (undo, redo and Ctrl+X available; radios and checkboxes no longer block shortcuts), src/styles/base.css, tests/, docs/, README.md, docs/screenshots/builder.png
- Tests created: tests/acceptance/range-builder.test.tsx (19); shortcut reference test updated (Undo available, Save planned)
- Tests executed: vitest (258 passed, one worker), eslint, tsc, vite build; layout checked in a screenshot at 1366x1000
- Acceptance criteria: A8, A9, A10; AT-R2-1, AT-R2-2 (screen level); keyboard painting
- Known limitations: built ranges cannot be saved or loaded yet (A11); one action at 100% per paint (no mixed frequencies); fixed actions; no drag painting; no evaluation or score; not tried in the desktop app; Rust untouched
- Next dependency: M04 slice 3 (save and load, mixed frequencies, sizes)

## [2026-12-10] M04 slice 3a: save built ranges
- Repository: gtoadvisor
- Milestone: M04
- Status: COMPLETED (Rust awaiting the owner's run)
- Description: "Save range" in the builder (name, position, stack) stores the range as User-created / Custom strategy; it appears in Study. The backend `save_range` now takes an origin (imported or user_created) and derives the classification. Locks are not saved.
- Files changed: src/services/built-strategy.ts, src/features/range-builder/ (SaveDialog, RangeBuilder), src/database/ranges.ts, src/app/App.tsx, src-tauri/src/ranges.rs, src-tauri/tests/ranges.rs, tests/, docs/ACCEPTANCE_TESTS.md, CLAUDE.md
- Tests created: 4 acceptance tests (A11), tests/unit/built-strategy.test.ts (3), 2 Rust tests
- Tests executed: vitest (265 passed, one worker), eslint, tsc; cargo not run here
- Acceptance criteria: A11 (create and save)
- Known limitations: no loading of a saved range back into the builder; no overwrite or rename; Ctrl+S still planned; Rust not compiled; not tried in the desktop app
- Next dependency: M04 slice 3b (sizes, mixed frequencies, load into the builder)

## [2026-12-10] M04 slice 3b: frequencies, sizes, loading
- Repository: gtoadvisor
- Milestone: M04
- Status: COMPLETED
- Description: Frequency (%) field paints the brush at that share and the rest as fold; "Add raise size" adds an undoable action at 0% in painted combos; "Load range" replaces the builder with a saved range (fresh history).
- Files changed: src/core/ranges/editor.ts (addAction), src/features/range-builder/ (RangeBuilder, LoadDialog), tests/unit/range-editor.test.ts, tests/acceptance/range-builder.test.tsx, CLAUDE.md
- Tests created: 3 unit (addAction), 6 acceptance
- Tests executed: vitest (274 passed, one worker), eslint, tsc, vite build; cargo not run here
- Acceptance criteria: A8, A11 (load); mixed frequencies
- Known limitations: only raise sizes can be added (no bet/check/all-in, no removing or renaming actions); the rest of a mix always goes to fold; loaded ranges save as new custom strategies (no overwrite); locks not saved; not tried in the desktop app
- Next dependency: M04 slice 4 (export, evaluation, comparison, statistics)

## [2026-12-10] M04 slice 4: export and evaluation
- Repository: gtoadvisor
- Milestone: M04
- Status: COMPLETED
- Description: "Export range" shows and copies the built range as text; "Evaluate" compares it with a provided or saved reference and shows frequency similarity, the per-hand differences and the reference's origin and classification. Comparison now reports similarity.
- Files changed: src/core/ranges/compare.ts, src/features/range-builder/ (EvaluatePanel, RangeBuilder), src/features/range-viewer/Comparison.tsx, src/app/App.tsx, tests/, docs/BUSINESS_RULES.md, CLAUDE.md
- Tests created: 2 unit (similarity), 4 acceptance
- Tests executed: vitest (280 passed, one worker), eslint, tsc, vite build; cargo not run here
- Acceptance criteria: "evaluation names the reference type"; export
- Known limitations: no opponent view; no drag painting; Ctrl+S still planned; normalising is implicit (mixes are always normalised); no EV or accuracy metric; Rust from slice 3a not compiled; not tried in the desktop app; README screenshot not refreshed
- Next dependency: close M04 after the owner's checks

## [2026-12-10] M04: Ctrl+S and builder screenshot
- Repository: gtoadvisor
- Milestone: M04
- Status: COMPLETED
- Description: Ctrl+S opens the save dialog in the builder (also while typing); with an empty range it says there is nothing to save. The shortcut reference lists Save as Available. README builder screenshot now shows a mixed range, locks and an evaluation. Everything left out of the builder was filed as GitHub issues 1-10 in milestone M04.
- Files changed: src/shortcuts/commands.ts, src/features/range-builder/RangeBuilder.tsx, tests/acceptance/range-builder.test.tsx, tests/acceptance/shortcuts.test.tsx, README.md, docs/screenshots/builder.png, CLAUDE.md
- Tests created: 3 acceptance (Ctrl+S)
- Tests executed: vitest (283 passed, one worker), eslint, tsc, vite build
- Acceptance criteria: save shortcut
- Known limitations: Ctrl+S works only in the builder; screenshot is the web interface with sample data and the storage error line hidden; see issues 1-10
- Next dependency: owner checks (issue 9)

## [2026-12-10] Training UI definition and plan deviations
- Repository: gtoadvisor
- Milestone: M06 (planning)
- Status: COMPLETED (documentation only)
- Description: UI of the trainer (table, hand result panel, review, session setup), score and move categories (proposed), multi-path postflop hand tree, deviations from the plan. Based on the owner's prototype and screenshots, used as visual reference only.
- Files changed: docs/TRAINING_UI.md, docs/IMPLEMENTATION_PLAN.md, docs/BUSINESS_RULES.md, docs/ACCEPTANCE_TESTS.md, docs/UI_SPECS.md, milestones/M06-training-mode.md, CLAUDE.md
- Tests created: none (AT-T1..T8 listed as pending)
- Tests executed: none
- Acceptance criteria: not applicable
- Known limitations: thresholds and deviations await the owner; postflop references need engine contract changes (engine issues 1-2); DATA_MODEL.md not yet reviewed for the decision rows
- Next dependency: owner confirmation, then M06 slice a

## [2026-12-10] M06 slice a: training core
- Repository: gtoadvisor
- Milestone: M06
- Status: COMPLETED
- Description: pure model of a trainer hand: cards and canonical combos, seeded rolls and shuffles, High/Low/off action picking, reference score and categories (confirmed thresholds), heads-up betting with chip conservation, a hand tree where the opponent plays from a node strategy provider, hero decisions scored and recorded, branching back to a decision, per-street summary.
- Files changed: src/core/training/ (cards, provider, rng, score, betting, hand), tests/unit/training/ (3 files), tests/training-fixtures.ts, docs/BUSINESS_RULES.md, docs/ACCEPTANCE_TESTS.md, CLAUDE.md
- Tests created: 41 (rng and score 13, betting 15, hand 13)
- Tests executed: vitest (training files), eslint, tsc
- Acceptance criteria: AT-T1, AT-T2, AT-T3, AT-T4, AT-T5, AT-T7, AT-T8 at model level; AT-R3-1, AT-R3-2
- Known limitations: heads-up only, no minimum-raise rule; showdown has no winner yet (evaluator is issue 14); one sample tree; no UI, no persistence; grouped scoring by action kind only; Street and Spot starts take a ready start node
- Next dependency: M06 slice b (table UI)

## [2026-12-10] M06 slice b: practice table
- Repository: gtoadvisor
- Milestone: M06
- Status: COMPLETED
- Description: Practice section plays a hand on a table: six seats, spot title, pot, board, hero cards, face-down opponent cards, the actions of the node (a call says its cost), opponent actions announced in a status line, a hidden text summary of the table, focus moving to the first action after each decision (not on opening), a minimal hand-over panel with Next hand and Repeat hand. References come from an illustrative sample tree (flop and turn) labelled Sample and not solver output; beyond the turn the hand ends with no reference.
- Files changed: src/features/training/ (Table, PlayingCard, PracticeView, format, practice-config), src/services/sample-tree.ts, src/app/App.tsx (Practice section, trainerSeed), src/styles/tokens.css (four-color deck), src/styles/base.css, tests/acceptance/practice-table.test.tsx, tests/unit/sample-tree.test.ts, tests/unit/tokens.test.ts, README.md, docs/screenshots/practice.png, CLAUDE.md
- Tests created: 10 acceptance, 14 unit (sample tree), 1 token contrast
- Tests executed: vitest (346 passed, one worker), eslint, tsc, vite build; layout in headless Edge at 1366x768 and 1024x700
- Acceptance criteria: AT-T1, AT-T3, AT-T8 at screen level; table accessibility (axe)
- Known limitations: no result panel, score or review yet (slice c); no showdown winner (issue 14); no keyboard shortcuts for actions (issue 19); no persistence; heads-up only; sample frequencies follow a hand-strength rule; contrast not measured in jsdom
- Next dependency: M06 slice c (result panel and review)
- Incident: a CSS replacement of mine matched the data-table `.table` rule and deleted about 260 lines of base.css. Rebuilt from git HEAD plus the builder's missing rules (`.matrix-lock`, `.lock-all`, `.lock-some`, `.choice > span`); the Practice class is now `.practice-table`. The builder screenshot checks out against the earlier one; the lock frame styling is reconstructed.

## [2026-12-10] M06 slice c: hand result, review, branches
- Repository: gtoadvisor
- Milestone: M06
- Status: COMPLETED
- Description: End of hand shows a Hand result panel: Reference score meter (percentage as text), move label with symbol, one badge per street with a word state, the reference name and type, "EV loss: not available". A hand without scored decisions says NO SCORE, never 0%. Review steps through decisions (buttons and arrow keys) showing board, pot, reference mix, choice and score. Try another action returns to a decision keeping the cards; every finished path stays reviewable as Path 1..n.
- Files changed: src/features/training/ (ResultPanel, ReviewPanel, ScoreRing, PracticeView, format), src/core/training/hand.ts (decision keeps its actions), src/styles, tests
- Tests created: tests/acceptance/practice-result.test.tsx (11), tests/unit/result-panel.test.tsx, decision record test
- Tests executed: vitest 359 passed (one worker), eslint, tsc, build; layout checked in headless Edge
- Acceptance criteria: AT-T6, AT-T7 at screen level
- Known limitations: no persistence of sessions; showdown winner not computed; sample frequencies only
- Next dependency: M06 persistence and setup

## [2026-12-11] M06 slice d: session setup and history
- Repository: gtoadvisor
- Milestone: M06
- Status: COMPLETED (device storage; database storage open)
- Description: Practice has a Session setup panel: opponent randomness (Off, High, Low) and an optional whole-number seed, validated, remembered on the device; Start session begins a new session with it. The toolbar shows the hand, seed and randomness so a session can be reproduced. Each finished hand path is recorded once in a history (hands, average reference score over scored hands, last ten hands, Clear history). Unscored hands count as played but not in the average.
- Files changed: src/features/training/ (session-store, SetupPanel, HistoryPanel, PracticeView, practice-config), src/styles/base.css, tests
- Tests created: tests/unit/training/session-store.test.ts (9), tests/acceptance/practice-setup.test.tsx (7)
- Tests executed: vitest 375 passed (one worker), eslint, tsc, build
- Known limitations: setup and history live in localStorage, not SQLite, so they are not a source for statistics (BR-7); the database tables are issue 18. Spot, mode, difficulty and board selection from the setup design are not built; only the sample spot exists.
- Next dependency: issue 18 (migration, Rust commands, client)

## [2026-12-12] M04: rectangle painting and builder accessibility tests
- Repository: gtoadvisor
- Milestone: M04
- Status: COMPLETED (issue 2 done; issue 8 automated part done, manual pass open)
- Description: dragging across the matrix, or Shift+arrows then Enter or Space, paints the whole rectangle as one undo step; locked combos hold; the status line announces the count; Escape cancels; a dashed frame (not colour alone) shows the pending rectangle. A plain click still paints one hand. Study keeps one-hand selection. axe now also runs with the save, export, clear and load dialogs and the evaluation panel open.
- Files changed: src/features/range-viewer/RangeMatrix.tsx, src/features/range-builder/RangeBuilder.tsx, src/styles/base.css, tests/acceptance/range-builder.test.tsx, docs/ACCESSIBILITY.md
- Tests created: 5 rectangle tests, 2 axe tests (383 total)
- Tests executed: eslint, tsc, vitest (382 passed)
- Acceptance criteria: a drag over several cells is one undo step; locked combos hold; announced in the status line
- Known limitations: rectangle only (no free-form path); touch drag untested; screen reader pass pending
- Next dependency: issues 6 and 7


## [2026-12-13] M04: builder leftovers (issues 1, 3, 4, 5, 6, 7)
- Repository: gtoadvisor
- Milestone: M04
- Status: PARTIAL (code done; Rust not compiled here; owner checks 8, 9, 32 open)
- Description: add, resize and remove actions; choose where the rest of a mix goes; save over, rename and delete saved ranges; locks are saved; position and stack warning in evaluation; statistics panel; read-only opponent view. Normalise documented as unnecessary (issue 3).
- Files changed: src/features/range-builder/*, src/features/range-viewer/{RangeMatrix,RangeSummary,HandDetail}.tsx, src/core/ranges/{editor,spot}.ts, src/database/ranges.ts, src/services/strategy-provider.ts, src-tauri/src/{ranges,lib}.rs, docs
- Tests created: tests/unit/range-leftovers.test.ts, tests/acceptance/range-builder-leftovers.test.tsx, 2 Rust tests in src-tauri/tests/ranges.rs
- Tests executed: eslint, tsc, vitest (400 passed), vite build, cargo fmt --check
- Acceptance criteria: each action edit is one undo step; locked combos hold; imported ranges are never overwritten
- Known limitations: the reference cannot come from the Solutions library, which stores no ranges (issue 6); cargo test and the desktop app not run
- Next dependency: owner runs `npm run test:rust` and the desktop checks

## [2026-12-16] M06: showdown evaluator and pot settlement (issue 14)
- Repository: gtoadvisor
- Milestone: M06
- Status: COMPLETE
- Description: 5 to 7 card hand evaluator (categories, kickers, wheel, best five of seven), showdown settlement with exact split pots in bb (no odd chips), used by the hand terminal and shown in the practice result line. No EV is derived (BR-6).
- Files changed: src/core/training/showdown.ts (new), src/core/training/hand.ts (showdownOf), src/features/training/PracticeView.tsx
- Tests created: tests/unit/training/showdown.test.ts (16)
- Tests executed: eslint, tsc, vitest training suites (95 passed)
- Acceptance criteria: higher category wins, kickers decide, equal hands split the pot, chips are conserved
- Known limitations: side pots do not exist heads-up with equal stacks committed; pot is split in fractional bb
- Next dependency: issue 18 (SQLite persistence, Rust tests the owner runs), issue 19/20 shortcuts

## [2026-12-16] M06: trainer keyboard shortcuts (issue 20, keys part)
- Repository: gtoadvisor
- Milestone: M06
- Status: PARTIAL (keys done; manual screen reader pass noted for the owner)
- Description: F X C B R A answer the decision, N next hand, Shift+R repeat, Space opens the review; every action button carries aria-keyshortcuts; keys follow the single-key preference and yield to typing and dialogs. A key with no matching action falls through (F still toggles focus mode).
- Files changed: src/features/training/PracticeView.tsx
- Tests created: tests/acceptance/practice-keys.test.tsx (4)
- Tests executed: eslint, tsc, vitest (420 passed)
- Known limitations: B and R pick the first bet or raise size when several exist; screen reader pass not done
- Next dependency: issue 18 (SQLite persistence)

## [2026-12-16] M06: training persistence in SQLite (issue 18)
- Repository: gtoadvisor
- Milestone: M06
- Status: PARTIAL (code and tests written; Rust never compiled in a Claude session; owner runs `npm run test:rust`)
- Description: migration 0004 (hand number, branch, sequence, node path, score on training_decisions; decisions immutable); Rust commands start_training_session, record_training_decision, finish_training_session, open_training_session; TS client; the trainer records every hero decision in order, shows an alert when a write fails, and offers "Resume saved session" which replays the newest hand from the seed and the stored actions. Session configuration snapshot stays immutable (BR-8).
- Files changed: src-tauri/migrations/0004_training_decisions.sql, src-tauri/src/{training,lib,database}.rs, src/database/training.ts, src/app/App.tsx, src/features/training/PracticeView.tsx
- Tests created: src-tauri/tests/training.rs (8, not run), tests/unit/training-client.test.ts (4), tests/acceptance/practice-persistence.test.tsx (4)
- Tests executed: eslint, tsc, vitest (428 passed), cargo fmt --check
- Known limitations: resume restores the newest hand's last branch only, not earlier branches or the history; sessions are finished only when a new session starts; the history panel and statistics still read localStorage
- Next dependency: owner runs `npm run test:rust` and a desktop check (play, close, reopen, resume)

## [2026-12-16] M08 slice a: engine client (issue 26)
- Repository: gtoadvisor
- Milestone: M08
- Status: PARTIAL (client, validation and mock done; Rust process runner never compiled; no UI yet)
- Description: contract 1.x schemas copied; every engine line validated; solve and estimate client with progress, batch items and cancel; mock engine; `engine_run` Tauri command spawning the engine process.
- Files changed: src/engine-client/*, src-tauri/src/{engine,lib}.rs, docs/ENGINE_INTEGRATION.md
- Tests created: tests/unit/engine-{messages,client,tauri}.test.ts (25), src-tauri/tests/engine.rs (3, not run; one runs the real engine only when GTOADVISOR_ENGINE is set)
- Tests executed: eslint, tsc, vitest engine suites (25 passed), cargo fmt
- Known limitations: results are not stored yet; no live progress (engine returns all lines at the end); engine is found by env var or PATH
- Next dependency: issue 27 solve form; issue 29 persistence and jobs; owner decides how the engine is bundled

## [2026-12-16] M08 slice b: postflop solve form (issue 27)
- Repository: gtoadvisor
- Milestone: M08
- Status: PARTIAL (form, estimate and run done; results not saved, no jobs; depends on the Rust runner the owner compiles)
- Description: the Analyze section builds a postflop solve request: presets (small, standard, large, geometric × SRP, 3-bet, 4-bet, mirroring the engine), board, pot, stack, rake, bet and raise sizes, max aggressions, ranges chosen from the built-in and saved ones (weight = how often the hand does not fold), iterations, seed, target exploitability and memory budget. "Estimate size" runs the dry run and shows nodes and memory; "Solve" shows progress, cancel, and a result summary that never calls a run converged unless the engine says so.
- Files changed: src/engine-client/{solve-request,index}.ts, src/features/analyze/AnalyzeView.tsx, src/app/App.tsx
- Tests created: tests/unit/solve-request.test.ts (17), tests/acceptance/analyze-solve.test.tsx (8, with axe)
- Tests executed: eslint, tsc, vitest (478 passed)
- Known limitations: one size set for every street and both players; BTN vs BB only; the result is shown, not stored or inspectable by node (issue 29, 30); the engine only runs in the desktop app and needs GTOADVISOR_ENGINE or the PATH
- Next dependency: issue 29 (store results with job, algorithm, version, seed, iterations; history)

## [2026-12-16] M08 slice c: store solver runs and history (issue 29, part)
- Repository: gtoadvisor
- Milestone: M08
- Status: PARTIAL (storage and history done; Rust never compiled; process management, re-attach and resume wait for engine M09, which does not implement status, pause, resume or cancel yet)
- Description: migration 0005; a finished run is saved automatically as a solution (local_simulation / solver_output) with its job (request), result metadata (algorithm, version, iterations, seed, time, convergence) and strategies (BR-2, BR-3). Partial stays partial and is never converged; only cfr, cfr_plus and dcfr results are stored (a mock is refused, in the client and in Rust). Saving again replaces the run. The Analyze section lists saved runs, opens one (no engine call) and deletes one; the runs also show in the Solutions library.
- Files changed: src-tauri/migrations/0005_solver_runs.sql, src-tauri/src/{solver_runs,lib,database}.rs, src/database/solver-runs.ts, src/features/analyze/AnalyzeView.tsx, src/app/App.tsx, src/engine-client/mock.ts
- Tests created: src-tauri/tests/solver_runs.rs (7, not run), tests/unit/solver-runs-client.test.ts (3), tests/acceptance/analyze-history.test.tsx (6)
- Tests executed: eslint, tsc, vitest (487 passed), cargo fmt --check
- Known limitations: strategies are stored in the database (data_path 'embedded'), not in files; cancel only stops waiting for the engine process answer, it does not stop the process; no pause or resume; a cancelled job of a partial run is stored as 'cancelled'
- Next dependency: engine M09 (jobs, checkpoints) for re-attach, cancel and resume; issue 30 (comparison)

## [2026-12-16] M08 slice d: compare saved solver runs (issue 30)
- Repository: gtoadvisor
- Milestone: M08
- Status: COMPLETE for what the engine delivers today (strategy and per-action EV by node path; engine issue 35 is closed)
- Description: pick two saved runs in Analyze and compare them. The panel lists what differs in the setup (board, pot, stack, rake, bet sizes, range sizes, algorithm, iterations, seed), flags partial, not converged and unknown-convergence runs, and compares strategies hand by hand on the nodes both runs reach (mean of half the summed frequency differences, hands weighted equally), with per-action means and the nodes only one run reaches. EV difference (B minus A) appears only where both runs computed EV; otherwise it says so. Nodes with different actions are listed but not given a difference (BR-6).
- Files changed: src/engine-client/compare-runs.ts, src/features/analyze/AnalyzeView.tsx
- Tests created: tests/unit/compare-runs.test.ts (9), tests/acceptance/analyze-compare.test.tsx (4, with axe)
- Tests executed: eslint, tsc, vitest (500 passed)
- Known limitations: no weighting by range or reach probability, so the figure is a hand-by-hand distance and not an EV loss; the table shows the 50 most different nodes; runs whose EV was not requested (`ev: true`) show no EV; comparison of a run with a mock or heuristic strategy is not offered (only solver runs are stored)
- Next dependency: none for M08 slice d; engine M09 for jobs

## [2026-12-17] M08 slice e: batch solves and EV on the first decisions (issues 28, 30)
- Repository: gtoadvisor
- Milestone: M08
- Status: COMPLETE (checked against a prebuilt engine binary; the desktop app still not run)
- Description: the Analyze form solves a list of boards or sweeps the effective stack or the rake; each item is stored as its own run, with the single request that reproduces it, and a failed item does not stop the rest. A checkbox (on by default) asks for EV at the first decision, after a check and after each bet size, so saved runs can be compared on EV; with it on, other nodes are not reported.
- Files changed: src/engine-client/solve-request.ts, src/features/analyze/AnalyzeView.tsx
- Tests created: cases in tests/unit/solve-request.test.ts and tests/acceptance/analyze-solve.test.tsx; tests/integration/engine-real.test.ts (5, runs only with GTOADVISOR_ENGINE)
- Tests executed: eslint, tsc, vitest (512 passed, 5 skipped), real engine integration (5 passed)
- Known limitations: no sweep of bet sizes (`streets`) or random boards by count; the dry run of a boards batch examines only the first board
- Next dependency: owner desktop checks; engine M09 for jobs

## 2026-12-17 M04 leftovers
- Range Builder evaluation offers saved solver runs (first decision) as references, labelled as solver output with their convergence (issue 6).
- `npm run screenshots` regenerates docs/screenshots with headless Edge and sample data (issue 10).
- Lock frame redrawn in two tones so it shows on painted and no-data cells; verified in the browser (issue 32). EV checkbox in Analyze no longer drawn as a chip.

## 2026-12-17 M05 Drills management
- Drills section: create, edit, duplicate, delete (confirmed), reorder, tags with colors, ALL/ANY filter, sort, search, play (issue 23).
- "Save as drill" in the session setup; sessions record the drill they played (issue 24). The configuration holds what the trainer can vary today: spot, randomness, seed.
- Versioned JSON export and import; database backup and restore in Settings > Storage (issue 25).

## [2026-12-17] Releases site for GitHub Pages
- Repository: gtoadvisor
- Status: published through GitHub Pages
- Description: static site in pt-BR with a releases page, Advisor, Engine, Contribua (maturity, test coverage and compatibility tables) and a blog with five guides for each project.
- Files changed: site/*, .github/workflows/pages.yml
- Tests executed: build, eslint on site/, local links, 375 px overflow and images on all pages
- Known limitations: no GitHub release exists yet; the maturity levels are a manual assessment

## [2026-12-17] Engine autodetection and starter pack
- Repository: gtoadvisor
- Status: built; the Rust search compiles and runs only in CI, the desktop window is not checked by hand
- Description: the app finds the engine by itself and offers an editable set of postflop solves that runs on command, skipping what exceeds the memory budget.
- Files changed: src-tauri/src/{engine,lib}.rs, src/engine-client/{locate,starter-pack}.ts, src/features/analyze/{StarterPack,AnalyzeView}.tsx, src/app/App.tsx, site, docs
- Tests created: tests/unit/starter-pack.test.ts, tests/acceptance/starter-pack.test.tsx, two in src-tauri/tests/engine.rs
- Tests executed: eslint, tsc, vitest (542 passed), rustfmt; the whole default pack against the real engine (6 of 6 spots)

## 2026-12-17 Release workflow
- A `v*` tag builds the Windows installers and attaches them to a draft release (.github/workflows/release.yml); README has the steps. No release has been tagged or published.

## 2026-12-17: preflop line and flop in Study
- Status: built; checked in the browser dev server, not in the desktop window
- Description: Study opens on a 6-max, 100 bb action line (every seat, up to the 4-bet), with a flop picker and check/bet/raise on the flop. Strategies are illustrative samples, not solver output. The former viewer is the "My ranges" tab. Turn, river and all-in are not modelled.
- Files changed: src/core/ranges/{preflop-line,flop-line}.ts, src/services/{preflop-samples,flop-samples}.ts, src/features/range-viewer/{PreflopStudy,FlopPicker}.tsx, src/app/App.tsx, src/styles/base.css
- Tests created: tests/acceptance/preflop-line.test.tsx; four suites now open the "My ranges" tab
- Tests executed: eslint, tsc, vitest

## 2026-12-17: solver on the flop of Study
- Status: built; request and line checked against the real engine, the desktop window not checked by hand
- Description: with two players on the flop, "Solve this flop" solves the spot of the line (positions, pot, stack, arriving ranges from the preflop samples), saves it as a solver run and shows it. Saved runs of the same board, pot and stack are offered too.
- Files changed: src/services/{flop-solver,solver-reference}.ts, src/features/range-viewer/{PreflopStudy.tsx,useFlopSolver.ts}, src/app/App.tsx
- Tests created: tests/acceptance/preflop-solver.test.tsx; one case in tests/integration/engine-real.test.ts
- Tests executed: eslint, tsc, vitest, build, the new case against the real engine

## 2026-12-19: Table motion
CSS-only transitions on the training table: dealt and revealed cards, bets, pot, acting seat, result and score ring. All off under prefers-reduced-motion. Tests: tests/unit/table-motion.test.ts and the practice acceptance tests (38 passing). Not yet checked visually.

- 2026-12-28 Value net v0.4 bundled with the installer and callable from Rust (`value_net_status`, `value_net_predict`); engine pinned in `engine.ref`. Analyze panel "River value net (approximate)" shows range values on a river spot. Tests: tests/unit/value-net.test.ts, tests/acceptance/value-net.test.tsx, Rust value_net tests.

- 2026-12-28 Fix: the engine no longer opens a console window on Windows (CREATE_NO_WINDOW in src-tauri/src/engine.rs). Found by running the installed app.

- 2026-12-28 Releases site (GitHub Pages): Blog now lists three step-by-step guides with screenshots (pre-flop ranges, post-flop engine, value net) and a post on how the poker value net was built. Source in site/src/posts (guias-*, valuenet-*), images in site/src/img. Built and checked locally; not yet pushed, so not yet live.
