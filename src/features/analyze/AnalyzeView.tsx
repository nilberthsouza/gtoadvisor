import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { Panel } from "../../components/Panel";
import { Select } from "../../components/Select";
import { Stack } from "../../components/Stack";
import { TextArea } from "../../components/TextArea";
import { TextField } from "../../components/TextField";
import { Table } from "../../components/Table";
import {
  compareRuns,
  type RunComparison,
} from "../../engine-client/compare-runs";
import {
  EngineRunError,
  isConverged,
  type EngineClient,
  type ResultMessage,
  type SolveOutcome,
} from "../../engine-client/client";
import {
  DEFAULT_FORM,
  POT_TYPES,
  POT_TYPE_NAMES,
  SIZINGS,
  SIZING_NAMES,
  buildRequest,
  formFromPreset,
  rangeWeights,
  validateForm,
  BATCH_MODES,
  BATCH_MODE_NAMES,
  itemLabel,
  itemRequest,
  type BatchMode,
  type PotType,
  type Ranges,
  type Sizing,
  type SolveForm,
} from "../../engine-client/solve-request";
import type {
  SolverRunClient,
  SolverRunSummary,
} from "../../database/solver-runs";
import type { RangeClient } from "../../database/ranges";
import {
  spotFromForm,
  summarizePrediction,
  valueNetClient,
  type ValueNetClient,
  type ValueSummary,
} from "../../engine-client/value-net";
import type {
  LoadedStrategy,
  StrategyProvider,
} from "../../services/strategy-provider";

type Estimate = Record<string, unknown>;

const num = (value: unknown) => (typeof value === "number" ? value : null);
const formatMb = (bytes: unknown) =>
  typeof bytes === "number"
    ? `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`
    : "unknown";

function convergenceText(result: ResultMessage): string {
  const { convergence } = result.metadata;
  if (result.status === "partial")
    return "Partial: the run stopped before it finished. Not converged.";
  switch (convergence.status) {
    case "converged":
      return "Converged to the target.";
    case "not_converged":
      return "Not converged: the strategy is still exploitable beyond the target.";
    default:
      return "Convergence unknown: the engine gave no target to compare with.";
  }
}

function ResultSummary({ result }: { result: ResultMessage }) {
  const { metadata } = result;
  const exploitability = metadata.convergence.exploitability_percent_pot;
  return (
    <Panel title="Result">
      <p role="status">{convergenceText(result)}</p>
      <ul>
        <li>{`Algorithm ${metadata.algorithm} ${metadata.algorithm_version}, ${metadata.iterations} iterations, seed ${metadata.seed}`}</li>
        {exploitability !== undefined && (
          <li>{`Exploitability ${exploitability.toFixed(3)}% of the pot`}</li>
        )}
        <li>{`${result.strategies.length} decision nodes, ${metadata.computation_time_ms} ms`}</li>
        <li>
          {isConverged(result)
            ? "Marked converged by the engine."
            : "Not marked converged."}
        </li>
      </ul>
      {result.warnings.map((warning) => (
        <p key={warning} className="muted">
          {warning}
        </p>
      ))}
    </Panel>
  );
}

function BatchResults({ outcome }: { outcome: SolveOutcome }) {
  type Row = { key: string; item: string; state: string; detail: string };
  const rows: Row[] = [
    ...outcome.results.map((result) => ({
      key: result.solution_id,
      item: result.item ? itemLabel(result.item) : result.solution_id,
      state: convergenceText(result),
      detail: `${result.metadata.iterations} iterations${
        result.metadata.convergence.exploitability_percent_pot === undefined
          ? ""
          : `, exploitability ${result.metadata.convergence.exploitability_percent_pot.toFixed(3)}% of the pot`
      }`,
    })),
    ...outcome.errors.map((error, i) => ({
      key: `error-${i}`,
      item: error.item ? itemLabel(error.item) : "item",
      state: `Failed: ${error.code}`,
      detail: error.message,
    })),
  ];
  const solved = outcome.results.filter(isConverged).length;
  return (
    <Panel title="Batch results">
      <p role="status">{`${outcome.results.length} solved (${solved} converged), ${outcome.errors.length} failed.`}</p>
      <Table
        caption="Items of the batch"
        rowKey={(row) => row.key}
        rows={rows}
        columns={[
          { header: "Item", cell: (row) => row.item },
          { header: "State", cell: (row) => row.state },
          { header: "Detail", cell: (row) => row.detail },
        ]}
      />
    </Panel>
  );
}

