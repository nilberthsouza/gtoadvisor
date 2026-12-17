import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import type { BackupClient } from "../../src/database/backup";
import { createMemoryDrills } from "../../src/database/drills";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 5, integrityOk: true };

function open(section = "Drills", drills = createMemoryDrills(), backups?: BackupClient) {
  render(<App loadStatus={async () => status} drills={drills} backups={backups} />);
  fireEvent.click(screen.getByRole("button", { name: section }));
  return drills;
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const card = (name: string) => within(screen.getByRole("listitem", { name }));

beforeEach(() => localStorage.clear());

describe("Drills", () => {
  it("creates, duplicates, reorders, filters and deletes with confirmation", async () => {
    const drills = open();
    expect(await screen.findByText("No drills yet.")).toBeInTheDocument();
    click("New drill");
    type("Name", "River spots");
    type("Seed", "42");
    type("New tag", "river");
    click("Save drill");
    expect(await screen.findByRole("listitem", { name: "River spots" })).toHaveTextContent(
      "Seed 42",
    );

    fireEvent.click(card("River spots").getByRole("button", { name: "Duplicate" }));
    await screen.findByRole("listitem", { name: "River spots (copy)" });
    fireEvent.click(card("River spots (copy)").getByRole("button", { name: "Move up" }));
    await screen.findByText("Moved River spots (copy)");
    expect((await drills.list())[0]!.name).toBe("River spots (copy)");

    type("Search", "copy");
    expect(screen.queryByRole("listitem", { name: "River spots" })).not.toBeInTheDocument();
    type("Search", "");

    fireEvent.click(card("River spots").getByRole("button", { name: "Delete" }));
    expect(await drills.list()).toHaveLength(2);
    click("Delete drill");
    await screen.findByText("Deleted River spots");
    expect(await drills.list()).toHaveLength(1);
  });

  it("plays a drill with its configuration", async () => {
    open();
    await screen.findByText("No drills yet.");
    click("New drill");
    type("Name", "Seeded");
    type("Seed", "42");
    click("Save drill");
    await screen.findByRole("listitem", { name: "Seeded" });
    click("Play");
    expect(screen.getByText("Drill: Seeded")).toBeInTheDocument();
    expect(screen.getByText("Seed 42")).toBeInTheDocument();
  });

  it("saves the session setup as a drill", async () => {
    const drills = open("Practice");
    click("Session setup");
    type("Seed", "9");
    type("Drill name", "From setup");
    click("Save as drill");
    expect(await screen.findByText("Saved drill From setup")).toBeInTheDocument();
    expect((await drills.list())[0]!.configuration.seed).toBe(9);
  });

  it("imports an export and reports a bad one", async () => {
    open();
    await screen.findByText("No drills yet.");
    click("Import");
    type("Paste a drill export", "not json");
    click("Import drills");
    expect(screen.getByRole("alert")).toHaveTextContent("This is not JSON.");
  });

  it("has no accessibility violations with a drill listed and while editing", async () => {
    open();
    await screen.findByText("No drills yet.");
    click("New drill");
    type("Name", "A");
    type("New tag", "t");
    expect((await axe.run(document.body)).violations).toEqual([]);
    click("Save drill");
    await screen.findByRole("listitem", { name: "A" });
    expect((await axe.run(document.body)).violations).toEqual([]);
  });
});

describe("Backup and restore", () => {
  it("backs up to the suggested file and asks before restoring", async () => {
    const backups: BackupClient = {
      backup: vi.fn(async () => {}),
      restore: vi.fn(async () => {
        throw new Error("not a GTOAdvisor database");
      }),
    };
    open("Settings", createMemoryDrills(), backups);
    fireEvent.click(await screen.findByRole("button", { name: "Back up" }));
    expect(await screen.findByText(/Backup written to/)).toBeInTheDocument();
    expect(backups.backup).toHaveBeenCalledWith("C:/data/gtoadvisor-backup.db");

    click("Restore from this file");
    expect(backups.restore).not.toHaveBeenCalled();
    click("Restore");
    expect(await screen.findByRole("alert")).toHaveTextContent("not a GTOAdvisor database");
  });
});
