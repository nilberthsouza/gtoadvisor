// The reference score (TRAINING_UI.md, confirmed 2026-12-10). It compares the action taken with the
// reference frequencies of the hero's combo. It is not accuracy against truth and not EV loss (BR-5).

import type { Action, Frequencies } from "../ranges/strategy";

export type Category = "best" | "good" | "wrong" | "blunder";

/**
 * The chosen frequency over the largest one, capped at 1. Null when the combo has no data at the
 * node (BR-4). Grouped difficulty adds the sizes of one kind before comparing.
 */
export function decisionScore(
  actions: readonly Action[],
  frequencies: Frequencies | null,
  chosenId: string,
  { grouped = false }: { grouped?: boolean } = {},
): number | null {
  if (!frequencies) return null;
  const chosen = actions.find(({ id }) => id === chosenId);
  if (!chosen) throw new Error(`Unknown action ${chosenId}`);
  const keyOf = (action: Action) => (grouped ? action.kind : action.id);
  const sums = new Map<string, number>();
  for (const action of actions) {
    sums.set(keyOf(action), (sums.get(keyOf(action)) ?? 0) + (frequencies[action.id] ?? 0));
  }
  const largest = Math.max(...sums.values());
  if (!(largest > 0)) return null;
  return Math.min(1, sums.get(keyOf(chosen))! / largest);
}

export function scoreCategory(score: number | null): Category | null {
  if (score === null) return null;
  if (score >= 0.95) return "best";
  if (score >= 0.5) return "good";
  if (score >= 0.1) return "wrong";
  return "blunder";
}

/** The mean of the scored decisions; null when none was scored. */
export function handScore(scores: readonly (number | null)[]): number | null {
  const scored = scores.filter((score): score is number => score !== null);
  if (scored.length === 0) return null;
  return scored.reduce((sum, score) => sum + score, 0) / scored.length;
}

export function handLabel(score: number | null): Category | null {
  if (score === null) return null;
  if (score >= 0.95) return "best";
  if (score >= 0.7) return "good";
  if (score >= 0.4) return "wrong";
  return "blunder";
}
