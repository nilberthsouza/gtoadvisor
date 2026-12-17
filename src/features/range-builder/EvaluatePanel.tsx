import { useState } from "react";
import { Panel } from "../../components/Panel";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import { TextField } from "../../components/TextField";
import type { HandClass } from "../../core/ranges/hands";
import { POSITIONS, spotWarnings, type Spot } from "../../core/ranges/spot";
import type { Strategy } from "../../core/ranges/strategy";
import type { SolverRunClient } from "../../database/solver-runs";
import type { RangeClient } from "../../database/ranges";
import type { LoadedStrategy, StrategyProvider } from "../../services/strategy-provider";
import { Comparison } from "../range-viewer/Comparison";
import { useReferences } from "./useReferences";

interface Props {
  strategy: Strategy;
  provider: StrategyProvider;
  ranges: RangeClient;
  runs?: SolverRunClient;
  /** Where the range being built applies, when it was loaded or saved. */
  spot: Spot;
  onSelect: (hand: HandClass) => void;
}

/** Mounted only while shown, so each opening reads the references again. */
export function EvaluatePanel({ strategy, provider, ranges, runs, spot, onSelect }: Props) {
  const references = useReferences(provider, ranges, runs);
  const [chosen, setChosen] = useState("");
  const [position, setPosition] = useState<string>(spot.position ?? "");
  const [stack, setStack] = useState(spot.stackBb === null ? "" : String(spot.stackBb));

  if (references === null) return <p role="status">Loading reference ranges…</p>;
  if (references.length === 0) {
    return (
      <Panel title="Evaluation">
        <p>No reference ranges yet.</p>
      </Panel>
    );
  }
  const reference = references.find(({ id }) => id === chosen) ?? references[0]!;
  const stackBb = Number(stack.replace(",", "."));
  const yours: LoadedStrategy = {
    id: "draft",
    name: "Your range",
    position: POSITIONS.find((p) => p === position) ?? null,
    stackBb: stackBb > 0 ? stackBb : null,
    strategy,
    provenance: {
      origin: "user_created",
      classification: "custom_strategy",
      status: "completed",
      convergence: "unknown",
      isSample: false,
    },
  };
  const warnings = spotWarnings(yours, reference);
  return (
    <Panel title="Evaluation">
      <Select
        label="Reference range"
        hint="The result is only as good as the reference; its type is shown below."
        options={references.map(({ id, name }) => ({ value: id, label: name }))}
        value={reference.id}
        onChange={(event) => setChosen(event.target.value)}
      />
      <Stack row>
        <Select
          label="Your position"
          options={[
            { value: "", label: "Not specified" },
            ...POSITIONS.map((p) => ({ value: p, label: p })),
          ]}
          value={position}
          onChange={(event) => setPosition(event.target.value)}
        />
        <TextField
          label="Your stack (bb)"
          inputMode="decimal"
          value={stack}
          onChange={(event) => setStack(event.target.value)}
        />
      </Stack>
      {warnings.length > 0 && (
        <div className="alert">
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      )}
      <Comparison first={yours} second={reference} onSelect={onSelect} />
    </Panel>
  );
}
