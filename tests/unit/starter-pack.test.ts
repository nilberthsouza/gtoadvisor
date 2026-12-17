import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SolverRunClient, SolverRunSummary } from "../../src/database/solver-runs";
import { createEngineClient, type EngineTransport } from "../../src/engine-client/client";
import {
  DEFAULT_PLAN,
  loadPlan,
  packRequest,
  runStarterPack,
  savePlan,
  type PackItem,
} from "../../src/engine-client/starter-pack";
import { noSolverRuns } from "../../src/database/solver-runs";

/** The fields of a request the tests look at. */
interface Sent {
  configuration: { dry_run?: boolean; precision?: string; memory_budget_mb?: number; board: string[] };
}

const ranges = { oop: { AA: 1 }, ip: { KK: 1 } };
const plan = { ...DEFAULT_PLAN, spots: DEFAULT_PLAN.spots.slice(0, 2) };

/** An engine that estimates `bytes` and solves every request. */
function engine(bytes = 1000, spy: (request: Sent) => void = () => {}) {
  const transport: EngineTransport = {
    async *run(sent: unknown) {
      const request = sent as Sent;
      spy(request);
      const base = { schema_version: "1.0", job_id: "job" };
      if (request.configuration.dry_run) {
        yield JSON.stringify({ ...base, type: "estimate", estimate: { memory_bytes: bytes } });
        return;
      }
      yield JSON.stringify({
        ...base,
        type: "result",
        status: "completed",
        solution_id: `s-${request.configuration.board.join("")}`,
        metadata: {
          algorithm: "dcfr",
          algorithm_version: "2",
          iterations: 100,
          seed: 1,
          computation_time_ms: 1,
          convergence: { status: "converged" },
        },
        strategies: [],
        warnings: [],
      });
    },
  };
  return createEngineClient(transport);
}

beforeEach(() => localStorage.clear());

describe("starter pack plan", () => {
  it("comes configured with flop, turn and river spots", () => {
    expect([...new Set(DEFAULT_PLAN.spots.map((s) => s.board.split(" ").length))].sort()).toEqual([
      3, 4, 5,
    ]);
  });

  it("builds compact requests inside the memory budget", () => {
    const request = packRequest(plan, plan.spots[0]!, ranges) as unknown as Sent;
    expect(request.configuration.precision).toBe("compact");
    expect(request.configuration.memory_budget_mb).toBe(Number(plan.memoryMb));
    expect(request.configuration.dry_run).toBeUndefined();
  });

  it("keeps the edited plan, and ignores a broken one", () => {
    savePlan({ ...plan, memoryMb: "900" });
    expect(loadPlan().memoryMb).toBe("900");
    localStorage.setItem("gtoadvisor.starterPack", "{broken");
    expect(loadPlan()).toEqual(DEFAULT_PLAN);
  });
});

describe("running the starter pack", () => {
  const run = (options: Partial<Parameters<typeof runStarterPack>[0]> = {}) => {
    let items: PackItem[] = [];
    return runStarterPack({
      plan,
      ranges,
      engine: engine(),
      runs: noSolverRuns,
      onUpdate: (next) => (items = next),
      ...options,
    }).then(() => items);
  };

  it("estimates, solves and saves every spot", async () => {
    const save = vi.fn(async () => {});
    const items = await run({ runs: { ...noSolverRuns, save } });
    expect(items.map((i) => i.state)).toEqual(["done", "done"]);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("skips a spot that does not fit the memory budget", async () => {
    const spy = vi.fn();
    const items = await run({ engine: engine(9e9, spy) });
    expect(items[0]).toMatchObject({ state: "too-big", detail: "needs 9000 MB" });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("does not solve again what is already saved", async () => {
    const request = packRequest(plan, plan.spots[0]!, ranges);
    const runs: SolverRunClient = {
      ...noSolverRuns,
      // The database gives the keys back in another order.
      list: async () => [
        {
          request: Object.fromEntries(Object.entries(request).reverse()),
        } as unknown as SolverRunSummary,
      ],
    };
    const items = await run({ runs });
    expect(items.map((i) => i.state)).toEqual(["saved", "done"]);
  });

  it("goes on after a spot that fails, and stops when asked", async () => {
    let calls = 0;
    const failing = createEngineClient({
      // eslint-disable-next-line require-yield
      async *run() {
        calls += 1;
        throw new Error("boom");
      },
    });
    const items = await run({ engine: failing });
    expect(items.map((i) => i.state)).toEqual(["failed", "failed"]);
    calls = 0;
    const stopped = await run({ engine: failing, shouldStop: () => calls > 0 });
    expect(stopped.map((i) => i.state)).toEqual(["failed", "pending"]);
  });
});
