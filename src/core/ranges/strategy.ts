// A strategy gives, per hand class or combo, how often each action is taken. A hand that is
// absent has no data, which is not the same as a frequency of zero (BR-4).

import {
  combosOf,
  HAND_CLASSES,
  handClassOf,
  isCombo,
  isHandClass,
  TOTAL_COMBOS,
  type Combo,
  type HandClass,
} from "./hands";

export const ACTION_KINDS = ["fold", "check", "call", "bet", "raise", "allin"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export interface Action {
  id: string;
  kind: ActionKind;
  /** Total size in big blinds. Required for bet and raise. */
  sizeBb?: number;
}

/** One entry per action of the strategy, adding up to 1. */
export type Frequencies = Record<string, number>;

export interface Strategy {
  actions: Action[];
  /** Keyed by hand class or combo; a combo entry overrides its class. */
  hands: Partial<Record<HandClass | Combo, Frequencies>>;
}

export type ParseResult = { ok: true; strategy: Strategy } | { ok: false; errors: string[] };

/** Accepted distance from 100%, for rounded input such as three times 33.3%. */
const TOLERANCE = 0.001 + 1e-9;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseActions(value: unknown, errors: string[]): Action[] {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push("A strategy needs at least one action");
    return [];
  }
  const actions: Action[] = [];
  for (const item of value) {
    if (!isObject(item) || typeof item.id !== "string" || item.id === "") {
      errors.push("Every action needs an id");
      continue;
    }
    const { id, sizeBb } = item;
    const kind = ACTION_KINDS.find((k) => k === item.kind);
    if (!kind) {
      errors.push(`Action ${id}: unknown kind`);
      continue;
    }
    if (actions.some((a) => a.id === id)) errors.push(`Action ${id} is repeated`);
    const sized = typeof sizeBb === "number" && Number.isFinite(sizeBb) && sizeBb > 0;
    const sizeRequired = kind === "bet" || kind === "raise";
    if (!sized && (sizeRequired || sizeBb !== undefined)) {
      errors.push(`Action ${id}: size must be a positive number of big blinds`);
    }
    actions.push(sized ? { id, kind, sizeBb } : { id, kind });
  }
  return actions;
}

/** Returns the entry normalized to exactly 1, or null after reporting why not. */
function parseEntry(
  hand: string,
  value: unknown,
  actions: Action[],
  errors: string[],
): Frequencies | null {
  if (!isObject(value)) {
    errors.push(`${hand}: frequencies must be an object`);
    return null;
  }
  const unknown = Object.keys(value).find((id) => !actions.some((a) => a.id === id));
  if (unknown !== undefined) {
    errors.push(`${hand}: unknown action ${unknown}`);
    return null;
  }
  const given = actions.map(({ id }) => [id, value[id] === undefined ? 0 : value[id]] as const);
  if (!given.every(([, f]) => typeof f === "number" && f >= 0 && f <= 1)) {
    errors.push(`${hand}: each frequency must be between 0 and 1`);
    return null;
  }
  const total = given.reduce((sum, [, f]) => sum + (f as number), 0);
  if (Math.abs(total - 1) > TOLERANCE) {
    errors.push(`${hand}: frequencies add up to ${+(total * 100).toFixed(2)}%, not 100%`);
    return null;
  }
  return Object.fromEntries(given.map(([id, f]) => [id, (f as number) / total]));
}

/** Validates untrusted data (imports, AI output, storage) and normalizes it. */
export function parseStrategy(value: unknown): ParseResult {
  if (!isObject(value)) return { ok: false, errors: ["A strategy must be an object"] };
  const errors: string[] = [];
  const actions = parseActions(value.actions, errors);
  if (errors.length > 0) return { ok: false, errors };
  if (!isObject(value.hands)) return { ok: false, errors: ["A strategy needs a hands object"] };

  const hands: Strategy["hands"] = {};
  for (const [hand, entry] of Object.entries(value.hands)) {
    if (!isHandClass(hand) && !isCombo(hand)) {
      errors.push(`Unknown hand ${hand}`);
      continue;
    }
    const frequencies = parseEntry(hand, entry, actions, errors);
    if (frequencies) hands[hand] = frequencies;
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, strategy: { actions, hands } };
}

export function frequenciesFor(strategy: Strategy, combo: Combo): Frequencies | null {
  return strategy.hands[combo] ?? strategy.hands[handClassOf(combo)] ?? null;
}

/** Combos taking each action, over the combos that have data. */
function addUp(strategy: Strategy, combos: readonly Combo[]) {
  const sums = strategy.actions.map(() => 0);
  let known = 0;
  for (const combo of combos) {
    const frequencies = frequenciesFor(strategy, combo);
    if (!frequencies) continue;
    known += 1;
    strategy.actions.forEach((action, i) => {
      sums[i]! += frequencies[action.id] ?? 0;
    });
  }
  return { sums, known };
}

export function summarizeHand(strategy: Strategy, hand: HandClass) {
  const combos = combosOf(hand);
  const { sums, known } = addUp(strategy, combos);
  const frequencies: Frequencies | null =
    known === 0
      ? null
      : Object.fromEntries(strategy.actions.map((action, i) => [action.id, sums[i]! / known]));
  return { hand, combos: combos.length, known, frequencies };
}

export function summarizeRange(strategy: Strategy) {
  const { sums, known } = addUp(strategy, HAND_CLASSES.flatMap(combosOf));
  return {
    known,
    missing: TOTAL_COMBOS - known,
    actions: strategy.actions.map((action, i) => ({
      action,
      combos: sums[i]!,
      share: known === 0 ? null : sums[i]! / known,
    })),
  };
}
