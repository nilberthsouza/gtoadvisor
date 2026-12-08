/** Mirrors the pairs allowed by the database (migration 0001). */
export const CLASSIFICATIONS_BY_ORIGIN = {
  ai_generated: ["heuristic"],
  user_created: ["custom_strategy"],
  imported: ["imported_reference"],
  benchmark: ["benchmark_reference"],
  local_simulation: ["solver_output", "statistical_estimate"],
} as const;

export type Origin = keyof typeof CLASSIFICATIONS_BY_ORIGIN;
export type Classification = (typeof CLASSIFICATIONS_BY_ORIGIN)[Origin][number];
export type SolutionStatus =
  | "draft"
  | "running"
  | "partial"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";
export type Convergence = "converged" | "not_converged" | "unknown";

export interface Provenance {
  origin: Origin;
  classification: Classification;
  status: SolutionStatus;
  convergence: Convergence;
  isSample: boolean;
}

export const ORIGIN_LABELS: Record<Origin, string> = {
  ai_generated: "AI-generated",
  user_created: "User-created",
  imported: "Imported",
  benchmark: "Benchmark",
  local_simulation: "Local simulation",
};

export const CLASSIFICATION_LABELS: Record<Classification, string> = {
  heuristic: "Heuristic",
  custom_strategy: "Custom strategy",
  imported_reference: "Imported reference",
  benchmark_reference: "Benchmark reference",
  solver_output: "Solver output",
  statistical_estimate: "Statistical estimate",
};

export function isLegalPair(origin: Origin, classification: Classification): boolean {
  return (CLASSIFICATIONS_BY_ORIGIN[origin] as readonly Classification[]).includes(classification);
}

/** The only source of provenance wording shown to the user (BR-1 to BR-3). */
export function describeProvenance(solution: Provenance) {
  const { origin, classification, status, convergence, isSample } = solution;
  if (!isLegalPair(origin, classification)) {
    throw new Error(`Illegal provenance ${origin}/${classification}`);
  }
  const isSolverSolution = classification === "solver_output";

  const notices: string[] = [];
  if (status === "partial") notices.push("Partial result");
  else if (status !== "completed") notices.push(`Incomplete: ${status}`);
  if (isSample) notices.push("Sample data");

  let convergenceLabel = "Convergence unknown";
  if (convergence === "not_converged") convergenceLabel = "Not converged";
  else if (convergence === "converged" && isSolverSolution && status === "completed") {
    convergenceLabel = "Converged";
  }

  return {
    origin: ORIGIN_LABELS[origin],
    classification: CLASSIFICATION_LABELS[classification],
    convergence: convergenceLabel,
    isSolverSolution,
    notices,
  };
}
