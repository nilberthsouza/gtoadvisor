// Editing a range: every change produces a new draft, so undo and redo are exact. Drafts work on
// the 1326 combos, which is what makes a lock on a single combo hold against any painting.

import {
  combosOf,
  HAND_CLASSES,
  handKind,
  RANKS,
  SUITS,
  type Combo,
  type HandClass,
} from "./hands";
import { frequenciesFor, type Action, type Frequencies, type Strategy } from "./strategy";

export interface Draft {
  readonly actions: readonly Action[];
  /** A combo that is absent has no data (BR-4). */
  readonly combos: Readonly<Partial<Record<Combo, Frequencies>>>;
  readonly locked: ReadonlySet<Combo>;
}

export interface History {
  readonly past: readonly Draft[];
  readonly present: Draft;
  readonly future: readonly Draft[];
}

const ALL_COMBOS = HAND_CLASSES.flatMap(combosOf);

const same = (actions: readonly Action[], a?: Frequencies, b?: Frequencies) =>
  a === undefined || b === undefined ? a === b : actions.every(({ id }) => a[id] === b[id]);

export function draftFrom(strategy: Strategy): Draft {
  const combos: Partial<Record<Combo, Frequencies>> = {};
  for (const combo of ALL_COMBOS) {
    const frequencies = frequenciesFor(strategy, combo);
    if (frequencies) combos[combo] = frequencies;
  }
  return { actions: strategy.actions, combos, locked: new Set() };
}

/** A class gets one entry when its combos agree; otherwise each combo gets its own. */
export function toStrategy({ actions, combos }: Draft): Strategy {
  const hands: Strategy["hands"] = {};
  for (const hand of HAND_CLASSES) {
    const members = combosOf(hand);
    const first = combos[members[0]!];
    if (first && members.every((combo) => same(actions, combos[combo], first))) {
      hands[hand] = first;
      continue;
    }
    for (const combo of members) {
      const own = combos[combo];
      if (own) hands[combo] = own;
    }
  }
  return { actions: [...actions], hands };
}

/** Normalizes relative weights to 100%. Null when they do not describe a mix of these actions. */
export function mixFrom(
  actions: readonly Action[],
  weights: Readonly<Record<string, number>>,
): Frequencies | null {
  const entries = Object.entries(weights);
  const valid = entries.every(
    ([id, weight]) => actions.some((a) => a.id === id) && Number.isFinite(weight) && weight >= 0,
  );
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  if (!valid || !(total > 0)) return null;
  return Object.fromEntries(actions.map(({ id }) => [id, (weights[id] ?? 0) / total]));
}

export const createHistory = (draft: Draft): History => ({
  past: [],
  present: draft,
  future: [],
});

const commit = ({ past, present }: History, next: Draft): History => ({
  past: [...past, present],
  present: next,
  future: [],
});

/** Sets the combos to `mix`, or back to no data with null. Locked combos are skipped. */
export function paint(
  history: History,
  targets: readonly Combo[],
  mix: Frequencies | null,
): History {
  const { actions, locked } = history.present;
  const changed = targets.filter(
    (combo) =>
      !locked.has(combo) && !same(actions, history.present.combos[combo], mix ?? undefined),
  );
  if (changed.length === 0) return history;
  const combos = { ...history.present.combos };
  for (const combo of changed) {
    if (mix) combos[combo] = { ...mix };
    else delete combos[combo];
  }
  return commit(history, { ...history.present, combos });
}

/** A new action starts at 0% in every painted combo. An id already in use changes nothing. */
export function addAction(history: History, action: Action): History {
  const { present } = history;
  if (present.actions.some(({ id }) => id === action.id)) return history;
  const combos = Object.fromEntries(
    Object.entries(present.combos).map(([combo, frequencies]) => [
      combo,
      { ...frequencies, [action.id]: 0 },
    ]),
  );
  return commit(history, {
    ...present,
    actions: [...present.actions, action],
    combos,
  });
}

export const clearAll = (history: History): History => paint(history, ALL_COMBOS, null);

/**
 * Locking is an undo step like painting: undo reaches a lock before the paintings under it, so a
 * combo is never rewritten while it is locked.
 */
export function setLocked(history: History, targets: readonly Combo[], on: boolean): History {
  const locked = new Set(history.present.locked);
  for (const combo of targets) {
    if (on) locked.add(combo);
    else locked.delete(combo);
  }
  const changed =
    locked.size !== history.present.locked.size ||
    targets.some((combo) => history.present.locked.has(combo) !== locked.has(combo));
  return changed ? commit(history, { ...history.present, locked }) : history;
}

export function undo(history: History): History {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redo(history: History): History {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: rest,
  };
}

// Preflop categories are our own definitions; the reference does not list any.
const BROADWAY: readonly string[] = RANKS.slice(0, 5);
const CATEGORIES = {
  pairs: (hand: HandClass) => handKind(hand) === "pair",
  suited: (hand: HandClass) => handKind(hand) === "suited",
  offsuit: (hand: HandClass) => handKind(hand) === "offsuit",
  /** Both cards ten or higher, pairs included. */
  broadway: (hand: HandClass) => BROADWAY.includes(hand[0]!) && BROADWAY.includes(hand[1]!),
  /** At least one ace. */
  aces: (hand: HandClass) => hand.startsWith("A"),
  /** Adjacent ranks of one suit, AKs down to 32s. */
  suitedConnectors: (hand: HandClass) =>
    handKind(hand) === "suited" &&
    RANKS.indexOf(hand[1] as (typeof RANKS)[number]) ===
      RANKS.indexOf(hand[0] as (typeof RANKS)[number]) + 1,
};

export type Category = keyof typeof CATEGORIES;

export const categoryCombos = (category: Category): Combo[] =>
  HAND_CLASSES.filter(CATEGORIES[category]).flatMap(combosOf);

/** Keeps the combos whose two cards are of the chosen suits. No suit chosen means all. */
export function withSuits(
  combos: readonly Combo[],
  suits: readonly (typeof SUITS)[number][],
): Combo[] {
  if (suits.length === 0) return [...combos];
  const chosen: readonly string[] = suits;
  return combos.filter((combo) => chosen.includes(combo[1]!) && chosen.includes(combo[3]!));
}
