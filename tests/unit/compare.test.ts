import { describe, expect, it } from "vitest";
import { compareStrategies } from "../../src/core/ranges/compare";
import { parseStrategy, type Strategy } from "../../src/core/ranges/strategy";

const build = (data: unknown): Strategy => {
  const result = parseStrategy(data);
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result.strategy;
};

const first = build({
  actions: [
    { id: "fold", kind: "fold" },
    { id: "raise", kind: "raise", sizeBb: 2.5 },
  ],
  hands: {
    AA: { raise: 1 },
    KK: { raise: 1 },
    QQ: { fold: 1 },
    "72o": { fold: 1 },
  },
});
const second = build({
  actions: [
    { id: "f", kind: "fold" },
    { id: "big", kind: "raise", sizeBb: 2.5 },
    { id: "c", kind: "call" },
  ],
  hands: {
    AA: { big: 1 },
    KK: { big: 0.5, c: 0.5 },
    QQ: { c: 1 },
    JJ: { f: 1 },
  },
});

describe("compare two strategies", () => {
  const result = compareStrategies(first, second);

  it("matches actions by kind and size, not by id", () => {
    expect(result.actions.map((a) => [a.action.kind, a.action.sizeBb])).toEqual([
      ["fold", undefined],
      ["raise", 2.5],
      ["call", undefined],
    ]);
  });

  it("totals only the combos that both have", () => {
    // AA, KK and QQ: 18 combos.
    expect(result.shared).toBe(18);
    expect(result.actions.map((a) => [a.first, a.second])).toEqual([
      [1 / 3, 0],
      [2 / 3, 0.5],
      [0, 0.5],
    ]);
  });

  it("lists the hands played differently, largest difference first", () => {
    expect(result.differences.map((d) => [d.hand, d.difference])).toEqual([
      ["QQ", 1],
      ["KK", 0.5],
    ]);
  });

  it("does not treat missing data as a difference (BR-4)", () => {
    // 72o is only in the first, JJ only in the second.
    expect(result.onlyFirst).toBe(12);
    expect(result.onlySecond).toBe(6);
  });

  it("keeps different sizes apart", () => {
    const bigger = build({
      actions: [{ id: "r", kind: "raise", sizeBb: 3 }],
      hands: { AA: { r: 1 } },
    });
    expect(compareStrategies(first, bigger).differences).toMatchObject([
      { hand: "AA", difference: 1 },
    ]);
  });

  it("finds no difference between a strategy and itself", () => {
    expect(compareStrategies(first, first).differences).toEqual([]);
  });

  it("has no shares when nothing is shared", () => {
    const other = build({
      actions: [{ id: "f", kind: "fold" }],
      hands: { "22": { f: 1 } },
    });
    const none = compareStrategies(first, other);
    expect(none.shared).toBe(0);
    expect(none.actions.every((a) => a.first === null && a.second === null)).toBe(true);
  });
});

describe("similarity", () => {
  it("is 1 minus the mean difference over the shared combos", () => {
    const a = build({
      actions: [
        { id: "f", kind: "fold" },
        { id: "r", kind: "raise", sizeBb: 2 },
      ],
      hands: { AA: { r: 1 }, KK: { r: 1 } },
    });
    const b = build({
      actions: [
        { id: "f", kind: "fold" },
        { id: "r", kind: "raise", sizeBb: 2 },
      ],
      hands: { AA: { r: 1 }, KK: { f: 1 } },
    });
    expect(compareStrategies(a, a).similarity).toBe(1);
    expect(compareStrategies(a, b).similarity).toBeCloseTo(0.5);
  });

  it("is null when no combo has data in both", () => {
    const a = build({
      actions: [{ id: "f", kind: "fold" }],
      hands: { AA: { f: 1 } },
    });
    const b = build({
      actions: [{ id: "f", kind: "fold" }],
      hands: { KK: { f: 1 } },
    });
    expect(compareStrategies(a, b).similarity).toBeNull();
  });
});