function HistoryPanel({
  runs,
  selected,
  onToggle,
  onCompare,
  onOpen,
  onDelete,
}: {
  runs: SolverRunSummary[];
  selected: string[];
  onToggle: (run: SolverRunSummary) => void;
  onCompare: () => void;
  onOpen: (run: SolverRunSummary) => void;
  onDelete: (run: SolverRunSummary) => void;
}) {
  return (
    <Panel title="Saved runs">
      <ul>
        {runs.map((run) => {
          const { metadata } = run;
          const label =
            run.status === "partial"
              ? "partial"
              : run.convergence.replace("_", " ");
          const checked = selected.includes(run.solutionId);
          return (
            <li key={run.solutionId}>
              <input
                type="checkbox"
                aria-label={`Select ${run.name} to compare`}
                checked={checked}
                disabled={!checked && selected.length >= 2}
                onChange={() => onToggle(run)}
              />{" "}
              <span>{`${run.name}: ${label}, ${metadata.algorithm} ${metadata.algorithm_version}, ${metadata.iterations} iterations, seed ${metadata.seed}`}</span>{" "}
              <Button onClick={() => onOpen(run)}>{`Open ${run.name}`}</Button>{" "}
              <Button
                onClick={() => onDelete(run)}
              >{`Delete ${run.name}`}</Button>
            </li>
          );
        })}
      </ul>
      <Button disabled={selected.length !== 2} onClick={onCompare}>
        Compare selected
      </Button>
    </Panel>
  );
}

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

function ComparisonPanel({
  names,
  comparison,
}: {
  names: [string, string];
  comparison: RunComparison;
}) {
  const nodes = [...comparison.nodes]
    .sort((x, y) => (y.variation ?? -1) - (x.variation ?? -1))
    .slice(0, 50);
  return (
    <Panel title="Comparison">
      <p>{`A: ${names[0]}. B: ${names[1]}.`}</p>
      {comparison.cautions.length > 0 && (
        <ul className="alert">
          {comparison.cautions.map((caution) => (
            <li key={caution}>{caution}</li>
          ))}
        </ul>
      )}
      {comparison.differences.length > 0 ? (
        <Table
          caption="What differs between the two runs"
          rowKey={(row) => row.field}
          rows={comparison.differences}
          columns={[
            { header: "Setting", cell: (row) => row.field },
            { header: "A", cell: (row) => row.a },
            { header: "B", cell: (row) => row.b },
          ]}
        />
      ) : (
        <p>The two runs have the same setup.</p>
      )}
      <p>
        {comparison.overallVariation === null
          ? "No node with the same actions in both runs to compare."
          : `Strategies differ by ${percent(comparison.overallVariation)} on average over ${comparison.nodes.filter((n) => n.variation !== null).length} nodes (mean over hands of half the summed frequency differences, hands weighted equally).`}
      </p>
      {comparison.onlyInA.length + comparison.onlyInB.length > 0 && (
        <p className="muted">{`Nodes only in A: ${comparison.onlyInA.length}. Only in B: ${comparison.onlyInB.length}.`}</p>
      )}
      {nodes.length > 0 && (
        <Table
          caption="Nodes in both runs, most different first"
          rowKey={(row) => row.label}
          rows={nodes}
          columns={[
            { header: "Node", cell: (row) => row.label },
            { header: "Hands", cell: (row) => row.hands, numeric: true },
            {
              header: "Difference",
              cell: (row) =>
                row.variation === null
                  ? "different actions"
                  : percent(row.variation),
              numeric: true,
            },
            {
              header: "EV difference (B - A, bb)",
              cell: (row) =>
                row.ev ? row.ev.meanDifference.toFixed(3) : "not in both runs",
              numeric: true,
            },
          ]}
        />
      )}
    </Panel>
  );
}

