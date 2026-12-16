import { describe, expect, it } from "vitest";
import { compareRuns } from "../../src/engine-client/compare-runs";
import type { StoredSolverRun } from "../../src/database/solver-runs";
import type { NodeStrategy } from "../../src/engine-client/messages";

const node = (patch: Partial<NodeStrategy> = {}): NodeStrategy => ({
  player: "OOP",
  path: [],
  board: ["As", "7d", "2c"],
  actions: ["check", "bet:3"],
  frequencies: { AA: [0.5, 0.5], KK: [1, 0] },
  ...patch,
});

const run = (
  patch: Partial<StoredSolverRun> = {},
  strategies = [node()],
): StoredSolverRun => ({
  jobId: "job",
  solutionId: "sol",
  name: "run",
  status: "completed",
  convergence: "converged",
  createdAt: "2026-12-16T00:00:00Z",
  request: {
    game: { pot: 5.5, effective_stack: 97.5, rake: { percent: 0, cap: null } },
    configuration: { board: ["As", "7d", "2c"], iterations: 500, seed: 1 },
  },
  metadata: {
    algorithm: "dcfr",
    algorithm_version: "1",
    iterations: 500,
    seed: 1,
    computation_time_ms: 1,
    convergence: { status: "converged" },
  },
  strategies,
  warnings: [],
  ...patch,
});

describe("compareRuns", () => {
  it("finds no difference between a run and itself", () => {
    const result = compareRuns(run(), run());
    expect(result.differences).toEqual([]);
    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0]!.variation).toBe(0);
    expect(result.overallVariation).toBe(0);
  });

  it("measures how far the strategies are: half the total absolute difference", () => {
    const other = run({}, [node({ frequencies: { AA: [1, 0], KK: [1, 0] } })]);
    const result = compareRuns(run(), other);
    // AA moves 0.5 of its weight from bet to check; KK does not move: mean over 2 hands = 0.25.
    expect(result.nodes[0]!.variation).toBeCloseTo(0.25, 9);
    expect(result.overallVariation).toBeCloseTo(0.25, 9);
    const check = result.nodes[0]!.actions.find((a) => a.action === "check")!;
    expect(check.meanA).toBeCloseTo(0.75, 9);
    expect(check.meanB).toBeCloseTo(1, 9);
  });

  it("compares only the hands both runs have", () => {
    const other = run({}, [
      node({ frequencies: { AA: [0.5, 0.5], QQ: [0, 1] } }),
    ]);
    const result = compareRuns(run(), other);
    expect(result.nodes[0]!.hands).toBe(1);
    expect(result.nodes[0]!.onlyInA).toBe(1);
    expect(result.nodes[0]!.onlyInB).toBe(1);
  });

  it("lists nodes only one run reaches and does not compare different actions", () => {
    const a = run({}, [
      node(),
      node({ path: ["check"], actions: ["check"], frequencies: { AA: [1] } }),
    ]);
    const b = run({}, [node({ actions: ["check", "bet:5"] })]);
    const result = compareRuns(a, b);
    expect(result.onlyInA).toEqual(["OOP: check"]);
    expect(result.nodes[0]!.sameActions).toBe(false);
    // Only the action they share is compared, and the node does not enter the overall figure.
    expect(result.nodes[0]!.actions.map((x) => x.action)).toEqual(["check"]);
    expect(result.overallVariation).toBeNull();
  });

  it("names every difference in the setup", () => {
    const b = run({
      request: {
        game: {
          pot: 16.5,
          effective_stack: 92,
          rake: { percent: 5, cap: null },
        },
        configuration: { board: ["Kh", "Qd", "5s"], iterations: 900, seed: 2 },
      },
      metadata: {
        algorithm: "cfr_plus",
        algorithm_version: "2",
        iterations: 900,
        seed: 2,
        computation_time_ms: 1,
        convergence: { status: "converged" },
      },
    });
    const fields = compareRuns(run(), b).differences.map((d) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        "Board",
        "Pot",
        "Effective stack",
        "Rake",
        "Algorithm",
        "Iterations",
        "Seed",
      ]),
    );
  });

  it("warns when a run is partial, not converged or of unknown convergence", () => {
    const partial = run({ status: "partial", convergence: "not_converged" });
    const unknown = run({ convergence: "unknown" });
    const cautions = compareRuns(partial, unknown).cautions.join(" ");
    expect(cautions).toMatch(/partial/i);
    expect(cautions).toMatch(/convergence is unknown/i);
    expect(compareRuns(run(), run()).cautions).toEqual([]);
  });

  it("warns when the spots differ, so the strategies are not like for like", () => {
    const other = run({
      request: {
        game: { pot: 16.5, effective_stack: 92 },
        configuration: { board: ["Kh", "Qd", "5s"] },
      },
    });
    expect(compareRuns(run(), other).cautions.join(" ")).toMatch(
      /different spot/i,
    );
  });

  it("compares EV only when both runs computed it, and never fills a gap", () => {
    const withEv = (a: number, b: number) =>
      node({ ev_bb: { AA: [a, b], KK: [1, 0] } });
    const both = compareRuns(
      run({}, [withEv(2, 3)]),
      run({}, [withEv(2.5, 3)]),
    );
    expect(both.nodes[0]!.ev).not.toBeNull();
    // AA check +0.5, AA bet 0, KK 0, 0: mean per action averaged over hands and actions.
    expect(both.nodes[0]!.ev!.meanDifference).toBeCloseTo(0.125, 9);
    expect(both.evCompared).toBe(1);
    const one = compareRuns(run({}, [withEv(2, 3)]), run());
    expect(one.nodes[0]!.ev).toBeNull();
    expect(one.evCompared).toBe(0);
  });

  it("separates nodes by player, path and board", () => {
    const a = run({}, [node(), node({ player: "IP", path: ["check"] })]);
    const result = compareRuns(a, a);
    expect(result.nodes.map((n) => n.label)).toEqual([
      "OOP: start",
      "IP: check",
    ]);
  });
});
