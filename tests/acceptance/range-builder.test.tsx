import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = {
  path: "C:/data/gtoadvisor.db",
  schemaVersion: 3,
  integrityOk: true,
};

const reference = {
  id: "ref",
  name: "Reference",
  data: {
    actions: [
      { id: "fold", kind: "fold" },
      { id: "raise2.5", kind: "raise", sizeBb: 2.5 },
    ],
    hands: { AA: { fold: 0, "raise2.5": 1 }, KK: { fold: 1, "raise2.5": 0 } },
  },
};

function open(sources: Parameters<typeof createManualProvider>[0] = []) {
  render(
    <App
      loadStatus={async () => status}
      strategies={createManualProvider(sources)}
      ranges={memoryRanges()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Range Builder" }));
}

beforeEach(() => localStorage.clear());

const cell = (hand: string) => screen.getByRole("gridcell", { name: new RegExp(`^${hand}:`) });
const button = (name: string) => screen.getByRole("button", { name });
const radio = (name: string) => screen.getByRole("radio", { name });
const summary = () => within(screen.getByRole("region", { name: "Range summary" }));
const combosOf = (action: string) =>
  within(summary().getByRole("row", { name: new RegExp(action) }))
    .getAllByRole("cell")
    .at(-1)!.textContent;
const handDetail = () => screen.getByRole("region", { name: "Hand detail" });
const status$ = () => screen.getByRole("status");
const undoKey = () => fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
const redoKey = () => fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });

describe("A8: paint a range", () => {
  it("starts empty, with the section open and its tools named", () => {
    open();
    expect(screen.getByRole("heading", { level: 2, name: "Range Builder" })).toBeInTheDocument();
    expect(screen.queryByText("Not available yet.")).not.toBeInTheDocument();
    expect(screen.getAllByRole("gridcell")).toHaveLength(169);
    expect(cell("AA")).toHaveAccessibleName("AA: no data");
    expect(screen.getByText(/1326 of 1326 combos have no data/)).toBeInTheDocument();
    expect(radio("Raise 2.5 bb")).toBeChecked();
    expect(button("Undo")).toBeDisabled();
    expect(button("Redo")).toBeDisabled();
  });

  it("paints a hand with the chosen brush and says what changed", () => {
    open();
    fireEvent.click(cell("AA"));
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%");
    expect(combosOf("Raise 2.5 bb")).toBe("6");
    expect(status$()).toHaveTextContent("Painted 6 combos with Raise 2.5 bb");
    expect(handDetail()).toHaveTextContent("AA · 6 combos");

    fireEvent.click(radio("Call"));
    fireEvent.click(cell("AKs"));
    expect(cell("AKs")).toHaveAccessibleName("AKs: Call 100%");
  });

  it("paints from the keyboard", () => {
    open();
    cell("AA").focus();
    fireEvent.keyDown(cell("AA"), { key: "ArrowRight" });
    fireEvent.keyDown(cell("AKs"), { key: "Enter" });
    expect(cell("AKs")).toHaveAccessibleName("AKs: Raise 2.5 bb 100%");
    fireEvent.keyDown(cell("AKs"), { key: " " });
    expect(status$()).toHaveTextContent("Nothing changed");
  });

  it("erases back to no data with Erase and with Delete", () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Erase"));
    fireEvent.click(cell("AA"));
    expect(cell("AA")).toHaveAccessibleName("AA: no data");

    fireEvent.click(radio("Raise 2.5 bb"));
    fireEvent.click(cell("KK"));
    fireEvent.keyDown(cell("KK"), { key: "Delete" });
    expect(cell("KK")).toHaveAccessibleName("KK: no data");
  });

  it("paints a category", () => {
    open();
    fireEvent.click(radio("Fold"));
    fireEvent.click(button("Pairs"));
    expect(combosOf("Fold")).toBe("78");
    expect(cell("77")).toHaveAccessibleName("77: Fold 100%");
    expect(cell("AKs")).toHaveAccessibleName("AKs: no data");
    expect(status$()).toHaveTextContent("Painted 78 combos with Fold");
  });

  it("paints only the chosen suits", () => {
    open();
    fireEvent.click(screen.getByRole("checkbox", { name: "Hearts" }));
    fireEvent.click(cell("AKs"));
    expect(cell("AKs")).toHaveAccessibleName("AKs: Raise 2.5 bb 100%");
    expect(handDetail()).toHaveTextContent("AKs · 4 combos, 1 with data");
    expect(status$()).toHaveTextContent("Painted 1 combo with Raise 2.5 bb");
  });
});

