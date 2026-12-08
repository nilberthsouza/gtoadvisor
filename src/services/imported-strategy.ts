import { parseRangeText } from "../core/ranges/range-text";
import type { LoadedStrategy } from "./strategy-provider";

export type ImportResult = { ok: true; loaded: LoadedStrategy } | { ok: false; errors: string[] };

/** Text pasted by the user: always "Imported reference", whatever it was before. */
export function importStrategy(id: string, name: string, text: string): ImportResult {
  const trimmed = name.trim();
  if (trimmed === "") return { ok: false, errors: ["Give the range a name"] };
  const result = parseRangeText(text);
  if (!result.ok) return result;
  return {
    ok: true,
    loaded: {
      id,
      name: trimmed,
      strategy: result.strategy,
      provenance: {
        origin: "imported",
        classification: "imported_reference",
        status: "completed",
        convergence: "unknown",
        isSample: false,
      },
    },
  };
}
