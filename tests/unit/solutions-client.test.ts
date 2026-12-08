import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  EMPTY_QUERY,
  listSolutions,
  loadSampleSolutions,
  removeSampleSolutions,
  setFavorite,
} from "../../src/database/solutions";

// The same fixtures are checked by src-tauri/tests/solution_queries.rs.
const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8"));

describe("solutions client", () => {
  it("sends a query with exactly the fields the backend knows", async () => {
    const invoke = vi.fn(async () => []);
    await listSolutions(EMPTY_QUERY, invoke);
    expect(invoke).toHaveBeenCalledWith("list_solutions", { query: EMPTY_QUERY });
    expect(Object.keys(EMPTY_QUERY).sort()).toEqual(Object.keys(fixture("solution-query")).sort());
  });

  it("returns the solutions of the shared fixture", async () => {
    const summary = fixture("solution-summary");
    await expect(listSolutions(EMPTY_QUERY, async () => [summary])).resolves.toEqual([summary]);
  });

  it.each([
    ["not a list", {}],
    ["a missing field", [{ ...fixture("solution-summary"), name: undefined }]],
    ["an unknown status", [{ ...fixture("solution-summary"), status: "done" }]],
    ["an illegal provenance", [{ ...fixture("solution-summary"), origin: "ai_generated", classification: "solver_output" }]],
    ["a text size", [{ ...fixture("solution-summary"), preflopSizes: ["7.5"] }]],
  ])("rejects %s", async (_label, payload) => {
    await expect(listSolutions(EMPTY_QUERY, async () => payload)).rejects.toThrow("Invalid");
  });

  it("calls the favorite and sample commands", async () => {
    const invoke = vi.fn(async (command: string) => (command.includes("sample") ? 6 : null));
    await setFavorite("s1", true, invoke);
    await expect(loadSampleSolutions(invoke)).resolves.toBe(6);
    await expect(removeSampleSolutions(invoke)).resolves.toBe(6);
    expect(invoke.mock.calls).toEqual([
      ["set_solution_favorite", { id: "s1", favorite: true }],
      ["load_sample_solutions"],
      ["remove_sample_solutions"],
    ]);
  });
});
