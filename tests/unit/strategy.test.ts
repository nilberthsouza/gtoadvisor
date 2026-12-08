import { describe, expect, it } from "vitest";
import {
  frequenciesFor,
  parseStrategy,
  summarizeHand,
  summarizeRange,
  type Strategy,
} from "../../src/core/ranges/strategy";

const actions = [
  { id: "fold", kind: "fold" },
  { id: "call", kind: "call" },
  { id: "raise", kind: "raise", sizeBb: 8 },
];

const input = (hands: Record<string, unknown>) => ({ actions, hands });

function valid(hands: Record<string, unknown>): Strategy {
  const result = parseStrategy(input(hands));
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result.strategy;
}

function errors(value: unknown): string {
  const result = parseStrategy(value);
  return result.ok ? "" : result.errors.join("; ");
}

describe("strategy validation", () => {
  it("accepts mixed frequencies for classes and combos", () => {
    const strategy = valid({ AKs: { raise: 0.65, call: 0.35, fold: 0 }, AsKs: { call: 1 } });
    expect(strategy.hands.AKs).toEqual({ raise: 0.65, call: 0.35, fold: 0 });
  });

  it("normalizes rounding within 0.1% and fills omitted actions with zero", () => {
    const { AA } = valid({ AA: { raise: 0.333, call: 0.333, fold: 0.333 } }).hands;
    expect(AA!.raise! + AA!.call! + AA!.fold!).toBeCloseTo(1, 12);
    expect(valid({ KK: { raise: 1 } }).hands.KK).toEqual({ fold: 0, call: 0, raise: 1 });
  });

  it.each([
    ["not an object", null, "object"],
    ["no actions", { actions: [], hands: {} }, "at least one action"],
    ["a repeated action", { actions: [actions[0], actions[0]], hands: {} }, "repeated"],
    ["an unknown kind", { actions: [{ id: "x", kind: "limp" }], hands: {} }, "kind"],
    ["a raise without size", { actions: [{ id: "r", kind: "raise" }], hands: {} }, "size"],
    ["a negative size", { actions: [{ id: "r", kind: "bet", sizeBb: -1 }], hands: {} }, "size"],
    ["missing hands", { actions }, "hands"],
    ["an unknown hand", input({ KAs: { fold: 1 } }), "KAs"],
    ["an unknown action", input({ AA: { jam: 1 } }), "jam"],
    ["a frequency above 1", input({ AA: { raise: 1.2, fold: -0.2 } }), "between 0 and 1"],
    ["a text frequency", input({ AA: { raise: "1" } }), "between 0 and 1"],
    ["a total below 1", input({ AA: { raise: 0.5 } }), "add up"],
    ["a total above 1", input({ AA: { raise: 0.6, call: 0.6 } }), "add up"],
  ])("rejects %s", (_label, value, message) => {
    expect(errors(value)).toContain(message);
  });

  it("reports every bad hand, not only the first", () => {
    const message = errors(input({ AA: { raise: 0.5 }, KK: { jam: 1 } }));
    expect(message).toContain("AA");
    expect(message).toContain("KK");
  });
});

describe("lookup and aggregation", () => {
  const strategy = valid({
    AKs: { raise: 1 },
    AsKs: { fold: 1 },
    AA: { raise: 0.5, call: 0.5 },
    "72o": { fold: 1 },
  });

  it("lets a combo override its class", () => {
    expect(frequenciesFor(strategy, "AsKs")!.fold).toBe(1);
    expect(frequenciesFor(strategy, "AhKh")!.raise).toBe(1);
  });

  it("distinguishes missing data from zero (BR-4)", () => {
    expect(frequenciesFor(strategy, "QsQh")).toBeNull();
    expect(summarizeHand(strategy, "QQ")).toMatchObject({ combos: 6, known: 0, frequencies: null });
    expect(summarizeHand(strategy, "72o").frequencies!.raise).toBe(0);
  });

  it("averages the combos of a class", () => {
    const hand = summarizeHand(strategy, "AKs");
    expect(hand).toMatchObject({ combos: 4, known: 4 });
    expect(hand.frequencies).toEqual({ fold: 0.25, call: 0, raise: 0.75 });
  });

  it("weighs the range by combos and counts what is missing", () => {
    const range = summarizeRange(strategy);
    expect(range.known).toBe(22); // AKs 4 + AA 6 + 72o 12
    expect(range.missing).toBe(1304);
    expect(range.actions.map((a) => [a.action.id, a.combos])).toEqual([
      ["fold", 13],
      ["call", 3],
      ["raise", 6],
    ]);
    expect(range.actions[0]!.share).toBeCloseTo(13 / 22, 12);
  });

  it("has no shares without data", () => {
    const range = summarizeRange(valid({}));
    expect(range.known).toBe(0);
    expect(range.actions[0]!.share).toBeNull();
  });
});