describe("A9: locks", () => {
  function lockAces() {
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Lock"));
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Paint"));
  }

  it("shows a lock in the cell and counts locked combos", () => {
    open();
    lockAces();
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%, locked");
    expect(screen.getByText("Locked combos: 6")).toBeInTheDocument();
    expect(status$()).toHaveTextContent("Locked 6 combos");
  });

  it("keeps locked combos unchanged when a category is painted (AT-R2-1)", () => {
    open();
    lockAces();
    fireEvent.click(radio("Fold"));
    fireEvent.click(button("Pairs"));
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%, locked");
    expect(cell("KK")).toHaveAccessibleName("KK: Fold 100%");
    expect(combosOf("Fold")).toBe("72");
    fireEvent.click(radio("Erase"));
    fireEvent.click(button("Pairs"));
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%, locked");
  });

  it("says when everything aimed at is locked", () => {
    open();
    lockAces();
    fireEvent.click(radio("Fold"));
    fireEvent.click(cell("AA"));
    expect(status$()).toHaveTextContent("Nothing changed");
  });

  it("marks a partly locked hand and can unlock", () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Lock"));
    fireEvent.click(screen.getByRole("checkbox", { name: "Spades" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Hearts" }));
    fireEvent.click(cell("AA"));
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%, partly locked");
    expect(screen.getByText("Locked combos: 1")).toBeInTheDocument();

    fireEvent.click(button("Unlock all"));
    expect(screen.getByText("Locked combos: 0")).toBeInTheDocument();
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%");
  });

  it("has an Unlock tool for one hand", () => {
    open();
    lockAces();
    fireEvent.click(radio("Unlock"));
    fireEvent.click(cell("AA"));
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%");
  });
});

describe("A10: undo and redo", () => {
  it("steps back and forward with buttons, restoring exact frequencies (AT-R2-2)", () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Call"));
    fireEvent.click(button("Suited"));
    expect(combosOf("Call")).toBe("312");

    fireEvent.click(button("Undo"));
    expect(combosOf("Call")).toBe("0");
    expect(cell("AKs")).toHaveAccessibleName("AKs: no data");
    expect(status$()).toHaveTextContent("Undid: painted 312 combos with Call");

    fireEvent.click(button("Redo"));
    expect(combosOf("Call")).toBe("312");
    expect(cell("AKs")).toHaveAccessibleName("AKs: Call 100%");
    expect(button("Redo")).toBeDisabled();
  });

  it("works with Ctrl+Z and Ctrl+Shift+Z", () => {
    open();
    fireEvent.click(cell("AA"));
    undoKey();
    expect(cell("AA")).toHaveAccessibleName("AA: no data");
    redoKey();
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%");
  });

  it("drops what can be redone after a new edit", () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Undo"));
    fireEvent.click(cell("KK"));
    expect(button("Redo")).toBeDisabled();
  });

  it("undoes a lock before the paint under it", () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Lock"));
    fireEvent.click(cell("AA"));
    undoKey();
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%");
    undoKey();
    expect(cell("AA")).toHaveAccessibleName("AA: no data");
  });
});

