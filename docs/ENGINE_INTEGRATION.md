# Engine integration

The contract is owned by `gtoadvisor-engine`: `docs/API_CONTRACT.md` and `contract/v1/*.json`.
This app will keep a copy of the schemas under `src/engine-client/contract/` at M08 and test
that example payloads validate. Contract version in use: **1.0 (draft, not implemented)**.

Rules for this side:
- Talk to the engine only through the contract; never read solver internal files.
- Reject a response whose major schema version differs.
- A result is "converged" only if `convergence.status` says so.
- Persist job id, configuration, algorithm, version, seed and iterations with every result.
- Until M08 the app works with fixtures, manual ranges and provisional strategies.
