import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { POSITIONS, type Position } from "../core/ranges/spot";
import { isCombo } from "../core/ranges/hands";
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
  /** Left out when nothing is locked. */
  locks?: unknown;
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
  /** Overwrites a range the user built; the backend refuses other origins. */
  update: (range: LoadedStrategy) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

function toStored({ id, name, position, stackBb, strategy, provenance, locks }: LoadedStrategy) {
  const { actions, hands } = strategy;
  const range = { id, name, origin: provenance.origin, position, stackBb, actions, hands };
  return locks?.length ? { ...range, locks } : range;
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
      for (const stored of result) {
        const { id, name, position, stackBb, origin, classification, locks = [], ...data } = stored;
        const parsed = parseStrategy(data);
        const locked = Array.isArray(locks) && locks.every((c) => isCombo(String(c)));
        if (!parsed.ok || !locked) {
          const reason = parsed.ok ? "unknown locked combo" : parsed.errors[0];
          problems.push(`Saved range ${name} was left out: ${reason}`);
          continue;
        }
        strategies.push({
          id,
          name,
          position,
          stackBb,
          strategy: parsed.strategy,
          ...(Array.isArray(locks) && locks.length > 0 && { locks: locks as string[] }),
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

    async save(range) {
      await invoke("save_range", { range: toStored(range) });
    },

    async update(range) {
      await invoke("update_range", { range: toStored(range) });
    },

    async remove(id) {
      await invoke("delete_range", { id });
    },
  };
}

export const rangeClient = createRangeClient();