describe("clear range (BR-10)", () => {
  const dialog = () => within(screen.getByRole("dialog", { name: "Clear range" }));

  it("asks first and can be cancelled", () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Clear range"));
    fireEvent.click(dialog().getByRole("button", { name: "Close" }));
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%");
  });

  it("clears what is not locked and can be undone", async () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Lock"));
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Paint"));
    fireEvent.click(cell("KK"));

    fireEvent.click(button("Clear range"));
    fireEvent.click(dialog().getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(cell("KK")).toHaveAccessibleName("KK: no data");
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 100%, locked");

    undoKey();
    expect(cell("KK")).toHaveAccessibleName("KK: Raise 2.5 bb 100%");
  });

  it("opens with Ctrl+X", () => {
    open();
    fireEvent.keyDown(document.body, { key: "x", ctrlKey: true });
    expect(screen.getByRole("dialog", { name: "Clear range" })).toBeInTheDocument();
  });
});

describe("Paint a rectangle (issue 2)", () => {
  const drag = (from: string, to: string) => {
    fireEvent.pointerDown(cell(from), { button: 0 });
    fireEvent.pointerEnter(cell(to));
    fireEvent.pointerUp(document);
    fireEvent.click(cell(to));
  };

  it("paints every hand between two cells in one undo step", () => {
    open();
    drag("AA", "KK");
    for (const hand of ["AA", "AKs", "AKo", "KK"]) {
      expect(cell(hand)).toHaveAccessibleName(new RegExp(`^${hand}: Raise 2.5 bb 100%`));
    }
    expect(status$()).toHaveTextContent(/Painted 28 combos with Raise 2.5 bb/);
    undoKey();
    expect(cell("AA")).toHaveAccessibleName("AA: no data");
    expect(cell("KK")).toHaveAccessibleName("KK: no data");
  });

  it("keeps locked combos as they were", () => {
    open();
    fireEvent.click(radio("Lock"));
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Paint"));
    drag("AA", "AKs");
    expect(cell("AA")).toHaveAccessibleName(/no data, locked/);
    expect(cell("AKs")).toHaveAccessibleName(/Raise 2.5 bb 100%/);
  });

  it("still paints one hand on a plain click", () => {
    open();
    fireEvent.pointerDown(cell("AA"), { button: 0 });
    fireEvent.pointerUp(document);
    fireEvent.click(cell("AA"));
    expect(status$()).toHaveTextContent("Painted 6 combos with Raise 2.5 bb");
  });

  it("selects a rectangle with Shift+arrows and paints it on Enter", () => {
    open();
    cell("AA").focus();
    fireEvent.keyDown(cell("AA"), { key: "ArrowRight", shiftKey: true });
    fireEvent.keyDown(cell("AKs"), { key: "ArrowDown", shiftKey: true });
    expect(cell("AKs")).toHaveClass("matrix-pending");
    fireEvent.keyDown(cell("AA"), { key: "Enter" });
    expect(cell("AA")).toHaveAccessibleName(/Raise 2.5 bb 100%/);
    expect(cell("KK")).toHaveAccessibleName(/Raise 2.5 bb 100%/);
    expect(cell("AKo")).toHaveAccessibleName(/Raise 2.5 bb 100%/);
    expect(cell("QQ")).toHaveAccessibleName("QQ: no data");
  });

  it("drops the pending rectangle on Escape", () => {
    open();
    cell("AA").focus();
    fireEvent.keyDown(cell("AA"), { key: "ArrowRight", shiftKey: true });
    fireEvent.keyDown(cell("AKs"), { key: "Escape" });
    expect(cell("AA")).not.toHaveClass("matrix-pending");
    fireEvent.keyDown(cell("AKs"), { key: "Enter" });
    expect(cell("AA")).toHaveAccessibleName("AA: no data");
  });
});

