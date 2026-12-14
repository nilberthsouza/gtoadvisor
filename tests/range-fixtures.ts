import type { RangeClient } from "../src/database/ranges";
import type { LoadedStrategy } from "../src/services/strategy-provider";

/** Stands in for the database: keeps saved ranges for as long as the object lives. */
export function memoryRanges(): RangeClient {
  let saved: LoadedStrategy[] = [];
  return {
    list: async () => ({ strategies: saved, problems: [] }),
    save: async (range) => {
      saved = [...saved, range];
    },
    update: async (range) => {
      saved = saved.map((old) => (old.id === range.id ? range : old));
    },
    remove: async (id) => {
      saved = saved.filter((range) => range.id !== id);
    },
  };
}
