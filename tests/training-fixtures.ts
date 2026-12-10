import type { Strategy } from "../src/core/ranges/strategy";
import type { NodeStrategyProvider } from "../src/core/training/provider";
import type { StartNode } from "../src/core/training/betting";

const A = {
  check: { id: "check", kind: "check" },
  fold: { id: "fold", kind: "fold" },
  call: { id: "call", kind: "call" },
  bet3: { id: "bet3", kind: "bet", sizeBb: 3 },
  bet4: { id: "bet4", kind: "bet", sizeBb: 4 },
} as const;

export const HERO = ["Ad", "9d"] as const;
export const VILLAIN = ["Ac", "Tc"] as const;
export const HERO_COMBO = "Ad9d";
export const VILLAIN_COMBO = "AcTc";

/** Hero is in position on the button; the villain acts first on every street. */
export const FLOP_START: StartNode = {
  street: "flop",
  board: ["9s", "7s", "2h"],
  pot: 6.5,
  stacks: { hero: 27, villain: 27 },
  toAct: "villain",
  oop: "villain",
};

const node = (
  actions: Strategy["actions"],
  combo: string,
  frequencies: Record<string, number>,
): Strategy => ({ actions: [...actions], hands: { [combo]: frequencies } });

/**
 * A tiny sample tree. The villain checks or bets 3 on the flop; the hero's answer decides what
 * comes next. The river has no reference.
 */
export function sampleTree(options: { omitHeroCombo?: boolean } = {}): NodeStrategyProvider {
  const heroCombo = options.omitHeroCombo ? "KcQc" : HERO_COMBO;
  const nodes: Record<string, Strategy> = {
    "villain@": node([A.check, A.bet3], VILLAIN_COMBO, { check: 0.5, bet3: 0.5 }),
    "hero@flop:villain:check": node([A.check, A.bet3], heroCombo, { check: 0.3, bet3: 0.7 }),
    "hero@flop:villain:bet3": node([A.fold, A.call], heroCombo, { fold: 0.1, call: 0.9 }),
    "villain@flop:villain:check>flop:hero:bet3": node([A.fold, A.call], VILLAIN_COMBO, {
      fold: 1,
      call: 0,
    }),
    "villain@flop:villain:check>flop:hero:check": node([A.bet4, A.check], VILLAIN_COMBO, {
      bet4: 1,
      check: 0,
    }),
    "hero@flop:villain:check>flop:hero:check>turn:villain:bet4": node([A.fold, A.call], heroCombo, {
      fold: 0.02,
      call: 0.98,
    }),
  };
  return {
    at: ({ player, path }) => {
      const strategy = nodes[`${player}@${path}`];
      return strategy
        ? {
            strategy,
            label: "Sample tree",
            provenance: {
              origin: "user_created",
              classification: "custom_strategy",
              status: "completed",
              convergence: "unknown",
              isSample: true,
            },
          }
        : null;
    },
  };
}
