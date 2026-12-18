// A saved solver run as a reference for the Range Builder: the strategy of its first decision.
// It keeps the run's classification and convergence, so the screen shows how far to trust it.

import type { SolverRunClient, StoredSolverRun } from "../database/solver-runs";
import { POSITIONS } from "../core/ranges/spot";
import { parseStrategy, type Action } from "../core/ranges/strategy";
import { comboOf } from "../core/training/cards";
import type { LoadedStrategy } from "./strategy-provider";

/** The newest runs offered; each one is read in full. */
const LIMIT = 20;

export function toAction(name: string): Action | null {
  if (name === "fold" || name === "check" || name === "call")
    return { id: name, kind: name };
  const sized = /^(bet|raise):(\d+(?:\.\d+)?)$/.exec(name);
  if (!sized) return null;
  const kind = sized[1] as "bet" | "raise";
  return { id: `${kind}${sized[2]}`, kind, sizeBb: Number(sized[2]) };
}

export function referenceFromRun(run: StoredSolverRun): LoadedStrategy | null {
  const root = run.strategies.find((node) => node.path.length === 0);
  if (!root) return null;
  const actions = root.actions.map(toAction);
  if (actions.some((action) => action === null)) return null;

  const hands: Record<string, Record<string, number>> = {};
  for (const [combo, row] of Object.entries(root.frequencies)) {
    if (combo.length !== 4) return null;
    hands[comboOf(combo.slice(0, 2), combo.slice(2))] = Object.fromEntries(
      actions.map((action, i) => [action!.id, row[i]!]),
    );
  }
  const parsed = parseStrategy({ actions, hands });
  if (!parsed.ok) return null;

  const game = (run.request.game ?? {}) as { effective_stack?: unknown };
  const configuration = (run.request.configuration ?? {}) as {
    oop_position?: unknown;
  };
  return {
    id: `solver:${run.solutionId}`,
    name: `Solver run: ${run.name} (first decision)`,
    position: POSITIONS.find((p) => p === configuration.oop_position) ?? null,
    stackBb:
      typeof game.effective_stack === "number" ? game.effective_stack : null,
    strategy: parsed.strategy,
    provenance: {
      origin: "local_simulation",
      classification: "solver_output",
      status: run.status,
      convergence: run.convergence,
      isSample: false,
    },
  };
}

export async function loadSolverReferences(
  runs: SolverRunClient,
): Promise<LoadedStrategy[]> {
  const summaries = await runs.list();
  const loaded = await Promise.all(
    summaries.slice(0, LIMIT).map((summary) =>
      runs.load(summary.solutionId).then(
        (run) => (run ? referenceFromRun(run) : null),
        () => null,
      ),
    ),
  );
  return loaded.filter((reference) => reference !== null);
}
