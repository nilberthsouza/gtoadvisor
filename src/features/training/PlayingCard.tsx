import type { Card } from "../../core/training/cards";
import { cardName, SUITS_BY_LETTER } from "./format";

/** Rank and suit symbol: the suit is never carried by color alone. */
export function PlayingCard({ card }: { card: Card }) {
  return (
    <span role="img" aria-label={cardName(card)} className={`card card-${card[1]}`}>
      <span aria-hidden="true">{card[0]}</span>
      <span aria-hidden="true" className="card-suit">
        {SUITS_BY_LETTER[card[1]!]!.symbol}
      </span>
    </span>
  );
}

export function CardBacks({ label }: { label: string }) {
  return (
    <span role="img" aria-label={label} className="card-backs">
      <span aria-hidden="true" className="card card-back" />
      <span aria-hidden="true" className="card card-back" />
    </span>
  );
}
