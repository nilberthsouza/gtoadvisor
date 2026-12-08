import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";

interface Props {
  open: boolean;
  name: string;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

/** BR-10: deleting asks first. */
export function DeleteDialog({ open, name, onDelete, onClose }: Props) {
  return (
    <Dialog open={open} title="Delete range" onClose={onClose}>
      {open && <Confirmation name={name} onDelete={onDelete} />}
    </Dialog>
  );
}

function Confirmation({ name, onDelete }: Pick<Props, "name" | "onDelete">) {
  const [error, setError] = useState("");

  const confirm = () => onDelete().catch((reason: unknown) => setError(String(reason)));

  return (
    <>
      <p>{`Delete "${name}"? This cannot be undone.`}</p>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      <Button variant="primary" onClick={confirm}>
        Delete
      </Button>
    </>
  );
}
