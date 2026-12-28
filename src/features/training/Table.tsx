import type { BetState } from "../../core/training/betting";
import { boardOf } from "../../core/training/betting";
import type { Card } from "../../core/training/cards";
import { bb } from "./format";
import { CardBacks, PlayingCard } from "./PlayingCard";

/** Seats that are not in the hand: they folded before the flop. */
const OUT_SEATS = [
  { name: "UTG", stack: 30 },
  { name: "HJ", stack: 30 },
  { name: "SB", stack: 29.5 },
  { name: "BB", stack: 29 },
] as const;

interface Props {
  title: string;
  state: BetState;
  hero: readonly [Card, Card];
  villain: readonly [Card, Card];
  showVillain: boolean;
}

function Bet({ amount }: { amount: number }) {
  return amount > 0 ? <span key={amount} className="seat-bet">{`${bb(amount)} bb`}</span> : null;
}

export function Table({ title, state, hero, villain, showVillain }: Props) {
  const board = boardOf(state);
  const acting = state.over ? null : state.toAct;
  return (
    <section className="practice-table" aria-label="Table">
      <div className="table-felt">
        <div className="table-center">
          <p className="table-title">{title}</p>
          <p className="table-pot">
            {/* Keyed by the amount, so a new pot animates in. */}
            <span key={state.pot}>{`Pot ${bb(state.pot)} bb`}</span>
          </p>
          <div className="table-board">
            {board.map((card) => (
              <PlayingCard key={card} card={card} />
            ))}
          </div>
        </div>
        {OUT_SEATS.map(({ name, stack }) => (
          <div key={name} className={`seat seat-${name} seat-out`}>
            <span className="seat-circle">
              <span className="seat-name">{name}</span>
              <span>{bb(stack)}</span>
            </span>
          </div>
        ))}
        <div className="seat seat-CO">
          <span className={`seat-circle${acting === "villain" ? " seat-acting" : ""}`}>
            <span className="seat-name">CO</span>
            <span>{bb(state.stacks.villain)}</span>
          </span>
          {showVillain ? (
            <span key={villain.join()} className="seat-cards seat-cards-shown">
              <PlayingCard card={villain[0]} />
              <PlayingCard card={villain[1]} />
            </span>
          ) : (
            <CardBacks label="Opponent's cards, face down" />
          )}
          <Bet amount={state.bets.villain} />
        </div>
        <div className="seat seat-BTN">
          <span role="img" aria-label="Dealer button" className="dealer">
            D
          </span>
          <span className={`seat-circle${acting === "hero" ? " seat-acting" : ""}`}>
            <span className="seat-name">BTN</span>
            <span>{bb(state.stacks.hero)}</span>
          </span>
          <span key={hero.join()} className="seat-cards">
            <PlayingCard card={hero[0]} />
            <PlayingCard card={hero[1]} />
          </span>
          <Bet amount={state.bets.hero} />
        </div>
      </div>
    </section>
  );
}
