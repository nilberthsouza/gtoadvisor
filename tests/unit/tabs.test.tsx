import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tabs, type Tab } from "../../src/components/Tabs";

const tabs: [Tab, ...Tab[]] = [
  { id: "actions", label: "Actions", content: "Action list" },
  { id: "hands", label: "Hands", content: "Hand list" },
  { id: "combos", label: "Combos", content: "Combo list" },
];

const tab = (name: string) => screen.getByRole("tab", { name });
const press = (name: string, key: string) => fireEvent.keyDown(tab(name), { key });

function expectSelected(name: string, content: string) {
  expect(tab(name)).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tabpanel", { name })).toHaveTextContent(content);
}

describe("Tabs", () => {
  it("names the list and shows only the first panel", () => {
    render(<Tabs label="Breakdown" tabs={tabs} />);
    expect(screen.getByRole("tablist", { name: "Breakdown" })).toBeInTheDocument();
    expectSelected("Actions", "Action list");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  });

  it("is a single tab stop", () => {
    render(<Tabs label="Breakdown" tabs={tabs} />);
    expect(screen.getAllByRole("tab").map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    expect(screen.getByRole("tabpanel").tabIndex).toBe(0);
  });

  it("selects by click", () => {
    render(<Tabs label="Breakdown" tabs={tabs} />);
    fireEvent.click(tab("Hands"));
    expectSelected("Hands", "Hand list");
  });

  it.each([
    ["Actions", "ArrowRight", "Hands", "Hand list"],
    ["Actions", "ArrowLeft", "Combos", "Combo list"],
    ["Actions", "End", "Combos", "Combo list"],
    ["Combos", "ArrowRight", "Actions", "Action list"],
    ["Combos", "Home", "Actions", "Action list"],
  ])("from %s, %s selects and focuses %s", (from, key, to, content) => {
    render(<Tabs label="Breakdown" tabs={tabs} />);
    fireEvent.click(tab(from));
    press(from, key);
    expectSelected(to, content);
    expect(tab(to)).toHaveFocus();
  });

  it("leaves other keys alone", () => {
    render(<Tabs label="Breakdown" tabs={tabs} />);
    expect(press("Actions", "ArrowDown")).toBe(true); // not prevented
    expectSelected("Actions", "Action list");
  });

  it("keeps ids distinct between two instances", () => {
    render(
      <>
        <Tabs label="One" tabs={tabs} />
        <Tabs label="Two" tabs={tabs} />
      </>,
    );
    const ids = screen.getAllByRole("tab").map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
