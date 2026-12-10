// Frequency comparison of two strategies, over the combos that have data in both (BR-4). It says
// how alike they are, not which one is better (BR-5).

import { combosOf, HAND_CLASSES, type HandClass } from "./hands";
import { frequenciesFor, type Action, type Frequencies, type Strategy } from "./strategy";

export interface HandDifference {
  hand: HandClass;
  /** Share of the hand played another way, from 0 to 1. */
  difference: number;
  first: { action: Action; frequency: number }[];
  second: { action: Action; frequency: number }[];
}

/** Below this, a difference is rounding noise. */
const NOISE = 0.0005;

/** Actions are the same when kind and size are, whatever their ids. */
const keyOf = ({ kind, sizeBb }: Action) => `${kind}${sizeBb ?? ""}`;

export function compareStrategies(first: Strategy, second: Strategy) {
  const actions = new Map<string, Action>();
  for (const action of [...first.actions, ...second.actions]) {
    const key = keyOf(action);
    if (!actions.has(key)) actions.set(key, { ...action, id: key });
  }
  const list = [...actions.values()];

  const vector = (strategy: Strategy, frequencies: Frequencies) => {
    const values = list.map(() => 0);
    for (const action of strategy.actions) {
      values[list.findIndex((a) => a.id === keyOf(action))]! += frequencies[action.id] ?? 0;
    }
    return values;
  };

  const totalFirst = list.map(() => 0);
  const totalSecond = list.map(() => 0);
  const differences: HandDifference[] = [];
  let shared = 0;
  let totalApart = 0;
  let onlyFirst = 0;
  let onlySecond = 0;

  for (const hand of HAND_CLASSES) {
    const sumFirst = list.map(() => 0);
    const sumSecond = list.map(() => 0);
    let both = 0;
    let apart = 0;
    for (const combo of combosOf(hand)) {
      const a = frequenciesFor(first, combo);
      const b = frequenciesFor(second, combo);
      if (!a || !b) {
        if (a) onlyFirst += 1;
        if (b) onlySecond += 1;
        continue;
      }
      both += 1;
      const [x, y] = [vector(first, a), vector(second, b)];
      list.forEach((_, i) => {
        sumFirst[i]! += x[i]!;
        sumSecond[i]! += y[i]!;
        apart += Math.abs(x[i]! - y[i]!) / 2;
      });
    }
    if (both === 0) continue;
    shared += both;
    totalApart += apart;
    list.forEach((_, i) => {
      totalFirst[i]! += sumFirst[i]!;
      totalSecond[i]! += sumSecond[i]!;
    });
    const mix = (sums: number[]) =>
      list.map((action, i) => ({ action, frequency: sums[i]! / both }));
    if (apart / both > NOISE) {
      differences.push({
        hand,
        difference: apart / both,
        first: mix(sumFirst),
        second: mix(sumSecond),
      });
    }
  }
  // Stable: equal differences stay in matrix order.
  differences.sort((a, b) => b.difference - a.difference);

  return {
    shared,
    onlyFirst,
    onlySecond,
    /** Frequency similarity over the shared combos, 0 to 1. Not accuracy, not EV (BR-5). */
    similarity: shared === 0 ? null : 1 - totalApart / shared,
    actions: list.map((action, i) => ({
      action,
      first: shared === 0 ? null : totalFirst[i]! / shared,
      second: shared === 0 ? null : totalSecond[i]! / shared,
    })),
    differences,
  };
}
