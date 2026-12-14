// The interface reads strategies only through this, so it never depends on how they were made.

import type { Provenance } from "../core/solutions/provenance";
import type { Spot } from "../core/ranges/spot";
import { parseStrategy, type Strategy } from "../core/ranges/strategy";

export interface LoadedStrategy extends Spot {
  id: string;
  name: string;
  provenance: Provenance;
  strategy: Strategy;
  /** Saved ranges only: combos the builder must not change. */
  locks?: string[];
}

export interface StrategyProvider {
  load: () => Promise<LoadedStrategy[]>;
}

export interface ManualSource extends Partial<Spot> {
  id: string;
  name: string;
  /** Not trusted: validated when loaded. */
  data: unknown;
  isSample?: boolean;
}

/** Hand-written strategies: always "Custom strategy". */
export function createManualProvider(sources: readonly ManualSource[]): StrategyProvider {
  return {
    load: async () =>
      sources.map((source) => {
        const { id, name, data, isSample = false, position = null, stackBb = null } = source;
        const result = parseStrategy(data);
        if (!result.ok) throw new Error(`${name}: ${result.errors.join("; ")}`);
        return {
          id,
          name,
          position,
          stackBb,
          strategy: result.strategy,
          provenance: {
            origin: "user_created",
            classification: "custom_strategy",
            status: "completed",
            convergence: "unknown",
            isSample,
          },
        };
      }),
  };
}
