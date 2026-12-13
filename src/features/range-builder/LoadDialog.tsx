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
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function LoadDialog({ open, ranges, onLoad, onDelete, onClose }: Props) {
  return (
    <Dialog open={open} title="Load range" onClose={onClose}>
      {open && <LoadForm ranges={ranges} onLoad={onLoad} onDelete={onDelete} />}
    </Dialog>
  );
}

/** Mounted only while open, so each opening reads the saved ranges again. */
type FormProps = Pick<Props, "ranges" | "onLoad" | "onDelete">;

function LoadForm({ ranges, onLoad, onDelete }: FormProps) {
  const [confirming, setConfirming] = useState(false);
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

  const remove = async (id: string) => {
    try {
      await ranges.remove(id);
    } catch (reason) {
      setProblem(`Could not delete: ${String(reason)}`);
      return;
    }
    const left = (saved ?? []).filter((range) => range.id !== id);
    setSaved(left);
    setChosen(left[0]?.id ?? "");
    setConfirming(false);
    onDelete(id);
  };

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
            onChange={(event) => {
              setChosen(event.target.value);
              setConfirming(false);
            }}
          />
          <p className="muted">
            Loading replaces the range being built. A range you built can be saved over; an
            imported one is saved as a new custom strategy.
          </p>
          <Button variant="primary" disabled={!range} onClick={() => range && onLoad(range)}>
            Load
          </Button>
          {confirming && range ? (
            <>
              <p>{`Delete ${range.name}? This cannot be undone.`}</p>
              <Button onClick={() => void remove(range.id)}>Confirm delete</Button>
              <Button onClick={() => setConfirming(false)}>Keep it</Button>
            </>
          ) : (
            <Button disabled={!range} onClick={() => setConfirming(true)}>
              Delete
            </Button>
          )}
        </>
      )}
    </>
  );
}