const pct = (fraction: number) => `${(fraction * 100).toFixed(1)}% of pot`;

function ValueNetResults({ summary }: { summary: ValueSummary }) {
  const rows = (hands: ValueSummary["oop"]["hands"]) => [...hands.slice(0, 5), ...hands.slice(-3)].filter(
    (hand, index, all) => all.findIndex((other) => other.hand === hand.hand) === index,
  );
  return (
    <div aria-label="Value net results">
      <ul>
        <li>{`Out of position: average value ${pct(summary.oop.average)}`}</li>
        <li>{`In position: average value ${pct(summary.ip.average)}`}</li>
      </ul>
      {(["oop", "ip"] as const).map((side) => (
        <Table
          key={side}
          caption={`${side === "oop" ? "Out of position" : "In position"}: best and worst hand classes (approximate)`}
          columns={[
            { header: "Hand", cell: (row) => row.hand },
            { header: "Value", cell: (row) => pct(row.value), numeric: true },
            { header: "Range weight", cell: (row) => row.weight.toFixed(2), numeric: true },
          ]}
          rows={rows(summary[side].hands)}
          rowKey={(row) => row.hand}
        />
      ))}
    </div>
  );
}

export function AnalyzeView({
  engine,
  provider,
  ranges,
  runs,
  savedElsewhere = 0,
  valueNet = valueNetClient,
}: {
  valueNet?: ValueNetClient;
  engine: EngineClient;
  provider: StrategyProvider;
  ranges: RangeClient;
  runs: SolverRunClient;
  /** Changes when runs are saved outside this screen. */
  savedElsewhere?: number;
}) {
  const [form, setForm] = useState<SolveForm>(DEFAULT_FORM);
  const [strategies, setStrategies] = useState<LoadedStrategy[]>([]);
  const [oopId, setOopId] = useState("");
  const [ipId, setIpId] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState<"estimate" | "solve" | null>(null);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [values, setValues] = useState<ValueSummary | null>(null);
  const [valueError, setValueError] = useState<string | null>(null);
  const [valueBusy, setValueBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<ResultMessage | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [history, setHistory] = useState<SolverRunSummary[]>([]);
  const [saved, setSaved] = useState(false);
  const [batch, setBatch] = useState<SolveOutcome | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [comparison, setComparison] = useState<{
    names: [string, string];
    result: RunComparison;
  } | null>(null);

  const toggle = (run: SolverRunSummary) =>
    setSelected((current) =>
      current.includes(run.solutionId)
        ? current.filter((id) => id !== run.solutionId)
        : [...current, run.solutionId].slice(-2),
    );
  const compare = async () => {
    const [a, b] = await Promise.all(selected.map((id) => runs.load(id)));
    if (!a || !b) {
      setProblems(["A selected run could not be loaded."]);
      return;
    }
    setComparison({ names: [a.name, b.name], result: compareRuns(a, b) });
  };

  const refresh = () =>
    runs
      .list()
      .then(setHistory, (reason: unknown) =>
        setProblems([`Saved runs could not be loaded: ${String(reason)}`]),
      );
  useEffect(() => {
    let live = true;
    runs.list().then(
      (list) => live && setHistory(list),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [runs, savedElsewhere]);

  const openRun = async (run: SolverRunSummary) => {
    const stored = await runs.load(run.solutionId);
    if (!stored) return;
    setSaved(true);
    setResult({
      schema_version: "1.0",
      type: "result",
      job_id: stored.jobId,
      status: stored.status,
      solution_id: stored.solutionId,
      metadata: stored.metadata,
      strategies: stored.strategies,
      warnings: stored.warnings,
    });
  };
  const deleteRun = async (run: SolverRunSummary) => {
    await runs.remove(run.solutionId);
    setSelected((current) => current.filter((id) => id !== run.solutionId));
    setComparison(null);
    await refresh();
  };

  useEffect(() => {
    let live = true;
    const saved = ranges
      .list()
      .catch(() => ({ strategies: [] as LoadedStrategy[] }));
    Promise.all([provider.load(), saved]).then(
      ([provided, stored]) =>
        live && setStrategies([...provided, ...stored.strategies]),
      (reason: unknown) =>
        live && setProblems([`Ranges could not be loaded: ${String(reason)}`]),
    );
    return () => {
      live = false;
    };
  }, [provider, ranges]);

  const set = (patch: Partial<SolveForm>) =>
    setForm((current) => ({ ...current, ...patch }));
  const chosen = (id: string) => strategies.find((s) => s.id === id);
  const currentRanges = (): Ranges => {
    const oop = chosen(oopId);
    const ip = chosen(ipId);
    return {
      oop: oop ? rangeWeights(oop.strategy) : {},
      ip: ip ? rangeWeights(ip.strategy) : {},
    };
  };

  const estimateValues = async () => {
    setValueError(null);
    setValues(null);
    setValueBusy(true);
    try {
      const spot = spotFromForm(form, currentRanges());
      const prediction = await valueNet.predict(spot);
      setValues(summarizePrediction(spot, prediction));
    } catch (error) {
      setValueError(error instanceof Error ? error.message : String(error));
    } finally {
      setValueBusy(false);
    }
  };

  const applyPreset = (sizing: Sizing, potType: PotType) => {
    try {
      set(formFromPreset(sizing, potType, Number(form.depth)));
      setProblems([]);
    } catch (error) {
      setProblems([error instanceof Error ? error.message : String(error)]);
    }
  };

  const run = async (kind: "estimate" | "solve") => {
    const found = validateForm(form, currentRanges());
    if (found.length > 0) {
      setProblems(found);
      return;
    }
    setProblems([]);
    setBusy(kind);
    setProgress(null);
    if (kind === "solve") {
      setResult(null);
      setBatch(null);
    }
    const controller = new AbortController();
    abort.current = controller;
    try {
      const request = buildRequest(form, currentRanges(), {
        dryRun: kind === "estimate",
      });
      if (kind === "estimate") {
        setEstimate(
          await engine.estimate(request, { signal: controller.signal }),
        );
      } else {
        const outcome = await engine.solve(request, {
          signal: controller.signal,
          onProgress: ({ iterations_done, iterations_total }, item) =>
            setProgress(
              `${item ? `Item ${item.index + 1} of ${item.total}: ` : ""}${iterations_done} of ${iterations_total} iterations`,
            ),
        });
        const all = outcome.results;
        setResult(
          all.length === 1 && outcome.errors.length === 0 ? all[0]! : null,
        );
        setBatch(all.length > 1 || outcome.errors.length > 0 ? outcome : null);
        setSaved(false);
        const failures: string[] = [];
        for (const found of all) {
          const label = found.item ? ` · ${itemLabel(found.item)}` : "";
          const base = form.batchMode === "boards" ? "" : form.board.trim();
          const name =
            `${base}${label} · ${POT_TYPE_NAMES[form.potType]}`.replace(
              /^ · /,
              "",
            );
          try {
            await runs.save(itemRequest(request, found.item), found, name);
          } catch (error) {
            failures.push(
              error instanceof Error ? error.message : String(error),
            );
          }
        }
        if (failures.length > 0) {
          setProblems([
            all.length === 1
              ? `The result was not saved: ${failures[0]}`
              : `${failures.length} of ${all.length} results were not saved: ${failures[0]}`,
          ]);
        } else if (all.length > 0) {
          setSaved(true);
        }
        await refresh();
      }
    } catch (error) {
      if (error instanceof EngineRunError && error.code === "CANCELLED") {
        setProblems(["The run was cancelled."]);
      } else {
        const text = error instanceof Error ? error.message : String(error);
        setProblems([
          error instanceof EngineRunError ? `${error.code}: ${text}` : text,
        ]);
      }
    } finally {
      setBusy(null);
      abort.current = null;
    }
  };

  const rangeOptions = [
    { value: "", label: "Choose a range" },
    ...strategies.map((s) => ({ value: s.id, label: s.name })),
  ];

  return (
    <Stack>
      <Panel title="Spot">
        <div className="toolbar">
          <Select
            label="Sizing"
            value={form.sizing}
            onChange={(e) => set({ sizing: e.target.value as Sizing })}
            options={SIZINGS.map((value) => ({
              value,
              label: SIZING_NAMES[value],
            }))}
          />
          <Select
            label="Pot type"
            value={form.potType}
            onChange={(e) => set({ potType: e.target.value as PotType })}
            options={POT_TYPES.map((value) => ({
              value,
              label: POT_TYPE_NAMES[value],
            }))}
          />
          <TextField
            label="Starting depth (bb)"
            inputMode="decimal"
            value={form.depth}
            onChange={(e) => set({ depth: e.target.value })}
          />
          <Button onClick={() => applyPreset(form.sizing, form.potType)}>
            Apply preset
          </Button>
        </div>
        <p className="muted">
          A preset fills the pot, the stack and the sizes for the button against
          the big blind. Pot and stack are those at the start of the board's
          street.
        </p>
        <TextField
          label="Board"
          hint="Cards separated by spaces, such as As 7d 2c"
          value={form.board}
          onChange={(e) => set({ board: e.target.value })}
        />
        <div className="toolbar">
          <TextField
            label="Pot (bb)"
            inputMode="decimal"
            value={form.pot}
            onChange={(e) => set({ pot: e.target.value })}
          />
          <TextField
            label="Effective stack (bb)"
            inputMode="decimal"
            value={form.stack}
            onChange={(e) => set({ stack: e.target.value })}
          />
          <TextField
            label="Rake (%)"
            inputMode="decimal"
            value={form.rake}
            onChange={(e) => set({ rake: e.target.value })}
          />
        </div>
      </Panel>
      <Panel title="Bet sizes">
        <div className="toolbar">
          <TextField
            label="Bets (% of pot)"
            hint="Same on every street, both players"
            value={form.bets}
            onChange={(e) => set({ bets: e.target.value })}
          />
          <TextField
            label="Raises (× the bet)"
            value={form.raises}
            onChange={(e) => set({ raises: e.target.value })}
          />
          <TextField
            label="Max aggressions"
            inputMode="numeric"
            value={form.maxAggressions}
            onChange={(e) => set({ maxAggressions: e.target.value })}
          />
        </div>
      </Panel>
      <Panel title="Ranges">
        <div className="toolbar">
          <Select
            label="OOP range (BB)"
            value={oopId}
            onChange={(e) => setOopId(e.target.value)}
            options={rangeOptions}
          />
          <Select
            label="IP range (BTN)"
            value={ipId}
            onChange={(e) => setIpId(e.target.value)}
            options={rangeOptions}
          />
        </div>
        <p className="muted">
          A hand's weight is how often its range does not fold it.
        </p>
      </Panel>
      <Panel title="Batch">
        <Select
          label="Solve"
          value={form.batchMode}
          onChange={(e) => set({ batchMode: e.target.value as BatchMode })}
          options={BATCH_MODES.map((value) => ({
            value,
            label: BATCH_MODE_NAMES[value],
          }))}
        />
        {form.batchMode === "boards" && (
          <TextArea
            label="Boards"
            hint="One board per line, 3 to 5 cards, up to 200. The board field above is not used."
            rows={5}
            value={form.batchValues}
            onChange={(e) => set({ batchValues: e.target.value })}
          />
        )}
        {(form.batchMode === "stacks" || form.batchMode === "rake") && (
          <TextField
            label={
              form.batchMode === "stacks"
                ? "Effective stacks (bb)"
                : "Rake values (%)"
            }
            hint="Separated by commas"
            value={form.batchValues}
            onChange={(e) => set({ batchValues: e.target.value })}
          />
        )}
        {form.batchMode !== "none" && (
          <p className="muted">
            Each item is solved on its own, stored as its own saved run, and can
            be compared with the others. An item that fails does not stop the
            rest.
          </p>
        )}
      </Panel>
      <Panel title="Run">
        <div className="toolbar">
          <TextField
            label="Iterations"
            inputMode="numeric"
            value={form.iterations}
            onChange={(e) => set({ iterations: e.target.value })}
          />
          <TextField
            label="Seed"
            inputMode="numeric"
            value={form.seed}
            onChange={(e) => set({ seed: e.target.value })}
          />
          <TextField
            label="Target exploitability (% of pot)"
            value={form.target}
            onChange={(e) => set({ target: e.target.value })}
          />
          <TextField
            label="Memory budget (MB)"
            inputMode="numeric"
            value={form.memoryMb}
            onChange={(e) => set({ memoryMb: e.target.value })}
          />
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.reportEv}
            onChange={(e) => set({ reportEv: e.target.checked })}
          />
          <span>
            Report EV on the first decisions (the root, after a check and after
            each bet size). Other nodes are then not reported.
          </span>
        </label>
        <div className="toolbar">
          <Button disabled={busy !== null} onClick={() => void run("estimate")}>
            Estimate size
          </Button>
          <Button disabled={busy !== null} onClick={() => void run("solve")}>
            Solve
          </Button>
          {busy && (
            <Button onClick={() => abort.current?.abort()}>Cancel</Button>
          )}
        </div>
        {busy && (
          <p role="status">
            {progress ?? (busy === "solve" ? "Solving…" : "Estimating…")}
          </p>
        )}
      </Panel>
      <Panel title="River value net (approximate)">
        <p className="muted">
          A neural network trained on solver output (checkpoint v0.4, river only, heads-up, no rake). It
          approximates the solver: it is not a solver and not GTO. About 92% of its call or fold choices match the engine.
        </p>
        <div className="toolbar">
          <Button disabled={valueBusy} onClick={() => void estimateValues()}>
            Estimate values
          </Button>
        </div>
        {valueBusy && <p role="status">Estimating values…</p>}
        {valueError && (
          <div role="alert" className="alert">
            <p>{valueError}</p>
          </div>
        )}
        {values && <ValueNetResults summary={values} />}
      </Panel>
      {problems.length > 0 && (
        <div role="alert" className="alert">
          {problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      )}
      {estimate && (
        <Panel title="Size estimate">
          <ul>
            <li>{`${num(estimate.nodes) ?? "?"} nodes, ${num(estimate.decision_nodes) ?? "?"} decision nodes`}</li>
            <li>{`${num(estimate.information_sets) ?? "?"} information sets`}</li>
            <li>{`Memory ${formatMb(estimate.memory_bytes)}`}</li>
          </ul>
        </Panel>
      )}
      {result && <ResultSummary result={result} />}
      {batch && <BatchResults outcome={batch} />}
      {result && saved && <p role="status">Saved to the run history.</p>}
      {history.length > 0 && (
        <HistoryPanel
          runs={history}
          selected={selected}
          onToggle={toggle}
          onCompare={() => void compare()}
          onOpen={openRun}
          onDelete={deleteRun}
        />
      )}
      {comparison && (
        <ComparisonPanel
          names={comparison.names}
          comparison={comparison.result}
        />
      )}
      <p className="muted">
        A finished run is not a converged solution unless the engine says so.
      </p>
    </Stack>
  );
}