describe("accessibility", () => {
  it("has no violations with painted, locked and filtered state", async () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Lock"));
    fireEvent.click(cell("AA"));
    fireEvent.click(screen.getByRole("checkbox", { name: "Hearts" }));
    const result = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  }, 30000);

  const violations = async () =>
    (await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } })).violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );

  it("has no violations with the save, export and clear dialogs open", async () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Save range"));
    expect(await violations()).toEqual([]);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(button("Export range"));
    expect(await violations()).toEqual([]);
  }, 30000);

  it("has no violations with the load dialog and the evaluation shown", async () => {
    open([reference]);
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Load range"));
    await screen.findByText("No saved ranges yet.");
    expect(await violations()).toEqual([]);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(button("Evaluate"));
    const panel = await screen.findByRole("region", { name: "Evaluation" });
    fireEvent.change(await within(panel).findByRole("combobox", { name: "Reference range" }), {
      target: { value: "ref" },
    });
    await within(panel).findByText(/Frequency similarity/);
    expect(await violations()).toEqual([]);
  }, 30000);
});

describe("A11: save a built range", () => {
  const field = (name: string) => screen.getByRole("textbox", { name });

  it("refuses to save an empty range and says why", () => {
    open();
    expect(button("Save range")).toBeDisabled();
  });

  it("asks for a name before saving", async () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Save range"));
    const dialog = screen.getByRole("dialog", { name: "Save range" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give the range a name");
  });

  it("saves as a custom strategy and finds it again in Study", async () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Save range"));
    fireEvent.change(field("Name"), { target: { value: "My open" } });
    fireEvent.change(field("Stack (bb)"), { target: { value: "100" } });
    const dialog = screen.getByRole("dialog", { name: "Save range" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(status$()).toHaveTextContent("Saved My open"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(button("Study"));
    fireEvent.click(screen.getByRole("tab", { name: "My ranges" }));
    expect(await screen.findByText(/User-created/)).toBeInTheDocument();
    expect(screen.getByText(/Custom strategy/)).toBeInTheDocument();
    expect(screen.getAllByText(/My open/).length).toBeGreaterThan(0);
  });

  it("keeps the range being built after saving it", async () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Save range"));
    fireEvent.change(field("Name"), { target: { value: "Keep" } });
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Save range" })).getByRole("button", {
        name: "Save",
      }),
    );
    await waitFor(() => expect(status$()).toHaveTextContent("Saved Keep"));
    expect(cell("AA")).toHaveAccessibleName(/Raise 2.5 bb/);
    expect(button("Undo")).toBeEnabled();
  });
});

describe("Slice 3b: frequencies, sizes and loading", () => {
  const freq = () => screen.getByRole("spinbutton", { name: "Frequency (%)" });

  it("paints a mix: the brush at the chosen share, the rest as fold", () => {
    open();
    fireEvent.change(freq(), { target: { value: "65" } });
    fireEvent.click(cell("AKs"));
    expect(handDetail()).toHaveTextContent("65%");
    expect(handDetail()).toHaveTextContent("35%");
    expect(status$()).toHaveTextContent("Painted 4 combos with Raise 2.5 bb at 65%");
  });

  it("refuses a frequency outside 1 to 100", () => {
    open();
    fireEvent.change(freq(), { target: { value: "150" } });
    fireEvent.click(cell("AA"));
    expect(status$()).toHaveTextContent("Frequency must be between 1 and 100");
    expect(cell("AA")).toHaveAccessibleName("AA: no data");
  });

  it("adds a raise size that becomes a brush and keeps painted hands valid", () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.change(screen.getByRole("textbox", { name: "Size (bb)" }), {
      target: { value: "6" },
    });
    fireEvent.click(button("Add action"));
    expect(status$()).toHaveTextContent("Added Raise 6 bb");
    fireEvent.click(radio("Raise 6 bb"));
    fireEvent.click(cell("KK"));
    expect(cell("KK")).toHaveAccessibleName(/Raise 6 bb/);
    expect(cell("AA")).toHaveAccessibleName(/Raise 2.5 bb/);
    fireEvent.click(button("Undo")); // paint KK
    fireEvent.click(button("Undo")); // add size
    expect(screen.queryByRole("radio", { name: "Raise 6 bb" })).not.toBeInTheDocument();
  });

  it("refuses a repeated or invalid size", () => {
    open();
    const size = screen.getByRole("textbox", { name: "Size (bb)" });
    fireEvent.change(size, { target: { value: "2.5" } });
    fireEvent.click(button("Add action"));
    expect(status$()).toHaveTextContent("already exists");
    fireEvent.change(size, { target: { value: "abc" } });
    fireEvent.click(button("Add action"));
    expect(status$()).toHaveTextContent("positive number");
  });

  it("loads a saved range into the builder and starts a fresh history", async () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Save range"));
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
      target: { value: "Base" },
    });
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Save range" })).getByRole("button", {
        name: "Save",
      }),
    );
    await waitFor(() => expect(status$()).toHaveTextContent("Saved Base"));
    fireEvent.click(button("Clear range"));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Clear range" })).getByRole("button", {
        name: "Clear",
      }),
    );
    expect(cell("AA")).toHaveAccessibleName("AA: no data");

    fireEvent.click(button("Load range"));
    const dialog = screen.getByRole("dialog", { name: "Load range" });
    fireEvent.change(await within(dialog).findByRole("combobox", { name: "Saved range" }), {
      target: {
        value: (await within(dialog).findAllByRole("option")).at(-1)!.getAttribute("value"),
      },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Load" }));
    await waitFor(() => expect(status$()).toHaveTextContent("Loaded Base"));
    expect(cell("AA")).toHaveAccessibleName(/Raise 2.5 bb/);
    expect(button("Undo")).toBeDisabled();
  });

  it("says when nothing is saved yet", async () => {
    open();
    fireEvent.click(button("Load range"));
    expect(await screen.findByText("No saved ranges yet.")).toBeInTheDocument();
  });
});

