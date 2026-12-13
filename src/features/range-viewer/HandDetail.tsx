import { Panel } from "../../components/Panel";
import { Table } from "../../components/Table";
import { combosOf, type Combo, type HandClass } from "../../core/ranges/hands";
import { frequenciesFor, summarizeHand, type Strategy } from "../../core/ranges/strategy";
import { actionLabel, percent, sortActions } from "./actions";

const SUIT_SYMBOLS: Record<string, string> = { s: "♠", h: "♥", d: "♦", c: "♣" };
const withSymbols = (combo: Combo) => combo.replace(/[shdc]/g, (suit) => SUIT_SYMBOLS[suit]!);

interface Props {
  strategy: Strategy;
  hand: HandClass | null;
  title?: string;
}

export function HandDetail({ strategy, hand, title = "Hand detail" }: Props) {
  if (!hand) {
    return (
      <Panel title={title}>
        <p className="muted">Select a hand in the matrix.</p>
      </Panel>
    );
  }
  const summary = summarizeHand(strategy, hand);

  return (
    <Panel title={title}>
      <p aria-live="polite">
        <strong>{hand}</strong> · {summary.combos} combos
        {summary.known < summary.combos && `, ${summary.known} with data`}
      </p>
      {summary.known === 0 ? (
        <p>No data for this hand.</p>
      ) : (
        <Table
          caption="Combos"
          rows={combosOf(hand)}
          rowKey={(combo) => combo}
          columns={[
            { header: "Combo", cell: withSymbols },
            ...sortActions(strategy.actions).map((action) => ({
              header: actionLabel(action),
              cell: (combo: Combo) => {
                const frequencies = frequenciesFor(strategy, combo);
                return frequencies ? percent(frequencies[action.id] ?? 0) : "No data";
              },
              numeric: true,
            })),
          ]}
        />
      )}
    </Panel>
  );
}
