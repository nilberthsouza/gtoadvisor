import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Table } from "../../src/components/Table";

const columns = [
  { header: "Hand", cell: (row: { hand: string; combos: number }) => row.hand },
  { header: "Combos", cell: (row: { hand: string; combos: number }) => row.combos, numeric: true },
];

describe("Table", () => {
  it("has a caption, column headers and a row header per row", () => {
    render(
      <Table
        caption="Hands"
        columns={columns}
        rows={[{ hand: "AKs", combos: 4 }]}
        rowKey={(r) => r.hand}
      />,
    );
    const table = within(screen.getByRole("table", { name: "Hands" }));
    expect(table.getAllByRole("columnheader").map((c) => c.textContent)).toEqual([
      "Hand",
      "Combos",
    ]);
    expect(table.getByRole("rowheader")).toHaveTextContent("AKs");
    expect(table.getByRole("cell", { name: "4" })).toHaveClass("numeric");
  });

  it("says when there is nothing to show", () => {
    render(<Table caption="Hands" columns={columns} rows={[]} rowKey={(r) => r.hand} />);
    expect(screen.getByRole("cell")).toHaveTextContent("No data");
  });
});
