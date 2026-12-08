import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import {
  CLASSIFICATION_LABELS,
  isLegalPair,
  ORIGIN_LABELS,
  type Origin,
  type Provenance,
  type SolutionStatus,
} from "../core/solutions/provenance";

export type GameType = "cash" | "mtt" | "spin" | "other";
export type SortField = "name" | "stackBb" | "tableSize" | "createdAt";

/** An empty list or `null` does not restrict. Mirrors `SolutionQuery` in Rust. */
export interface SolutionQuery {
  search: string;
  gameTypes: GameType[];
  tableSizes: number[];
  stackBb: number[];
  rakePercent: number[];
  openSizeBb: number[];
  preflopSizes: number[];
  postflopSizes: number[];
  statuses: SolutionStatus[];
  origins: Origin[];
  coldCall: boolean | null;
  cashDrop: boolean | null;
  favoritesOnly: boolean;
  sort: { field: SortField; descending: boolean };
}

export const EMPTY_QUERY: Readonly<SolutionQuery> = {
  search: "",
  gameTypes: [],
  tableSizes: [],
  stackBb: [],
  rakePercent: [],
  openSizeBb: [],
  preflopSizes: [],
  postflopSizes: [],
  statuses: [],
  origins: [],
  coldCall: null,
  cashDrop: null,
  favoritesOnly: false,
  sort: { field: "name", descending: false },
};

/** `null` means the solution does not specify the attribute. */
export interface SolutionSummary extends Provenance {
  id: string;
  name: string;
  gameType: GameType | null;
  tableSize: number | null;
  stackBb: number | null;
  rakePercent: number | null;
  rakeCapBb: number | null;
  openSizeBb: number | null;
  preflopSizes: number[] | null;
  postflopSizes: number[] | null;
  coldCall: boolean | null;
  cashDrop: boolean | null;
  isFavorite: boolean;
  createdAt: string;
}

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;
type Check = (value: unknown) => boolean;

const oneOf =
  (...values: string[]): Check =>
  (v) =>
    typeof v === "string" && values.includes(v);
const nullable =
  (check: Check): Check =>
  (v) =>
    v === null || check(v);
const text: Check = (v) => typeof v === "string";
const number: Check = (v) => typeof v === "number";
const boolean: Check = (v) => typeof v === "boolean";
const numbers: Check = (v) => Array.isArray(v) && v.every(number);

const FIELDS: Record<keyof SolutionSummary, Check> = {
  id: text,
  name: text,
  origin: oneOf(...Object.keys(ORIGIN_LABELS)),
  classification: oneOf(...Object.keys(CLASSIFICATION_LABELS)),
  status: oneOf("draft", "running", "partial", "paused", "completed", "failed", "cancelled"),
  convergence: oneOf("converged", "not_converged", "unknown"),
  gameType: nullable(oneOf("cash", "mtt", "spin", "other")),
  tableSize: nullable(number),
  stackBb: nullable(number),
  rakePercent: nullable(number),
  rakeCapBb: nullable(number),
  openSizeBb: nullable(number),
  preflopSizes: nullable(numbers),
  postflopSizes: nullable(numbers),
  coldCall: nullable(boolean),
  cashDrop: nullable(boolean),
  isSample: boolean,
  isFavorite: boolean,
  createdAt: text,
};

function isSummary(value: unknown): value is SolutionSummary {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (!Object.entries(FIELDS).every(([field, check]) => check(record[field]))) return false;
  const { origin, classification } = record as unknown as SolutionSummary;
  return isLegalPair(origin, classification);
}

export async function listSolutions(
  query: Readonly<SolutionQuery>,
  invoke: Invoke = tauriInvoke,
): Promise<SolutionSummary[]> {
  const result = await invoke("list_solutions", { query });
  if (!Array.isArray(result) || !result.every(isSummary)) {
    throw new Error("Invalid solution list from backend");
  }
  return result;
}

export async function setFavorite(
  id: string,
  favorite: boolean,
  invoke: Invoke = tauriInvoke,
): Promise<void> {
  await invoke("set_solution_favorite", { id, favorite });
}

async function count(command: string, invoke: Invoke): Promise<number> {
  const result = await invoke(command);
  if (typeof result !== "number") throw new Error("Invalid count from backend");
  return result;
}

export const loadSampleSolutions = (invoke: Invoke = tauriInvoke) =>
  count("load_sample_solutions", invoke);

export const removeSampleSolutions = (invoke: Invoke = tauriInvoke) =>
  count("remove_sample_solutions", invoke);

/** What the interface needs from the library; tests provide their own. */
export interface SolutionClient {
  list: (query: SolutionQuery) => Promise<SolutionSummary[]>;
  setFavorite: (id: string, favorite: boolean) => Promise<void>;
  loadSamples: () => Promise<number>;
  removeSamples: () => Promise<number>;
}

export const solutionClient: SolutionClient = {
  list: (query) => listSolutions(query),
  setFavorite: (id, favorite) => setFavorite(id, favorite),
  loadSamples: () => loadSampleSolutions(),
  removeSamples: () => removeSampleSolutions(),
};
