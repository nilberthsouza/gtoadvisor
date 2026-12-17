import { useState } from "react";
import { Button } from "../../components/Button";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { TextField } from "../../components/TextField";
import type { RngMode } from "../../core/training/rng";
import type { Setup } from "./session-store";

const MODES = [
  { value: "off" as RngMode, label: "Off" },
  { value: "high" as RngMode, label: "High" },
  { value: "low" as RngMode, label: "Low" },
];

interface Props {
  setup: Setup;
  onStart: (setup: Setup) => void;
  onCancel: () => void;
  onSaveDrill?: (name: string, setup: Setup) => Promise<void>;
}

export function SetupPanel({ setup, onStart, onCancel, onSaveDrill }: Props) {
  const [rng, setRng] = useState(setup.rng);
  const [seed, setSeed] = useState(setup.seed === null ? "" : String(setup.seed));
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [saved, setSaved] = useState("");

  const read = (): Setup | null => {
    const text = seed.trim();
    if (text !== "" && !(/^-?\d+$/.test(text) && Number.isSafeInteger(Number(text)))) {
      setError("Seed must be a whole number.");
      return null;
    }
    return { rng, seed: text === "" ? null : Number(text) };
  };

  const start = () => {
    const next = read();
    if (next) onStart(next);
  };

  const saveDrill = () => {
    const next = read();
    if (!next) return;
    if (name.trim() === "") return setError("A drill needs a name.");
    onSaveDrill!(name.trim(), next).then(
      () => setSaved(`Saved drill ${name.trim()}`),
      (reason) => setError(String(reason)),
    );
  };

  return (
    <fieldset className="panel setup" aria-label="Session setup">
      <ChoiceGroup legend="Opponent randomness" options={MODES} value={rng} onChange={setRng} />
      <p className="muted">
        Off: the opponent always takes its most frequent action. High and Low: it draws from the
        reference frequencies, High as they are and Low leaning to the likelier actions.
      </p>
      <TextField
        label="Seed"
        hint="Optional. The same seed deals the same hands."
        value={seed}
        inputMode="numeric"
        onChange={(event) => {
          setSeed(event.target.value);
          setError(null);
        }}
      />
      {onSaveDrill && (
        <div className="toolbar">
          <TextField label="Drill name" value={name} onChange={(e) => setName(e.target.value)} />
          <Button onClick={saveDrill}>Save as drill</Button>
          <span role="status">{saved}</span>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="toolbar">
        <Button variant="primary" onClick={start}>
          Start session
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </fieldset>
  );
}
