import { useEffect, useState } from "react";
import { Panel } from "../../components/Panel";
import { Select } from "../../components/Select";
import type { HandClass } from "../../core/ranges/hands";
import type { Strategy } from "../../core/ranges/strategy";
import type { RangeClient } from "../../database/ranges";
import type { LoadedStrategy, StrategyProvider } from "../../services/strategy-provider";
import { Comparison } from "../range-viewer/Comparison";

interface Props {
  strategy: Strategy;
  provider: StrategyProvider;
  ranges: RangeClient;
  onSelect: (hand: HandClass) => void;
}

/** Mounted only while shown, so each opening reads the references again. */
export function EvaluatePanel({ strategy, provider, ranges, onSelect }: Props) {
  const [references, setReferences] = useState<LoadedStrategy[] | null>(null);
  const [chosen, setChosen] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      provider.load().catch(() => []),
      ranges.list().then(
        ({ strategies }) => strategies,
        () => [],
      ),
    ]).then(([provided, saved]) => {
      if (!active) return;
      const all = [...provided, ...saved];
      setReferences(all);
      setChosen(all[0]?.id ?? "");
    });
    return () => {
      active = false;
    };
  }, [provider, ranges]);

  if (references === null) return <p role="status">Loading reference ranges…</p>;
  if (references.length === 0) {
    return (
      <Panel title="Evaluation">
        <p>No reference ranges yet.</p>
      </Panel>
    );
  }
  const reference = references.find(({ id }) => id === chosen) ?? references[0]!;
  const yours: LoadedStrategy = {
    id: "draft",
    name: "Your range",
    position: null,
    stackBb: null,
    strategy,
    provenance: {
      origin: "user_created",
      classification: "custom_strategy",
      status: "completed",
      convergence: "unknown",
      isSample: false,
    },
  };
  return (
    <Panel title="Evaluation">
      <Select
        label="Reference range"
        hint="The result is only as good as the reference; its type is shown below."
        options={references.map(({ id, name }) => ({ value: id, label: name }))}
        value={reference.id}
        onChange={(event) => setChosen(event.target.value)}
      />
      <Comparison first={yours} second={reference} onSelect={onSelect} />
    </Panel>
  );
}
