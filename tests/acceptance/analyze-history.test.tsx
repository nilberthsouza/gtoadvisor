import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import type {
  SolverRunClient,
  SolverRunSummary,
  StoredSolverRun,
} from "../../src/database/solver-runs";
import { createEngineClient } from "../../src/engine-client/client";
import {
  createMockTransport,
  type MockOptions,
} from "../../src/engine-client/mock";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = {
  path: "C:/data/gtoadvisor.db",
  schemaVersion: 5,
  integrityOk: true,
};
const actions = [
  { id: "fold", kind: "fold" },
  { id: "raise", kind: "raise", sizeBb: 3 },
];
const provider = createManualProvider([
  { id: "a", name: "Range A", data: { actions, hands: { AA: { raise: 1 } } } },
  { id: "b", name: "Range B", data: { actions, hands: { KK: { raise: 1 } } } },
]);

const summary = (patch: Partial<SolverRunSummary> = {}): SolverRunSummary => ({
  jobId: "job-old",
  solutionId: "old",
  name: "Kh Qd 5s · Single-raised pot",
  status: "completed",
  convergence: "converged",
  createdAt: "2026-12-15T00:00:00Z",
  request: {},
  metadata: {
    algorithm: "dcfr",
    algorithm_version: "1.0",
    iterations: 800,
    seed: 9,
    computation_time_ms: 5,
    convergence: { status: "converged" },
  },
  ...patch,
});

function fakeRuns(initial: SolverRunSummary[] = []): SolverRunClient {
  let list = initial;
  return {
    save: vi.fn().mockResolvedValue(undefined),
    list: vi.fn(async () => list),
    load: vi.fn(async (id: string): Promise<StoredSolverRun | null> => {
      const found = list.find((r) => r.solutionId === id);
      return found
        ? { ...found, strategies: [], warnings: ["kept warning"] }
        : null;
    }),
    remove: vi.fn(async (id: string) => {
      list = list.filter((r) => r.solutionId !== id);
    }),
  };
}

function open(runs: SolverRunClient, options: MockOptions = {}) {
  render(
    <App
      loadStatus={async () => status}
      strategies={provider}
      ranges={memoryRanges()}
      engine={createEngineClient(createMockTransport(options))}
      solverRuns={runs}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
}

async function solve() {
  fireEvent.change(await screen.findByLabelText("Board"), {
    target: { value: "As 7d 2c" },
  });
  await screen.findAllByRole("option", { name: "Range A" });
  fireEvent.change(screen.getByLabelText("OOP range (BB)"), {
    target: { value: "a" },
  });
  fireEvent.change(screen.getByLabelText("IP range (BTN)"), {
    target: { value: "b" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Solve" }));
}

beforeEach(() => localStorage.clear());

describe("Analyze: saved runs", () => {
  it("saves a finished run with its request and result", async () => {
    const runs = fakeRuns();
    open(runs, { algorithm: "dcfr", iterations: 500 });
    await solve();
    expect(
      await screen.findByText("Saved to the run history."),
    ).toBeInTheDocument();
    expect(runs.save).toHaveBeenCalledTimes(1);
    const [request, result, name] = vi.mocked(runs.save).mock.calls[0]!;
    expect(
      (request as { configuration: { board: string[] } }).configuration.board,
    ).toEqual(["As", "7d", "2c"]);
    expect(result.metadata.algorithm).toBe("dcfr");
    expect(name).toBe("As 7d 2c · Single-raised pot");
  });

  it("says when the result could not be stored, and still shows it", async () => {
    const runs = fakeRuns();
    runs.save = vi.fn().mockRejectedValue(new Error("disk full"));
    open(runs, { algorithm: "dcfr" });
    await solve();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The result was not saved: disk full",
    );
    expect(screen.getByRole("region", { name: "Result" })).toBeInTheDocument();
  });

  it("lists earlier runs with their algorithm, iterations, seed and status", async () => {
    open(
      fakeRuns([
        summary(),
        summary({
          solutionId: "p",
          name: "Partial one",
          status: "partial",
          convergence: "not_converged",
        }),
      ]),
    );
    const panel = await screen.findByRole("region", { name: "Saved runs" });
    expect(panel).toHaveTextContent(
      "Kh Qd 5s · Single-raised pot: converged, dcfr 1.0, 800 iterations, seed 9",
    );
    expect(panel).toHaveTextContent("Partial one: partial");
  });

  it("opens a saved run without calling the engine and keeps its warnings", async () => {
    open(fakeRuns([summary()]));
    fireEvent.click(await screen.findByRole("button", { name: /Open Kh Qd/ }));
    const result = await screen.findByRole("region", { name: "Result" });
    expect(within(result).getByText("kept warning")).toBeInTheDocument();
    expect(result).toHaveTextContent("Converged to the target.");
  });

  it("deletes a saved run", async () => {
    const runs = fakeRuns([summary()]);
    open(runs);
    fireEvent.click(
      await screen.findByRole("button", { name: /Delete Kh Qd/ }),
    );
    await vi.waitFor(() =>
      expect(screen.queryByRole("region", { name: "Saved runs" })).toBeNull(),
    );
    expect(runs.remove).toHaveBeenCalledWith("old");
  });

  it("does not store a result that is not solver output", async () => {
    // The default client refuses a mock result; the form still shows it.
    const { createSolverRunClient } =
      await import("../../src/database/solver-runs");
    const invoke = vi.fn().mockResolvedValue([]);
    open(createSolverRunClient(invoke), {});
    await solve();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /not solver output/,
    );
    expect(invoke).not.toHaveBeenCalledWith(
      "save_solver_run",
      expect.anything(),
    );
  });
});
