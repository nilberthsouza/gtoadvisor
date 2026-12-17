# Acceptance tests

| ID | Criterion | Milestone | Automated by |
|---|---|---|---|
| A1 | Application starts locally | M00 | tests/acceptance/app-startup.test.tsx + manual launch |
| A2 | Database persists after restart | M00 | src-tauri/tests/database.rs |
| A3-A4 | Browse and filter solutions | M02 | tests/acceptance/solution-library.test.tsx + src-tauri/tests/solution_queries.rs |
| A5-A7 | View range, 169 accessible cells, select hands | M03 | tests/acceptance/range-viewer.test.tsx |
| AT-R2-4 | An exported range re-imports with the same weights | M03 | tests/unit/range-text.test.ts |
| A8-A10 | Paint, lock, undo/redo (AT-R2-1, AT-R2-2) | M04 | tests/acceptance/range-builder.test.tsx + tests/unit/range-editor.test.ts |
| A11 | Save built ranges | M04 | tests/acceptance/range-builder.test.tsx + tests/unit/built-strategy.test.ts (Rust test written, owner runs it) |
| A12-A16 | Create, tag, ALL/ANY filter, duplicate, export/import drills | M05 | tests/unit/drills.test.ts + tests/acceptance/drills.test.tsx |
| A17-A18 | Run a session, decisions recorded | M06 | pending |
| A19 | Inspect statistics | M07 | pending |
| A20 | Critical workflows keyboard-accessible | every UI milestone | tests/accessibility |
| I1-I10 | Engine integration (request, validation, progress, cancel, resume, persistence, version rejection, errors, mocks) | M08 | pending |

Documentation-derived tests (AT-R*) are listed in REFERENCE_DOCUMENTATION.md.

Derived for M06 (TRAINING_UI.md), written before implementation:

| ID | Criterion | Milestone | Automated by |
|---|---|---|---|
| AT-T1 | The same seed and configuration replay the same hand, including opponent actions | M06 | tests/unit/training/ (model level; screen later) |
| AT-T2 | A different hero action at a node reaches a different node; the run-out cards stay the same | M06 | tests/unit/training/ (model level; screen later) |
| AT-T3 | A node with no reference ends the hand and says so; later streets are not reached | M06 | tests/unit/training/ (model level; screen later) |
| AT-T4 | A combo with no data at a node is not scored | M06 | tests/unit/training/ (model level; screen later) |
| AT-T5 | Score and category follow the table in TRAINING_UI.md for fixture decisions | M06 | tests/unit/training/ (model level; screen later) |
| AT-T6 | The result panel names the reference, its origin and classification; no EV loss is shown without EV | M06 | pending |
| AT-T7 | Repeat hand and Try another action keep both paths in the review | M06 | tests/unit/training/ (model level; screen later) |
| AT-T8 | Pot and stacks are conserved from the first bet to the showdown | M06 | tests/unit/training/ (model level; screen later) |
