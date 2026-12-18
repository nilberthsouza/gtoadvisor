import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { createManualProvider, type StrategyProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 2, integrityOk: true };
const actions = [
  { id: "fold", kind: "fold" },
  { id: "raise", kind: "raise", sizeBb: 2.5 },
];
const provider = createManualProvider([
  {
    id: "one",
    name: "First range",
    data: { actions, hands: { AA: { raise: 1 }, KK: { raise: 1 }, "72o": { fold: 1 } } },
  },
  {
    id: "two",
    name: "Second range",
    data: { actions, hands: { AA: { raise: 1 }, KK: { raise: 0.5, fold: 0.5 } } },
  },
]);

async function open(source: StrategyProvider = provider) {
  render(<App loadStatus={async () => status} strategies={source} ranges={memoryRanges()} />);
  fireEvent.click(screen.getByRole("tab", { name: "My ranges" }));
  await screen.findByRole("button", { name: "Import range" });
}

const button = (name: string) => screen.getByRole("button", { name });
const strategyBox = () => screen.getByRole("combobox", { name: "Strategy" });
const cell = (hand: string) =>
  screen.getByRole("gridcell", { name: new RegExp(`^${hand}:`) });

/** Resolves once the dialog has either closed or reported a problem. */
async function importRange(name: string, text: string) {
  fireEvent.click(button("Import range"));
  const dialog = within(screen.getByRole("dialog", { name: "Import range" }));
  fireEvent.change(dialog.getByRole("textbox", { name: "Name" }), { target: { value: name } });
  fireEvent.change(dialog.getByRole("textbox", { name: "Range text" }), {
    target: { value: text },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Import" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog") && !screen.queryByRole("alert")).toBeFalsy(),
  );
}

const compareWith = (id: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Compare with" }), {
    target: { value: id },
  });
const comparison = () => screen.getByRole("region", { name: "Comparison" });

afterEach(() => vi.unstubAllGlobals());

describe("export a range", () => {
  it("shows the text of the current strategy", async () => {
    await open();
    fireEvent.click(button("Export range"));
    const dialog = within(screen.getByRole("dialog", { name: "Export range" }));
    const box = dialog.getByRole("textbox", { name: "Range text" });
    expect(box).toHaveValue("Fold: 72o\nRaise 2.5: AA,KK");
    expect(box).toHaveAttribute("readonly");
  });

  it("copies it and says so", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await open();
    fireEvent.click(button("Export range"));
    fireEvent.click(button("Copy"));
    expect(await screen.findByText("Copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("Fold: 72o\nRaise 2.5: AA,KK");
  });

  it("explains when copying is not possible", async () => {
    vi.stubGlobal("navigator", {});
    await open();
    fireEvent.click(button("Export range"));
    fireEvent.click(button("Copy"));
    expect(await screen.findByText(/Could not copy/)).toBeInTheDocument();
  });
});

describe("import a range", () => {
  it("adds it, selects it and labels it as imported", async () => {
    await open();
    await importRange("Mine", "Fold: 22\nCall: AA");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(strategyBox()).toHaveDisplayValue("Mine");
    expect(screen.getByText("Imported · Imported reference")).toBeInTheDocument();
    expect(cell("AA")).toHaveAccessibleName("AA: Call 100%");
    expect(cell("KK")).toHaveAccessibleName("KK: no data");
  });

  it("keeps it after visiting another section", async () => {
    await open();
    await importRange("Mine", "Call: AA");
    fireEvent.click(button("Settings"));
    fireEvent.click(button("Study"));
    fireEvent.click(screen.getByRole("tab", { name: "My ranges" }));
    await screen.findByRole("grid", { name: "Range matrix" });
    expect(within(strategyBox()).getByRole("option", { name: "Mine" })).toBeInTheDocument();
  });

  it("stays open and explains invalid text", async () => {
    await open();
    await importRange("Mine", "AA,KK");
    const dialog = screen.getByRole("dialog", { name: "Import range" });
    expect(within(dialog).getByRole("alert")).toHaveTextContent("start the line with an action");
    expect(within(strategyBox()).getAllByRole("option")).toHaveLength(2);
  });

  it("needs a name", async () => {
    await open();
    await importRange("  ", "Call: AA");
    expect(screen.getByRole("alert")).toHaveTextContent("Give the range a name");
  });

  it("works when there is no strategy yet", async () => {
    await open(createManualProvider([]));
    await importRange("Mine", "Call: AA");
    expect(cell("AA")).toHaveAccessibleName("AA: Call 100%");
  });
});

describe("compare two strategies", () => {
  it("is off until a second strategy is chosen", async () => {
    await open();
    expect(screen.queryByRole("region", { name: "Comparison" })).not.toBeInTheDocument();
    const options = within(screen.getByRole("combobox", { name: "Compare with" }))
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(options).toEqual(["None", "Second range"]);
  });

  it("shows provenance, shared totals and the hands that differ", async () => {
    await open();
    compareWith("two");
    const panel = comparison();
    expect(panel).toHaveTextContent("User-created · Custom strategy");
    expect(panel).toHaveTextContent("12 combos have data in both");
    expect(panel).toHaveTextContent("12 combos only in First range");
    const totals = within(within(panel).getByRole("table", { name: "Actions in shared combos" }));
    expect(totals.getByRole("row", { name: /Raise 2\.5 bb/ })).toHaveTextContent("100%75%-25");
    const hands = within(within(panel).getByRole("table", { name: "Hands played differently" }));
    expect(hands.getByRole("row", { name: /KK/ })).toHaveTextContent(
      "Raise 2.5 bb 100%Raise 2.5 bb 50%, Fold 50%50%",
    );
    expect(hands.queryByRole("row", { name: /AA/ })).not.toBeInTheDocument();
  });

  it("selects a hand from the list", async () => {
    await open();
    compareWith("two");
    fireEvent.click(within(comparison()).getByRole("button", { name: "KK" }));
    expect(cell("KK")).toHaveAttribute("aria-selected", "true");
  });

  it("stops comparing when that strategy becomes the current one", async () => {
    await open();
    compareWith("two");
    fireEvent.change(strategyBox(), { target: { value: "two" } });
    expect(screen.queryByRole("region", { name: "Comparison" })).not.toBeInTheDocument();
  });

  it("has no accessibility violations, also in the dialogs", async () => {
    await open();
    compareWith("two");
    const check = async () => {
      const result = await axe.run(document.body, {
        rules: { "color-contrast": { enabled: false } },
      });
      expect(result.violations.map((v) => v.id)).toEqual([]);
    };
    await check();
    fireEvent.click(button("Import range"));
    await check();
  }, 60000);
});
