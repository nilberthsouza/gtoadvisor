import { describe, expect, it } from "vitest";
import { combosOf, HAND_CLASSES } from "../../src/core/ranges/hands";
import { formatRange, formatStrategy, parseRangeText } from "../../src/core/ranges/range-text";
import { frequenciesFor, parseStrategy, type Strategy } from "../../src/core/ranges/strategy";

const build = (data: unknown): Strategy => {
  const result = parseStrategy(data);
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result.strategy;
};

const parse = (text: string): Strategy => {
  const result = parseRangeText(text);
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result.strategy;
};

const errorsOf = (text: string) => {
  const result = parseRangeText(text);
  return result.ok ? "" : result.errors.join("; ");
};

const mixed = build({
  actions: [
    { id: "f", kind: "fold" },
    { id: "c", kind: "call" },
    { id: "r", kind: "raise", sizeBb: 2.5 },
  ],
  hands: {
    AA: { r: 1 },
    AKs: { r: 0.65, c: 0.35 },
    AsKs: { f: 1 },
    KQo: { f: 1 / 3, c: 1 / 3, r: 1 / 3 },
    "72o": { f: 1 },
    "7h2s": { r: 1 },
  },
});

/** Frequencies of every combo, keyed by what the action is and not by its id. */
const weights = (strategy: Strategy) =>
  HAND_CLASSES.flatMap(combosOf).map((combo) => {
    const frequencies = frequenciesFor(strategy, combo);
    if (!frequencies) return null;
    return Object.fromEntries(
      strategy.actions.map((a) => [`${a.kind} ${a.sizeBb ?? ""}`, +frequencies[a.id]!.toFixed(4)]),
    );
  });

describe("range text of one action", () => {
  it("lists hands, with a weight only when below 1", () => {
    expect(formatRange(mixed, "r")).toBe("AA,AKs:0.65,AsKs:0,KQo:0.333333,7h2s");
  });

  it("is empty for an action never taken", () => {
    const folds = build({
      actions: [
        { id: "f", kind: "fold" },
        { id: "c", kind: "call" },
      ],
      hands: { AA: { f: 1 } },
    });
    expect(formatRange(folds, "c")).toBe("");
  });
});

describe("strategy text", () => {
  it("has one line per action", () => {
    expect(formatStrategy(mixed).split("\n")).toEqual([
      "Fold: AsKs,KQo:0.333333,72o,7h2s:0",
      "Call: AKs:0.35,AsKs:0,KQo:0.333333",
      "Raise 2.5: AA,AKs:0.65,AsKs:0,KQo:0.333333,7h2s",
    ]);
  });

  it("re-imports with the same weights and the same missing hands (AT-R2-4)", () => {
    expect(weights(parse(formatStrategy(mixed)))).toEqual(weights(mixed));
  });

  it("accepts spaces, blank lines, any case in action names and a bb suffix", () => {
    const strategy = parse("\n  fold :  72o , 82o \r\n\nALL-IN: AA\nraise 8 bb: KK\n");
    expect(strategy.actions.map((a) => [a.kind, a.sizeBb])).toEqual([
      ["fold", undefined],
      ["allin", undefined],
      ["raise", 8],
    ]);
    expect(Object.keys(strategy.hands).sort()).toEqual(["72o", "82o", "AA", "KK"]);
  });

  it.each([
    ["", "Nothing to import"],
    ["AA,KK", "Line 1: start the line with an action"],
    ["Jam: AA", "Line 1: unknown action Jam"],
    ["Raise: AA", "size"],
    ["Fold: AA\nFold: KK", "Line 2: action Fold is repeated"],
    ["Fold: KAs", "Unknown hand KAs"],
    ["Fold: AA:x", "Line 1: AA has an invalid weight"],
    ["Fold: AA:0.5:1", "Line 1: AA:0.5:1 is not a hand with a weight"],
    ["Fold: AA,AA", "Line 1: AA is repeated"],
    ["Fold: AA:0.5", "add up to 50%"],
  ])("rejects %j", (text, message) => {
    expect(errorsOf(text)).toContain(message);
  });
});
