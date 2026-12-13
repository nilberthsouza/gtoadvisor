import { Panel } from "../../components/Panel";
import { Table } from "../../components/Table";
import { categoryStats, toStrategy, type Draft } from "../../core/ranges/editor";
import { TOTAL_COMBOS } from "../../core/ranges/hands";
import { summarizeRange } from "../../core/ranges/strategy";
import { actionLabel, percent, sortActions } from "../range-viewer/actions";

/** What the summary does not say: coverage by category and shares of the whole deck. */
export function Statistics({ draft }: { draft: Draft }) {
  const { actions } = summarizeRange(toStrategy(draft));
  const rows = sortActions(draft.actions).map(
    (action) => actions.find((a) => a.action.id === action.id)!,
  );
  return (
    <Panel title="Range statistics">
      <Table
        caption={`Share of all ${TOTAL_COMBOS} combos`}
        rows={rows}
        rowKey={(row) => row.action.id}
        columns={[
          { header: "Action", cell: (row) => actionLabel(row.action) },
          { header: "Share", cell: (row) => percent(row.combos / TOTAL_COMBOS), numeric: true },
        ]}
      />
      <Table
        caption="Combos with data by category"
        rows={categoryStats(draft)}
        rowKey={(row) => row.category}
        columns={[
          { header: "Category", cell: (row) => row.name },
          { header: "With data", cell: (row) => `${row.known} of ${row.total}`, numeric: true },
          { header: "Share", cell: (row) => percent(row.known / row.total), numeric: true },
        ]}
      />
    </Panel>
  );
}
