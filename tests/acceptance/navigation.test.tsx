import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../../src/app/App";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 1, integrityOk: true };
const sections = [
  "Study",
  "Practice",
  "Analyze",
  "Range Builder",
  "Solutions",
  "Drills",
  "Settings",
];

function renderApp() {
  render(<App loadStatus={async () => status} />);
  return within(screen.getByRole("navigation", { name: "Main" }));
}

describe("M01: main navigation", () => {
  it("lists the sections in order and opens Study first", () => {
    const nav = renderApp();
    const buttons = nav.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(sections);
    expect(nav.getByRole("button", { name: "Study" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { level: 2, name: "Study" })).toBeInTheDocument();
  });

  it("changes section, marks it current and moves focus to its heading", () => {
    const nav = renderApp();
    fireEvent.click(nav.getByRole("button", { name: "Drills" }));
    expect(nav.getByRole("button", { name: "Drills" })).toHaveAttribute("aria-current", "page");
    expect(nav.getByRole("button", { name: "Study" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("heading", { level: 2, name: "Drills" })).toHaveFocus();
  });

  it("does not steal focus on start", () => {
    renderApp();
    expect(document.body).toHaveFocus();
  });

  it("says that unbuilt sections are not available yet", () => {
    const nav = renderApp();
    fireEvent.click(nav.getByRole("button", { name: "Drills" }));
    expect(screen.getByText("Not available yet.")).toBeInTheDocument();
  });

  it("offers a skip link to the content", () => {
    renderApp();
    const link = screen.getByRole("link", { name: "Skip to content" });
    expect(link).toHaveAttribute("href", `#${screen.getByRole("main").id}`);
  });
});
