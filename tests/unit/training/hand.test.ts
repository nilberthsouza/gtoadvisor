import { describe, expect, it } from "vitest";
import {
  branchAt,
  heroActed,
  heroOptions,
  startHand,
  summarize,
  type Hand,
  type HandConfig,
} from "../../../src/core/training/hand";
import { FLOP_START, HERO, sampleTree, VILLAIN } from "../../training-fixtures";

const config = (seed: number, over: Partial<HandConfig> = {}): HandConfig => ({
  seed,
  handNumber: 1,
  start: FLOP_START,
  provider: sampleTree(),
  rng: "off",
  heroCards: [...HERO],
  villainCards: [...VILLAIN],
  ...over,
});

/** The first seed where the villain checks (or bets) on the flop. */
const seedWhere = (villainChecks: boolean) => {
  for (let seed = 1; seed < 200; seed++) {
    const hand = startHand(config(seed));
    const first = hand.state.path[0] === "flop:villain:check";
    if (first === villainChecks) return seed;
  }
  throw new Error("no seed found");
};

const total = (h: Hand) => h.state.pot + h.state.stacks.hero + h.state.stacks.villain;

describe("starting a hand", () => {
  it("plays the opponent until the hero has to act", () => {
    const hand = startHand(config(seedWhere(true)));
    expect(hand.status).toBe("heroToAct");
    expect(hand.state.path).toEqual(["flop:villain:check"]);
    expect(heroOptions(hand)!.actions.map((a) => a.id)).toEqual(["check", "bet3"]);
  });

  it("deals the same hand for the same seed and hand number (AT-T1)", () => {
    const provider = sampleTree();
    const open = { provider, heroCards: undefined, villainCards: undefined };
    for (let seed = 1; seed <= 20; seed++) {
      const a = startHand(config(seed, open));
      const b = startHand(config(seed, open));
      expect(b).toEqual(a);
    }
  });

  it("varies across seeds: the villain sometimes checks and sometimes bets", () => {
    const first = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) first.add(startHand(config(seed)).state.path[0]!);
    expect(first).toEqual(new Set(["flop:villain:check", "flop:villain:bet3"]));
  });

  it("deals the hero and the villain two different cards, none on the board", () => {
    const hand = startHand(config(5, { heroCards: undefined, villainCards: undefined }));
    const cards = [...hand.hero, ...hand.villain, ...hand.state.fullBoard];
    expect(new Set(cards).size).toBe(9);
    expect(hand.state.fullBoard.slice(0, 3)).toEqual(FLOP_START.board);
  });

  it("ends at once, saying so, when the first node has no reference (AT-T3)", () => {
    const empty = { at: () => null };
    const hand = startHand(config(1, { provider: empty }));
    expect(hand.status).toBe("noReference");
    expect(hand.endedAt).toBe("");
  });
});

describe("hero decisions", () => {
  const seed = seedWhere(true);

  it("scores the action against the reference frequencies (AT-T5)", () => {
    const hand = heroActed(startHand(config(seed)), "check");
    const [decision] = hand.decisions;
    expect(decision!.score).toBeCloseTo(0.3 / 0.7);
    expect(decision!.category).toBe("wrong");
    expect(decision!.reference.label).toBe("Sample tree");
    expect(decision!.reference.provenance.isSample).toBe(true);
    expect(decision!.frequencies).toEqual({ check: 0.3, bet3: 0.7 });
  });

  it("rejects an action the node does not offer, and acting when it is not the hero's turn", () => {
    const hand = startHand(config(seed));
    expect(() => heroActed(hand, "bet99")).toThrow();
    const over = heroActed(hand, "bet3");
    expect(() => heroActed(over, "check")).toThrow();
  });

  it("does not score a combo without data (AT-T4)", () => {
    const hand = startHand(config(seed, { provider: sampleTree({ omitHeroCombo: true }) }));
    const done = heroActed(hand, "check");
    expect(done.decisions[0]!.score).toBeNull();
    expect(done.decisions[0]!.category).toBeNull();
    expect(summarize(done).score).toBeNull();
  });
});

describe("paths (AT-T2)", () => {
  const seed = seedWhere(true);

  it("a different hero action leads to a different node, with the same cards", () => {
    const start = startHand(config(seed));
    const checked = heroActed(start, "check");
    const bet = heroActed(start, "bet3");
    expect(checked.state.path.at(-1)).toBe("flop:villain:bet4".replace("flop", "turn"));
    expect(bet.status).toBe("fold");
    expect(checked.state.fullBoard).toEqual(bet.state.fullBoard);
  });

  it("ends the hand at a node with no reference and says where (AT-T3)", () => {
    const start = startHand(config(seed));
    const hand = heroActed(heroActed(start, "check"), "call");
    expect(hand.status).toBe("noReference");
    expect(hand.endedAt).toBe(
      "flop:villain:check>flop:hero:check>turn:villain:bet4>turn:hero:call",
    );
    expect(hand.state.street).toBe("river");
  });

  it("keeps chips conserved from start to end (AT-T8)", () => {
    const start = startHand(config(seed));
    const end = heroActed(heroActed(start, "check"), "call");
    expect(total(end)).toBeCloseTo(total(start));
  });

  it("goes back to a hero decision and branches with another action (AT-T7)", () => {
    const end = heroActed(heroActed(startHand(config(seedWhere(true))), "check"), "call");
    const back = branchAt(end, 0);
    expect(back.status).toBe("heroToAct");
    expect(back.decisions).toEqual([]);
    const other = heroActed(back, "bet3");
    expect(other.status).toBe("fold");
    expect(end.decisions).toHaveLength(2);
  });

  it("refuses to branch at a decision that does not exist", () => {
    const hand = heroActed(startHand(config(seedWhere(true))), "bet3");
    expect(() => branchAt(hand, 3)).toThrow();
  });
});

describe("summary", () => {
  const seed = seedWhere(true);

  it("gives each street a state and the hand a score and label", () => {
    const hand = heroActed(heroActed(startHand(config(seed)), "check"), "fold");
    const summary = summarize(hand);
    expect(summary.streets).toEqual([
      { street: "preflop", status: "notReached" },
      { street: "flop", status: "wrong" },
      { street: "turn", status: "blunder" },
      { street: "river", status: "notReached" },
    ]);
    expect(summary.score).toBeCloseTo((0.3 / 0.7 + 0.02 / 0.98) / 2);
    expect(summary.label).toBe("blunder");
    expect(summary.reference).toMatchObject({ label: "Sample tree" });
  });

  it("marks a reached street with no hero decision as neutral", () => {
    const hand = heroActed(heroActed(startHand(config(seed)), "check"), "call");
    expect(summarize(hand).streets.find((s) => s.street === "river")!.status).toBe("neutral");
  });
});

describe("decision record", () => {
  it("keeps the actions of the node so a review can name every frequency", () => {
    const hand = heroActed(startHand(config(seedWhere(true))), "check");
    expect(hand.decisions[0]!.actions.map((a) => a.id)).toEqual(["check", "bet3"]);
  });
});
