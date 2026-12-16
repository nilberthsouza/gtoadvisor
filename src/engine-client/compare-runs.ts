// Compares two stored solver runs. Strategies are compared hand by hand on the nodes both runs
// reach, and EV only where both runs computed it: nothing is estimated or filled in (BR-6). A run
// that is partial, not converged or of unknown convergence is flagged, never presented as solved.

import type { StoredSolverRun } from "../database/solver-runs";
import type { NodeStrategy } from "./messages";

export interface Difference {
  field: string;
  a: string;
  b: string;
}

export interface ActionMeans {
  action: string;
  /** Mean frequency over the hands both runs have at this node. */
  meanA: number;
  meanB: number;
}

export interface NodeComparison {
  label: string;
  /** Hands both runs have; the figures below cover only these. */
  hands: number;
  onlyInA: number;
  onlyInB: number;
  sameActions: boolean;
  actions: ActionMeans[];
  /** Mean over hands of half the summed absolute frequency differences, 0 to 1; null when the
   * actions differ, because the two runs then play different games at this node. */
  variation: number | null;
  /** Mean of B minus A in bb per hand and action; null unless both runs computed EV. */
  ev: { meanDifference: number; hands: number } | null;
}

export interface RunComparison {
  differences: Difference[];
  cautions: string[];
  nodes: NodeComparison[];
  onlyInA: string[];
  onlyInB: string[];
  /** Mean variation over nodes with the same actions; null when there is none. */
  overallVariation: number | null;
  evCompared: number;
}

const key = (n: NodeStrategy) =>
  `${n.player}|${n.path.join(">")}|${(n.board ?? []).join("")}`;
const label = (n: NodeStrategy) =>
  `${n.player}: ${n.path.join(" > ") || "start"}`;
const mean = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / values.length;

function compareNode(a: NodeStrategy, b: NodeStrategy): NodeComparison {
  const shared = Object.keys(a.frequencies).filter(
    (hand) => hand in b.frequencies,
  );
  const sameActions =
    a.actions.length === b.actions.length &&
    a.actions.every((x, i) => x === b.actions[i]);
  const common = a.actions.filter((x) => b.actions.includes(x));

  const actions: ActionMeans[] = common.map((action) => {
    const ia = a.actions.indexOf(action);
    const ib = b.actions.indexOf(action);
    return {
      action,
      meanA: shared.length
        ? mean(shared.map((h) => a.frequencies[h]![ia]!))
        : 0,
      meanB: shared.length
        ? mean(shared.map((h) => b.frequencies[h]![ib]!))
        : 0,
    };
  });

  let variation: number | null = null;
  if (sameActions && shared.length > 0) {
    variation = mean(
      shared.map((h) => {
        const fa = a.frequencies[h]!;
        const fb = b.frequencies[h]!;
        return fa.reduce((total, f, i) => total + Math.abs(f - fb[i]!), 0) / 2;
      }),
    );
  }

  let ev: NodeComparison["ev"] = null;
  if (a.ev_bb && b.ev_bb) {
    const evA = a.ev_bb;
    const evB = b.ev_bb;
    const hands = shared.filter((h) => h in evA && h in evB);
    if (hands.length > 0 && common.length > 0) {
      const diffs = hands.flatMap((h) =>
        common.map(
          (x) =>
            evB[h]![b.actions.indexOf(x)]! - evA[h]![a.actions.indexOf(x)]!,
        ),
      );
      ev = { meanDifference: mean(diffs), hands: hands.length };
    }
  }

  return {
    label: label(a),
    hands: shared.length,
    onlyInA: Object.keys(a.frequencies).length - shared.length,
    onlyInB: Object.keys(b.frequencies).length - shared.length,
    sameActions,
    actions,
    variation,
    ev,
  };
}

const text = (value: unknown) =>
  value === undefined || value === null
    ? "not set"
    : typeof value === "string"
      ? value
      : JSON.stringify(value);

function setup(run: StoredSolverRun): Record<string, unknown> {
  const game = (run.request.game ?? {}) as Record<string, unknown>;
  const configuration = (run.request.configuration ?? {}) as Record<
    string,
    unknown
  >;
  const rake = (game.rake ?? {}) as Record<string, unknown>;
  const streets = configuration.streets as
    { oop?: { sizes?: unknown } }[] | undefined;
  const ranges = (configuration.ranges ?? {}) as { oop?: object; ip?: object };
  const size = (r?: object) => (r ? Object.keys(r).length : undefined);
  return {
    Board: Array.isArray(configuration.board)
      ? configuration.board.join(" ")
      : undefined,
    Pot: game.pot,
    "Effective stack": game.effective_stack,
    Rake: rake.percent === undefined ? undefined : `${text(rake.percent)}%`,
    "Bet sizes": streets?.[0]?.oop?.sizes,
    "Range size (OOP, IP hands)":
      size(ranges.oop) === undefined
        ? undefined
        : `${size(ranges.oop)}, ${size(ranges.ip)}`,
    Algorithm: `${run.metadata.algorithm} ${run.metadata.algorithm_version}`,
    Iterations: run.metadata.iterations,
    Seed: run.metadata.seed,
  };
}

const SPOT_FIELDS = ["Board", "Pot", "Effective stack", "Rake"];

function cautionsFor(run: StoredSolverRun, name: string): string[] {
  const out: string[] = [];
  if (run.status === "partial")
    out.push(`Run ${name} is partial: it stopped before it finished.`);
  if (run.convergence === "not_converged") {
    out.push(
      `Run ${name} did not converge to its target; its strategy is still exploitable.`,
    );
  } else if (run.convergence === "unknown") {
    out.push(
      `Run ${name}'s convergence is unknown: the engine had no target to compare with.`,
    );
  }
  return out;
}

export function compareRuns(
  a: StoredSolverRun,
  b: StoredSolverRun,
): RunComparison {
  const sa = setup(a);
  const sb = setup(b);
  const differences = Object.keys(sa)
    .filter((field) => text(sa[field]) !== text(sb[field]))
    .map((field) => ({ field, a: text(sa[field]), b: text(sb[field]) }));

  const cautions = [...cautionsFor(a, "A"), ...cautionsFor(b, "B")];
  if (differences.some((d) => SPOT_FIELDS.includes(d.field))) {
    cautions.push(
      "These runs solve a different spot (board, pot, stack or rake differ), so their strategies are not like for like.",
    );
  }

  const nodesB = new Map(b.strategies.map((n) => [key(n), n]));
  const keysA = new Set(a.strategies.map(key));
  const nodes: NodeComparison[] = [];
  const onlyInA: string[] = [];
  for (const node of a.strategies) {
    const other = nodesB.get(key(node));
    if (other) nodes.push(compareNode(node, other));
    else onlyInA.push(label(node));
  }
  const onlyInB = b.strategies.filter((n) => !keysA.has(key(n))).map(label);

  const variations = nodes.flatMap((n) =>
    n.variation === null ? [] : [n.variation],
  );
  return {
    differences,
    cautions,
    nodes,
    onlyInA,
    onlyInB,
    overallVariation: variations.length ? mean(variations) : null,
    evCompared: nodes.filter((n) => n.ev !== null).length,
  };
}
