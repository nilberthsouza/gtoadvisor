// Illustrative preflop ranges for every node of the line, built from a simple hand score and a
// width per spot. They were not computed by any solver and are not playing advice.

import { HAND_CLASSES, RANKS, combosOf, type HandClass } from "../core/ranges/hands";
import type { Seat, Step } from "../core/ranges/preflop-line";
import type { Frequencies, Strategy } from "../core/ranges/strategy";

/** Higher is stronger: high cards, then pairs, suitedness and connectedness. */
function score(hand: HandClass): number {
  const value = (rank: string) => 14 - RANKS.indexOf(rank as (typeof RANKS)[number]);
  const [high, low] = [value(hand[0]!), value(hand[1]!)];
  if (high === low) return 22 + high * 2;
  const gap = high - low - 1;
  const suited = hand.endsWith("s");
  // A suited ace also makes the best flush, so its gap costs it less.
  const nut = suited && high === 14 ? 4 : 0;
  return high * 2 + low + (suited ? 4 : 0) + nut - Math.min(gap, 4) * 1.5;
}

const RANKED = [...HAND_CLASSES].sort((a, b) => score(b) - score(a));

/** Cumulative share of the 1326 combos at which each class ends, strongest first. */
const ENDS = new Map<HandClass, { start: number; end: number }>();
RANKED.reduce((before, hand) => {
  const end = before + combosOf(hand).length / 1326;
  ENDS.set(hand, { start: before, end });
  return end;
}, 0);

/** The part of the class inside the strongest `share` of hands, from 0 to 1. */
function within(hand: HandClass, share: number) {
  const { start, end } = ENDS.get(hand)!;
  return Math.min(1, Math.max(0, (share - start) / (end - start)));
}

const OPEN: Record<Seat, number> = { UTG: 0.17, HJ: 0.21, CO: 0.28, BTN: 0.44, SB: 0.4, BB: 0 };
/** [3-bet, total continue] against an open, by the seat that opened. */
const VERSUS_OPEN: Record<Seat, [number, number]> = {
  UTG: [0.04, 0.11],
  HJ: [0.05, 0.13],
  CO: [0.07, 0.17],
  BTN: [0.1, 0.24],
  SB: [0.12, 0.35],
  BB: [0, 0],
};
/** [raise, total continue] against a 3-bet and then against a 4-bet. */
const LATER: [number, number][] = [
  [0.035, 0.11],
  [0, 0.045],
];

export function sampleStrategy(step: Step): Strategy {
  const [raise, keep] =
    step.raises === 0
      ? [OPEN[step.seat], OPEN[step.seat]]
      : step.raises === 1
        ? // The big blind already has chips in, so it continues wider.
          step.seat === "BB"
          ? [VERSUS_OPEN[step.aggressor!][0], VERSUS_OPEN[step.aggressor!][1] * 1.8]
          : VERSUS_OPEN[step.aggressor!]
        : LATER[step.raises - 2]!;

  const hands = Object.fromEntries(
    HAND_CLASSES.map((hand) => {
      const raised = within(hand, raise);
      const kept = within(hand, keep);
      const all: Frequencies = { fold: 1 - kept, call: kept - raised, raise: raised };
      // At the open there is no call: `keep` equals `raise`, so call is zero and left out.
      return [hand, Object.fromEntries(step.actions.map(({ id }) => [id, all[id]!]))];
    }),
  );
  return { actions: step.actions, hands };
}
