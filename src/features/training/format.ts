import type { Action } from "../../core/ranges/strategy";
import type { BetState, Street } from "../../core/training/betting";
import type { Card } from "../../core/training/cards";
import type { StreetStatus } from "../../core/training/hand";
import type { Category } from "../../core/training/score";

const RANK_NAMES: Record<string, string> = {
  A: "ace",
  K: "king",
  Q: "queen",
  J: "jack",
  T: "ten",
  "9": "nine",
  "8": "eight",
  "7": "seven",
  "6": "six",
  "5": "five",
  "4": "four",
  "3": "three",
  "2": "deuce",
};

export const SUITS_BY_LETTER: Record<string, { name: string; symbol: string }> = {
  s: { name: "spades", symbol: "♠" },
  h: { name: "hearts", symbol: "♥" },
  d: { name: "diamonds", symbol: "♦" },
  c: { name: "clubs", symbol: "♣" },
};

export const cardName = (card: Card) =>
  `${RANK_NAMES[card[0]!]} of ${SUITS_BY_LETTER[card[1]!]!.name}`;

/** A short form for text lines: "A♥". */
export const cardText = (card: Card) => `${card[0]}${SUITS_BY_LETTER[card[1]!]!.symbol}`;

export const STREET_NAMES: Record<Street, string> = {
  preflop: "Preflop",
  flop: "Flop",
  turn: "Turn",
  river: "River",
};

/** Big blinds without trailing zeros: 6.5, 27, 12.25. */
export const bb = (amount: number) => `${Number(amount.toFixed(2))}`;

const VERBS: Record<string, { you: string; they: string }> = {
  check: { you: "check", they: "checks" },
  call: { you: "call", they: "calls" },
  fold: { you: "fold", they: "folds" },
  bet: { you: "bet", they: "bets" },
  raise: { you: "raise", they: "raises" },
  allin: { you: "go all in", they: "goes all in" },
};

/** "flop:villain:bet3" becomes "Villain bets 3 bb". */
export function describeToken(token: string): string {
  const [, player, id] = token.split(":");
  const match = /^(check|call|fold|bet|raise|allin)(\d+(?:\.\d+)?)?$/.exec(id ?? "");
  if (!match) return token;
  const hero = player === "hero";
  const verb = VERBS[match[1]!]![hero ? "you" : "they"];
  const amount = match[2] ? `${match[1] === "raise" ? " to" : ""} ${match[2]} bb` : "";
  return `${hero ? "You" : "Villain"} ${verb}${amount}`;
}

/** What the hero sees on a button; a call says how much it costs. */
export function actionButtonLabel(action: Action, state: BetState): string {
  switch (action.kind) {
    case "fold":
      return "Fold";
    case "check":
      return "Check";
    case "call":
      return `Call ${bb(Math.min(state.stacks.hero, state.bets.villain - state.bets.hero))} bb`;
    case "allin":
      return "All-in";
    default:
      return `${action.kind === "bet" ? "Bet" : "Raise"} ${bb(action.sizeBb!)} bb`;
  }
}

/** One symbol and one wording per category, used everywhere (never color alone). */
export const CATEGORY_LABELS: Record<Category, { label: string; symbol: string }> = {
  best: { label: "BEST MOVE", symbol: "✓✓" },
  good: { label: "GOOD MOVE", symbol: "✓" },
  wrong: { label: "WRONG MOVE", symbol: "!" },
  blunder: { label: "BLUNDER", symbol: "▲" },
};

export const STREET_STATES: Record<StreetStatus, { symbol: string; words: string }> = {
  best: { symbol: "✓✓", words: "best move" },
  good: { symbol: "✓", words: "good move" },
  wrong: { symbol: "!", words: "wrong move" },
  blunder: { symbol: "▲", words: "blunder" },
  neutral: { symbol: "", words: "no decision" },
  notReached: { symbol: "", words: "not reached" },
};

/** "AhKd" as ["Ah", "Kd"]. */
export const cardsOfCombo = (combo: string): [string, string] => [
  combo.slice(0, 2),
  combo.slice(2, 4),
];
