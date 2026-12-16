import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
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

const stored = (
  id: string,
  patch: Partial<StoredSolverRun> = {},
  check = 0.5,
): StoredSolverRun => ({
  jobId: `job-${id}`,
  solutionId: id,
  name: `Run ${id}`,
  status: "completed",
  convergence: "converged",
  createdAt: "2026-12-16T00:00:00Z",
  request: {
    game: { pot: 5.5, effective_stack: 97.5, rake: { percent: 0 } },
    configuration: { board: ["As", "7d", "2c"] },
  },
  metadata: {
    algorithm: "dcfr",
    algorithm_version: "1",
    iterations: 500,
    seed: 1,
    computation_time_ms: 1,
    convergence: { status: "converged" },
  },
  strategies: [
    {
      player: "OOP",
      path: [],
      board: ["As", "7d", "2c"],
      actions: ["check", "bet:3"],
      frequencies: { AA: [check, 1 - check] },
    },
  ],
  warnings: [],
  ...patch,
});

function client(runs: StoredSolverRun[]): SolverRunClient {
  return {
    save: vi.fn(),
    list: vi.fn(async () =>
      runs.map((r) => ({ ...r, strategies: undefined, warnings: undefined })),
    ),
    load: vi.fn(
      async (id: string) => runs.find((r) => r.solutionId === id) ?? null,
    ),
    remove: vi.fn(),
  };
}

async function open(runs: StoredSolverRun[]) {
  render(
    <App
      loadStatus={async () => status}
      strategies={createManualProvider([])}
      ranges={memoryRanges()}
      solverRuns={client(runs)}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
  await screen.findByRole("region", { name: "Saved runs" });
}

const pick = (name: string) =>
  fireEvent.click(screen.getByLabelText(`Select ${name} to compare`));
const compare = () =>
  fireEvent.click(screen.getByRole("button", { name: "Compare selected" }));

beforeEach(() => localStorage.clear());

describe("Analyze: comparison", () => {
  it("needs exactly two runs", async () => {
    await open([stored("A"), stored("B"), stored("C")]);
    const button = screen.getByRole("button", { name: "Compare selected" });
    expect(button).toBeDisabled();
    pick("Run A");
    expect(button).toBeDisabled();
    pick("Run B");
    expect(button).toBeEnabled();
    expect(screen.getByLabelText("Select Run C to compare")).toBeDisabled();
  });

  it("shows how far two strategies are and what differs", async () => {
    await open([
      stored("A", {}, 0.5),
      stored("B", { metadata: { ...stored("B").metadata, seed: 7 } }, 1),
    ]);
    pick("Run A");
    pick("Run B");
    compare();
    const panel = await screen.findByRole("region", { name: "Comparison" });
    expect(panel).toHaveTextContent(
      "Strategies differ by 50.0% on average over 1 nodes",
    );
    const differs = within(panel).getByRole("table", {
      name: "What differs between the two runs",
    });
    expect(
      within(differs).getByRole("row", { name: /Seed 1 7/ }),
    ).toBeInTheDocument();
    const nodes = within(panel).getByRole("table", {
      name: /Nodes in both runs/,
    });
    expect(within(nodes).getByText("OOP: start")).toBeInTheDocument();
    expect(within(nodes).getByText("not in both runs")).toBeInTheDocument();
  });

  it("flags partial and unconverged runs instead of treating them as solved", async () => {
    await open([
      stored("A", { status: "partial", convergence: "not_converged" }),
      stored("B", { convergence: "unknown" }),
    ]);
    pick("Run A");
    pick("Run B");
    compare();
    const panel = await screen.findByRole("region", { name: "Comparison" });
    expect(panel).toHaveTextContent("Run A is partial");
    expect(panel).toHaveTextContent("Run A did not converge");
    expect(panel).toHaveTextContent("Run B's convergence is unknown");
  });

  it("has no accessibility violations", async () => {
    await open([stored("A", {}, 0.5), stored("B", {}, 1)]);
    pick("Run A");
    pick("Run B");
    compare();
    await screen.findByRole("region", { name: "Comparison" });
    const results = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
