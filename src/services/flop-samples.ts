// Illustrative flop strategies: each combo is sorted by what it has made and given fixed
// frequencies. They were not computed by any solver and are not playing advice.

import type { FlopStep } from "../core/ranges/flop-line";
import { HAND_CLASSES, RANKS, combosOf, type Combo } from "../core/ranges/hands";
import type { Step } from "../core/ranges/preflop-line";
import { frequenciesFor, type Strategy } from "../core/ranges/strategy";
import type { Card } from "../core/training/cards";
import { evaluate } from "../core/training/showdown";
import { sampleStrategy } from "./preflop-samples";

/** A hand stays in the range when it takes the chosen action at least this often. */
const REACH = 0.25;

const value = (card: Card) => 14 - RANKS.indexOf(card[0] as (typeof RANKS)[number]);

/** 0 nothing, 1 weak pair or draw, 2 top pair or overpair, 3 two pair or better. */
function tier(cards: [Card, Card], board: readonly Card[]): number {
  const { category } = evaluate([...cards, ...board]);
  const top = Math.max(...board.map(value));
  const paired = new Set(board.map((card) => card[0])).size < 3;
  const [a, b] = cards.map(value) as [number, number];
  if (category === "pair") {
    if (a === b) return a > top ? 2 : 1;
    if (a === top || b === top) return 2;
    // A pair that is only on the board is nothing of one's own.
    return board.some((card) => value(card) === a || value(card) === b) ? 1 : 0;
  }
  if (category === "twoPair" && paired && a !== b) return a === top || b === top ? 2 : 1;
  if (category !== "highCard") return 3;

  const all = [...cards, ...board];
  const flushDraw = ["s", "h", "d", "c"].some(
    (suit) => all.filter((card) => card[1] === suit).length === 4,
  );
  const ranks = new Set(all.map(value));
  if (ranks.has(14)) ranks.add(1);
  // Four in a row open at both ends.
  const openEnded = Array.from({ length: 9 }, (_, i) => i + 2).some((low) =>
    [0, 1, 2, 3].every((step) => ranks.has(low + step)),
  );
  return flushDraw || openEnded ? 1 : 0;
}

/** [aggressive, call] per tier; the rest checks or folds. */
const TABLE: [number, number][][] = [
  [
    [0.25, 0],
    [0.2, 0],
    [0.65, 0],
    [0.8, 0],
  ],
  [
    [0.05, 0.1],
    [0.05, 0.65],
    [0.05, 0.95],
    [0.5, 0.5],
  ],
  [
    [0, 0],
    [0, 0.3],
    [0, 0.7],
    [0, 1],
  ],
];

export function flopStrategy(
  step: FlopStep,
  board: readonly Card[],
  preflop: readonly Step[],
  before: readonly FlopStep[],
): Strategy {
  const taken = preflop
    .filter((s) => s.seat === step.seat && s.chosen !== null)
    .map((s) => ({ strategy: sampleStrategy(s), id: s.chosen! }));
  const reaches = (combo: Combo) =>
    taken.every(({ strategy, id }) => (frequenciesFor(strategy, combo)?.[id] ?? 0) >= REACH);
  const earlier = before.filter((s) => s.seat === step.seat);

  const hands: Strategy["hands"] = {};
  for (const combo of HAND_CLASSES.flatMap(combosOf)) {
    const cards: [Card, Card] = [combo.slice(0, 2), combo.slice(2)];
    if (cards.some((card) => board.includes(card)) || !reaches(combo)) continue;
    const made = tier(cards, board);
    const reachedFlop = earlier.every((s) => {
      const [aggressive, call] = TABLE[s.raises]![made]!;
      const share =
        s.chosen === "call" ? call : s.chosen === "check" ? 1 - aggressive : aggressive;
      return share >= REACH;
    });
    if (!reachedFlop) continue;
    const [aggressive, call] = TABLE[step.raises]![made]!;
    hands[combo] =
      step.raises === 0
        ? { check: 1 - aggressive, bet: aggressive }
        : step.raises === 1
          ? { fold: 1 - aggressive - call, call, raise: aggressive }
          : { fold: 1 - call, call };
  }
  return { actions: step.actions, hands };
}
