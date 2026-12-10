import { describe, expect, it } from "vitest";
import { frequenciesFor, parseStrategy } from "../../src/core/ranges/strategy";
import { sampleTree } from "../../src/services/sample-tree";

const board = ["9s", "7s", "2h"];
const at = (player: "hero" | "villain", path: string) => sampleTree().at({ player, path, board });

describe("sample tree", () => {
  it("is labelled sample data and never solver output (BR-2)", () => {
    const reference = at("villain", "")!;
    expect(reference.provenance.isSample).toBe(true);
    expect(reference.provenance.classification).not.toBe("solver_output");
    expect(reference.label).toMatch(/sample/i);
  });

  const nodes: [string, "hero" | "villain", string, string[]][] = [
    ["flop, villain first", "villain", "", ["check", "bet3"]],
    ["hero after a check", "hero", "flop:villain:check", ["check", "bet3"]],
    ["hero facing a bet", "hero", "flop:villain:bet3", ["fold", "call", "raise9"]],
    ["villain facing a bet", "villain", "flop:villain:check>flop:hero:bet3", ["fold", "call"]],
    ["villain facing a raise", "villain", "flop:villain:bet3>flop:hero:raise9", ["fold", "call"]],
    ["turn, villain first", "villain", "flop:villain:check>flop:hero:check", ["check", "bet4"]],
    [
      "turn, hero after a check",
      "hero",
      "flop:villain:check>flop:hero:check>turn:villain:check",
      ["check", "bet4"],
    ],
    [
      "turn, hero facing a bet",
      "hero",
      "flop:villain:check>flop:hero:check>turn:villain:bet4",
      ["fold", "call"],
    ],
  ];

  it.each(nodes)("gives a valid strategy for every hand at: %s", (_name, player, path, ids) => {
    const reference = at(player, path)!;
    expect(reference.strategy.actions.map((a) => a.id)).toEqual(ids);
    expect(parseStrategy(reference.strategy).ok).toBe(true);
    expect(Object.keys(reference.strategy.hands)).toHaveLength(169);
  });

  it("bets stronger hands more often", () => {
    const { strategy } = at("villain", "")!;
    expect(frequenciesFor(strategy, "AsAh")!.bet3).toBeGreaterThan(
      frequenciesFor(strategy, "7s2h")!.bet3!,
    );
  });

  it("has no reference on the river or at a path it does not know", () => {
    const river = "flop:villain:check>flop:hero:check>turn:villain:bet4>turn:hero:call";
    expect(at("villain", river)).toBeNull();
    expect(at("hero", "flop:villain:check>flop:hero:bet3>flop:villain:raise99")).toBeNull();
  });
});
