# CLAUDE.md

## Project
GTOAdvisor

## Purpose
Local-first desktop poker study platform: ranges, drills, training, statistics.

## Architecture
React UI -> typed clients -> Tauri commands -> SQLite (Rust only). Solver is the separate repo
gtoadvisor-engine, reached only through the versioned JSON contract.

## Stack
Tauri 2, React 19, TypeScript 6.0, Vite, rusqlite, Vitest, axe-core, ESLint 9.

## Rules
- Read the relevant documentation before implementation.
- Write acceptance tests before implementing features; run them before and after.
- Never skip regression tests: `npm run check`.
- Maintain accessibility.
- Update feature-log/FEATURES.md (append only).
- Preserve architectural boundaries.
- Never claim heuristic data is GTO.
- Do not introduce unauthorized proprietary assets.
- Never edit a released migration; add a new one.

## Documentation
docs/ (IMPLEMENTATION_PLAN, ARCHITECTURE, DATA_MODEL, BUSINESS_RULES, UI_SPECS, ACCESSIBILITY,
ACCEPTANCE_TESTS, ENGINE_INTEGRATION, REFERENCE_DOCUMENTATION, LEGAL_AND_IP), milestones/

## Current Milestone
M03 — Range viewer (in progress)

## Last Activity
2026-12-08: M03 slice 4 (saved ranges, position and stack selection, delete). Published to GitHub.
Lint, types, 212 UI tests, web build green locally; Rust is compiled and tested by CI.

## Next Activity
Confirm CI is green and owner check in the desktop app (import, restart, delete). Then close M03
and start M04, range builder (tests first).

## Next Task Complexity
COMPLEXA

## Git
Commits use the owner's identity only; no assistant co-author or contributor lines.
