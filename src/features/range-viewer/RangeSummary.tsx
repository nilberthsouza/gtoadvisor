import { Panel } from "../../components/Panel";
import { Table } from "../../components/Table";
import { TOTAL_COMBOS } from "../../core/ranges/hands";
import { summarizeRange, type Strategy } from "../../core/ranges/strategy";
import { actionLabel, percent, segments, sortActions } from "./actions";

interface Props {
  strategy: Strategy;
  title?: string;
}

export function RangeSummary({ strategy, title = "Range summary" }: Props) {
  const range = summarizeRange(strategy);
  const rows = sortActions(strategy.actions).map(
    (action) => range.actions.find((a) => a.action.id === action.id)!,
  );

  return (
    <Panel title={title}>
      <Table
        caption="Actions"
        rows={rows}
        rowKey={(row) => row.action.id}
        columns={[
          {
            header: "Action",
            cell: ({ action }) => (
              <>
                <span className={`swatch action-${action.kind}`} aria-hidden="true" />
                {actionLabel(action)}
              </>
            ),
          },
          {
            header: "Frequency",
            cell: ({ share }) => (share === null ? "—" : percent(share)),
            numeric: true,
          },
          { header: "Combos", cell: ({ combos }) => +combos.toFixed(2), numeric: true },
        ]}
      />
      <span className="distribution" aria-hidden="true">
        {segments(rows.map(({ action, share }) => ({ action, frequency: share ?? 0 })))}
      </span>
      <p className="muted">
        {range.missing === 0
          ? `All ${TOTAL_COMBOS} combos have data.`
          : `${range.missing} of ${TOTAL_COMBOS} combos have no data; frequencies cover the rest.`}
      </p>
    </Panel>
  );
}
