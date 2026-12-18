import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import type { RangeClient } from "../../src/database/ranges";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 3, integrityOk: true };
const actions = [{ id: "call", kind: "call" }];
const data = { actions, hands: { AA: { call: 1 } } };
const provider = createManualProvider([
  { id: "a", name: "Button 100", position: "BTN", stackBb: 100, data },
  { id: "b", name: "Big blind 100", position: "BB", stackBb: 100, data },
  { id: "c", name: "Big blind 40", position: "BB", stackBb: 40, data },
  { id: "d", name: "Anywhere", data },
]);

async function open(ranges: RangeClient = memoryRanges()) {
  render(<App loadStatus={async () => status} strategies={provider} ranges={ranges} />);
  fireEvent.click(screen.getByRole("tab", { name: "My ranges" }));
  await screen.findByRole("grid", { name: "Range matrix" });
}

const box = (name: string) => screen.getByRole("combobox", { name });
const choose = (name: string, value: string) =>
  fireEvent.change(box(name), { target: { value } });
const options = (name: string) =>
  within(box(name))
    .getAllByRole("option")
    .map((o) => o.textContent);
const button = (name: string) => screen.getByRole("button", { name });

function fillImport(name: string, position: string, stack: string) {
  fireEvent.click(button("Import range"));
  const dialog = within(screen.getByRole("dialog", { name: "Import range" }));
  const type = (field: string, value: string) =>
    fireEvent.change(dialog.getByRole("textbox", { name: field }), { target: { value } });
  type("Name", name);
  fireEvent.change(dialog.getByRole("combobox", { name: "Position" }), {
    target: { value: position },
  });
  type("Stack (bb)", stack);
  type("Range text", "Call: KK");
  fireEvent.click(dialog.getByRole("button", { name: "Import" }));
}

const closed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

describe("choose a position and stack", () => {
  it("offers only the spots that exist", async () => {
    await open();
    expect(options("Position")).toEqual(["Any", "BTN", "BB"]);
    expect(options("Stack")).toEqual(["Any", "40 bb", "100 bb"]);
    expect(options("Strategy")).toHaveLength(4);
  });

  it("narrows the strategies and shows the spot of the current one", async () => {
    await open();
    choose("Position", "BB");
    expect(options("Strategy")).toEqual(["Big blind 100", "Big blind 40"]);
    choose("Stack", "40");
    expect(options("Strategy")).toEqual(["Big blind 40"]);
    expect(screen.getByText("BB · 40 bb")).toBeInTheDocument();
  });

  it("says when no strategy matches", async () => {
    await open();
    choose("Position", "BTN");
    choose("Stack", "40");
    expect(screen.getByText("No strategy for this position and stack.")).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("can still compare with another spot", async () => {
    await open();
    choose("Position", "BTN");
    expect(options("Compare with")).toContain("Big blind 40");
  });
});

describe("saved ranges", () => {
  it("keeps the spot and the range for the next time the app opens", async () => {
    const ranges = memoryRanges();
    await open(ranges);
    fillImport("Cutoff", "CO", "62.5");
    await closed();
    expect(screen.getByText("CO · 62.5 bb")).toBeInTheDocument();

    cleanup();
    await open(ranges);
    expect(options("Strategy")).toContain("Cutoff");
  });

  it("shows a new range even if the filters would hide it", async () => {
    await open();
    choose("Position", "BTN");
    fillImport("Cutoff", "CO", "");
    await closed();
    expect(box("Strategy")).toHaveDisplayValue("Cutoff");
    expect(box("Position")).toHaveValue("");
  });

  it.each(["0", "-5", "deep"])("rejects the stack %j", async (stack) => {
    await open();
    fillImport("Cutoff", "", stack);
    expect(await screen.findByRole("alert")).toHaveTextContent("Stack must be a positive number");
  });

  it("stays open when saving fails", async () => {
    const ranges = memoryRanges();
    ranges.save = async () => Promise.reject("disk is full");
    await open(ranges);
    fillImport("Cutoff", "", "");
    expect(await screen.findByRole("alert")).toHaveTextContent("disk is full");
    expect(options("Strategy")).not.toContain("Cutoff");
  });

  it("deletes an imported range only after confirmation (BR-10)", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Delete range" })).not.toBeInTheDocument();
    fillImport("Cutoff", "CO", "");
    await closed();

    fireEvent.click(button("Delete range"));
    const dialog = () => within(screen.getByRole("dialog", { name: "Delete range" }));
    fireEvent.click(dialog().getByRole("button", { name: "Close" }));
    expect(options("Strategy")).toContain("Cutoff");

    fireEvent.click(button("Delete range"));
    fireEvent.click(dialog().getByRole("button", { name: "Delete" }));
    await closed();
    expect(options("Strategy")).not.toContain("Cutoff");
  });

  it("keeps the other strategies when saved ranges cannot be read", async () => {
    const ranges = memoryRanges();
    ranges.list = async () => Promise.reject("database is locked");
    await open(ranges);
    expect(screen.getByRole("status")).toHaveTextContent("database is locked");
    expect(options("Strategy")).toHaveLength(4);
  });

  it("has no accessibility violations", async () => {
    await open();
    choose("Position", "BB");
    const result = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  }, 30000);
});
