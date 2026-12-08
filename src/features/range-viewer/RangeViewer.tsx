import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import type { HandClass } from "../../core/ranges/hands";
import { importStrategy } from "../../services/imported-strategy";
import type { LoadedStrategy, StrategyProvider } from "../../services/strategy-provider";
import { Comparison } from "./Comparison";
import { ExportDialog } from "./ExportDialog";
import { HandDetail } from "./HandDetail";
import { ImportDialog } from "./ImportDialog";
import { ProvenanceLine } from "./ProvenanceLine";
import { RangeMatrix } from "./RangeMatrix";
import { RangeSummary } from "./RangeSummary";

interface Props {
  provider: StrategyProvider;
  /** Held by the owner, so they survive leaving this screen. */
  imported: readonly LoadedStrategy[];
  onImport: (strategy: LoadedStrategy) => void;
}

export function RangeViewer({ provider, imported, onImport }: Props) {
  const [provided, setProvided] = useState<LoadedStrategy[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [otherId, setOtherId] = useState("");
  const [hand, setHand] = useState<HandClass | null>(null);
  const [dialog, setDialog] = useState<"import" | "export" | null>(null);

  useEffect(() => {
    let active = true;
    provider.load().then(
      (loaded) => active && setProvided(loaded),
      (reason: unknown) => active && setError(String(reason)),
    );
    return () => {
      active = false;
    };
  }, [provider]);

  if (error) {
    return (
      <p role="alert" className="alert">
        {error}
      </p>
    );
  }
  if (!provided) return <p>Loading strategies…</p>;
  const strategies = [...provided, ...imported];
  const current = strategies.find((s) => s.id === id) ?? strategies[0] ?? null;
  const others = strategies.filter((s) => s !== current);
  const other = others.find((s) => s.id === otherId) ?? null;

  const addImported = (name: string, text: string) => {
    const result = importStrategy(`imported-${imported.length + 1}`, name, text);
    if (!result.ok) return result.errors;
    onImport(result.loaded);
    setId(result.loaded.id);
    setDialog(null);
    return [];
  };

  return (
    <Stack>
      <Stack row>
        {current && (
          <>
            <Select
              label="Strategy"
              options={strategies.map((s) => ({ value: s.id, label: s.name }))}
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
      </Stack>
      {current ? (
        <>
          <ProvenanceLine provenance={current.provenance} />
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
        <p>No strategy available.</p>
      )}
      <ImportDialog
        open={dialog === "import"}
        onImport={addImported}
        onClose={() => setDialog(null)}
      />
      <ExportDialog
        open={dialog === "export"}
        strategy={current?.strategy ?? null}
        onClose={() => setDialog(null)}
      />
    </Stack>
  );
}
