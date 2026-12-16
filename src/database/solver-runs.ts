import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import type { ResultMessage } from "../engine-client/client";
import type {
  ConvergenceStatus,
  NodeStrategy,
  ResultMetadata,
} from "../engine-client/messages";

type Invoke = (
  command: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

/** The engine's own algorithms; any other result (a mock, an illustration) is not solver output. */
export const SOLVER_ALGORITHMS = ["cfr", "cfr_plus", "dcfr"] as const;

export interface SolverRunSummary {
  jobId: string;
  solutionId: string;
  name: string;
  status: "completed" | "partial";
  convergence: ConvergenceStatus;
  createdAt: string;
  /** The request that made the run, as sent to the engine. */
  request: Record<string, unknown>;
  metadata: ResultMetadata;
}

export interface StoredSolverRun extends SolverRunSummary {
  strategies: NodeStrategy[];
  warnings: string[];
}

export interface SolverRunClient {
  save: (
    request: Record<string, unknown>,
    result: ResultMessage,
    name: string,
  ) => Promise<void>;
  list: () => Promise<SolverRunSummary[]>;
  load: (solutionId: string) => Promise<StoredSolverRun | null>;
  remove: (solutionId: string) => Promise<void>;
}

/** Why a result cannot be kept as a solver run, or null when it can. */
export function unsavableReason(result: ResultMessage): string | null {
  if (
    !(SOLVER_ALGORITHMS as readonly string[]).includes(
      result.metadata.algorithm,
    )
  ) {
    return `"${result.metadata.algorithm}" is not one of the engine's solver algorithms, so it is not solver output`;
  }
  if (
    result.status === "partial" &&
    result.metadata.convergence.status === "converged"
  ) {
    return "a partial result cannot be converged";
  }
  return null;
}

function isSummary(value: unknown): value is SolverRunSummary {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.jobId === "string" &&
    typeof v.solutionId === "string" &&
    typeof v.name === "string" &&
    (v.status === "completed" || v.status === "partial") &&
    ["converged", "not_converged", "unknown"].includes(
      v.convergence as string,
    ) &&
    typeof v.createdAt === "string" &&
    typeof v.request === "object" &&
    v.request !== null &&
    typeof v.metadata === "object" &&
    v.metadata !== null
  );
}

export function createSolverRunClient(
  invoke: Invoke = tauriInvoke,
): SolverRunClient {
  return {
    async save(request, result, name) {
      const reason = unsavableReason(result);
      if (reason) throw new Error(reason);
      const game = (request.game ?? {}) as {
        effective_stack?: number;
        rake?: { percent?: number };
      };
      await invoke("save_solver_run", {
        run: {
          jobId: result.job_id,
          solutionId: result.solution_id,
          name,
          status: result.status,
          convergence: result.metadata.convergence.status,
          stackBb: game.effective_stack ?? null,
          rakePercent: game.rake?.percent ?? null,
          request,
          metadata: result.metadata,
          strategies: result.strategies,
          warnings: result.warnings,
        },
      });
    },
    async list() {
      const result = await invoke("list_solver_runs");
      if (!Array.isArray(result) || !result.every(isSummary)) {
        throw new Error("Invalid solver run list from backend");
      }
      return result;
    },
    async load(solutionId) {
      const result = await invoke("load_solver_run", { solutionId });
      if (result === null) return null;
      const v = result as Record<string, unknown>;
      if (
        !isSummary(result) ||
        !Array.isArray(v.strategies) ||
        !Array.isArray(v.warnings)
      ) {
        throw new Error("Invalid solver run from backend");
      }
      return result as StoredSolverRun;
    },
    async remove(solutionId) {
      await invoke("delete_solver_run", { solutionId });
    },
  };
}

/** Keeps nothing; for the browser and for tests that do not look at storage. */
export const noSolverRuns: SolverRunClient = {
  save: async () => {},
  list: async () => [],
  load: async () => null,
  remove: async () => {},
};

export const solverRunClient: SolverRunClient =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
    ? createSolverRunClient()
    : noSolverRuns;
