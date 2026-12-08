import { parseRangeText } from "../core/ranges/range-text";
import { POSITIONS } from "../core/ranges/spot";
import type { LoadedStrategy } from "./strategy-provider";

/** What the user typed. Empty `position` or `stack` means not specified. */
export interface ImportRequest {
  name: string;
  position: string;
  stack: string;
  text: string;
}

export type ImportResult = { ok: true; loaded: LoadedStrategy } | { ok: false; errors: string[] };

/** Text pasted by the user: always "Imported reference", whatever it was before. */
export function importStrategy(id: string, request: ImportRequest): ImportResult {
  const name = request.name.trim();
  if (name === "") return { ok: false, errors: ["Give the range a name"] };
  const stack = request.stack.trim();
  // A decimal comma is accepted.
  const stackBb = stack === "" ? null : Number(stack.replace(",", "."));
  if (stackBb !== null && !(Number.isFinite(stackBb) && stackBb > 0)) {
    return { ok: false, errors: ["Stack must be a positive number of big blinds"] };
  }
  const result = parseRangeText(request.text);
  if (!result.ok) return result;
  return {
    ok: true,
    loaded: {
      id,
      name,
      position: POSITIONS.find((p) => p === request.position) ?? null,
      stackBb,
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
