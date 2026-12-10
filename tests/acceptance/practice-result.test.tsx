import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import { heroActed, startHand, summarize, type Hand } from "../../src/core/training/hand";
import { actionLabel, percent } from "../../src/features/range-viewer/actions";
import { practiceConfig } from "../../src/features/training/practice-config";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 3, integrityOk: true };

function seedWhere(villainChecks: boolean) {
  for (let seed = 1; seed < 500; seed++) {
    const hand = startHand(practiceConfig(seed, 1));
    if ((hand.state.path[0] === "flop:villain:check") === villainChecks) return seed;
  }
  throw new Error("no seed");
}
const SEED = seedWhere(true);

function open() {
  render(
    <App
      loadStatus={async () => status}
      strategies={createManualProvider([])}
      ranges={memoryRanges()}
      trainerSeed={SEED}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Practice" }));
}

beforeEach(() => localStorage.clear());

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const result = () => screen.getByRole("region", { name: "Hand result" });
const review = () => screen.getByRole("region", { name: "Review" });

/** Clicks the passive action (check, or call) until the result panel shows. */
function playPassively() {
  for (let step = 0; step < 12 && !screen.queryByRole("region", { name: "Hand result" }); step++) {
    fireEvent.click(
      screen.queryByRole("button", { name: "Check" }) ??
        screen.getByRole("button", { name: /^Call/ }),
    );
  }
}

/** The same hand played through the core, as the reference for what the screen must say. */
function expectedHand(actions: string[]): Hand {
  return actions.reduce(heroActed, startHand(practiceConfig(SEED, 1)));
}

const LABELS = { best: "BEST MOVE", good: "GOOD MOVE", wrong: "WRONG MOVE", blunder: "BLUNDER" };
const WORDS = {
  best: "best move",
  good: "good move",
  wrong: "wrong move",
  blunder: "blunder",
  neutral: "no decision",
  notReached: "not reached",
};

describe("Hand result panel (AT-T6)", () => {
  it("shows the reference score as a meter with the percentage as text", () => {
    open();
    playPassively();
    const expected = summarize(expectedHand(["check", "check"]));
    const pct = Math.round(expected.score! * 100);
    const meter = within(result()).getByRole("meter", { name: "Reference score" });
    expect(meter).toHaveAttribute("aria-valuenow", String(pct));
    expect(meter).toHaveTextContent(`${pct}%`);
    expect(within(result()).getByText(LABELS[expected.label!])).toBeInTheDocument();
  });

  it("gives every street one state, in words as well as symbols", () => {
    open();
    playPassively();
    const expected = summarize(expectedHand(["check", "check"]));
    const items = within(within(result()).getByRole("list", { name: "Streets" })).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(4);
    expected.streets.forEach(({ street, status: state }, i) => {
      expect(items[i]).toHaveTextContent(street.toUpperCase());
      expect(items[i]).toHaveTextContent(WORDS[state]);
    });
  });

  it("names the reference and its type, and does not invent an EV loss", () => {
    open();
    playPassively();
    const panel = within(result());
    expect(panel.getByText("Sample tree")).toBeInTheDocument();
    expect(panel.getByText(/User-created · Custom strategy/)).toBeInTheDocument();
    expect(panel.getByText("Sample data")).toBeInTheDocument();
    expect(panel.getByText(/not solver output/i)).toBeInTheDocument();
    expect(panel.getByText("EV loss: not available for this reference.")).toBeInTheDocument();
  });

  it("offers Next hand (focused), Repeat hand and Review decisions", () => {
    open();
    playPassively();
    expect(button("Next hand")).toHaveFocus();
    expect(button("Repeat hand")).toBeInTheDocument();
    expect(button("Review decisions")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Review" })).not.toBeInTheDocument();
  });

  it("has no accessibility violations with the result and the review open", async () => {
    open();
    playPassively();
    fireEvent.click(button("Review decisions"));
    const found = (
      await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } })
    ).violations.map((v) => v.id);
    expect(found).toEqual([]);
  });
});

