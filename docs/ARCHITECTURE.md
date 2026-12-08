# Architecture (gtoadvisor)

## Boundaries
- This repository owns the desktop app: UI, local data, training and statistics.
- Poker solving lives in `gtoadvisor-engine`. The only link is the versioned JSON contract
  (see ENGINE_INTEGRATION.md). No source dependency in either direction.

## Layers
    React UI (src/app, src/features, src/components)
      -> typed clients (src/database, later src/engine-client)
        -> Tauri commands (src-tauri/src/lib.rs)
          -> persistence (src-tauri/src/database.rs) -> SQLite
          -> engine process (M08)

## Decisions
| # | Decision | Reason |
|---|---|---|
| D1 | Tauri 2 + React 19 + Vite + TypeScript | Specification; small desktop footprint. |
| D2 | SQLite accessed only from Rust (rusqlite, bundled) | One place for transactions, migrations and integrity; no SQL in the UI. |
| D3 | Plain SQL migrations, versioned by `PRAGMA user_version` | Reviewable, no ORM. |
| D4 | IPC payloads are validated in TypeScript at the boundary | A wrong shape fails loudly. |
| D5 | TypeScript 6.0 and ESLint 9 | typescript-eslint does not support TS 7; eslint-plugin-jsx-a11y does not support ESLint 10. |
| D6 | State library (Zustand) added only when a feature needs it | No unused dependency. |
| D7 | All strategy data reaches the UI through `StrategyProvider` (src/services) | AI ranges can be replaced by solver output. Only the manual provider exists; AI, solver and imported providers come with their data sources. |

The database file is `gtoadvisor.db` in the OS app-data directory of the app identifier
`app.gtoadvisor.desktop`.
