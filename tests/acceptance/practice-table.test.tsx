import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import { startHand } from "../../src/core/training/hand";
import { practiceConfig } from "../../src/features/training/practice-config";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 3, integrityOk: true };

/** A seed where the villain checks first, so the hero chooses between check and bet. */
function seedWhere(villainChecks: boolean) {
  for (let seed = 1; seed < 500; seed++) {
    const hand = startHand(practiceConfig(seed, 1));
    if ((hand.state.path[0] === "flop:villain:check") === villainChecks) return seed;
  }
  throw new Error("no seed");
}

function open(seed = seedWhere(true)) {
  render(
    <App
      loadStatus={async () => status}
      strategies={createManualProvider([])}
      ranges={memoryRanges()}
      trainerSeed={seed}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Practice" }));
}

beforeEach(() => localStorage.clear());

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const table = () => screen.getByRole("region", { name: "Table" });
const summary = () => screen.getByRole("region", { name: "Table summary" });
const status$ = () => screen.getByRole("status");

describe("Practice table", () => {
  it("opens the section with six seats, the spot, the board and the pot", () => {
    open();
    expect(screen.getByRole("heading", { level: 2, name: "Practice" })).toBeInTheDocument();
    expect(screen.queryByText("Not available yet.")).not.toBeInTheDocument();
    for (const seat of ["UTG", "HJ", "CO", "BTN", "SB", "BB"]) {
      expect(within(table()).getByText(seat)).toBeInTheDocument();
    }
    expect(within(table()).getByText(/BTN vs\. CO, 3-bet pot/)).toBeInTheDocument();
    expect(
      within(table()).getAllByRole("img", { name: / of (spades|hearts|diamonds|clubs)$/ }),
    ).toHaveLength(5); // three board cards and two hero cards
    expect(within(table()).getByText(/Pot/)).toBeInTheDocument();
  });

  it("names the reference and says it is sample data, not solver output", () => {
    open();
    expect(screen.getByText(/Sample tree/)).toBeInTheDocument();
    expect(screen.getByText("Sample data")).toBeInTheDocument();
    expect(screen.getByText(/not solver output/i)).toBeInTheDocument();
  });

  it("shows the opponent's cards face down while the hand is on", () => {
    open();
    expect(
      within(table()).getByRole("img", { name: "Opponent's cards, face down" }),
    ).toBeInTheDocument();
  });

  it("offers the actions of the node and announces what the opponent did", () => {
    open();
    expect(status$()).toHaveTextContent("Villain checks");
    expect(button("Check")).toBeInTheDocument();
    expect(button("Bet 3 bb")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Fold" })).not.toBeInTheDocument();
  });

  it("describes the table in text for screen readers", () => {
    open();
    expect(summary()).toHaveTextContent(/Flop/);
    expect(summary()).toHaveTextContent(/Pot 6\.5 bb/);
    expect(summary()).toHaveTextContent(/You hold/);
    expect(summary()).toHaveTextContent(/button/i);
  });

  it("moves focus to the first action after each decision, and does not steal it on opening", () => {
    open();
    expect(screen.getByRole("heading", { level: 2, name: "Practice" })).toHaveFocus();
    fireEvent.click(button("Check"));
    const first = within(screen.getByRole("group", { name: "Your action" })).getAllByRole(
      "button",
    )[0];
    expect(first).toHaveFocus();
  });

  it("plays on after an action: chips move and the opponent answers", () => {
    open();
    fireEvent.click(button("Bet 3 bb"));
    // The villain either folds (hand over) or calls (turn); both change the table.
    const over = screen.queryByRole("heading", { name: "Hand result" });
    if (over) {
      expect(button("Next hand")).toBeInTheDocument();
    } else {
      expect(summary()).toHaveTextContent(/Turn/);
    }
  });

  it("ends a hand with no reference ahead, and says where it stopped", () => {
    open();
    for (let step = 0; step < 12 && !screen.queryByRole("heading", { name: "Hand result" }); step++) {
      const passive =
        screen.queryByRole("button", { name: "Check" }) ??
        screen.queryByRole("button", { name: /^Call/ });
      fireEvent.click(passive!);
    }
    expect(screen.getByRole("heading", { name: "Hand result" })).toBeInTheDocument();
    expect(screen.getByText(/No reference beyond this point/)).toBeInTheDocument();
    expect(button("Next hand")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Check" })).not.toBeInTheDocument();
  });

  it("deals the next hand, and repeats the same one on request", () => {
    open();
    const first = summary().textContent;
    const hero = () =>
      within(table())
        .getAllByRole("img")
        .map((i) => i.getAttribute("aria-label"))
        .join();
    const cards = hero();
    for (let step = 0; step < 12 && !screen.queryByRole("heading", { name: "Hand result" }); step++) {
      const passive =
        screen.queryByRole("button", { name: "Check" }) ??
        screen.queryByRole("button", { name: /^Call/ });
      fireEvent.click(passive!);
    }
    fireEvent.click(button("Repeat hand"));
    expect(hero()).toBe(cards);
    expect(summary().textContent).toBe(first);
    expect(screen.getByText("Hand 1")).toBeInTheDocument();

    for (let step = 0; step < 12 && !screen.queryByRole("heading", { name: "Hand result" }); step++) {
      const passive =
        screen.queryByRole("button", { name: "Check" }) ??
        screen.queryByRole("button", { name: /^Call/ });
      fireEvent.click(passive!);
    }
    fireEvent.click(button("Next hand"));
    expect(screen.getByText("Hand 2")).toBeInTheDocument();
    expect(hero()).not.toBe(cards);
  });

  it("has no accessibility violations on the table and after the hand", async () => {
    open();
    const run = async () =>
      (
        await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } })
      ).violations.map((v) => v.id);
    expect(await run()).toEqual([]);
    for (let step = 0; step < 12 && !screen.queryByRole("heading", { name: "Hand result" }); step++) {
      const passive =
        screen.queryByRole("button", { name: "Check" }) ??
        screen.queryByRole("button", { name: /^Call/ });
      fireEvent.click(passive!);
    }
    expect(await run()).toEqual([]);
  });
});
