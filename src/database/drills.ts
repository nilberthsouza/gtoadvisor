import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import {
  normalizeTags,
  parseConfiguration,
  type Drill,
  type DrillDraft,
  type Tag,
} from "../core/drills/drill";

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

export interface DrillClient {
  /** In the stored (manual) order. */
  list: () => Promise<Drill[]>;
  /** Creates the drills or updates those with the same id, all or none. New ones go last. */
  save: (drills: readonly DrillDraft[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
  reorder: (ids: readonly string[]) => Promise<void>;
}

function toDrill(value: unknown): Drill {
  const v = value as Record<string, unknown> | null;
  const configuration = parseConfiguration(v?.configuration);
  if (
    typeof v?.id !== "string" ||
    typeof v.name !== "string" ||
    typeof v.description !== "string" ||
    typeof v.handsPlayed !== "number" ||
    !(v.averageScore === null || typeof v.averageScore === "number") ||
    !Array.isArray(v.tags) ||
    !configuration
  ) {
    throw new Error("Invalid drill from backend");
  }
  return {
    id: v.id,
    name: v.name,
    description: v.description,
    configuration,
    tags: normalizeTags(v.tags as Tag[]),
    handsPlayed: v.handsPlayed,
    averageScore: v.averageScore,
  };
}

export function createDrillClient(invoke: Invoke = tauriInvoke): DrillClient {
  return {
    async list() {
      const result = await invoke("list_drills");
      if (!Array.isArray(result)) throw new Error("Invalid drills from backend");
      return result.map(toDrill);
    },
    async save(drills) {
      await invoke("save_drills", {
        drills: drills.map(({ id, name, description, configuration, tags }) => ({
          id,
          name,
          description,
          format: configuration.spot,
          configuration,
          tags,
        })),
      });
    },
    async remove(id) {
      await invoke("delete_drill", { id });
    },
    async reorder(ids) {
      await invoke("reorder_drills", { ids });
    },
  };
}

/** Keeps drills in memory: outside the desktop app and in tests. */
export function createMemoryDrills(initial: readonly Drill[] = []): DrillClient {
  let drills = [...initial];
  return {
    list: async () => structuredClone(drills),
    async save(saved) {
      for (const draft of saved) {
        const copy = structuredClone({ ...draft, tags: normalizeTags(draft.tags) });
        const at = drills.findIndex(({ id }) => id === draft.id);
        if (at < 0) drills.push({ ...copy, handsPlayed: 0, averageScore: null });
        else drills[at] = { ...drills[at]!, ...copy };
      }
    },
    async remove(id) {
      drills = drills.filter((drill) => drill.id !== id);
    },
    async reorder(ids) {
      drills = [...drills].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    },
  };
}

export const drillClient: DrillClient =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
    ? createDrillClient()
    : createMemoryDrills();
