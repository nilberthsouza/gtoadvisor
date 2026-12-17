import { invoke as tauriInvoke } from "@tauri-apps/api/core";

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

export interface BackupClient {
  /** Writes a copy of the database to a new file; an existing file is never overwritten. */
  backup: (path: string) => Promise<void>;
  /** Replaces all data with the backup, after validating it. */
  restore: (path: string) => Promise<void>;
}

export function createBackupClient(invoke: Invoke = tauriInvoke): BackupClient {
  return {
    async backup(path) {
      await invoke("backup_database", { path });
    },
    async restore(path) {
      await invoke("restore_database", { path });
    },
  };
}

export const backupClient: BackupClient = createBackupClient();
