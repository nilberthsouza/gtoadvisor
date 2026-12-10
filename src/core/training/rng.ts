// Everything random in a hand comes from the seed, the hand number and the node path, so the same
// session replays the same hand and a different line never changes the cards (AT-T1, AT-T2).

import type { Action, Frequencies } from "../ranges/strategy";

export type RngMode = "off" | "high" | "low";

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function generator(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [0, 1) fixed by the seed, the hand number and the path. */
export const rollFor = (seed: number, hand: number, path: string): number =>
  generator(hash(`${seed}|${hand}|${path}`))();

export function shuffled<T>(items: readonly T[], seed: number, hand: number): T[] {
  const next = generator(hash(`${seed}|${hand}|deck`));
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

const AGGRESSION = ["fold", "check", "call", "bet", "raise", "allin"];
const byAggression = (a: Action, b: Action) =>
  AGGRESSION.indexOf(a.kind) - AGGRESSION.indexOf(b.kind) || (a.sizeBb ?? 0) - (b.sizeBb ?? 0);

/**
 * High: the higher the roll, the more aggressive the action. Low: the lower the roll. Off: the
 * strategy's own order. Actions with no frequency are never picked.
 */
export function pickAction(
  actions: readonly Action[],
  frequencies: Frequencies,
  roll: number,
  mode: RngMode,
): Action {
  const ordered =
    mode === "off"
      ? [...actions]
      : [...actions].sort(mode === "high" ? byAggression : (a, b) => byAggression(b, a));
  const possible = ordered.filter((action) => (frequencies[action.id] ?? 0) > 0);
  if (possible.length === 0) throw new Error("No action has a frequency");
  const total = possible.reduce((sum, action) => sum + frequencies[action.id]!, 0);
  let cumulative = 0;
  for (const action of possible) {
    cumulative += frequencies[action.id]! / total;
    if (roll < cumulative) return action;
  }
  return possible.at(-1)!;
}
