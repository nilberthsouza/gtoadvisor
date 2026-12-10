import { describe, expect, it } from "vitest";
import {
  addAction,
  categoryCombos,
  clearAll,
  createHistory,
  draftFrom,
  mixFrom,
  paint,
  redo,
  setLocked,
  toStrategy,
  undo,
  withSuits,
} from "../../src/core/ranges/editor";
import { combosOf, HAND_CLASSES } from "../../src/core/ranges/hands";
import { parseStrategy, type Action } from "../../src/core/ranges/strategy";

const actions: Action[] = [
  { id: "fold", kind: "fold" },
  { id: "raise2.5", kind: "raise", sizeBb: 2.5 },
];
const raise = { fold: 0, "raise2.5": 1 };
const fold = { fold: 1, "raise2.5": 0 };
const mixed = { fold: 0.35, "raise2.5": 0.65 };

const empty = () => createHistory(draftFrom({ actions, hands: {} }));

describe("mix", () => {
  it("normalizes weights to 100% and fills the missing actions with zero", () => {
    expect(mixFrom(actions, { fold: 1, "raise2.5": 3 })).toEqual({
      fold: 0.25,
      "raise2.5": 0.75,
    });
    expect(mixFrom(actions, { "raise2.5": 40 })).toEqual(raise);
  });

  it.each<Record<string, number>>([
    {},
    { fold: 0 },
    { fold: -1, "raise2.5": 2 },
    { fold: Number.NaN },
    { call: 1 },
  ])("rejects %j", (weights) => {
    expect(mixFrom(actions, weights)).toBeNull();
  });
});

describe("painting", () => {
  it("paints a hand class or a single combo", () => {
    let history = paint(empty(), combosOf("AA"), raise);
    history = paint(history, ["AsAh"], mixed);
    expect(history.present.combos["AdAc"]).toEqual(raise);
    expect(history.present.combos["AsAh"]).toEqual(mixed);
    expect(history.present.combos["KsKh"]).toBeUndefined();
  });

  it("erases back to no data, which is not a zero frequency (BR-4)", () => {
    const history = paint(paint(empty(), combosOf("AA"), raise), combosOf("AA"), null);
    expect(history.present.combos).toEqual({});
  });

  it("does not change the previous state", () => {
    const before = empty();
    paint(before, combosOf("AA"), raise);
    expect(before.present.combos).toEqual({});
  });

  it("adds no undo step when nothing changes", () => {
    const history = paint(empty(), combosOf("AA"), raise);
    expect(paint(history, combosOf("AA"), { ...raise })).toBe(history);
    expect(paint(history, [], fold)).toBe(history);
    expect(setLocked(history, combosOf("AA"), false)).toBe(history);
  });
});

describe("categories and suits", () => {
  it.each([
    ["pairs", 78],
    ["suited", 312],
    ["offsuit", 936],
    ["broadway", 190],
    ["aces", 198],
    ["suitedConnectors", 48],
  ] as const)("%s has %i combos", (category, count) => {
    expect(categoryCombos(category)).toHaveLength(count);
  });

  it("keeps only the combos whose cards are both of the chosen suits", () => {
    expect(withSuits(combosOf("AKs"), ["h"])).toEqual(["AhKh"]);
    expect(withSuits(combosOf("AA"), ["s", "h"])).toEqual(["AsAh"]);
    expect(withSuits(combosOf("AA"), [])).toEqual(combosOf("AA"));
  });
});

describe("locks", () => {
  it("leaves locked combos unchanged when a category is painted (AT-R2-1)", () => {
    let history = paint(empty(), ["AsAh"], mixed);
    history = setLocked(history, ["AsAh", "KsKh"], true);
    history = paint(history, categoryCombos("pairs"), raise);
    expect(history.present.combos["AsAh"]).toEqual(mixed);
    expect(history.present.combos["KsKh"]).toBeUndefined();
    expect(history.present.combos["AdAc"]).toEqual(raise);
  });

  it("holds against erasing and clearing", () => {
    let history = paint(empty(), combosOf("AA"), raise);
    history = setLocked(history, ["AsAh"], true);
    history = paint(history, combosOf("AA"), null);
    expect(Object.keys(history.present.combos)).toEqual(["AsAh"]);
    expect(Object.keys(clearAll(history).present.combos)).toEqual(["AsAh"]);
  });

  it("can be removed", () => {
    let history = setLocked(empty(), ["AsAh"], true);
    history = setLocked(history, ["AsAh"], false);
    expect(paint(history, ["AsAh"], raise).present.combos["AsAh"]).toEqual(raise);
  });
});

