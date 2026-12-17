import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import type { OpenSession, TrainingClient } from "../../src/database/training";
import { startHand } from "../../src/core/training/hand";
import { practiceConfig } from "../../src/features/training/practice-config";
import { createManualProvider } from "../../src/services/strategy-provider";
import { memoryRanges } from "../range-fixtures";

const status = {
  path: "C:/data/gtoadvisor.db",
  schemaVersion: 4,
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

function fake(open: OpenSession | null = null): TrainingClient {
  return {
    start: vi.fn().mockResolvedValue(undefined),
    record: vi.fn().mockResolvedValue(undefined),
    finish: vi.fn().mockResolvedValue(undefined),
    open: vi.fn().mockResolvedValue(open),
  };
}

function open(training: TrainingClient, seed = checkSeed()) {
  render(
    <App
      loadStatus={async () => status}
      strategies={createManualProvider([])}
      ranges={memoryRanges()}
      training={training}
      trainerSeed={seed}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Practice" }));
}

beforeEach(() => localStorage.clear());

describe("Practice persistence", () => {
  it("starts the session and records each decision with its place in the tree", async () => {
    const training = fake();
    const seed = checkSeed();
    open(training, seed);
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    await waitFor(() => expect(training.record).toHaveBeenCalledTimes(1));
    expect(training.start).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ seed, rng: "off" }),
    );
    expect(training.record).toHaveBeenCalledWith(
      expect.objectContaining({
        handNumber: 1,
        branch: 0,
        sequence: 0,
        nodePath: "flop:villain:check",
        selectedAction: "check",
        position: "BTN",
        street: "flop",
      }),
    );
  });

  it("says so when a decision cannot be saved, and keeps playing", async () => {
    const training = fake();
    training.record = vi.fn().mockRejectedValue(new Error("disk full"));
    open(training);
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /not saved: disk full/,
    );
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("resumes a saved session at the hand and decisions it stopped at", async () => {
    const seed = checkSeed();
    const stored: OpenSession = {
      id: "saved",
      startedAt: "2026-12-16T00:00:00Z",
      configuration: { seed, rng: "off", spot: "x" },
      totalHands: 1,
      decisions: [
        {
          id: "saved:1:0:0",
          sessionId: "saved",
          handNumber: 1,
          branch: 0,
          sequence: 0,
          hand: "",
          position: "BTN",
          street: "flop",
          board: "",
          nodePath: "flop:villain:check",
          selectedAction: "check",
          referenceStrategy: {},
          correctness: "good",
          score: 1,
          metadata: {},
        },
      ],
    };
    open(fake(stored), seed);
    fireEvent.click(
      await screen.findByRole("button", {
        name: /Resume saved session \(hand 1\)/,
      }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(/You check/);
  });

  it("offers nothing to resume when no session is saved", async () => {
    open(fake());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Check" })).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("button", { name: /Resume saved/ }),
    ).not.toBeInTheDocument();
  });
});
