import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { createEngineClient } from "../../src/engine-client/client";
import {
  createMockTransport,
  type MockOptions,
} from "../../src/engine-client/mock";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = {
  path: "C:/data/gtoadvisor.db",
  schemaVersion: 4,
  integrityOk: true,
};
const actions = [
  { id: "fold", kind: "fold" },
  { id: "raise", kind: "raise", sizeBb: 3 },
];
const provider = createManualProvider([
  {
    id: "wide",
    name: "Wide range",
    data: {
      actions,
      hands: { AA: { raise: 1 }, KQs: { raise: 0.5, fold: 0.5 } },
    },
  },
  {
    id: "tight",
    name: "Tight range",
    data: { actions, hands: { AKo: { raise: 1 } } },
  },
]);

function open(options: MockOptions = {}, spy?: (request: unknown) => void) {
  const transport = createMockTransport(options);
  const engine = createEngineClient({
    run: (request, signal) => {
      spy?.(request);
      return transport.run(request, signal);
    },
  });
  render(
    <App
      loadStatus={async () => status}
      strategies={provider}
      ranges={memoryRanges()}
      engine={engine}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
}

async function fill() {
  fireEvent.change(await screen.findByLabelText("Board"), {
    target: { value: "As 7d 2c" },
  });
  await screen.findAllByRole("option", { name: "Wide range" });
  fireEvent.change(screen.getByLabelText("OOP range (BB)"), {
    target: { value: "wide" },
  });
  fireEvent.change(screen.getByLabelText("IP range (BTN)"), {
    target: { value: "tight" },
  });
}

beforeEach(() => localStorage.clear());

describe("Analyze: solve form", () => {
  it("opens with a preset already applied", async () => {
    open();
    expect(await screen.findByLabelText("Pot (bb)")).toHaveValue("5.5");
    expect(screen.getByLabelText("Effective stack (bb)")).toHaveValue("97.5");
    expect(screen.getByLabelText("Bets (% of pot)")).toHaveValue("33, 75");
  });

  it("applies another preset", async () => {
    open();
    fireEvent.change(await screen.findByLabelText("Pot type"), {
      target: { value: "3bet" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply preset" }));
    expect(screen.getByLabelText("Pot (bb)")).toHaveValue("16.5");
    expect(screen.getByLabelText("Effective stack (bb)")).toHaveValue("92");
  });

  it("names what is missing instead of sending a bad request", async () => {
    const spy = vi.fn();
    open({}, spy);
    fireEvent.click(await screen.findByRole("button", { name: "Solve" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/board needs 3 cards/i);
    expect(alert).toHaveTextContent(/Choose an OOP range/);
    expect(spy).not.toHaveBeenCalled();
  });

  it("estimates the size of the tree before solving", async () => {
    const spy = vi.fn();
    open(
      {
        estimate: {
          nodes: 1234,
          decision_nodes: 400,
          information_sets: 99,
          memory_bytes: 52_000_000,
        },
      },
      spy,
    );
    await fill();
    fireEvent.click(screen.getByRole("button", { name: "Estimate size" }));
    const panel = await screen.findByRole("region", { name: "Size estimate" });
    expect(panel).toHaveTextContent("1234 nodes, 400 decision nodes");
    expect(panel).toHaveTextContent("Memory 52 MB");
    expect(
      (spy.mock.calls[0]![0] as { configuration: { dry_run: boolean } })
        .configuration.dry_run,
    ).toBe(true);
  });

  it("sends the weights of the chosen ranges and shows the result", async () => {
    const spy = vi.fn();
    open({ convergence: "converged" }, spy);
    await fill();
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    const panel = await screen.findByRole("region", { name: "Result" });
    expect(panel).toHaveTextContent("Converged to the target.");
    const request = spy.mock.calls[0]![0] as {
      configuration: { ranges: { oop: unknown; ip: unknown }; board: string[] };
    };
    expect(request.configuration.board).toEqual(["As", "7d", "2c"]);
    expect(request.configuration.ranges).toEqual({
      oop: { AA: 1, KQs: 0.5 },
      ip: { AKo: 1 },
    });
  });

  it("asks for EV on the first decisions unless that is turned off", async () => {
    const spy = vi.fn();
    open({}, spy);
    await fill();
    const box = screen.getByRole("checkbox", {
      name: /Report EV on the first decisions/,
    });
    expect(box).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    await screen.findByRole("region", { name: "Result" });
    const first = spy.mock.calls[0]![0] as {
      configuration: { nodes?: unknown[] };
    };
    expect(first.configuration.nodes).toHaveLength(4);
    fireEvent.click(box);
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(
      (spy.mock.calls[1]![0] as { configuration: object }).configuration,
    ).not.toHaveProperty("nodes");
  });

  it("does not call an unfinished or unknown run converged", async () => {
    open({ convergence: "unknown" });
    await fill();
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    const panel = await screen.findByRole("region", { name: "Result" });
    expect(panel).toHaveTextContent(/Convergence unknown/);
    expect(panel).toHaveTextContent("Not marked converged.");
  });

  it("shows the engine's error with its code", async () => {
    open({ error: { code: "INSUFFICIENT_MEMORY", message: "needs 9 GB" } });
    await fill();
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "INSUFFICIENT_MEMORY: needs 9 GB",
    );
  });

  it("has no accessibility violations", async () => {
    open();
    await screen.findByLabelText("Board");
    await waitFor(() => within(document.body).getByLabelText("OOP range (BB)"));
    const results = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe("Analyze: batches", () => {
  async function chooseRanges() {
    await screen.findAllByRole("option", { name: "Wide range" });
    fireEvent.change(screen.getByLabelText("OOP range (BB)"), {
      target: { value: "wide" },
    });
    fireEvent.change(screen.getByLabelText("IP range (BTN)"), {
      target: { value: "tight" },
    });
  }

  it("solves a list of boards and shows one row for each", async () => {
    const spy = vi.fn();
    open({ batch: 2, algorithm: "dcfr" }, spy);
    await chooseRanges();
    fireEvent.change(screen.getByLabelText("Solve"), {
      target: { value: "boards" },
    });
    fireEvent.change(screen.getByLabelText("Boards"), {
      target: { value: "As 7d 2c\nKh Qd 5s" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    const panel = await screen.findByRole("region", { name: "Batch results" });
    expect(panel).toHaveTextContent("2 solved (2 converged), 0 failed.");
    const request = spy.mock.calls[0]![0] as {
      configuration: { batch: unknown; board: unknown[] };
    };
    expect(request.configuration.board).toEqual([]);
    expect(request.configuration.batch).toEqual({
      boards: {
        list: [
          ["As", "7d", "2c"],
          ["Kh", "Qd", "5s"],
        ],
      },
    });
  });

  it("reports an item that failed without losing the others", async () => {
    open({ batch: 3, failItem: 1 });
    await chooseRanges();
    fireEvent.change(screen.getByLabelText("Board"), { target: { value: "As 7d 2c" } });
    fireEvent.change(screen.getByLabelText("Solve"), {
      target: { value: "stacks" },
    });
    fireEvent.change(screen.getByLabelText("Effective stacks (bb)"), {
      target: { value: "40, 60, 100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    const panel = await screen.findByRole("region", { name: "Batch results" });
    expect(panel).toHaveTextContent("2 solved (2 converged), 1 failed.");
    expect(panel).toHaveTextContent("Failed: INTERNAL");
  });

  it("names what is wrong with the list before anything is sent", async () => {
    const spy = vi.fn();
    open({}, spy);
    await chooseRanges();
    fireEvent.change(screen.getByLabelText("Solve"), {
      target: { value: "boards" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /at least one board/i,
    );
    expect(spy).not.toHaveBeenCalled();
  });
});
