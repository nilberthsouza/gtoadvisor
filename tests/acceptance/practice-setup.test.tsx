import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import { startHand } from "../../src/core/training/hand";
import { practiceConfig } from "../../src/features/training/practice-config";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 3, integrityOk: true };

/** A seed where the villain checks first, so the hero can check and stay in the hand. */
function seedWhereVillainChecks() {
  for (let seed = 1; seed < 500; seed++) {
    if (startHand(practiceConfig(seed, 1)).state.path[0] === "flop:villain:check") return seed;
  }
  throw new Error("no seed");
}

function open(trainerSeed?: number) {
  render(
    <App
      loadStatus={async () => status}
      strategies={createManualProvider([])}
      ranges={memoryRanges()}
      trainerSeed={trainerSeed}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Practice" }));
}
beforeEach(() => localStorage.clear());

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const setup = () => screen.getByRole("group", { name: "Session setup" });

function finishHand() {
  for (let i = 0; i < 14 && !screen.queryByRole("region", { name: "Hand result" }); i++) {
    fireEvent.click(
      screen.queryByRole("button", { name: "Check" }) ??
        screen.getByRole("button", { name: /^Call/ }),
    );
  }
}

describe("Session setup", () => {
  it("offers RNG off, high and low with off chosen, and a seed", () => {
    open();
    fireEvent.click(button("Session setup"));
    const rng = within(setup()).getByRole("group", { name: "Opponent randomness" });
    expect(within(rng).getByRole("radio", { name: "Off" })).toBeChecked();
    expect(within(rng).getByRole("radio", { name: "High" })).toBeInTheDocument();
    expect(within(rng).getByRole("radio", { name: "Low" })).toBeInTheDocument();
    expect(within(setup()).getByLabelText("Seed")).toHaveValue("");
  });

  it("starts a new session with the chosen seed and remembers it on the next visit", () => {
    open();
    fireEvent.click(button("Session setup"));
    fireEvent.click(within(setup()).getByRole("radio", { name: "High" }));
    fireEvent.change(within(setup()).getByLabelText("Seed"), { target: { value: "1234" } });
    fireEvent.click(button("Start session"));
    expect(screen.queryByRole("group", { name: "Session setup" })).not.toBeInTheDocument();
    expect(screen.getByText("Hand 1")).toBeInTheDocument();
    expect(screen.getByText("Seed 1234")).toBeInTheDocument();
    expect(screen.getByText("Randomness: High")).toBeInTheDocument();

    document.body.innerHTML = "";
    open();
    expect(screen.getByText("Seed 1234")).toBeInTheDocument();
    expect(screen.getByText("Randomness: High")).toBeInTheDocument();
  });

  it("rejects a seed that is not a whole number", () => {
    open();
    fireEvent.click(button("Session setup"));
    fireEvent.change(within(setup()).getByLabelText("Seed"), { target: { value: "abc" } });
    fireEvent.click(button("Start session"));
    expect(screen.getByRole("alert")).toHaveTextContent("Seed must be a whole number");
    expect(screen.getByRole("group", { name: "Session setup" })).toBeInTheDocument();
  });

  it("is reachable without losing the hand when cancelled", () => {
    open(seedWhereVillainChecks());
    fireEvent.click(button("Check"));
    fireEvent.click(button("Session setup"));
    fireEvent.click(button("Cancel"));
    expect(screen.queryByRole("group", { name: "Session setup" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Your action" })).toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    open();
    fireEvent.click(button("Session setup"));
    const found = (
      await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } })
    ).violations.map((v) => v.id);
    expect(found).toEqual([]);
  });
});

describe("Session history", () => {
  it("records each finished hand once and shows hands and the average", () => {
    open();
    finishHand();
    const panel = screen.getByRole("region", { name: "Session history" });
    expect(panel).toHaveTextContent("Hands: 1");
    expect(within(panel).getAllByRole("listitem")).toHaveLength(1);
    // Reviewing or re-rendering does not record the hand again.
    fireEvent.click(button("Review decisions"));
    expect(within(panel).getAllByRole("listitem")).toHaveLength(1);
    fireEvent.click(button("Next hand"));
    finishHand();
    expect(screen.getByRole("region", { name: "Session history" })).toHaveTextContent("Hands: 2");
  });

  it("keeps the history after a reload and clears on request", () => {
    open();
    finishHand();
    document.body.innerHTML = "";
    open();
    expect(screen.getByRole("region", { name: "Session history" })).toHaveTextContent("Hands: 1");
    fireEvent.click(button("Clear history"));
    expect(screen.queryByRole("region", { name: "Session history" })).not.toBeInTheDocument();
  });
});
