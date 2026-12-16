import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import { startHand } from "../../src/core/training/hand";
import { practiceConfig } from "../../src/features/training/practice-config";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = {
  path: "C:/data/gtoadvisor.db",
  schemaVersion: 3,
  integrityOk: true,
};

function checkSeed() {
  for (let seed = 1; seed < 500; seed++) {
    if (
      startHand(practiceConfig(seed, 1)).state.path[0] === "flop:villain:check"
    )
      return seed;
  }
  throw new Error("no seed");
}

function open() {
  render(
    <App
      loadStatus={async () => status}
      strategies={createManualProvider([])}
      ranges={memoryRanges()}
      trainerSeed={checkSeed()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Practice" }));
}

beforeEach(() => localStorage.clear());

describe("Practice keyboard", () => {
  it("answers a decision with a single key", () => {
    open();
    expect(screen.getByRole("button", { name: "Check" })).toHaveAttribute(
      "aria-keyshortcuts",
      "X",
    );
    fireEvent.keyDown(window, { key: "x" });
    expect(screen.getByRole("status")).toHaveTextContent(/You check/);
  });

  it("ignores a key that is not an option and leaves F to focus mode", () => {
    open();
    fireEvent.keyDown(window, { key: "c" });
    expect(
      screen.getByRole("group", { name: "Your action" }),
    ).toBeInTheDocument();
  });

  it("deals the next hand with N after the hand is over", () => {
    open();
    for (
      let i = 0;
      i < 8 && screen.queryByRole("group", { name: "Your action" });
      i++
    ) {
      for (const key of ["c", "x"]) fireEvent.keyDown(window, { key });
    }
    expect(
      screen.queryByRole("group", { name: "Your action" }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "n" });
    expect(screen.getByText("Hand 2")).toBeInTheDocument();
  });

  it("does nothing when single-key shortcuts are off", () => {
    localStorage.setItem("gtoadvisor.singleKeyShortcuts", "off");
    open();
    fireEvent.keyDown(window, { key: "x" });
    expect(
      screen.getByRole("group", { name: "Your action" }),
    ).toBeInTheDocument();
  });
});
