import { useEffect, useRef, useState } from "react";
import type { Step } from "../../core/ranges/preflop-line";
import type { Card } from "../../core/training/cards";
import type { SolverRunClient, SolverRunSummary, StoredSolverRun } from "../../database/solver-runs";
import { EngineRunError, type EngineClient } from "../../engine-client/client";
import { flopRequest, matchingRuns, positions, type Flop } from "../../services/flop-solver";

/** The saved runs for the flop on screen and the solve of it. `source` null means the sample. */
export function useFlopSolver(
  engine: EngineClient,
  runs: SolverRunClient,
  flop: Flop | null,
  board: readonly Card[],
  preflop: readonly Step[],
) {
  const [saved, setSaved] = useState<SolverRunSummary[]>([]);
  /** "" follows the newest matching run; "sample" keeps the illustration. */
  const [choice, setChoice] = useState("");
  const [stored, setStored] = useState<StoredSolverRun | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const solvable = flop !== null && flop.seats.length === 2 && board.length === 3;
  const matching = solvable ? matchingRuns(saved, flop, board) : [];
  const source =
    choice === "sample"
      ? null
      : (matching.find((r) => r.solutionId === choice)?.solutionId ??
        matching[0]?.solutionId ??
        null);

  const refresh = () =>
    runs.list().then(
      (list) => setSaved([...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
      (reason: unknown) => setProblem(`Saved runs could not be loaded: ${String(reason)}`),
    );
  useEffect(() => {
    void refresh();
    // Leaving the screen stops the solve: there would be no way left to cancel it.
    return () => abort.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs]);

  useEffect(() => {
    if (!source) return;
    let live = true;
    runs.load(source).then(
      (run) => live && setStored(run),
      (reason: unknown) => live && setProblem(`The run could not be loaded: ${String(reason)}`),
    );
    return () => {
      live = false;
    };
  }, [runs, source]);

  const solve = async () => {
    if (!solvable) return;
    const controller = new AbortController();
    abort.current = controller;
    const { signal } = controller;
    setProblem(null);
    setStatus("Measuring the tree…");
    try {
      const estimate = await engine.estimate(
        flopRequest(flop, board, preflop, { dryRun: true }),
        { signal },
      );
      const mb = Number(estimate.memory_bytes_compact ?? estimate.memory_bytes) / 1e6;
      if (mb > 1500) throw new Error(`This spot needs ${Math.ceil(mb)} MB, above the 1500 MB limit.`);
      setStatus("Solving… it can take a few minutes.");
      const request = flopRequest(flop, board, preflop);
      const result = (
        await engine.solve(request, {
          signal,
          onProgress: ({ iterations_done, iterations_total }) =>
            setStatus(`Solving: ${iterations_done} of ${iterations_total} iterations`),
        })
      ).results[0]!;
      const [oop, ip] = positions(flop);
      await runs.save(request, result, `${board.join(" ")} · ${oop} vs ${ip}`);
      await refresh();
      setChoice(result.solution_id);
    } catch (error) {
      setProblem(
        error instanceof EngineRunError && error.code === "CANCELLED"
          ? "The solve was cancelled."
          : error instanceof Error
            ? error.message
            : String(error),
      );
    } finally {
      setStatus(null);
      abort.current = null;
    }
  };

  return {
    solvable,
    matching,
    source,
    /** The loaded run of the chosen source, once it arrived. */
    run: stored && stored.solutionId === source ? stored : null,
    choose: setChoice,
    status,
    problem,
    solve,
    cancel: () => abort.current?.abort(),
  };
}