describe("Slice 4: export and evaluation", () => {
  it("exports the range being built as text and copies it", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Export range"));
    const dialog = screen.getByRole("dialog", { name: "Export range" });
    const text = within(dialog).getByRole("textbox", { name: "Range text" });
    expect((text as HTMLTextAreaElement).value).toContain("Raise 2.5: AA");
    fireEvent.click(within(dialog).getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    vi.unstubAllGlobals();
  });

  it("disables export while the range is empty", () => {
    open();
    expect(button("Export range")).toBeDisabled();
    expect(button("Evaluate")).toBeDisabled();
  });

  it("evaluates against a reference and names its type, as frequency similarity", async () => {
    open([reference]);
    fireEvent.click(cell("AA"));
    fireEvent.click(cell("KK"));
    fireEvent.click(button("Evaluate"));
    const panel = await screen.findByRole("region", { name: "Evaluation" });
    fireEvent.change(await within(panel).findByRole("combobox", { name: "Reference range" }), {
      target: { value: "ref" },
    });
    expect(within(panel).getByText(/Frequency similarity: 50%/)).toBeInTheDocument();
    expect(within(panel).getByText(/User-created · Custom strategy/)).toBeInTheDocument();
    expect(within(panel).getByText(/not accuracy/i)).toBeInTheDocument();
    // The hand that differs can be opened from the comparison.
    fireEvent.click(within(panel).getByRole("button", { name: "KK" }));
    expect(handDetail()).toHaveTextContent("KK");
  });

  it("says when there is nothing to compare against", async () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(button("Evaluate"));
    expect(await screen.findByText("No reference ranges yet.")).toBeInTheDocument();
  });
});

describe("Ctrl+S in the builder", () => {
  const field = () => screen.getByRole("textbox", { name: "Name" });
  const saveKey = () => fireEvent.keyDown(document.body, { key: "s", ctrlKey: true });

  it("opens the save dialog for a range with data", () => {
    open();
    fireEvent.click(cell("AA"));
    saveKey();
    expect(screen.getByRole("dialog", { name: "Save range" })).toBeInTheDocument();
  });

  it("says there is nothing to save when the range is empty", () => {
    open();
    saveKey();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(status$()).toHaveTextContent("Nothing to save: paint some combos first.");
  });

  it("works while typing in the dialog's name field, without opening a second dialog", () => {
    open();
    fireEvent.click(cell("AA"));
    saveKey();
    fireEvent.keyDown(field(), { key: "s", ctrlKey: true });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });
});
