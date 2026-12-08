import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../../src/app/App";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 1, integrityOk: true };

// Storage details live in the Settings section.
const openSettings = () => fireEvent.click(screen.getByRole("button", { name: "Settings" }));

describe("A1: application start", () => {
  it("shows the product name and an opened database", async () => {
    render(<App loadStatus={async () => status} />);
    expect(screen.getByRole("heading", { level: 1, name: "GTOAdvisor" })).toBeInTheDocument();
    openSettings();
    expect(screen.getByRole("status")).toHaveTextContent("Opening database");
    expect(await screen.findByText("Database ready")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText(status.path)).toBeInTheDocument();
  });

  it("reports a failed integrity check as a problem", async () => {
    render(<App loadStatus={async () => ({ ...status, integrityOk: false })} />);
    openSettings();
    expect(await screen.findByRole("alert")).toHaveTextContent("integrity check failed");
  });

  it("shows a storage failure without opening Settings", async () => {
    render(<App loadStatus={() => Promise.reject(new Error("disk is read-only"))} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("disk is read-only");
    expect(screen.getByRole("heading", { level: 2, name: "Study" })).toBeInTheDocument();
  });

  it("shows an error without crashing when the database cannot be opened", async () => {
    render(<App loadStatus={() => Promise.reject(new Error("disk is read-only"))} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("disk is read-only");
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});
