import { POSITIONS } from "../core/ranges/spot";
import type { Strategy } from "../core/ranges/strategy";
import type { ImportRequest } from "./imported-strategy";
import type { LoadedStrategy } from "./strategy-provider";

/** What the user typed in the save dialog. Empty `position` or `stack` means not specified. */
export type SaveRequest = Pick<ImportRequest, "name" | "position" | "stack">;

export type SaveResult = { ok: true; loaded: LoadedStrategy } | { ok: false; errors: string[] };

/** A range built by the user: always "Custom strategy". */
export function buildStrategy(id: string, request: SaveRequest, strategy: Strategy): SaveResult {
  const name = request.name.trim();
  if (name === "") return { ok: false, errors: ["Give the range a name"] };
  const stack = request.stack.trim();
  // A decimal comma is accepted.
  const stackBb = stack === "" ? null : Number(stack.replace(",", "."));
  if (stackBb !== null && !(Number.isFinite(stackBb) && stackBb > 0)) {
    return { ok: false, errors: ["Stack must be a positive number of big blinds"] };
  }
  return {
    ok: true,
    loaded: {
      id,
      name,
      position: POSITIONS.find((p) => p === request.position) ?? null,
      stackBb,
      strategy,
      provenance: {
        origin: "user_created",
        classification: "custom_strategy",
        status: "completed",
        convergence: "unknown",
        isSample: false,
      },
    },
  };
}
