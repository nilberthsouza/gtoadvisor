import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import { TextArea } from "../../components/TextArea";
import { TextField } from "../../components/TextField";
import { POSITIONS } from "../../core/ranges/spot";
import type { ImportRequest } from "../../services/imported-strategy";

interface Props {
  open: boolean;
  /** Returns the problems found; none means the range was added. */
  onImport: (request: ImportRequest) => Promise<string[]>;
  onClose: () => void;
}

export function ImportDialog({ open, onImport, onClose }: Props) {
  return (
    <Dialog open={open} title="Import range" onClose={onClose}>
      {open && <ImportForm onImport={onImport} />}
    </Dialog>
  );
}

const EMPTY: ImportRequest = { name: "", position: "", stack: "", text: "" };

/** Mounted only while open, so each opening starts empty. */
function ImportForm({ onImport }: Pick<Props, "onImport">) {
  const [request, setRequest] = useState(EMPTY);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const field = (key: keyof ImportRequest) => ({
    value: request[key],
    onChange: (event: { target: { value: string } }) => {
      const { value } = event.target;
      setRequest((current) => ({ ...current, [key]: value }));
    },
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors(await onImport(request));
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
        <TextArea
          label="Range text"
          hint='One line per action, such as "Raise 2.5: AA,KK,AKs:0.5". Unlisted hands have no data.'
          spellCheck={false}
          {...field("text")}
        />
        {errors.length > 0 && (
          <div role="alert" className="alert">
            <p>The range was not imported.</p>
            <ul>
              {errors.slice(0, 5).map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
            {errors.length > 5 && <p>{`${errors.length - 5} more problems.`}</p>}
          </div>
        )}
        <p className="muted">Imported ranges are saved on this computer.</p>
        <div>
          <Button type="submit" variant="primary" disabled={saving}>
            Import
          </Button>
        </div>
      </Stack>
    </form>
  );
}
