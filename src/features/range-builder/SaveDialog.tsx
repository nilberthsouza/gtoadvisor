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
  onSave: (request: SaveRequest, overwrite: boolean) => Promise<string[]>;
  /** The saved range that can be overwritten, as it was saved; null when there is none. */
  saved: SaveRequest | null;
  onClose: () => void;
}

export function SaveDialog({ open, onSave, saved, onClose }: Props) {
  return (
    <Dialog open={open} title="Save range" onClose={onClose}>
      {open && <SaveForm onSave={onSave} saved={saved} />}
    </Dialog>
  );
}

const EMPTY: SaveRequest = { name: "", position: "", stack: "" };

/** Mounted only while open, so each opening starts from the saved range or empty. */
function SaveForm({ onSave, saved }: Pick<Props, "onSave" | "saved">) {
  const [request, setRequest] = useState(saved ?? EMPTY);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const field = (key: keyof SaveRequest) => ({
    value: request[key],
    onChange: (event: { target: { value: string } }) => {
      const { value } = event.target;
      setRequest((current) => ({ ...current, [key]: value }));
    },
  });

  const send = async (overwrite: boolean) => {
    setSaving(true);
    setErrors(await onSave(request, overwrite));
    setSaving(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(saved !== null);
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
        <p className="muted">Saved as a custom strategy on this computer, with its locks.</p>
        <Stack row>
          <Button type="submit" variant="primary" disabled={saving}>
            {saved ? "Save changes" : "Save"}
          </Button>
          {saved && (
            <Button disabled={saving} onClick={() => void send(false)}>
              Save as new
            </Button>
          )}
        </Stack>
      </Stack>
    </form>
  );
}
