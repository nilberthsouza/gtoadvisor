import { useState } from "react";
import { Panel } from "../../components/Panel";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import type { HandClass } from "../../core/ranges/hands";
import { describeSpot } from "../../core/ranges/spot";
import type { RangeClient } from "../../database/ranges";
import type { StrategyProvider } from "../../services/strategy-provider";
import { HandDetail } from "../range-viewer/HandDetail";
import { ProvenanceLine } from "../range-viewer/ProvenanceLine";
import { RangeMatrix } from "../range-viewer/RangeMatrix";
import { RangeSummary } from "../range-viewer/RangeSummary";
import { useReferences } from "./useReferences";

interface Props {
  provider: StrategyProvider;
  ranges: RangeClient;
}

/** A provided or saved range, read-only, to look at while building. */
export function OpponentView({ provider, ranges }: Props) {
  const references = useReferences(provider, ranges);
  const [chosen, setChosen] = useState("");
  const [hand, setHand] = useState<HandClass | null>(null);

  if (references === null) return <p role="status">Loading ranges…</p>;
  const range = references.find(({ id }) => id === chosen) ?? references[0];
  if (!range) {
    return (
      <Panel title="Opponent view">
        <p>No ranges to show yet.</p>
      </Panel>
    );
  }
  const spot = describeSpot(range);
  return (
    <Panel title="Opponent view">
      <Select
        label="Opponent range"
        options={references.map(({ id, name }) => ({ value: id, label: name }))}
        value={range.id}
        onChange={(event) => setChosen(event.target.value)}
      />
      <ProvenanceLine provenance={range.provenance} />
      {spot !== "" && <p>{spot}</p>}
      <div className="viewer">
        <RangeMatrix
          label="Opponent range matrix"
          strategy={range.strategy}
          selected={hand}
          onSelect={setHand}
        />
        <Stack>
          <RangeSummary strategy={range.strategy} title="Opponent summary" />
          <HandDetail strategy={range.strategy} hand={hand} title="Opponent hand" />
        </Stack>
      </div>
    </Panel>
  );
}
