import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { App } from "../../src/app/App";
import { EMPTY_QUERY } from "../../src/database/solutions";
import { fakeClient, LIBRARY, solution } from "../solution-fixtures";

const status = { path: "C:/data/gtoadvisor.db", schemaVersion: 2, integrityOk: true };

async function open(client = fakeClient()) {
  render(<App loadStatus={async () => status} solutions={client} />);
  fireEvent.click(screen.getByRole("button", { name: "Solutions" }));
  await screen.findByRole("table", { name: "Solutions" });
  return client;
}

const rows = () =>
  within(screen.getByRole("table", { name: "Solutions" })).queryAllByRole("rowheader");
const names = () => rows().map((row) => within(row).getByRole("button").textContent);
const group = (name: string) => within(screen.getByRole("group", { name }));
const choose = (filter: string, option: string) =>
  fireEvent.click(group(filter).getByRole("radio", { name: option }));
const lastQuery = (client: ReturnType<typeof fakeClient>) => client.list.mock.lastCall![0];

describe("A3: browse solutions", () => {
  it("lists them with origin and notices always visible", async () => {
    await open();
    expect(names()).toEqual(["Deep cash", "Short tournament"]);
    expect(rows()[1]).toHaveTextContent("AI-generated");
    expect(rows()[1]).toHaveTextContent("Heuristic");
    expect(rows()[1]).toHaveTextContent("Partial result");
    expect(screen.getByText("2 solutions")).toHaveAttribute("role", "status");
  });

  it("shows unspecified values as such", async () => {
    await open();
    const row = rows()[1]!.closest("tr")!;
    expect(within(row).getAllByRole("cell", { name: "Not set" })).toHaveLength(2);
  });

  it("shows the metadata of the selected solution", async () => {
    await open();
    const button = screen.getByRole("button", { name: "Short tournament" });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-current", "true");
    const details = screen.getByRole("region", { name: "Solution details" });
    expect(details).toHaveTextContent("Convergence unknown");
    expect(details).toHaveTextContent("Tournament");
    expect(details).toHaveTextContent("20 bb");
  });
});

describe("A4: filter, search and sort", () => {
  it("offers the values present in the library", async () => {
    await open();
    expect(
      group("Stack")
        .getAllByRole("radio")
        .map((r) => (r as HTMLInputElement).labels![0]!.textContent),
    ).toEqual(["Any", "100 bb", "20 bb"]);
  });

  it("queries with the chosen filters and clears them", async () => {
    const client = await open();
    choose("Game", "Tournament");
    await waitFor(() => expect(names()).toEqual(["Short tournament"]));
    choose("Stack", "20 bb");
    choose("Cold calls", "Without");
    await waitFor(() =>
      expect(lastQuery(client)).toMatchObject({
        gameTypes: ["mtt"],
        stackBb: [20],
        coldCall: false,
      }),
    );
    expect(group("Stack").getByRole("radio", { name: "100 bb" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(lastQuery(client)).toEqual(EMPTY_QUERY));
  });

  it("searches by name and keeps the sort", async () => {
    const client = await open();
    fireEvent.change(screen.getByRole("combobox", { name: "Sort by" }), {
      target: { value: "stack-desc" },
    });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), {
      target: { value: "deep" },
    });
    await waitFor(() => expect(names()).toEqual(["Deep cash"]));
    expect(lastQuery(client)).toMatchObject({
      search: "deep",
      sort: { field: "stackBb", descending: true },
    });
  });

  it("focuses the search with Ctrl+F", async () => {
    await open();
    fireEvent.keyDown(document.body, { key: "f", ctrlKey: true });
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveFocus();
  });

  it("says when nothing matches", async () => {
    await open();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(await screen.findByText("No solutions match these filters.")).toBeInTheDocument();
    expect(screen.getByText("0 solutions")).toBeInTheDocument();
  });
});

describe("favorites and samples", () => {
  it("marks a favorite and can show only favorites", async () => {
    const client = await open();
    const star = screen.getByRole("button", { name: "Favorite: Deep cash" });
    expect(star).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(star);
    await waitFor(() => expect(star).toHaveAttribute("aria-pressed", "true"));
    expect(client.setFavorite).toHaveBeenCalledWith("a", true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Favorites only" }));
    await waitFor(() => expect(names()).toEqual(["Deep cash"]));
  });

  it("offers samples for an empty library", async () => {
    const client = fakeClient([]);
    render(<App loadStatus={async () => status} solutions={client} />);
    fireEvent.click(screen.getByRole("button", { name: "Solutions" }));
    fireEvent.click(await screen.findByRole("button", { name: "Load sample data" }));
    await screen.findByRole("button", { name: "Sample: spot" });
    expect(rows()[0]).toHaveTextContent("Sample data");
  });

  it("asks before removing samples", async () => {
    const client = await open(
      fakeClient([...LIBRARY, solution({ id: "s", name: "Sample: spot", isSample: true })]),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove sample data" }));
    expect(client.removeSamples).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Remove sample data?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(names()).toEqual(["Deep cash", "Short tournament"]));
  });

  it("reports a failure without crashing", async () => {
    const client = fakeClient();
    client.list.mockRejectedValue(new Error("database is locked"));
    render(<App loadStatus={async () => status} solutions={client} />);
    fireEvent.click(screen.getByRole("button", { name: "Solutions" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("database is locked");
  });
});

describe("accessibility", () => {
  it("has no violations with a selected solution", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Deep cash" }));
    const result = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
