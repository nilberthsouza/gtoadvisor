// Cards are two characters, rank then suit: "As", "Td". A combo names two cards the way the range
// model does: higher rank first, and for a pair the suits in the order s, h, d, c ("AsAh").

import { RANKS, SUITS, type Combo } from "../ranges/hands";

export type Card = string;

export const DECK: readonly Card[] = RANKS.flatMap((rank) => SUITS.map((suit) => `${rank}${suit}`));

const rankOf = (card: Card) => (RANKS as readonly string[]).indexOf(card[0]!);
const suitOf = (card: Card) => (SUITS as readonly string[]).indexOf(card[1]!);

export function comboOf(a: Card, b: Card): Combo {
  const first =
    rankOf(a) < rankOf(b) || (rankOf(a) === rankOf(b) && suitOf(a) < suitOf(b)) ? [a, b] : [b, a];
  return `${first[0]}${first[1]}`;
}
