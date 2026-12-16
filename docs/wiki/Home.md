# GTOAdvisor

Local-first desktop app for studying poker: ranges, training, statistics and, with the separate
[GTOAdvisor Engine](https://github.com/nilberthsouza/gtoadvisor-engine/wiki), a solver. Built with
Tauri 2, React 19, TypeScript, Vite and SQLite (Rust side only).

## Pages
- [Training mode](Training-mode): the practice table, scoring, showdown, keyboard, saved sessions
- [Solver integration](Solver-integration): the Analyze section, requests, saved runs, comparison
- [Storage and migrations](Storage-and-migrations): the database, its versions and the Rust commands
- [Owner checks](Owner-checks): what only a person at the desktop can verify

## Status (2026-12-16)

| Milestone | State |
|---|---|
| M00 to M02: foundation, solution library | done |
| M03 range viewer, M04 range builder | built; waiting for the owner's desktop checks (issues 8, 9, 32) |
| M05 drills | not started |
| M06 training | table, scoring, review, setup, history, showdown, keyboard and SQLite persistence built; history still reads localStorage |
| M07 statistics | not started |
| M08 engine integration | client, solve form, saved runs and comparison built; jobs, cancel and resume wait for engine M09; batch UI (issue 28) open |
| M09 advanced analysis | not started |

## Rules the app keeps
- Only solver output may be called a solver solution; nothing heuristic is called GTO (BR-2).
- A partial result is always labelled partial and is never converged (BR-3).
- EV is shown only when it comes from a reliable source and is never estimated (BR-6).
- The engine is reached only through the versioned JSON contract.

## What is not verified
The Rust side (SQLite commands, the engine process runner) was written and formatted but never
compiled in the sessions that wrote it. The owner runs `npm run test:rust` and the desktop checks;
see [Owner checks](Owner-checks). The front end has 500 passing tests (Vitest, with axe for
accessibility).
