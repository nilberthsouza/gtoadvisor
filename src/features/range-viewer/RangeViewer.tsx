import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import type { HandClass } from "../../core/ranges/hands";
import { describeSpot, POSITIONS } from "../../core/ranges/spot";
import type { RangeClient } from "../../database/ranges";
import { importStrategy, type ImportRequest } from "../../services/imported-strategy";
import type { LoadedStrategy, StrategyProvider } from "../../services/strategy-provider";
import { Comparison } from "./Comparison";
import { DeleteDialog } from "./DeleteDialog";
import { ExportDialog } from "./ExportDialog";
import { HandDetail } from "./HandDetail";
import { ImportDialog } from "./ImportDialog";
import { ProvenanceLine } from "./ProvenanceLine";
import { RangeMatrix } from "./RangeMatrix";
import { RangeSummary } from "./RangeSummary";

interface Props {
  provider: StrategyProvider;
  ranges: RangeClient;
}

interface Loaded {
  provided: LoadedStrategy[];
  saved: LoadedStrategy[];
  /** About saved ranges only; the provided ones stay usable. */
  problems: string[];
}

export function RangeViewer({ provider, ranges }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [otherId, setOtherId] = useState("");
  const [position, setPosition] = useState("");
  const [stack, setStack] = useState("");
  const [hand, setHand] = useState<HandClass | null>(null);
  const [dialog, setDialog] = useState<"import" | "export" | "delete" | null>(null);

  useEffect(() => {
    let active = true;
    const saved = ranges.list().catch((reason: unknown) => ({
      strategies: [],
      problems: [`Saved ranges could not be loaded: ${String(reason)}`],
    }));
    Promise.all([provider.load(), saved]).then(
      ([provided, { strategies, problems }]) =>
        active && setLoaded({ provided, saved: strategies, problems }),
      (reason: unknown) => active && setError(String(reason)),
    );
    return () => {
      active = false;
    };
  }, [provider, ranges]);

  if (error) {
    return (
      <p role="alert" className="alert">
        {error}
      </p>
    );
  }
  if (!loaded) return <p>Loading strategies…</p>;

  const strategies = [...loaded.provided, ...loaded.saved];
  const matching = strategies.filter(
    (s) =>
      (position === "" || s.position === position) &&
      (stack === "" || String(s.stackBb) === stack),
  );
  const current = matching.find((s) => s.id === id) ?? matching[0] ?? null;
  const others = strategies.filter((s) => s !== current);
  const other = others.find((s) => s.id === otherId) ?? null;
  const isSaved = current !== null && loaded.saved.includes(current);
  const spot = current ? describeSpot(current) : "";

  const positions = POSITIONS.filter((p) => strategies.some((s) => s.position === p));
  const stacks = [...new Set(strategies.flatMap((s) => s.stackBb ?? []))].sort((a, b) => a - b);

  const clearFilters = () => {
    setPosition("");
    setStack("");
  };

  const add = async (request: ImportRequest) => {
    const result = importStrategy(crypto.randomUUID(), request);
    if (!result.ok) return result.errors;
    try {
      await ranges.save(result.loaded);
    } catch (reason) {
      return [`Could not save: ${String(reason)}`];
    }
    setLoaded((all) => all && { ...all, saved: [...all.saved, result.loaded] });
    clearFilters();
    setId(result.loaded.id);
    setDialog(null);
    return [];
  };

  const remove = async (removed: string) => {
    await ranges.remove(removed);
    setLoaded((all) => all && { ...all, saved: all.saved.filter((s) => s.id !== removed) });
    clearFilters();
    setDialog(null);
  };

  return (
    <Stack>
      {loaded.problems.length > 0 && (
        <div role="status" className="alert">
          {loaded.problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      )}
      <div className="toolbar">
        {strategies.length > 0 && (
          <>
            <Select
              label="Position"
              options={[
                { value: "", label: "Any" },
                ...positions.map((p) => ({ value: p, label: p })),
              ]}
              value={position}
              onChange={(event) => setPosition(event.target.value)}
            />
            <Select
              label="Stack"
              options={[
                { value: "", label: "Any" },
                ...stacks.map((s) => ({ value: String(s), label: `${s} bb` })),
              ]}
              value={stack}
              onChange={(event) => setStack(event.target.value)}
            />
          </>
        )}
        {current && (
          <>
            <Select
              label="Strategy"
              options={matching.map((s) => ({ value: s.id, label: s.name }))}
              value={current.id}
              onChange={(event) => setId(event.target.value)}
            />
            <Select
              label="Compare with"
              options={[
                { value: "", label: "None" },
                ...others.map((s) => ({ value: s.id, label: s.name })),
              ]}
              value={other?.id ?? ""}
              onChange={(event) => setOtherId(event.target.value)}
            />
          </>
        )}
        <Button onClick={() => setDialog("import")}>Import range</Button>
        {current && <Button onClick={() => setDialog("export")}>Export range</Button>}
        {isSaved && <Button onClick={() => setDialog("delete")}>Delete range</Button>}
      </div>
      {current ? (
        <>
          <div className="toolbar spot-line">
            {spot && <p>{spot}</p>}
            <ProvenanceLine provenance={current.provenance} />
          </div>
          <div className="viewer">
            <RangeMatrix strategy={current.strategy} selected={hand} onSelect={setHand} />
            <Stack>
              <RangeSummary strategy={current.strategy} />
              <HandDetail strategy={current.strategy} hand={hand} />
            </Stack>
          </div>
          {other && <Comparison first={current} second={other} onSelect={setHand} />}
        </>
      ) : (
        <p>
          {strategies.length === 0
            ? "No strategy available."
            : "No strategy for this position and stack."}
        </p>
      )}
      <ImportDialog open={dialog === "import"} onImport={add} onClose={() => setDialog(null)} />
      <ExportDialog
        open={dialog === "export"}
        strategy={current?.strategy ?? null}
        onClose={() => setDialog(null)}
      />
      <DeleteDialog
        open={dialog === "delete"}
        name={current?.name ?? ""}
        onDelete={() => remove(current!.id)}
        onClose={() => setDialog(null)}
      />
    </Stack>
  );
}
