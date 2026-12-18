import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { DECK, type Card } from "../../core/training/cards";
import { SUITS } from "../../core/ranges/hands";
import { cardName } from "../training/format";
import { PlayingCard } from "../training/PlayingCard";

interface Props {
  open: boolean;
  board: readonly Card[];
  onConfirm: (cards: Card[]) => void;
  onClose: () => void;
}

/** Three different cards from a 4 x 13 deck. */
export function FlopPicker(props: Props) {
  // Mounted only while open, so every opening starts from the current board.
  return props.open ? <Picker {...props} /> : null;
}

function Picker({ board, onConfirm, onClose }: Props) {
  const [cards, setCards] = useState<Card[]>([...board]);

  const toggle = (card: Card) =>
    setCards((now) =>
      now.includes(card) ? now.filter((c) => c !== card) : now.length < 3 ? [...now, card] : now,
    );
  const random = () => {
    const deck = [...DECK];
    setCards([0, 1, 2].map(() => deck.splice(Math.floor(Math.random() * deck.length), 1)[0]!));
  };

  return (
    <Dialog open title="Choose the flop" onClose={onClose}>
      <p aria-live="polite">{cards.length ? cards.map(cardName).join(", ") : "No card chosen."}</p>
      <div className="deck">
        {SUITS.map((suit) => (
          <div key={suit} className="deck-row">
            {DECK.filter((card) => card[1] === suit).map((card) => (
              <button
                key={card}
                type="button"
                className="deck-card"
                aria-label={cardName(card)}
                aria-pressed={cards.includes(card)}
                onClick={() => toggle(card)}
              >
                <PlayingCard card={card} />
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="toolbar">
        <Button disabled={cards.length === 0} onClick={() => setCards([])}>
          Clear
        </Button>
        <Button onClick={random}>Random</Button>
        <Button variant="primary" disabled={cards.length !== 3} onClick={() => onConfirm(cards)}>
          Confirm
        </Button>
      </div>
    </Dialog>
  );
}
