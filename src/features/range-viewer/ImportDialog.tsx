import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Stack } from "../../components/Stack";
import { TextArea } from "../../components/TextArea";
import { TextField } from "../../components/TextField";

interface Props {
  open: boolean;
  /** Returns the problems found; none means the range was added. */
  onImport: (name: string, text: string) => string[];
  onClose: () => void;
}

export function ImportDialog({ open, onImport, onClose }: Props) {
  return (
    <Dialog open={open} title="Import range" onClose={onClose}>
      {open && <ImportForm onImport={onImport} />}
    </Dialog>
  );
}

/** Mounted only while open, so each opening starts empty. */
function ImportForm({ onImport }: Pick<Props, "onImport">) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setErrors(onImport(name, text));
  };

  return (
    <form onSubmit={submit}>
      <Stack>
        <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} />
        <TextArea
          label="Range text"
          hint='One line per action, such as "Raise 2.5: AA,KK,AKs:0.5". Unlisted hands have no data.'
          value={text}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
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
        <p className="muted">Imported ranges are kept until you close the app.</p>
        <div>
          <Button type="submit" variant="primary">
            Import
          </Button>
        </div>
      </Stack>
    </form>
  );
}
