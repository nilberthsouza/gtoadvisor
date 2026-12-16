// Showdown of a heads-up hand: a 5 to 7 card evaluator and the pot settlement. It decides who wins
// the chips and nothing else; no EV is derived from the result (BR-6). Amounts are in big blinds,
// so a tied pot splits exactly and there are no odd chips.

import type { Card } from "./cards";
import type { Player } from "./provider";

export const HAND_CATEGORIES = [
  "highCard",
  "pair",
  "twoPair",
  "threeOfAKind",
  "straight",
  "flush",
  "fullHouse",
  "fourOfAKind",
  "straightFlush",
] as const;
export type HandCategory = (typeof HAND_CATEGORIES)[number];

export interface HandScore {
  category: HandCategory;
  /** Larger beats smaller; equal scores tie. */
  value: number;
}

const RANK_VALUE: Record<string, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

/** Category first, then up to five tiebreak ranks, each below 15. */
function pack(category: number, ranks: readonly number[]): number {
  let value = category;
  for (let i = 0; i < 5; i++) value = value * 15 + (ranks[i] ?? 0);
  return value;
}

/** The high card of the best straight in these distinct rank values, or 0 (the wheel gives 5). */
function straightHigh(distinct: readonly number[]): number {
  const have = new Set(distinct);
  if (have.has(14)) have.add(1);
  for (let high = 14; high >= 5; high--) {
    let run = true;
    for (let step = 0; step < 5; step++)
      if (!have.has(high - step)) run = false;
    if (run) return high;
  }
  return 0;
}

function parse(card: Card): { rank: number; suit: string } {
  const rank = RANK_VALUE[card[0] ?? ""];
  const suit = card[1];
  if (
    card.length !== 2 ||
    rank === undefined ||
    !suit ||
    !"shdc".includes(suit)
  ) {
    throw new Error(`Not a card: ${card}`);
  }
  return { rank, suit };
}

/** Scores the best five-card hand among 5, 6 or 7 distinct cards. */
export function evaluate(cards: readonly Card[]): HandScore {
  if (cards.length < 5 || cards.length > 7)
    throw new Error("A hand has 5 to 7 cards");
  if (new Set(cards).size !== cards.length)
    throw new Error("A card appears twice");
  const parsed = cards.map(parse);

  const counts = new Map<number, number>();
  for (const { rank } of parsed) counts.set(rank, (counts.get(rank) ?? 0) + 1);
  // Ranks by group size, then by rank, both descending: the order that decides ties.
  const groups = [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || b[0] - a[0],
  );
  const distinct = [...counts.keys()].sort((a, b) => b - a);

  const bySuit = new Map<string, number[]>();
  for (const { rank, suit } of parsed)
    bySuit.set(suit, [...(bySuit.get(suit) ?? []), rank]);
  const flushRanks = [...bySuit.values()]
    .find((ranks) => ranks.length >= 5)
    ?.sort((a, b) => b - a);

  if (flushRanks) {
    const high = straightHigh(flushRanks);
    if (high) return { category: "straightFlush", value: pack(8, [high]) };
  }
  const [first, second] = groups;
  if (first![1] === 4) {
    const kicker = distinct.find((rank) => rank !== first![0])!;
    return { category: "fourOfAKind", value: pack(7, [first![0], kicker]) };
  }
  if (first![1] === 3 && second && second[1] >= 2) {
    return { category: "fullHouse", value: pack(6, [first![0], second[0]]) };
  }
  if (flushRanks)
    return { category: "flush", value: pack(5, flushRanks.slice(0, 5)) };
  const high = straightHigh(distinct);
  if (high) return { category: "straight", value: pack(4, [high]) };
  if (first![1] === 3) {
    const kickers = distinct.filter((rank) => rank !== first![0]).slice(0, 2);
    return {
      category: "threeOfAKind",
      value: pack(3, [first![0], ...kickers]),
    };
  }
  if (first![1] === 2 && second && second[1] === 2) {
    const pairs = groups.filter(([, n]) => n === 2).map(([rank]) => rank);
    const [top, next] = pairs; // already descending
    const kicker = distinct.find((rank) => rank !== top && rank !== next)!;
    return { category: "twoPair", value: pack(2, [top!, next!, kicker]) };
  }
  if (first![1] === 2) {
    const kickers = distinct.filter((rank) => rank !== first![0]).slice(0, 3);
    return { category: "pair", value: pack(1, [first![0], ...kickers]) };
  }
  return { category: "highCard", value: pack(0, distinct.slice(0, 5)) };
}

/** Positive when `a` beats `b`, negative when `b` beats `a`, zero on a tie. */
export function compareHands(a: readonly Card[], b: readonly Card[]): number {
  return evaluate(a).value - evaluate(b).value;
}

export interface ShowdownInput {
  hero: readonly [Card, Card];
  villain: readonly [Card, Card];
  /** The full five-card board. */
  board: readonly Card[];
  pot: number;
  /** Stacks behind, before the pot is paid. */
  stacks: Record<Player, number>;
}

export interface ShowdownResult {
  winner: Player | "tie";
  heroCategory: HandCategory;
  villainCategory: HandCategory;
  /** What each player takes from the pot. */
  payout: Record<Player, number>;
  /** Stacks after the pot is paid. */
  stacks: Record<Player, number>;
}

const round = (value: number) => Math.round(value * 1e6) / 1e6;

export function settleShowdown(input: ShowdownInput): ShowdownResult {
  const { hero, villain, board, pot, stacks } = input;
  if (board.length !== 5)
    throw new Error("A showdown needs the full five-card board");
  const hands = { hero: [...hero, ...board], villain: [...villain, ...board] };
  // Evaluating the combined deal also rejects a card used twice across the two hands.
  if (new Set([...hero, ...villain, ...board]).size !== 9)
    throw new Error("A card appears twice");
  const heroScore = evaluate(hands.hero);
  const villainScore = evaluate(hands.villain);

  const difference = heroScore.value - villainScore.value;
  const winner: ShowdownResult["winner"] =
    difference > 0 ? "hero" : difference < 0 ? "villain" : "tie";
  const payout: Record<Player, number> =
    winner === "hero"
      ? { hero: pot, villain: 0 }
      : winner === "villain"
        ? { hero: 0, villain: pot }
        : { hero: round(pot / 2), villain: round(pot / 2) };
  return {
    winner,
    heroCategory: heroScore.category,
    villainCategory: villainScore.category,
    payout,
    stacks: {
      hero: round(stacks.hero + payout.hero),
      villain: round(stacks.villain + payout.villain),
    },
  };
}
