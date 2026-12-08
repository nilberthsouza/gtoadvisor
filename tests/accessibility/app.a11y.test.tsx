import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import { Button } from "../../src/components/Button";
import { Dialog } from "../../src/components/Dialog";
import { Select } from "../../src/components/Select";
import { Table } from "../../src/components/Table";
import { Tooltip } from "../../src/components/Tooltip";
import { Tabs } from "../../src/components/Tabs";
import { TextField } from "../../src/components/TextField";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 1, integrityOk: true };
// jsdom has no layout, so contrast is reviewed in the running app.
const options = { rules: { "color-contrast": { enabled: false } } };

async function violations(): Promise<string[]> {
  const result = await axe.run(document.body, options);
  return result.violations.map((v) => v.id);
}

describe("accessibility baseline", () => {
  it("has no violations when ready", async () => {
    render(<App loadStatus={async () => status} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    await screen.findByText("Database ready");
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it("has no violations in the error state", async () => {
    render(<App loadStatus={() => Promise.reject(new Error("x"))} />);
    await screen.findByRole("alert");
    expect(await violations()).toEqual([]);
  });

  it("has no violations in the form primitives", async () => {
    render(
      <main>
        <h1>Primitives</h1>
        <TextField label="Name" hint="Shown in lists" error="Name is required" />
        <Button variant="primary">Save</Button>
      </main>,
    );
    expect(await violations()).toEqual([]);
  });

  it("has no violations in tabs and an open dialog", async () => {
    render(
      <main>
        <h1>Primitives</h1>
        <Tabs label="Breakdown" tabs={[{ id: "a", label: "Actions", content: "List" }]} />
        <Dialog open title="Delete drill" onClose={() => {}}>
          <p>This cannot be undone.</p>
        </Dialog>
      </main>,
    );
    expect(await violations()).toEqual([]);
  });

  it("has no violations in the shortcut reference", async () => {
    render(<App loadStatus={async () => status} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("tab", { name: "Keyboard shortcuts" }));
    expect(await violations()).toEqual([]);
  });

  it("has no violations in dropdown, tooltip and table", async () => {
    render(
      <main>
        <h1>Primitives</h1>
        <Select label="Format" options={[{ value: "cash", label: "Cash" }]} />
        <Tooltip text="Help">
          <button type="button">Info</button>
        </Tooltip>
        <Table
          caption="Hands"
          columns={[{ header: "Hand", cell: (r: string) => r }]}
          rows={["AKs"]}
          rowKey={(r) => r}
        />
      </main>,
    );
    expect(await violations()).toEqual([]);
  });
});
