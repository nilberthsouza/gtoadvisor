import { useEffect, useState } from "react";
import type { DatabaseStatus } from "../database/client";

export type StorageState =
  | { kind: "loading" }
  | { kind: "ready"; status: DatabaseStatus }
  | { kind: "error"; message: string };

export function useStorageStatus(loadStatus: () => Promise<DatabaseStatus>): StorageState {
  const [state, setState] = useState<StorageState>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    loadStatus().then(
      (status) => {
        if (!active) return;
        setState(
          status.integrityOk
            ? { kind: "ready", status }
            : { kind: "error", message: `Database integrity check failed: ${status.path}` },
        );
      },
      (error: unknown) => {
        if (active) setState({ kind: "error", message: String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [loadStatus]);

  return state;
}
