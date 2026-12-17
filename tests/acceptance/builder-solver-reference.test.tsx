import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import type {
  SolverRunClient,
  StoredSolverRun,
} from "../../src/database/solver-runs";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = {
  path: "C:/data/gtoadvisor.db",
  schemaVersion: 5,
  integrityOk: true,
};

const stored: StoredSolverRun = {
  jobId: "j",
  solutionId: "s1",
  name: "As 7d 2c",
  status: "completed",
  convergence: "converged",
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
    convergence: { status: "converged" },
  },
  strategies: [
    { player: "OOP", path: [], actions: ["check"], frequencies: { KsQs: [1] } },
  ],
  warnings: [],
};

const runs: SolverRunClient = {
  save: vi.fn(),
  remove: vi.fn(),
  list: vi.fn(async () => [stored]),
  load: vi.fn(async () => stored),
};

beforeEach(() => localStorage.clear());

describe("Range Builder: solver run as reference", () => {
  it("offers a saved run and shows that it is solver output", async () => {
    render(
      <App
        loadStatus={async () => status}
        strategies={createManualProvider([])}
        ranges={memoryRanges()}
        solverRuns={runs}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Range Builder" }));
    fireEvent.click(screen.getByRole("gridcell", { name: /^AKs/ }));
    fireEvent.click(screen.getByRole("button", { name: /Evaluate/ }));
    const option = await screen.findByRole("option", {
      name: "Solver run: As 7d 2c (first decision)",
    });
    expect(option).toBeInTheDocument();
    expect(screen.getByText(/Solver output/i)).toBeInTheDocument();
  });
});
