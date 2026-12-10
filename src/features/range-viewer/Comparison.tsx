import { Panel } from "../../components/Panel";
import { Table } from "../../components/Table";
import { compareStrategies, type HandDifference } from "../../core/ranges/compare";
import type { HandClass } from "../../core/ranges/hands";
import type { LoadedStrategy } from "../../services/strategy-provider";
import { actionLabel, percent, sortActions } from "./actions";
import { ProvenanceLine } from "./ProvenanceLine";

/** The list stays readable; the rest is counted below it. */
const SHOWN = 20;

interface Props {
  first: LoadedStrategy;
  second: LoadedStrategy;
  onSelect: (hand: HandClass) => void;
}

const describeMix = (mix: HandDifference["first"]) =>
  sortActions(mix.map((m) => m.action))
    .map((action) => ({
      action,
      frequency: mix.find((m) => m.action === action)!.frequency,
    }))
    .filter(({ frequency }) => frequency > 0)
    .map(({ action, frequency }) => `${actionLabel(action)} ${percent(frequency)}`)
    .join(", ");

const points = (change: number) => {
  const value = Math.round(change * 1000) / 10;
  return `${value > 0 ? "+" : ""}${value} pts`;
};

export function Comparison({ first, second, onSelect }: Props) {
  const result = compareStrategies(first.strategy, second.strategy);
  const totals = sortActions(result.actions.map((a) => a.action)).map((action) =>
    result.actions.find((a) => a.action === action)!,
  );
  const hidden = result.differences.length - SHOWN;
  const only = (combos: number, name: string) =>
    combos > 0 && ` ${combos} combos only in ${name}, not compared.`;

  return (
    <Panel title="Comparison">
      <p>
        <strong>{first.name}</strong> and <strong>{second.name}</strong>
      </p>
      <ProvenanceLine provenance={second.provenance} />
      <p className="muted">
        {result.shared} combos have data in both.
        {only(result.onlyFirst, first.name)}
        {only(result.onlySecond, second.name)}
      </p>
      {result.similarity !== null && (
        <p>
          <strong>{`Frequency similarity: ${percent(result.similarity)}`}</strong>
        </p>
      )}
      {result.shared > 0 && (
        <div className="table-scroll">
          <Table
            caption="Actions in shared combos"
            rows={totals}
            rowKey={(row) => row.action.id}
            columns={[
              { header: "Action", cell: (row) => actionLabel(row.action) },
              {
                header: first.name,
                cell: (row) => percent(row.first!),
                numeric: true,
              },
              {
                header: second.name,
                cell: (row) => percent(row.second!),
                numeric: true,
              },
              {
                header: "Change",
                cell: (row) => points(row.second! - row.first!),
                numeric: true,
              },
            ]}
          />
          {result.differences.length === 0 ? (
            <p>No difference in the shared combos.</p>
          ) : (
            <Table
              caption="Hands played differently"
              rows={result.differences.slice(0, SHOWN)}
              rowKey={(row) => row.hand}
              columns={[
                {
                  header: "Hand",
                  cell: ({ hand }) => (
                    <button type="button" className="link-button" onClick={() => onSelect(hand)}>
                      {hand}
                    </button>
                  ),
                },
                { header: first.name, cell: (row) => describeMix(row.first) },
                { header: second.name, cell: (row) => describeMix(row.second) },
                {
                  header: "Difference",
                  cell: (row) => percent(row.difference),
                  numeric: true,
                },
              ]}
            />
          )}
          {hidden > 0 && <p className="muted">{`${hidden} more hands differ by less.`}</p>}
          <p className="muted">
            Difference is the share of the hand played another way. It does not say which strategy
            is better, and it is not accuracy or EV.
          </p>
        </div>
      )}
    </Panel>
  );
}
