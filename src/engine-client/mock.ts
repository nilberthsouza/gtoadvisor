// A scripted engine for tests and for developing the screens without a solver. Everything it
// returns is labelled as a mock in `warnings`; none of it is solver output.

import type { EngineTransport } from "./client";
import type { ConvergenceStatus, ErrorCode } from "./messages";

export interface MockOptions {
  iterations?: number;
  /** Defaults to "mock", which is never stored as solver output. */
  algorithm?: string;
  steps?: number;
  convergence?: ConvergenceStatus;
  partial?: boolean;
  schemaVersion?: string;
  error?: { code: ErrorCode; message: string };
  /** The stream stops after `accepted`. */
  truncate?: boolean;
  /** Number of items of a batch, and the one that fails. */
  batch?: number;
  failItem?: number;
  estimate?: Record<string, unknown>;
}

export function createMockTransport(
  options: MockOptions = {},
): EngineTransport {
  const {
    iterations = 1000,
    steps = 5,
    convergence = "converged",
    partial = false,
    schemaVersion = "1.0",
    batch,
    failItem,
  } = options;
  const base = { schema_version: schemaVersion, job_id: "mock-job" };

  const result = (item?: object) => ({
    ...base,
    type: "result",
    status: partial ? "partial" : "completed",
    solution_id: `mock-solution${item ? `-${(item as { index: number }).index}` : ""}`,
    metadata: {
      algorithm: options.algorithm ?? "mock",
      algorithm_version: "0",
      iterations,
      seed: 1,
      computation_time_ms: 0,
      convergence: { status: convergence },
    },
    strategies: [
      {
        player: "OOP",
        path: [],
        actions: ["check", "bet:3"],
        frequencies: { AsKs: [0.5, 0.5] },
      },
    ],
    warnings: ["Mock engine: not solver output."],
    ...(item ? { item } : {}),
  });

  return {
    async *run() {
      if (options.estimate) {
        yield JSON.stringify({
          ...base,
          type: "estimate",
          estimate: options.estimate,
        });
        return;
      }
      if (options.error && !batch) {
        yield JSON.stringify({ ...base, type: "error", error: options.error });
        return;
      }
      yield JSON.stringify({ ...base, type: "accepted" });
      if (options.truncate) return;
      const items = batch ?? 1;
      for (let index = 0; index < items; index++) {
        const item = batch ? { index, total: batch } : undefined;
        for (let step = 1; step <= steps; step++) {
          yield JSON.stringify({
            ...base,
            type: "progress",
            progress: {
              iterations_done: Math.round((iterations * step) / steps),
              iterations_total: iterations,
            },
            ...(item ? { item } : {}),
          });
        }
        if (failItem === index) {
          yield JSON.stringify({
            ...base,
            type: "error",
            error: { code: "INTERNAL", message: "item failed" },
            item,
          });
        } else {
          yield JSON.stringify(result(item));
        }
      }
    },
  };
}
