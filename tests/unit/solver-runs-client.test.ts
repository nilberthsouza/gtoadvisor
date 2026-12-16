import { describe, expect, it, vi } from "vitest";
import {
  createSolverRunClient,
  unsavableReason,
} from "../../src/database/solver-runs";
import type { ResultMessage } from "../../src/engine-client/client";

const result = (
  patch: Partial<ResultMessage> = {},
  algorithm = "dcfr",
): ResultMessage => ({
  schema_version: "1.0",
  type: "result",
  job_id: "job-1",
  status: "completed",
  solution_id: "sol-1",
  metadata: {
    algorithm,
    algorithm_version: "1",
    iterations: 10,
    seed: 2,
    computation_time_ms: 3,
    convergence: { status: "converged" },
  },
  strategies: [],
  warnings: ["w"],
  ...patch,
});

describe("solver run client", () => {
  it("sends the whole run with the names Rust expects", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    const request = {
      game: { effective_stack: 97.5, rake: { percent: 5 } },
      configuration: {},
    };
    await createSolverRunClient(invoke).save(request, result(), "As 7d 2c");
    expect(invoke).toHaveBeenCalledWith("save_solver_run", {
      run: expect.objectContaining({
        jobId: "job-1",
        solutionId: "sol-1",
        name: "As 7d 2c",
        status: "completed",
        convergence: "converged",
        stackBb: 97.5,
        rakePercent: 5,
        request,
        warnings: ["w"],
      }),
    });
  });

  it("refuses to keep a mock or a partial result called converged", async () => {
    const invoke = vi.fn();
    const client = createSolverRunClient(invoke);
    await expect(client.save({}, result({}, "mock"), "x")).rejects.toThrow(
      /not solver output/,
    );
    await expect(
      client.save({}, result({ status: "partial" }), "x"),
    ).rejects.toThrow(/partial/);
    expect(invoke).not.toHaveBeenCalled();
    expect(unsavableReason(result())).toBeNull();
  });

  it("validates what the backend returns", async () => {
    await expect(
      createSolverRunClient(async () => [{ nope: 1 }]).list(),
    ).rejects.toThrow(/Invalid/);
    expect(await createSolverRunClient(async () => null).load("x")).toBeNull();
    expect(await createSolverRunClient(async () => []).list()).toEqual([]);
  });
});
