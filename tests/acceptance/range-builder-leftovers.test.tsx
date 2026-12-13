import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const reference = {
  id: "ref",
  name: "Reference",
  position: "CO" as const,
  stackBb: 40,
  data: { actions: [{ id: "fold", kind: "fold" }], hands: { AA: { fold: 1 } } },
};

function open() {
  const ranges = memoryRanges();
  render(
    <App
      loadStatus={async () => ({ path: "x.db", schemaVersion: 3, integrityOk: true })}
      strategies={createManualProvider([reference])}
      ranges={ranges}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Range Builder" }));
  return ranges;
}

beforeEach(() => localStorage.clear());

const cell = (hand: string) =>
  within(screen.getByRole("grid", { name: "Range matrix" })).getByRole("gridcell", {
    name: new RegExp(`^${hand}:`),
  });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const radio = (name: string) => screen.getByRole("radio", { name });
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const choose = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } });
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

async function save(name: string, button = "Save") {
  click("Save range");
  type("Name", name);
  const dialog = within(screen.getByRole("dialog", { name: "Save range" }));
  fireEvent.click(dialog.getByRole("button", { name: button }));
  await closed();
}

describe("actions (issue 4)", () => {
  it("adds check and all-in, which need no size", () => {
    open();
    choose("New action", "check");
    click("Add action");
    expect(radio("Check")).toBeInTheDocument();
    choose("New action", "allin");
    click("Add action");
    expect(radio("All-in")).toBeInTheDocument();
  });

  it("resizes and removes the brush action", () => {
    open();
    fireEvent.click(cell("AA"));
    type("Size (bb)", "3");
    click("Resize Raise 2.5 bb");
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 3 bb 100%");
    click("Remove Raise 3 bb");
    expect(cell("AA")).toHaveAccessibleName("AA: Fold 100%");
    click("Undo");
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 3 bb 100%");
  });

  it("refuses to remove an action a locked combo uses", () => {
    open();
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Lock"));
    fireEvent.click(cell("AA"));
    click("Remove Raise 2.5 bb");
    expect(screen.getByText(/Locked combos use Raise 2.5 bb/)).toBeInTheDocument();
    expect(radio("Raise 2.5 bb")).toBeInTheDocument();
  });

  it("gives the rest of a mix to the chosen action", () => {
    open();
    choose("Rest goes to", "call");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Frequency (%)" }), {
      target: { value: "60" },
    });
    fireEvent.click(cell("AA"));
    expect(cell("AA")).toHaveAccessibleName("AA: Raise 2.5 bb 60%, Call 40%");
  });
});

describe("saved ranges (issue 5)", () => {
  it("overwrites and renames the range, keeping its locks", async () => {
    const ranges = open();
    fireEvent.click(cell("AA"));
    fireEvent.click(radio("Lock"));
    fireEvent.click(cell("AA"));
    await save("Base");
    await save("Renamed", "Save changes");
    const { strategies } = await ranges.list();
    expect(strategies.map((s) => s.name)).toEqual(["Renamed"]);
    expect(strategies[0]!.locks).toHaveLength(6);

    click("Load range");
    fireEvent.click(await screen.findByRole("button", { name: "Load" }));
    await closed();
    expect(cell("AA")).toHaveAccessibleName(/locked/);
  });

  it("can still save a copy", async () => {
    const ranges = open();
    fireEvent.click(cell("AA"));
    await save("Base");
    await save("Copy", "Save as new");
    expect((await ranges.list()).strategies.map((s) => s.name)).toEqual(["Base", "Copy"]);
  });

  it("deletes a saved range after asking", async () => {
    const ranges = open();
    fireEvent.click(cell("AA"));
    await save("Base");
    click("Load range");
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    expect((await ranges.list()).strategies).toHaveLength(1);
    click("Confirm delete");
    expect(await screen.findByText("No saved ranges yet.")).toBeInTheDocument();
    expect((await ranges.list()).strategies).toHaveLength(0);
  });
});

describe("evaluation, statistics and opponent view (issues 6, 7, 1)", () => {
  it("warns when the reference is for another spot", async () => {
    open();
    fireEvent.click(cell("AA"));
    click("Evaluate");
    await screen.findByRole("combobox", { name: "Reference range" });
    choose("Your position", "BTN");
    expect(screen.getByText(/Position differs: your range is BTN/)).toBeInTheDocument();
  });

  it("shows statistics by category and over all combos", () => {
    open();
    fireEvent.click(cell("AA"));
    const stats = within(screen.getByRole("region", { name: "Range statistics" }));
    expect(stats.getByRole("row", { name: /Pairs/ })).toHaveTextContent("6 of 78");
    expect(stats.getByRole("row", { name: /Raise 2.5 bb/ })).toHaveTextContent("0.5%");
  });

  it("shows a reference range next to the one being built, read-only", async () => {
    open();
    click("Opponent view");
    const grid = await screen.findByRole("grid", { name: "Opponent range matrix" });
    fireEvent.click(within(grid).getByRole("gridcell", { name: "AA: Fold 100%" }));
    expect(cell("AA")).toHaveAccessibleName("AA: no data");
    const result = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  }, 30000);
});
