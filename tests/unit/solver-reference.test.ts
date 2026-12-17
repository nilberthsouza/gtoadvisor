import { describe, expect, it, vi } from "vitest";
import type {
  SolverRunClient,
  StoredSolverRun,
} from "../../src/database/solver-runs";
import {
  loadSolverReferences,
  referenceFromRun,
} from "../../src/services/solver-reference";

const run = (patch: Partial<StoredSolverRun> = {}): StoredSolverRun => ({
  jobId: "j",
  solutionId: "s1",
  name: "As 7d 2c · Single-raised pot",
  status: "completed",
  convergence: "not_converged",
  createdAt: "",
  request: {
    game: { effective_stack: 97.5 },
    configuration: { oop_position: "BB" },
  },
  metadata: {
    algorithm: "dcfr",
    algorithm_version: "1",
    iterations: 1,
    seed: 1,
    computation_time_ms: 1,
    convergence: { status: "not_converged" },
  },
  strategies: [
    {
      player: "IP",
      path: ["check"],
      actions: ["check"],
      frequencies: { AsKs: [1] },
    },
    {
      player: "OOP",
      path: [],
      actions: ["check", "bet:1.815"],
      // The engine may order a combo differently from the app.
      frequencies: { KsAs: [0.25, 0.75], AhAs: [1, 0] },
    },
  ],
  warnings: [],
  ...patch,
});

describe("solver run as a reference", () => {
  it("takes the first decision, with actions and combos in the app's form", () => {
    const reference = referenceFromRun(run())!;
    expect(reference.strategy.actions).toEqual([
      { id: "check", kind: "check" },
      { id: "bet1.815", kind: "bet", sizeBb: 1.815 },
    ]);
    expect(reference.strategy.hands.AsKs).toEqual({
      check: 0.25,
      "bet1.815": 0.75,
    });
    expect(reference.strategy.hands.AsAh).toEqual({ check: 1, "bet1.815": 0 });
  });

  it("keeps where it applies and how far it can be trusted", () => {
    const reference = referenceFromRun(run())!;
    expect(reference.position).toBe("BB");
    expect(reference.stackBb).toBe(97.5);
    expect(reference.name).toContain("As 7d 2c");
    expect(reference.provenance).toMatchObject({
      classification: "solver_output",
      convergence: "not_converged",
      status: "completed",
    });
  });

  it("offers nothing for a run without a readable first decision", () => {
    expect(referenceFromRun(run({ strategies: [] }))).toBeNull();
    const odd = run({
      strategies: [
        {
          player: "OOP",
          path: [],
          actions: ["dance"],
          frequencies: { AsKs: [1] },
        },
      ],
    });
    expect(referenceFromRun(odd)).toBeNull();
  });

  it("loads the saved runs and skips the ones that cannot be read", async () => {
    const client: SolverRunClient = {
      save: vi.fn(),
      remove: vi.fn(),
      list: vi.fn(async () => [run(), run({ solutionId: "gone" })]),
      load: vi.fn(async (id) => {
        if (id === "gone") throw new Error("broken");
        return run();
      }),
    };
    expect(await loadSolverReferences(client)).toHaveLength(1);
  });
});
