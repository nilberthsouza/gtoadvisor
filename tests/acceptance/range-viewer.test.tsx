import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import { createManualProvider, type StrategyProvider } from "../../src/services/strategy-provider";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 2, integrityOk: true };
const actions = [
  { id: "fold", kind: "fold" },
  { id: "call", kind: "call" },
  { id: "raise", kind: "raise", sizeBb: 8 },
];
const provider = createManualProvider([
  {
    id: "one",
    name: "First range",
    data: {
      actions,
      hands: {
        AA: { raise: 1 },
        AKs: { raise: 0.65, call: 0.35 },
        AsKs: { fold: 1 },
        "72o": { fold: 1 },
      },
    },
  },
  { id: "two", name: "Second range", data: { actions, hands: { AA: { call: 1 } } } },
]);

async function open(source: StrategyProvider = provider) {
  render(<App loadStatus={async () => status} strategies={source} />);
  fireEvent.click(screen.getByRole("tab", { name: "My ranges" }));
  await screen.findByRole("grid", { name: "Range matrix" });
}

const cell = (hand: string) =>
  screen.getByRole("gridcell", { name: new RegExp(`^${hand}:`) });
const press = (key: string, init: object = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...init });
const detail = () => screen.getByRole("region", { name: "Hand detail" });

describe("A5-A6: view a range", () => {
  it("names the strategy and its provenance", async () => {
    await open();
    expect(screen.getByRole("combobox", { name: "Strategy" })).toHaveValue("one");
    expect(screen.getByText("User-created · Custom strategy")).toBeInTheDocument();
  });

  it("has 169 cells that say their hand and frequencies", async () => {
    await open();
    const cells = screen.getAllByRole("gridcell");
    expect(cells).toHaveLength(169);
    expect(within(screen.getByRole("grid")).getAllByRole("row")).toHaveLength(13);
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 8 bb 100%");
    // AsKs folds and the other three combos follow the class.
    expect(cell("AKs")).toHaveAccessibleName("AKs: Raise 8 bb 48.8%, Call 26.3%, Fold 25%");
  });

  it("distinguishes no data from a zero frequency, also in text", async () => {
    await open();
    expect(cell("QQ")).toHaveAccessibleName("QQ: no data");
    expect(cell("QQ")).toHaveTextContent("—");
    expect(cell("72o")).toHaveAccessibleName("72o: Fold 100%");
    expect(cell("72o")).toHaveTextContent("F");
    expect(cell("AKs")).toHaveTextContent("R 49");
  });

  it("totals the range by combos and reports the missing ones", async () => {
    await open();
    const summary = screen.getByRole("region", { name: "Range summary" });
    expect(within(summary).getByRole("row", { name: /Fold/ })).toHaveTextContent("13");
    expect(within(summary).getByRole("row", { name: /Raise 8 bb/ })).toHaveTextContent("7.95");
    expect(summary).toHaveTextContent("1304 of 1326 combos have no data");
  });

  it("switches strategy", async () => {
    await open();
    fireEvent.change(screen.getByRole("combobox", { name: "Strategy" }), {
      target: { value: "two" },
    });
    expect(cell("AA")).toHaveAccessibleName("AA: Call 100%");
  });
});

describe("A7: keyboard and selection", () => {
  it("is a single tab stop", async () => {
    await open();
    const stops = screen.getAllByRole("gridcell").filter((c) => c.tabIndex === 0);
    expect(stops).toEqual([cell("AA")]);
  });

  it("moves with the arrows and stops at the edges", async () => {
    await open();
    cell("AA").focus();
    press("ArrowLeft");
    press("ArrowUp");
    expect(cell("AA")).toHaveFocus();
    press("ArrowRight");
    expect(cell("AKs")).toHaveFocus();
    press("ArrowDown");
    expect(cell("KK")).toHaveFocus();
    press("End");
    expect(cell("K2s")).toHaveFocus();
    press("Home");
    expect(cell("AKo")).toHaveFocus();
    press("End", { ctrlKey: true });
    expect(cell("22")).toHaveFocus();
    press("Home", { ctrlKey: true });
    expect(cell("AA")).toHaveFocus();
    press("ArrowDown");
    expect(cell("AKo").tabIndex).toBe(0);
    expect(cell("AA").tabIndex).toBe(-1);
  });

  it.each([" ", "Enter"])("selects with %j and clears with Delete", async (key) => {
    await open();
    expect(detail()).toHaveTextContent("Select a hand");
    cell("AKs").focus();
    press(key);
    expect(cell("AKs")).toHaveAttribute("aria-selected", "true");
    expect(detail()).toHaveTextContent("AKs");
    press("Delete");
    expect(cell("AKs")).toHaveAttribute("aria-selected", "false");
    expect(detail()).toHaveTextContent("Select a hand");
  });

  it("shows the combos of the selected hand", async () => {
    await open();
    fireEvent.click(cell("AKs"));
    const combos = within(within(detail()).getByRole("table", { name: "Combos" }));
    expect(combos.getAllByRole("rowheader").map((r) => r.textContent)).toEqual([
      "A♠K♠",
      "A♥K♥",
      "A♦K♦",
      "A♣K♣",
    ]);
    expect(combos.getByRole("row", { name: /A♠K♠/ })).toHaveTextContent("100%");
    expect(detail()).toHaveTextContent("4 combos");
  });

  it("says that a hand without data has none", async () => {
    await open();
    fireEvent.click(cell("QQ"));
    expect(detail()).toHaveTextContent("No data for this hand");
  });

  it("keeps the focus mode shortcut working from the matrix", async () => {
    await open();
    cell("AA").focus();
    press("f");
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
  });
});

describe("errors and accessibility", () => {
  it("rejects invalid data with an explanation", async () => {
    const broken = createManualProvider([
      { id: "b", name: "Broken", data: { actions, hands: { AA: { raise: 0.5 } } } },
    ]);
    render(<App loadStatus={async () => status} strategies={broken} />);
    fireEvent.click(screen.getByRole("tab", { name: "My ranges" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("add up to 50%");
  });

  it("says when there is no strategy", async () => {
    render(<App loadStatus={async () => status} strategies={createManualProvider([])} />);
    fireEvent.click(screen.getByRole("tab", { name: "My ranges" }));
    expect(await screen.findByText("No strategy available.")).toBeInTheDocument();
  });

  it("has no violations with a selected hand", async () => {
    await open();
    fireEvent.click(cell("AKs"));
    const result = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  }, 30000);
});
