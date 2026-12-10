import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/app/App";

const status = {
  path: "C:/data/gtoadvisor.db",
  schemaVersion: 1,
  integrityOk: true,
};
const renderApp = () => render(<App loadStatus={async () => status} />);
const button = (name: string) => screen.getByRole("button", { name });
const navigation = () => screen.queryByRole("navigation", { name: "Main" });
const pressF = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "f" });

function openReference() {
  fireEvent.click(button("Settings"));
  fireEvent.click(screen.getByRole("tab", { name: "Keyboard shortcuts" }));
  return within(screen.getByRole("table", { name: "Keyboard shortcuts" }));
}

beforeEach(() => localStorage.clear());

describe("M01: focus mode", () => {
  it("is toggled by F and by its button", () => {
    renderApp();
    pressF();
    expect(navigation()).not.toBeInTheDocument();
    expect(button("Focus mode")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("Focus mode"));
    expect(navigation()).toBeInTheDocument();
    expect(button("Focus mode")).toHaveAttribute("aria-pressed", "false");
  });

  it("moves focus out of the navigation it hides", () => {
    renderApp();
    button("Drills").focus();
    pressF();
    expect(screen.getByRole("heading", { level: 2 })).toHaveFocus();
  });
});

describe("M01: shortcut reference", () => {
  it("lists every shortcut and does not present planned ones as working", () => {
    renderApp();
    const table = openReference();
    const row = (name: string) => table.getByRole("row", { name: new RegExp(name) });
    expect(row("Toggle focus mode")).toHaveTextContent("F");
    expect(row("Toggle focus mode")).toHaveTextContent("Available");
    expect(row("Undo")).toHaveTextContent("Ctrl+Z");
    expect(row("Undo")).toHaveTextContent("Available");
    expect(row("Save")).toHaveTextContent("Ctrl+S");
    expect(row("Save")).toHaveTextContent("Available");
  });

  it("turns single-key shortcuts off and remembers it", () => {
    const { unmount } = renderApp();
    openReference();
    fireEvent.click(screen.getByRole("checkbox", { name: "Single-key shortcuts" }));
    pressF();
    expect(navigation()).toBeInTheDocument();
    unmount();

    renderApp();
    pressF();
    expect(navigation()).toBeInTheDocument();
    openReference();
    expect(screen.getByRole("checkbox", { name: "Single-key shortcuts" })).not.toBeChecked();
  });
});
