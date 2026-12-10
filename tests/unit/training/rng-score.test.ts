import { describe, expect, it } from "vitest";
import { comboOf, DECK } from "../../../src/core/training/cards";
import { pickAction, rollFor, shuffled } from "../../../src/core/training/rng";
import {
  decisionScore,
  handLabel,
  handScore,
  scoreCategory,
} from "../../../src/core/training/score";
import type { Action } from "../../../src/core/ranges/strategy";

const actions: Action[] = [
  { id: "fold", kind: "fold" },
  { id: "call", kind: "call" },
  { id: "raise6", kind: "raise", sizeBb: 6 },
];

describe("cards", () => {
  it("has 52 cards and names combos canonically", () => {
    expect(DECK).toHaveLength(52);
    expect(comboOf("Ts", "Ah")).toBe("AhTs");
    expect(comboOf("Ah", "As")).toBe("AsAh");
    expect(comboOf("Kd", "Kc")).toBe("KdKc");
  });
});

describe("seeded randomness (AT-T1, AT-R3-1)", () => {
  it("gives the same roll for the same seed, hand and path, in [0, 1)", () => {
    const a = rollFor(7, 3, "flop:hero:check");
    expect(rollFor(7, 3, "flop:hero:check")).toBe(a);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
  });

  it("changes with any of the three inputs", () => {
    const base = rollFor(7, 3, "x");
    expect(rollFor(8, 3, "x")).not.toBe(base);
    expect(rollFor(7, 4, "x")).not.toBe(base);
    expect(rollFor(7, 3, "y")).not.toBe(base);
  });

  it("shuffles the same way for the same seed and hand, keeping every card once", () => {
    const a = shuffled(DECK, 1, 1);
    expect(shuffled(DECK, 1, 1)).toEqual(a);
    expect(shuffled(DECK, 1, 2)).not.toEqual(a);
    expect(new Set(a).size).toBe(52);
  });
});

describe("picking an action from a roll (AT-R3-2)", () => {
  const freqs = { fold: 0.5, call: 0, raise6: 0.5 };
  it("High: high rolls pick the more aggressive action", () => {
    expect(pickAction(actions, freqs, 0.9, "high").id).toBe("raise6");
    expect(pickAction(actions, freqs, 0.1, "high").id).toBe("fold");
  });
  it("Low: low rolls pick the more aggressive action", () => {
    expect(pickAction(actions, freqs, 0.1, "low").id).toBe("raise6");
    expect(pickAction(actions, freqs, 0.9, "low").id).toBe("fold");
  });
  it("never picks an action with zero frequency", () => {
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999999]) {
      for (const mode of ["off", "high", "low"] as const) {
        expect(pickAction(actions, freqs, roll, mode).id).not.toBe("call");
      }
    }
  });
});

describe("score (AT-T4, AT-T5)", () => {
  const f = { fold: 0.1, call: 0.3, raise6: 0.6 };
  it("is the chosen frequency over the largest one, capped at 1", () => {
    expect(decisionScore(actions, f, "raise6")).toBe(1);
    expect(decisionScore(actions, f, "call")).toBeCloseTo(0.5);
    expect(decisionScore(actions, f, "fold")).toBeCloseTo(1 / 6);
  });

  it("is not scored without data (BR-4)", () => {
    expect(decisionScore(actions, null, "call")).toBeNull();
  });

  it("adds the sizes of one kind when grouped", () => {
    const sized: Action[] = [
      { id: "fold", kind: "fold" },
      { id: "r2", kind: "raise", sizeBb: 2 },
      { id: "r6", kind: "raise", sizeBb: 6 },
    ];
    const mix = { fold: 0.4, r2: 0.3, r6: 0.3 };
    expect(decisionScore(sized, mix, "r2")).toBeCloseTo(0.75);
    expect(decisionScore(sized, mix, "r2", { grouped: true })).toBe(1);
  });

  it("names categories at the confirmed thresholds", () => {
    expect(scoreCategory(1)).toBe("best");
    expect(scoreCategory(0.95)).toBe("best");
    expect(scoreCategory(0.949)).toBe("good");
    expect(scoreCategory(0.5)).toBe("good");
    expect(scoreCategory(0.499)).toBe("wrong");
    expect(scoreCategory(0.1)).toBe("wrong");
    expect(scoreCategory(0.099)).toBe("blunder");
    expect(scoreCategory(null)).toBeNull();
  });

  it("averages the scored decisions and labels the hand", () => {
    expect(handScore([1, null, 0.5])).toBeCloseTo(0.75);
    expect(handScore([null])).toBeNull();
    expect(handScore([])).toBeNull();
    expect(handLabel(0.95)).toBe("best");
    expect(handLabel(0.7)).toBe("good");
    expect(handLabel(0.52)).toBe("wrong");
    expect(handLabel(0.33)).toBe("blunder");
    expect(handLabel(null)).toBeNull();
  });
});