describe("undo and redo", () => {
  it("restores exact frequencies (AT-R2-2)", () => {
    const first = paint(empty(), combosOf("AKs"), mixFrom(actions, { fold: 1, "raise2.5": 2 }));
    const second = paint(first, categoryCombos("suited"), raise);
    expect(undo(second).present).toEqual(first.present);
    expect(redo(undo(second)).present).toEqual(second.present);
    expect(undo(undo(second)).present.combos).toEqual({});
  });

  it("treats locking as a step, so undo never rewrites a combo while it is locked", () => {
    const painted = paint(empty(), ["AsAh"], raise);
    const locked = setLocked(painted, ["AsAh"], true);
    const once = undo(locked);
    expect(once.present.locked.size).toBe(0);
    expect(once.present.combos["AsAh"]).toEqual(raise);
    expect(redo(once).present.locked.has("AsAh")).toBe(true);
  });

  it("drops the redo steps after a new edit", () => {
    let history = undo(paint(empty(), combosOf("AA"), raise));
    history = paint(history, combosOf("KK"), fold);
    expect(redo(history)).toBe(history);
  });

  it("does nothing at either end", () => {
    const history = empty();
    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  it("can undo a clear", () => {
    const painted = paint(empty(), combosOf("AA"), raise);
    expect(undo(clearAll(painted)).present).toEqual(painted.present);
  });
});

describe("to and from a strategy", () => {
  it("writes one entry per class when its combos agree, and combos otherwise", () => {
    let history = paint(empty(), combosOf("AA"), raise);
    history = paint(history, combosOf("KK"), raise);
    history = paint(history, ["KsKh"], fold);
    history = paint(history, ["QsQh"], mixed);
    const { hands } = toStrategy(history.present);
    expect(hands["AA"]).toEqual(raise);
    expect(hands["KK"]).toBeUndefined();
    expect(hands["KsKh"]).toEqual(fold);
    expect(hands["KdKc"]).toEqual(raise);
    expect(hands["QsQh"]).toEqual(mixed);
    expect(hands["QQ"]).toBeUndefined();
  });

  it("round-trips an existing strategy and stays valid", () => {
    const source = {
      actions,
      hands: {
        ...Object.fromEntries(HAND_CLASSES.map((hand) => [hand, fold])),
        AsAh: raise,
      },
    };
    const draft = draftFrom(source);
    expect(Object.keys(draft.combos)).toHaveLength(1326);
    const result = toStrategy(draft);
    expect(parseStrategy(result).ok).toBe(true);
    expect(draftFrom(result)).toEqual(draft);
  });
});

describe("addAction", () => {
  const start = () => createHistory(draftFrom({ actions, hands: { AA: raise } }));

  it("adds the action at 0% to every painted combo, as one undoable step", () => {
    const next = addAction(start(), { id: "raise6", kind: "raise", sizeBb: 6 });
    expect(next.present.actions.map((a) => a.id)).toEqual(["fold", "raise2.5", "raise6"]);
    expect(toStrategy(next.present).hands.AA).toEqual({ ...raise, raise6: 0 });
    expect(parseStrategy(toStrategy(next.present)).ok).toBe(true);
    expect(undo(next).present.actions).toHaveLength(2);
    expect(redo(undo(next)).present.actions).toHaveLength(3);
  });

  it("ignores an id that already exists", () => {
    const history = start();
    expect(addAction(history, { id: "fold", kind: "fold" })).toBe(history);
  });

  it("keeps locks", () => {
    const locked = setLocked(start(), ["AsAh"], true);
    expect(
      addAction(locked, {
        id: "raise6",
        kind: "raise",
        sizeBb: 6,
      }).present.locked.has("AsAh"),
    ).toBe(true);
  });
});
