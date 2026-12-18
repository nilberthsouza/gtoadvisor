import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PreflopStudy } from "../../src/features/range-viewer/PreflopStudy";

const card = (name: string | RegExp) => screen.getByRole("group", { name });
const press = (group: string | RegExp, action: string) =>
  fireEvent.click(within(card(group)).getByRole("button", { name: action }));

describe("preflop line", () => {
  it("offers every 6-max seat and starts with UTG to act", () => {
    render(<PreflopStudy />);
    for (const seat of ["UTG", "HJ", "CO", "BTN", "SB", "BB"]) expect(card(seat)).toBeVisible();
    expect(card("UTG")).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("heading", { name: "UTG to act" })).toBeVisible();
    expect(screen.getByText(/not computed by any solver/i)).toBeVisible();
  });

  it("folds the earlier seats when a later one opens", () => {
    render(<PreflopStudy />);
    press("CO", "Raise 2.5");
    for (const seat of ["UTG", "HJ"]) {
      expect(within(card(seat)).getByRole("button", { name: "Fold" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
    expect(screen.getByRole("heading", { name: "BTN to act" })).toBeVisible();
    expect(within(card("BTN")).getByRole("button", { name: "Call" })).toBeVisible();
  });

  it("gives the opener another turn after a 3-bet, and resets", () => {
    render(<PreflopStudy />);
    press("UTG", "Raise 2.5");
    press("HJ", "Raise 8");
    for (const seat of ["CO", "BTN", "SB", "BB"]) press(seat, "Fold");
    expect(screen.getByRole("heading", { name: "UTG to act" })).toBeVisible();
    press("UTG, turn 2", "Call");
    expect(screen.getByText(/betting is closed/i)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Reset line" }));
    expect(screen.getByRole("heading", { name: "UTG to act" })).toBeVisible();
  });

  it("goes back to an earlier decision", () => {
    render(<PreflopStudy />);
    press("BTN", "Raise 2.5");
    fireEvent.click(within(card("BTN")).getByRole("button", { name: "Show BTN range" }));
    expect(screen.getByRole("heading", { name: "BTN decision" })).toBeVisible();
  });

  it("goes on to the flop", () => {
    render(<PreflopStudy />);
    expect(within(card("Flop")).getByRole("button", { name: "Choose flop" })).toBeDisabled();
    press("BTN", "Raise 2.5");
    press("SB", "Fold");
    press("BB", "Call");
    press("Flop", "Choose flop");
    const dialog = screen.getByRole("dialog", { name: "Choose the flop" });
    for (const name of ["ace of spades", "jack of hearts", "nine of diamonds"]) {
      fireEvent.click(within(dialog).getByRole("button", { name }));
    }
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    expect(screen.getByRole("heading", { name: "BB to act on the flop" })).toBeVisible();
    press("BB, flop 1", "Check");
    expect(screen.getByRole("heading", { name: "BTN to act on the flop" })).toBeVisible();
    press("BTN, flop 2", "Check");
    expect(screen.getByText("Betting is closed.")).toBeVisible();
  });
});
