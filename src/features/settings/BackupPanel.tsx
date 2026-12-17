import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Panel } from "../../components/Panel";
import { TextField } from "../../components/TextField";
import type { BackupClient } from "../../database/backup";

interface Props {
  client: BackupClient;
  /** The live database file, to suggest a backup name next to it. */
  databasePath: string;
  /** Called after a restore, so every screen reads the restored data. */
  onRestored: () => void;
}

export function BackupPanel({ client, databasePath, onRestored }: Props) {
  const [path, setPath] = useState(() => `${databasePath.replace(/\.db$/i, "")}-backup.db`);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (operation: () => Promise<void>, done: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await operation();
      setMessage({ text: done, failed: false });
      return true;
    } catch (error) {
      setMessage({ text: String(error), failed: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const target = path.trim();
  return (
    <Panel title="Backup and restore">
      <TextField
        label="Backup file"
        hint="Full path. A backup never overwrites an existing file."
        value={path}
        onChange={(event) => setPath(event.target.value)}
      />
      <div className="toolbar">
        <Button
          disabled={busy || target === ""}
          onClick={() => void run(() => client.backup(target), `Backup written to ${target}`)}
        >
          Back up
        </Button>
        <Button disabled={busy || target === ""} onClick={() => setConfirming(true)}>
          Restore from this file
        </Button>
      </div>
      {message && (
        <p role={message.failed ? "alert" : "status"} className={message.failed ? "alert" : ""}>
          {message.text}
        </p>
      )}
      <Dialog open={confirming} title="Restore database" onClose={() => setConfirming(false)}>
        <p>
          Replace all ranges, drills, sessions and saved runs with the contents of {target}? The
          current database is first copied next to it, ending in <code>.before-restore</code>.
        </p>
        <Button
          variant="primary"
          onClick={() => {
            setConfirming(false);
            void run(() => client.restore(target), "Database restored").then((restored) => {
              if (restored) onRestored();
            });
          }}
        >
          Restore
        </Button>
      </Dialog>
    </Panel>
  );
}
