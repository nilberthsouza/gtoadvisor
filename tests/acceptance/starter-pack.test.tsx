import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { noSolverRuns } from "../../src/database/solver-runs";
import { createEngineClient } from "../../src/engine-client/client";
import { createMockTransport } from "../../src/engine-client/mock";
import { memoryRanges } from "../range-fixtures";

/** The fields of a request the tests look at. */
interface Sent {
  configuration: { dry_run?: boolean; precision?: string; memory_budget_mb?: number; board: string[] };
}

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 5, integrityOk: true };

function open(found: string | null = "C:/engine/gtoadvisor-engine.exe") {
  const run = vi.fn((request: unknown) =>
    createMockTransport(
      (request as Sent).configuration.dry_run ? { estimate: { memory_bytes: 1000 } } : {},
    ).run(request),
  );
  const view = render(
    <App
      loadStatus={async () => status}
      ranges={memoryRanges()}
      engine={createEngineClient({ run })}
      solverRuns={noSolverRuns}
      locateEngine={async () => found}
    />,
  );
  return { run, ...view };
}

const panel = () => screen.findByRole("region", { name: "Starter pack" });

beforeEach(() => localStorage.clear());

describe("starter pack", () => {
  it("is offered when the engine is found, and runs only on command", async () => {
    const { run, container } = open();
    const region = await panel();
    expect(region).toHaveTextContent("C:/engine/gtoadvisor-engine.exe");
    expect(run).not.toHaveBeenCalled();
    expect((await axe.run(container)).violations).toEqual([]);
    fireEvent.click(await within(region).findByRole("button", { name: "Run starter pack" }));
    expect(await within(region).findByText(/6 of 6 spots ready/)).toBeInTheDocument();
    expect(run).toHaveBeenCalledTimes(12);
  });

  it("can be edited before running", async () => {
    const { run } = open();
    const region = await panel();
    fireEvent.click(within(region).getByText("Edit spots and limits"));
    for (let i = 6; i > 1; i--) {
      fireEvent.click(within(region).getByRole("button", { name: `Remove spot ${i}` }));
    }
    fireEvent.change(within(region).getByLabelText("Board of spot 1"), {
      target: { value: "Ks 8d 3c" },
    });
    fireEvent.click(await within(region).findByRole("button", { name: "Run starter pack" }));
    expect(await within(region).findByText(/1 of 1 spots ready/)).toBeInTheDocument();
    expect((run.mock.calls[1]![0] as Sent).configuration.board).toEqual(["Ks", "8d", "3c"]);
  });

  it("stays away after Not now, but remains in Analyze", async () => {
    const first = open();
    fireEvent.click(within(await panel()).getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("region", { name: "Starter pack" })).toBeNull();
    first.unmount();
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Analyze" }));
    expect(await panel()).toBeInTheDocument();
  });

  it("is not offered without an engine", async () => {
    open(null);
    fireEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await screen.findByLabelText("Board");
    expect(screen.queryByRole("region", { name: "Starter pack" })).toBeNull();
  });
});
