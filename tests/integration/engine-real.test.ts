// Runs the real engine. Skipped unless GTOADVISOR_ENGINE points at a build of gtoadvisor-engine:
//   $env:GTOADVISOR_ENGINE = "..\gtoadvisor-engine\target\release\gtoadvisor-engine.exe"
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  createEngineClient,
  isConverged,
} from "../../src/engine-client/client";
import { compareRuns } from "../../src/engine-client/compare-runs";
import {
  buildRequest,
  DEFAULT_FORM,
  type SolveForm,
} from "../../src/engine-client/solve-request";
import type { StoredSolverRun } from "../../src/database/solver-runs";
import { walkLine, toFlop, type Choice } from "../../src/core/ranges/preflop-line";
import { flopRequest, walkRun } from "../../src/services/flop-solver";

const program = process.env.GTOADVISOR_ENGINE;

const form = (patch: Partial<SolveForm> = {}): SolveForm => ({
  ...DEFAULT_FORM,
  board: "As 7d 2c 9h 3s",
  pot: "10",
  stack: "50",
  iterations: "300",
  seed: "1",
  target: "0.5",
  memoryMb: "500",
  ...patch,
});
const ranges = { oop: { AQs: 1, KK: 1, QQ: 1 }, ip: { AKo: 1, JJ: 1, A9s: 1 } };

const client = createEngineClient({
  async *run(request) {
    const done = spawnSync(program!, {
      input: JSON.stringify(request),
      encoding: "utf8",
    });
    if (done.error) throw done.error;
    yield* done.stdout.split("\n").filter((line) => line.trim() !== "");
  },
});

describe.skipIf(!program)("the real engine", () => {
  it("estimates a river spot", async () => {
    const estimate = await client.estimate(
      buildRequest(form(), ranges, { dryRun: true }),
    );
    expect(estimate.decision_nodes).toBeGreaterThan(0);
  });

  it("accepts the EV nodes the form asks for, solves and returns EV", async () => {
    const outcome = await client.solve(buildRequest(form(), ranges));
    const result = outcome.results[0]!;
    expect(["converged", "not_converged", "unknown"]).toContain(
      result.metadata.convergence.status,
    );
    expect(result.strategies.length).toBeGreaterThanOrEqual(2);
    expect(result.strategies.some((node) => node.ev_bb !== undefined)).toBe(
      true,
    );
    expect(typeof isConverged(result)).toBe("boolean");
  }, 120_000);

  it("accepts the fractional bet paths of a flop preset", async () => {
    const request = buildRequest(
      form({
        board: "As 7d 2c",
        pot: "5.5",
        stack: "97.5",
        iterations: "2",
        target: "",
        memoryMb: "3000",
      }),
      { oop: { AQs: 1, KK: 1 }, ip: { AKo: 1, JJ: 1 } },
    );
    const outcome = await client.solve(request);
    expect(
      outcome.results[0]!.strategies.some((node) => node.ev_bb !== undefined),
    ).toBe(true);
  }, 240_000);

  it("solves a batch of boards and a stack sweep, item by item", async () => {
    const boards = await client.solve(
      buildRequest(
        form({
          batchMode: "boards",
          batchValues: "As 7d 2c 9h 3s\nKh Qd 5s 8c 2d",
        }),
        ranges,
      ),
    );
    expect(boards.results.map((r) => r.item?.board)).toEqual([
      ["As", "7d", "2c", "9h", "3s"],
      ["Kh", "Qd", "5s", "8c", "2d"],
    ]);
    const stacks = await client.solve(
      buildRequest(
        form({ batchMode: "stacks", batchValues: "30, 50" }),
        ranges,
      ),
    );
    expect(stacks.results.map((r) => r.item?.value)).toEqual([30, 50]);
    expect(stacks.errors).toEqual([]);
  }, 240_000);

  it("compares two real runs", async () => {
    const run = async (seed: string): Promise<StoredSolverRun> => {
      const request = buildRequest(form({ seed }), ranges);
      const result = (await client.solve(request)).results[0]!;
      return {
        jobId: result.job_id,
        solutionId: result.solution_id,
        name: seed,
        status: result.status,
        convergence: result.metadata.convergence.status,
        createdAt: "",
        request,
        metadata: result.metadata,
        strategies: result.strategies,
        warnings: result.warnings,
      };
    };
    const comparison = compareRuns(await run("1"), await run("2"));
    expect(comparison.nodes.length).toBeGreaterThan(0);
    expect(comparison.evCompared).toBeGreaterThan(0);
  }, 240_000);

  it("solves the flop of the Study line and can walk it", async () => {
    const line: Choice[] = ["fold", "fold", "fold", "raise", "fold", "call"];
    const flop = toFlop(line)!;
    const request = flopRequest(flop, ["As", "Jh", "9d"], walkLine(line), { iterations: 2 });
    const result = (await client.solve(request)).results[0]!;
    const run = { strategies: result.strategies } as StoredSolverRun;
    // Check, bet, raise, call: every decision on the way is reported.
    const choices: string[] = [];
    for (const kind of ["check", "bet", "raise", "call"]) {
      const step = walkRun(run, flop, choices).steps.at(-1)!;
      choices.push(step.actions.find((a) => a.kind === kind)!.id);
    }
    expect(walkRun(run, flop, choices).closed).toBe(true);
  }, 600_000);
});
