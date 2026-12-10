// An illustrative betting tree for the trainer: a 3-bet pot on the flop and turn. The frequencies
// follow a simple hand-strength rule, not a solver, so every reference it gives is labelled
// sample data (BR-2). Beyond the turn there is no reference and the hand ends there (BR-4).

import { HAND_CLASSES, handKind, RANKS, type HandClass } from "../core/ranges/hands";
import type { Action, Frequencies, Strategy } from "../core/ranges/strategy";
import type { NodeReference, NodeStrategyProvider } from "../core/training/provider";

const FOLD: Action = { id: "fold", kind: "fold" };
const CHECK: Action = { id: "check", kind: "check" };
const CALL: Action = { id: "call", kind: "call" };
const BET3: Action = { id: "bet3", kind: "bet", sizeBb: 3 };
const BET4: Action = { id: "bet4", kind: "bet", sizeBb: 4 };
const RAISE9: Action = { id: "raise9", kind: "raise", sizeBb: 9 };

/** 0 for the weakest hand, 1 for aces. */
function strength(hand: HandClass): number {
  const rank = (letter: string) => 12 - RANKS.indexOf(letter as (typeof RANKS)[number]);
  const [high, low] = [rank(hand[0]!), rank(hand[1]!)];
  if (handKind(hand) === "pair") return 0.5 + high / 24;
  return Math.min(1, ((high + low) / 24) * 0.9 + (handKind(hand) === "suited" ? 0.05 : 0));
}

const round = (value: number) => Math.round(value * 1000) / 1000;

type Mix = (s: number) => Frequencies;

/** The first action takes whatever the others leave. */
const mix = (rest: Action, others: Record<string, (s: number) => number>): Mix => {
  return (s) => {
    const result: Frequencies = {};
    let used = 0;
    for (const [id, rule] of Object.entries(others)) {
      result[id] = round(Math.max(0, rule(s)));
      used += result[id]!;
    }
    result[rest.id] = round(1 - used);
    return result;
  };
};

interface Node {
  actions: Action[];
  mix: Mix;
}

const lead = (bet: Action, share: number): Node => ({
  actions: [CHECK, bet],
  mix: mix(CHECK, { [bet.id]: (s) => s * share }),
});
const facingBet = (foldShare: number): Node => ({
  actions: [FOLD, CALL],
  mix: mix(CALL, { fold: (s) => (1 - s) * foldShare }),
});

const FLOP_NODES: Record<string, Node> = {
  "villain@": lead(BET3, 0.8),
  "hero@flop:villain:check": lead(BET3, 0.8),
  "hero@flop:villain:bet3": {
    actions: [FOLD, CALL, RAISE9],
    mix: mix(CALL, { fold: (s) => (1 - s) * 0.6, raise9: (s) => (s > 0.7 ? (s - 0.7) * 1.5 : 0) }),
  },
  "villain@flop:villain:check>flop:hero:bet3": facingBet(0.7),
  "villain@flop:villain:bet3>flop:hero:raise9": facingBet(0.9),
};

/** Flop betting sequences that end the street, so the turn starts. */
const FLOP_CLOSED = [
  "flop:villain:check>flop:hero:check",
  "flop:villain:check>flop:hero:bet3>flop:villain:call",
  "flop:villain:bet3>flop:hero:call",
  "flop:villain:bet3>flop:hero:raise9>flop:villain:call",
];

const TURN_NODES: Record<string, Node> = {
  "villain@": lead(BET4, 0.6),
  "hero@turn:villain:check": lead(BET4, 0.6),
  "hero@turn:villain:bet4": facingBet(0.6),
};

function nodeAt(player: string, path: string): Node | null {
  const direct = FLOP_NODES[`${player}@${path}`];
  if (direct) return direct;
  const tokens = path === "" ? [] : path.split(">");
  const turn = tokens.filter((token) => token.startsWith("turn:"));
  const flop = tokens.filter((token) => token.startsWith("flop:")).join(">");
  if (!FLOP_CLOSED.includes(flop) || tokens.length !== flop.split(">").length + turn.length) {
    return null;
  }
  return TURN_NODES[`${player}@${turn.join(">")}`] ?? null;
}

const REFERENCE = {
  label: "Sample tree",
  provenance: {
    origin: "user_created",
    classification: "custom_strategy",
    status: "completed",
    convergence: "unknown",
    isSample: true,
  },
} as const;

export function sampleTree(): NodeStrategyProvider {
  return {
    at: ({ player, path }): NodeReference | null => {
      const node = nodeAt(player, path);
      if (!node) return null;
      const strategy: Strategy = {
        actions: node.actions,
        hands: Object.fromEntries(HAND_CLASSES.map((hand) => [hand, node.mix(strength(hand))])),
      };
      return { ...REFERENCE, strategy };
    },
  };
}
