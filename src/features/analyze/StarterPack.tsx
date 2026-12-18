import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { Panel } from "../../components/Panel";
import { Select } from "../../components/Select";
import { TextField } from "../../components/TextField";
import type { RangeClient } from "../../database/ranges";
import type { SolverRunClient } from "../../database/solver-runs";
import type { EngineClient } from "../../engine-client/client";
import type { LocateEngine } from "../../engine-client/locate";
import {
  POT_TYPE_NAMES,
  POT_TYPES,
  rangeWeights,
  SIZING_NAMES,
  SIZINGS,
  type PotType,
  type Sizing,
} from "../../engine-client/solve-request";
import {
  loadPlan,
  runStarterPack,
  savePlan,
  type PackItem,
  type PackPlan,
  type PackSpot,
  type PackState,
} from "../../engine-client/starter-pack";
import type { LoadedStrategy, StrategyProvider } from "../../services/strategy-provider";

const DISMISSED = "gtoadvisor.starterPack.dismissed";

const STATES: Record<PackState, string> = {
  pending: "waiting",
  running: "solving…",
  done: "solved and saved",
  saved: "already saved",
  "too-big": "skipped, does not fit the memory budget",
  failed: "failed",
};

interface Props {
  /** In Analyze the panel is always there; elsewhere only until it is dismissed or used. */
  inAnalyze: boolean;
  locate: LocateEngine;
  engine: EngineClient;
  runs: SolverRunClient;
  provider: StrategyProvider;
  ranges: RangeClient;
  onSaved: () => void;
}

/** Stays mounted while the sections change, so a running pack goes on. */
export function StarterPack({ inAnalyze, locate, engine, runs, provider, ranges, onSaved }: Props) {
  const [path, setPath] = useState<string | null>(null);
  const [plan, setPlan] = useState<PackPlan>(loadPlan);
  const [strategies, setStrategies] = useState<LoadedStrategy[]>([]);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED) === "yes");
  const [items, setItems] = useState<PackItem[]>([]);
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState("");
  const stop = useRef(false);

  useEffect(() => {
    let live = true;
    locate().then(
      (found) => live && setPath(found),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [locate]);

  useEffect(() => {
    if (!path) return;
    let live = true;
    const stored = ranges.list().catch(() => ({ strategies: [] as LoadedStrategy[] }));
    Promise.all([provider.load(), stored]).then(
      ([provided, mine]) => live && setStrategies([...provided, ...mine.strategies]),
      (reason: unknown) => live && setProblem(`Ranges could not be loaded: ${String(reason)}`),
    );
    return () => {
      live = false;
    };
  }, [path, provider, ranges]);

  if (!path || !(inAnalyze || running || !dismissed)) return null;

  const edit = (patch: Partial<PackPlan>) => {
    const next = { ...plan, ...patch };
    setPlan(next);
    savePlan(next);
    setItems([]);
  };
  const editSpot = (i: number, patch: Partial<PackSpot>) =>
    edit({ spots: plan.spots.map((spot, at) => (at === i ? { ...spot, ...patch } : spot)) });

  const dismiss = () => {
    localStorage.setItem(DISMISSED, "yes");
    setDismissed(true);
  };

  const oop = strategies.find((s) => s.id === plan.oopId);
  const ip = strategies.find((s) => s.id === plan.ipId);

  const run = async () => {
    if (!oop || !ip) return;
    setProblem("");
    setRunning(true);
    stop.current = false;
    await runStarterPack({
      plan,
      ranges: { oop: rangeWeights(oop.strategy), ip: rangeWeights(ip.strategy) },
      engine,
      runs,
      shouldStop: () => stop.current,
      onUpdate: (next) => {
        setItems(next);
        if (next.some((item) => item.state === "done")) onSaved();
      },
    });
    setRunning(false);
  };

  const ready = items.filter((i) => i.state === "done" || i.state === "saved").length;
  const rangeOptions = strategies.map((s) => ({ value: s.id, label: s.name }));

  return (
    <Panel title="Starter pack">
      <p>{`Engine found at ${path}.`}</p>
      <p>{`${plan.spots.length} postflop spots, button against big blind, are configured. They take a few minutes, use up to ${plan.memoryMb} MB of memory and are saved in Analyze.`}</p>
      {[oop, ip].some((s) => s?.provenance.isSample) && (
        <p className="muted">
          The sample ranges are illustrative. Choose your own ranges to study your own spots.
        </p>
      )}
      <details>
        <summary>Edit spots and limits</summary>
        <fieldset disabled={running}>
          <legend className="visually-hidden">Starter pack settings</legend>
          <div className="toolbar">
            <Select label="Pack OOP range (BB)" value={plan.oopId} options={rangeOptions} onChange={(e) => edit({ oopId: e.target.value })} />
            <Select label="Pack IP range (BTN)" value={plan.ipId} options={rangeOptions} onChange={(e) => edit({ ipId: e.target.value })} />
            <TextField label="Pack depth (bb)" value={plan.depth} onChange={(e) => edit({ depth: e.target.value })} />
          </div>
          <div className="toolbar">
            <TextField label="Pack iterations" value={plan.iterations} onChange={(e) => edit({ iterations: e.target.value })} />
            <TextField label="Pack target (% of pot)" value={plan.target} onChange={(e) => edit({ target: e.target.value })} />
            <TextField label="Pack memory budget (MB)" value={plan.memoryMb} onChange={(e) => edit({ memoryMb: e.target.value })} />
          </div>
          {plan.spots.map((spot, i) => (
            <div className="toolbar" key={i}>
              <TextField label={`Board of spot ${i + 1}`} value={spot.board} onChange={(e) => editSpot(i, { board: e.target.value })} />
              <Select
                label={`Pot type of spot ${i + 1}`}
                value={spot.potType}
                options={POT_TYPES.map((value) => ({ value, label: POT_TYPE_NAMES[value] }))}
                onChange={(e) => editSpot(i, { potType: e.target.value as PotType })}
              />
              <Select
                label={`Sizing of spot ${i + 1}`}
                value={spot.sizing}
                options={SIZINGS.map((value) => ({ value, label: SIZING_NAMES[value] }))}
                onChange={(e) => editSpot(i, { sizing: e.target.value as Sizing })}
              />
              <Button onClick={() => edit({ spots: plan.spots.filter((_, at) => at !== i) })}>
                {`Remove spot ${i + 1}`}
              </Button>
            </div>
          ))}
          <Button onClick={() => edit({ spots: [...plan.spots, { board: "", potType: "srp", sizing: "small" }] })}>
            Add spot
          </Button>
        </fieldset>
      </details>
      <div className="toolbar">
        {running ? (
          <Button onClick={() => (stop.current = true)}>Stop after this spot</Button>
        ) : (
          <Button variant="primary" disabled={!oop || !ip || plan.spots.length === 0} onClick={() => void run()}>
            Run starter pack
          </Button>
        )}
        {!inAnalyze && !running && <Button onClick={dismiss}>{items.length > 0 ? "Close" : "Not now"}</Button>}
      </div>
      {items.length > 0 && (
        <>
          <p role="status">{`${ready} of ${items.length} spots ready.`}</p>
          <ul>
            {items.map((item, i) => (
              <li key={i}>{`${item.name}: ${STATES[item.state]}${item.detail ? ` (${item.detail})` : ""}`}</li>
            ))}
          </ul>
        </>
      )}
      {problem && <p role="alert">{problem}</p>}
    </Panel>
  );
}
