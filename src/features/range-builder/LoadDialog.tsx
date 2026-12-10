import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Select } from "../../components/Select";
import type { RangeClient } from "../../database/ranges";
import type { LoadedStrategy } from "../../services/strategy-provider";

interface Props {
  open: boolean;
  ranges: RangeClient;
  onLoad: (range: LoadedStrategy) => void;
  onClose: () => void;
}

export function LoadDialog({ open, ranges, onLoad, onClose }: Props) {
  return (
    <Dialog open={open} title="Load range" onClose={onClose}>
      {open && <LoadForm ranges={ranges} onLoad={onLoad} />}
    </Dialog>
  );
}

/** Mounted only while open, so each opening reads the saved ranges again. */
function LoadForm({ ranges, onLoad }: Pick<Props, "ranges" | "onLoad">) {
  const [saved, setSaved] = useState<LoadedStrategy[] | null>(null);
  const [chosen, setChosen] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let active = true;
    ranges.list().then(
      ({ strategies }) => {
        if (!active) return;
        setSaved(strategies);
        setChosen(strategies[0]?.id ?? "");
      },
      (reason: unknown) => {
        if (!active) return;
        setSaved([]);
        setProblem(`Could not read the saved ranges: ${String(reason)}`);
      },
    );
    return () => {
      active = false;
    };
  }, [ranges]);

  if (saved === null) return <p role="status">Loading saved ranges…</p>;
  const range = saved.find(({ id }) => id === chosen);
  return (
    <>
      {problem !== "" && (
        <p role="alert" className="alert">
          {problem}
        </p>
      )}
      {saved.length === 0 ? (
        <p>No saved ranges yet.</p>
      ) : (
        <>
          <Select
            label="Saved range"
            options={saved.map(({ id, name }) => ({ value: id, label: name }))}
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
          />
          <p className="muted">
            Loading replaces the range being built. Saving it afterwards makes a new custom
            strategy.
          </p>
          <Button variant="primary" disabled={!range} onClick={() => range && onLoad(range)}>
            Load
          </Button>
        </>
      )}
    </>
  );
}
