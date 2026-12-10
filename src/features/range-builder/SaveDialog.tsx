import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import { TextField } from "../../components/TextField";
import { POSITIONS } from "../../core/ranges/spot";
import type { SaveRequest } from "../../services/built-strategy";

interface Props {
  open: boolean;
  /** Returns the problems found; none means the range was saved. */
  onSave: (request: SaveRequest) => Promise<string[]>;
  onClose: () => void;
}

export function SaveDialog({ open, onSave, onClose }: Props) {
  return (
    <Dialog open={open} title="Save range" onClose={onClose}>
      {open && <SaveForm onSave={onSave} />}
    </Dialog>
  );
}

const EMPTY: SaveRequest = { name: "", position: "", stack: "" };

/** Mounted only while open, so each opening starts empty. */
function SaveForm({ onSave }: Pick<Props, "onSave">) {
  const [request, setRequest] = useState(EMPTY);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const field = (key: keyof SaveRequest) => ({
    value: request[key],
    onChange: (event: { target: { value: string } }) => {
      const { value } = event.target;
      setRequest((current) => ({ ...current, [key]: value }));
    },
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors(await onSave(request));
    setSaving(false);
  };

  return (
    <form onSubmit={submit}>
      <Stack>
        <TextField label="Name" {...field("name")} />
        <Stack row>
          <Select
            label="Position"
            options={[
              { value: "", label: "Not specified" },
              ...POSITIONS.map((p) => ({ value: p, label: p })),
            ]}
            {...field("position")}
          />
          <TextField label="Stack (bb)" inputMode="decimal" {...field("stack")} />
        </Stack>
        {errors.length > 0 && (
          <div role="alert" className="alert">
            <p>The range was not saved.</p>
            <ul>
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}
        <p className="muted">Saved as a custom strategy on this computer. Locks are not saved.</p>
        <div>
          <Button type="submit" variant="primary" disabled={saving}>
            Save
          </Button>
        </div>
      </Stack>
    </form>
  );
}
