import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SolverRunClient, StoredSolverRun } from "../../src/database/solver-runs";
import type { EngineClient, ResultMessage } from "../../src/engine-client/client";
import { PreflopStudy } from "../../src/features/range-viewer/PreflopStudy";

const press = (group: string, action: string) =>
  fireEvent.click(
    within(screen.getByRole("group", { name: group })).getByRole("button", { name: action }),
  );

function fakes() {
  const saved: StoredSolverRun[] = [];
  const requests: Record<string, unknown>[] = [];
  const result = {
    schema_version: "1.0",
    type: "result",
    job_id: "j",
    status: "completed",
    solution_id: "s1",
    metadata: {
      algorithm: "dcfr",
      algorithm_version: "1",
      iterations: 200,
      seed: 1,
      computation_time_ms: 1,
      convergence: { status: "converged" },
    },
    strategies: [
      { player: "OOP", path: [], actions: ["check", "bet:1.815"], frequencies: { KsQs: [1, 0] } },
      {
        player: "IP",
        path: ["check"],
        actions: ["check", "bet:1.815"],
        frequencies: { AhKh: [0.25, 0.75] },
      },
    ],
    warnings: [],
  } as ResultMessage;
  const engine: EngineClient = {
    estimate: async () => ({ memory_bytes_compact: 5e8 }),
    solve: async (request) => {
      requests.push(request as Record<string, unknown>);
      return { jobId: "j", results: [result], errors: [] };
    },
  };
  const runs: SolverRunClient = {
    save: async (request, found, name) => {
      saved.push({
        jobId: found.job_id,
        solutionId: found.solution_id,
        name,
        status: found.status,
        convergence: "converged",
        createdAt: "1",
        request,
        metadata: found.metadata,
        strategies: found.strategies,
        warnings: [],
      });
    },
    list: async () => saved,
    load: async (id) => saved.find((r) => r.solutionId === id) ?? null,
    remove: async () => {},
  };
  return { engine, runs, requests };
}

function toTheFlop() {
  press("BTN", "Raise 2.5");
  press("SB", "Fold");
  press("BB", "Call");
  press("Flop", "Choose flop");
  const dialog = screen.getByRole("dialog", { name: "Choose the flop" });
  for (const name of ["ace of spades", "jack of hearts", "nine of diamonds"]) {
    fireEvent.click(within(dialog).getByRole("button", { name }));
  }
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
}

describe("solver on the flop", () => {
  it("solves the spot of the line and shows the result", async () => {
    const { engine, runs, requests } = fakes();
    render(<PreflopStudy engine={engine} runs={runs} />);
    toTheFlop();
    fireEvent.click(screen.getByRole("button", { name: "Solve this flop" }));

    expect(await screen.findByRole("combobox", { name: "Flop strategy" })).toHaveValue("s1");
    expect(requests[0]).toMatchObject({
      game: { pot: 5.5, effective_stack: 97.5 },
      configuration: {
        board: ["As", "Jh", "9d"],
        oop_position: "BB",
        ip_position: "BTN",
        previous_aggressor: "ip",
      },
    });
    expect(await screen.findByText(/· Solver output/i)).toBeInTheDocument();

    press("BB, flop 1", "Check");
    expect(await screen.findByRole("gridcell", { name: /^AKs: Bet 1.815 bb 75%/ })).toBeVisible();
    press("BTN, flop 2", "Check");
    expect(screen.getByText("Betting is closed.")).toBeVisible();
  });

  it("says when the run does not reach a decision", async () => {
    const { engine, runs } = fakes();
    render(<PreflopStudy engine={engine} runs={runs} />);
    toTheFlop();
    fireEvent.click(screen.getByRole("button", { name: "Solve this flop" }));
    await screen.findByText(/· Solver output/i);
    press("BB, flop 1", "Bet 1.815");
    expect(screen.getByText("This run has no strategy beyond this point.")).toBeVisible();
  });
});
