import { vi } from "vitest";
import type { SolutionClient, SolutionQuery, SolutionSummary } from "../src/database/solutions";

export function solution(change: Partial<SolutionSummary> & { id: string }): SolutionSummary {
  return {
    name: change.id,
    origin: "user_created",
    classification: "custom_strategy",
    status: "completed",
    convergence: "unknown",
    gameType: "cash",
    tableSize: 6,
    stackBb: 100,
    rakePercent: 5,
    rakeCapBb: 3,
    openSizeBb: 2.5,
    preflopSizes: [8, 22],
    postflopSizes: [33, 75],
    coldCall: false,
    cashDrop: false,
    isSample: false,
    isFavorite: false,
    createdAt: "2026-12-08T10:00:00.000Z",
    ...change,
  };
}

export const LIBRARY = [
  solution({ id: "a", name: "Deep cash" }),
  solution({
    id: "b",
    name: "Short tournament",
    origin: "ai_generated",
    classification: "heuristic",
    status: "partial",
    gameType: "mtt",
    stackBb: 20,
    rakePercent: null,
    rakeCapBb: null,
    preflopSizes: null,
  }),
];

/** In-memory stand-in. It filters only what the screen tests need; Rust tests cover queries. */
export function fakeClient(initial: SolutionSummary[] = LIBRARY) {
  let rows = initial.map((row) => ({ ...row }));
  const matches = (row: SolutionSummary, q: SolutionQuery) =>
    (q.gameTypes.length === 0 || q.gameTypes.includes(row.gameType!)) &&
    (!q.favoritesOnly || row.isFavorite) &&
    row.name.toLowerCase().includes(q.search.toLowerCase());
  return {
    list: vi.fn(async (query: SolutionQuery) => rows.filter((row) => matches(row, query))),
    setFavorite: vi.fn(async (id: string, favorite: boolean) => {
      rows = rows.map((row) => (row.id === id ? { ...row, isFavorite: favorite } : row));
    }),
    loadSamples: vi.fn(async () => {
      rows = [...rows, solution({ id: "s", name: "Sample: spot", isSample: true })];
      return 1;
    }),
    removeSamples: vi.fn(async () => {
      const before = rows.length;
      rows = rows.filter((row) => !row.isSample);
      return before - rows.length;
    }),
  } satisfies SolutionClient;
}