describe("Review", () => {
  it("steps through the decisions with their node, reference and score", () => {
    open();
    playPassively();
    const expected = expectedHand(["check", "check"]);
    fireEvent.click(button("Review decisions"));
    const first = expected.decisions[0]!;
    expect(review()).toHaveTextContent("Decision 1 of 2");
    const mix = first.actions
      .filter((a) => (first.frequencies![a.id] ?? 0) > 0)
      .map((a) => `${actionLabel(a)} ${percent(first.frequencies![a.id]!)}`)
      .join(", ");
    expect(review()).toHaveTextContent(mix);
    expect(review()).toHaveTextContent("You chose Check");
    expect(review()).toHaveTextContent(`Score ${Math.round(first.score! * 100)}%`);
    expect(button("Previous decision")).toBeDisabled();

    fireEvent.click(button("Next decision"));
    expect(review()).toHaveTextContent("Decision 2 of 2");
    expect(review()).toHaveTextContent(/Turn/);
    expect(button("Next decision")).toBeDisabled();
  });

  it("moves with the arrow keys", () => {
    open();
    playPassively();
    fireEvent.click(button("Review decisions"));
    fireEvent.keyDown(review(), { key: "ArrowRight" });
    expect(review()).toHaveTextContent("Decision 2 of 2");
    fireEvent.keyDown(review(), { key: "ArrowLeft" });
    expect(review()).toHaveTextContent("Decision 1 of 2");
  });

  it("closes", () => {
    open();
    playPassively();
    fireEvent.click(button("Review decisions"));
    fireEvent.click(button("Close review"));
    expect(screen.queryByRole("region", { name: "Review" })).not.toBeInTheDocument();
  });
});

describe("Try another action (AT-T7)", () => {
  it("returns to the node, keeps the cards, and keeps both paths in the review", () => {
    open();
    playPassively();
    const heroCards = () =>
      within(screen.getByRole("region", { name: "Table" }))
        .getAllByRole("img")
        .map((i) => i.getAttribute("aria-label")!)
        .filter((name) => name.includes(" of "))
        .slice(-2);
    const cardsBefore = heroCards();
    fireEvent.click(button("Review decisions"));
    fireEvent.click(button("Try another action"));

    // Back at the first decision, with the hand still number 1.
    expect(screen.queryByRole("region", { name: "Hand result" })).not.toBeInTheDocument();
    expect(screen.getByText("Hand 1")).toBeInTheDocument();
    expect(heroCards()).toEqual(cardsBefore);
    fireEvent.click(button("Bet 3 bb"));
    playPassively();

    fireEvent.click(button("Review decisions"));
    expect(button("Path 1")).toBeInTheDocument();
    expect(button("Path 2")).toHaveAttribute("aria-pressed", "true");
    expect(review()).toHaveTextContent("You chose Bet 3 bb");

    fireEvent.click(button("Path 1"));
    expect(button("Path 1")).toHaveAttribute("aria-pressed", "true");
    expect(review()).toHaveTextContent("You chose Check");
    expect(review()).toHaveTextContent("Decision 1 of 2");
  });

  it("branches from a later decision and leaves the first one as it was", () => {
    open();
    playPassively();
    fireEvent.click(button("Review decisions"));
    fireEvent.click(button("Next decision"));
    fireEvent.click(button("Try another action"));
    // The first decision stands; the table is at the turn.
    expect(screen.getByRole("region", { name: "Table summary" })).toHaveTextContent(/Turn/);
    playPassively();
    fireEvent.click(button("Review decisions"));
    expect(review()).toHaveTextContent("You chose Check");
    expect(screen.getAllByRole("button", { name: /^Path \d/ })).toHaveLength(2);
  });

  it("starts clean on Repeat hand and Next hand", () => {
    open();
    playPassively();
    fireEvent.click(button("Review decisions"));
    fireEvent.click(button("Try another action"));
    fireEvent.click(button("Bet 3 bb"));
    playPassively();
    fireEvent.click(button("Repeat hand"));
    playPassively();
    fireEvent.click(button("Review decisions"));
    expect(screen.queryByRole("button", { name: "Path 1" })).not.toBeInTheDocument();
  });
});
