import { useEffect, useState } from "react";
import {
  solverRunClient,
  type SolverRunClient,
} from "../../database/solver-runs";
import type { RangeClient } from "../../database/ranges";
import { loadSolverReferences } from "../../services/solver-reference";
import type {
  LoadedStrategy,
  StrategyProvider,
} from "../../services/strategy-provider";

/** Provided and saved ranges and saved solver runs, read when mounted; null while reading. */
export function useReferences(
  provider: StrategyProvider,
  ranges: RangeClient,
  runs: SolverRunClient = solverRunClient,
) {
  const [references, setReferences] = useState<LoadedStrategy[] | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all([
      provider.load().catch(() => []),
      ranges.list().then(
        ({ strategies }) => strategies,
        () => [],
      ),
      loadSolverReferences(runs).catch(() => []),
    ]).then(([provided, saved, solved]) => {
      if (active) setReferences([...provided, ...saved, ...solved]);
    });
    return () => {
      active = false;
    };
  }, [provider, ranges, runs]);
  return references;
}
