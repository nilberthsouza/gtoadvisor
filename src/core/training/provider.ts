// The trainer reads strategies only through this, so it never depends on how they were made:
// sample trees now, solver output later (M08).

import type { Strategy } from "../ranges/strategy";
import type { Provenance } from "../solutions/provenance";
import type { Card } from "./cards";

export type Player = "hero" | "villain";

export interface NodeQuery {
  player: Player;
  /** Actions taken so far, such as "flop:villain:check>flop:hero:bet3"; empty at the start. */
  path: string;
  board: readonly Card[];
}

export interface NodeReference {
  strategy: Strategy;
  label: string;
  provenance: Provenance;
}

export interface NodeStrategyProvider {
  /** Null when there is no reference at that node (BR-4): the hand ends there. */
  at: (query: NodeQuery) => NodeReference | null;
}
