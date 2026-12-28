import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { noSolverRuns } from "../../src/database/solver-runs";
import { createEngineClient } from "../../src/engine-client/client";
import { createMockTransport } from "../../src/engine-client/mock";
import { comboIndex, type ValueNetClient } from "../../src/engine-client/value-net";
import { combosOf } from "../../src/core/ranges/hands";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 5, integrityOk: true };

const actions = [
  { id: "fold", kind: "fold" },
  { id: "raise", kind: "raise", sizeBb: 3 },
];
const provider = createManualProvider([
  { id: "wide", name: "Wide range", data: { actions, hands: { AA: { raise: 1 }, KQs: { raise: 0.5, fold: 0.5 } } } },
  { id: "tight", name: "Tight range", data: { actions, hands: { AKo: { raise: 1 } } } },
]);

function fakeNet() {
  const predict = vi.fn(async () => {
    const cfv_oop = new Array<number>(1326).fill(0);
    const cfv_ip = new Array<number>(1326).fill(0);
    for (const c of combosOf("AA")) cfv_oop[comboIndex(c)] = 0.9;
    for (const c of combosOf("KK")) cfv_ip[comboIndex(c)] = 0.3;
    return { cfv_oop, cfv_ip };
  });
  const client: ValueNetClient = { status: async () => null, predict };
  return { client, predict };
}

async function openAnalyze(client: ValueNetClient) {
  const view = render(
    <App
      loadStatus={async () => status}
      strategies={provider}
      ranges={memoryRanges()}
      engine={createEngineClient(createMockTransport({}))}
      solverRuns={noSolverRuns}
      locateEngine={async () => null}
      valueNet={client}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
  return view;
}

beforeEach(() => localStorage.clear());

describe("river value net in Analyze", () => {
  it("says what it is and refuses a spot that is not a river", async () => {
    const { client, predict } = fakeNet();
    const { container } = await openAnalyze(client);
    const panel = await screen.findByRole("region", { name: "River value net (approximate)" });
    expect(panel).toHaveTextContent(/not a solver and not GTO/);
    fireEvent.click(within(panel).getByRole("button", { name: "Estimate values" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent(/river board/i);
    expect(predict).not.toHaveBeenCalled();
    expect((await axe.run(container)).violations).toEqual([]);
  });

  it("estimates a river spot and shows approximate values", async () => {
    const { client, predict } = fakeNet();
    await openAnalyze(client);
    await screen.findAllByRole("option", { name: "Wide range" });
    fireEvent.change(screen.getByLabelText("Board"), { target: { value: "2c 7d 9h Ts 3d" } });
    fireEvent.change(screen.getByLabelText("OOP range (BB)"), { target: { value: "wide" } });
    fireEvent.change(screen.getByLabelText("IP range (BTN)"), { target: { value: "tight" } });
    const panel = screen.getByRole("region", { name: "River value net (approximate)" });
    fireEvent.click(within(panel).getByRole("button", { name: "Estimate values" }));
    expect(await within(panel).findByText(/Out of position: average value/)).toBeInTheDocument();
    expect(predict).toHaveBeenCalledTimes(1);
    const sent = (predict.mock.calls[0] as unknown as [{ board: string[]; range_oop: number[] }])[0];
    expect(sent.board).toEqual(["2c", "7d", "9h", "Ts", "3d"]);
    expect(sent.range_oop).toHaveLength(1326);
    expect(within(panel).getAllByRole("table")).toHaveLength(2);
    expect(panel).toHaveTextContent(/not a solver and not GTO/);
  });

  it("shows why a run failed instead of values", async () => {
    const client: ValueNetClient = {
      status: async () => null,
      predict: async () => {
        throw new Error("value net model not found");
      },
    };
    await openAnalyze(client);
    await screen.findAllByRole("option", { name: "Wide range" });
    fireEvent.change(screen.getByLabelText("Board"), { target: { value: "2c 7d 9h Ts 3d" } });
    fireEvent.change(screen.getByLabelText("OOP range (BB)"), { target: { value: "wide" } });
    fireEvent.change(screen.getByLabelText("IP range (BTN)"), { target: { value: "tight" } });
    const panel = screen.getByRole("region", { name: "River value net (approximate)" });
    fireEvent.click(within(panel).getByRole("button", { name: "Estimate values" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("value net model not found");
  });
});
