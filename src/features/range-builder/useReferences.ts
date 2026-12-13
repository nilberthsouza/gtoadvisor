import { useEffect, useState } from "react";
import type { RangeClient } from "../../database/ranges";
import type { LoadedStrategy, StrategyProvider } from "../../services/strategy-provider";

/** Provided and saved ranges, read when mounted; null while reading. */
export function useReferences(provider: StrategyProvider, ranges: RangeClient) {
  const [references, setReferences] = useState<LoadedStrategy[] | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all([
      provider.load().catch(() => []),
      ranges.list().then(
        ({ strategies }) => strategies,
        () => [],
      ),
    ]).then(([provided, saved]) => {
      if (active) setReferences([...provided, ...saved]);
    });
    return () => {
      active = false;
    };
  }, [provider, ranges]);
  return references;
}
