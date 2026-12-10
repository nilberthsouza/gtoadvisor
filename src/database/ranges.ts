import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { POSITIONS, type Position } from "../core/ranges/spot";
import { parseStrategy } from "../core/ranges/strategy";
import { isLegalPair, type Classification, type Origin } from "../core/solutions/provenance";
import type { LoadedStrategy } from "../services/strategy-provider";

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

/** Mirrors `StoredRange` in Rust. */
interface StoredRange {
  id: string;
  name: string;
  origin: Origin;
  classification: Classification;
  position: Position | null;
  stackBb: number | null;
  actions: unknown;
  hands: unknown;
}

function isStoredRange(value: unknown): value is StoredRange {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    typeof v.origin === "string" &&
    typeof v.classification === "string" &&
    (v.position === null || POSITIONS.includes(v.position as Position)) &&
    (v.stackBb === null || typeof v.stackBb === "number") &&
    isLegalPair(v.origin as Origin, v.classification as Classification)
  );
}

export interface RangeClient {
  /** `problems` names the stored ranges left out because their data is invalid. */
  list: () => Promise<{ strategies: LoadedStrategy[]; problems: string[] }>;
  save: (range: LoadedStrategy) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export function createRangeClient(invoke: Invoke = tauriInvoke): RangeClient {
  return {
    async list() {
      const result = await invoke("list_ranges");
      if (!Array.isArray(result) || !result.every(isStoredRange)) {
        throw new Error("Invalid range list from backend");
      }
      const strategies: LoadedStrategy[] = [];
      const problems: string[] = [];
      for (const { id, name, position, stackBb, origin, classification, ...data } of result) {
        const parsed = parseStrategy(data);
        if (!parsed.ok) {
          problems.push(`Saved range ${name} was left out: ${parsed.errors[0]}`);
          continue;
        }
        strategies.push({
          id,
          name,
          position,
          stackBb,
          strategy: parsed.strategy,
          provenance: {
            origin,
            classification,
            status: "completed",
            convergence: "unknown",
            isSample: false,
          },
        });
      }
      return { strategies, problems };
    },

    async save({ id, name, position, stackBb, strategy, provenance }) {
      const { actions, hands } = strategy;
      const { origin } = provenance;
      await invoke("save_range", {
        range: { id, name, origin, position, stackBb, actions, hands },
      });
    },

    async remove(id) {
      await invoke("delete_range", { id });
    },
  };
}

export const rangeClient = createRangeClient();
