import { beforeEach, describe, expect, it } from "vitest";
import {
  clearHistory,
  loadHistory,
  loadSetup,
  recordHand,
  saveSetup,
  sessionStats,
  DEFAULT_SETUP,
  HISTORY_LIMIT,
  type HandRecord,
} from "../../../src/features/training/session-store";

beforeEach(() => localStorage.clear());

const record = (n: number, score: number | null): HandRecord => ({
  session: "s1",
  hand: n,
  score,
  label: score === null ? null : score >= 0.95 ? "best" : "wrong",
  decisions: 2,
  at: "2026-12-11T10:00:00.000Z",
});

describe("setup", () => {
  it("defaults to RNG off with no fixed seed", () => {
    expect(loadSetup()).toEqual(DEFAULT_SETUP);
    expect(DEFAULT_SETUP.rng).toBe("off");
  });

  it("round-trips a valid setup", () => {
    saveSetup({ rng: "high", seed: 42 });
    expect(loadSetup()).toEqual({ rng: "high", seed: 42 });
  });

  it("falls back to the default for damaged or unknown values", () => {
    localStorage.setItem("gtoadvisor.training.setup", "{oops");
    expect(loadSetup()).toEqual(DEFAULT_SETUP);
    localStorage.setItem("gtoadvisor.training.setup", JSON.stringify({ rng: "turbo", seed: "x" }));
    expect(loadSetup()).toEqual(DEFAULT_SETUP);
  });
});

describe("history", () => {
  it("keeps the hands in order and survives a reload", () => {
    recordHand(record(1, 1));
    recordHand(record(2, 0.5));
    expect(loadHistory().map((r) => r.hand)).toEqual([1, 2]);
  });

  it("keeps only the latest hands", () => {
    for (let n = 1; n <= HISTORY_LIMIT + 5; n++) recordHand(record(n, 1));
    const history = loadHistory();
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history.at(-1)!.hand).toBe(HISTORY_LIMIT + 5);
  });

  it("ignores damaged storage", () => {
    localStorage.setItem("gtoadvisor.training.history", "[1,{}]");
    expect(loadHistory()).toEqual([]);
  });

  it("clears", () => {
    recordHand(record(1, 1));
    clearHistory();
    expect(loadHistory()).toEqual([]);
  });
});

describe("sessionStats", () => {
  it("averages only scored hands and counts the unscored ones apart", () => {
    const stats = sessionStats([record(1, 1), record(2, 0.5), record(3, null)]);
    expect(stats).toEqual({ hands: 3, scored: 2, average: 0.75 });
  });

  it("has no average when nothing was scored", () => {
    expect(sessionStats([record(1, null)]).average).toBeNull();
    expect(sessionStats([]).average).toBeNull();
  });
});
