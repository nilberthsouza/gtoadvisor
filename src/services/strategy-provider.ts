// The interface reads strategies only through this, so it never depends on how they were made.

import type { Provenance } from "../core/solutions/provenance";
import { parseStrategy, type Strategy } from "../core/ranges/strategy";

export interface LoadedStrategy {
  id: string;
  name: string;
  provenance: Provenance;
  strategy: Strategy;
}

export interface StrategyProvider {
  load: () => Promise<LoadedStrategy[]>;
}

export interface ManualSource {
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
      sources.map(({ id, name, data, isSample = false }) => {
        const result = parseStrategy(data);
        if (!result.ok) throw new Error(`${name}: ${result.errors.join("; ")}`);
        return {
          id,
          name,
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
