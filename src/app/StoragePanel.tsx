import { Panel } from "../components/Panel";
import type { StorageState } from "./useStorageStatus";

export function StoragePanel({ state }: { state: StorageState }) {
  return (
    <Panel title="Local storage">
      {/* Failures are announced by the shell on every section. */}
      {state.kind === "error" ? (
        <p>Database unavailable</p>
      ) : (
        <p role="status">{state.kind === "loading" ? "Opening database…" : "Database ready"}</p>
      )}
      {state.kind === "ready" && (
        <dl>
          <dt>Schema version</dt>
          <dd>{state.status.schemaVersion}</dd>
          <dt>File</dt>
          <dd>{state.status.path}</dd>
        </dl>
      )}
    </Panel>
  );
}
