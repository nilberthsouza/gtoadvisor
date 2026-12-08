import { invoke as tauriInvoke } from "@tauri-apps/api/core";

export interface DatabaseStatus {
  path: string;
  schemaVersion: number;
  integrityOk: boolean;
}

type Invoke = (command: string) => Promise<unknown>;

function isDatabaseStatus(value: unknown): value is DatabaseStatus {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.path === "string" &&
    typeof v.schemaVersion === "number" &&
    typeof v.integrityOk === "boolean"
  );
}

export async function getDatabaseStatus(invoke: Invoke = tauriInvoke): Promise<DatabaseStatus> {
  const result = await invoke("database_status");
  if (!isDatabaseStatus(result)) throw new Error("Invalid database status from backend");
  return result;
}
