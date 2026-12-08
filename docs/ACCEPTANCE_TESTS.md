# Acceptance tests

| ID | Criterion | Milestone | Automated by |
|---|---|---|---|
| A1 | Application starts locally | M00 | tests/acceptance/app-startup.test.tsx + manual launch |
| A2 | Database persists after restart | M00 | src-tauri/tests/database.rs |
| A3-A4 | Browse and filter solutions | M02 | tests/acceptance/solution-library.test.tsx + src-tauri/tests/solution_queries.rs |
| A5-A7 | View range, 169 accessible cells, select hands | M03 | tests/acceptance/range-viewer.test.tsx |
| AT-R2-4 | An exported range re-imports with the same weights | M03 | tests/unit/range-text.test.ts |
| A8-A11 | Paint, lock, undo/redo, save ranges | M04 | pending |
| A12-A16 | Create, tag, ALL/ANY filter, duplicate, export/import drills | M05 | pending |
| A17-A18 | Run a session, decisions recorded | M06 | pending |
| A19 | Inspect statistics | M07 | pending |
| A20 | Critical workflows keyboard-accessible | every UI milestone | tests/accessibility |
| I1-I10 | Engine integration (request, validation, progress, cancel, resume, persistence, version rejection, errors, mocks) | M08 | pending |

Documentation-derived tests (AT-R*) are listed in REFERENCE_DOCUMENTATION.md.
