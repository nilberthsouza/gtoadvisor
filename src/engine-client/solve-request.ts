// Builds the engine's postflop solve request from the values of the form. Nothing is left to the
// engine's defaults: every field the contract asks for is written (docs/ENGINE_INTEGRATION.md).
// Presets mirror the engine's own (`gtoadvisor-engine preset`): button against big blind.

import type { Strategy } from "../core/ranges/strategy";
import { isCombo, isHandClass } from "../core/ranges/hands";

export const SIZINGS = ["small", "standard", "large", "geometric"] as const;
export type Sizing = (typeof SIZINGS)[number];
export const POT_TYPES = ["srp", "3bet", "4bet"] as const;
export type PotType = (typeof POT_TYPES)[number];

export const SIZING_NAMES: Record<Sizing, string> = {
  small: "Small",
  standard: "Standard",
  large: "Large",
  geometric: "Geometric (all-in by the river)",
};
export const POT_TYPE_NAMES: Record<PotType, string> = {
  srp: "Single-raised pot",
  "3bet": "3-bet pot",
  "4bet": "4-bet pot",
};

/** Raise-to size in bb that makes each pot type. */
const RAISE_TO: Record<PotType, number> = { srp: 2.5, "3bet": 8, "4bet": 22 };

export interface Preset {
  pot: number;
  stack: number;
  /** Bet sizes as fractions of the pot, and raise sizes as multiples of the bet faced. */
  bets: number[];
  raises: number[];
  previousAggressor: "oop" | "ip";
}

const round = (value: number, digits = 4) => Number(value.toFixed(digits));

export function presetValues(
  sizing: Sizing,
  potType: PotType,
  depthBb: number,
): Preset {
  const raiseTo = RAISE_TO[potType];
  if (!(depthBb > raiseTo)) {
    throw new Error(`${POT_TYPE_NAMES[potType]} needs more than ${raiseTo} bb`);
  }
  // Both players put in the last raise; the small blind's half blind is dead money.
  const pot = 2 * raiseTo + 0.5;
  const stack = depthBb - raiseTo;
  const previousAggressor = potType === "3bet" ? "oop" : "ip";
  switch (sizing) {
    case "small":
      return { pot, stack, bets: [0.33], raises: [2.5], previousAggressor };
    case "standard":
      return { pot, stack, bets: [0.33, 0.75], raises: [3], previousAggressor };
    case "large":
      return {
        pot,
        stack,
        bets: [0.75, 1.25],
        raises: [3.5],
        previousAggressor,
      };
    case "geometric": {
      const growth = (2 * stack + pot) / pot;
      const fraction = round((growth ** (1 / 3) - 1) / 2);
      return {
        pot,
        stack,
        bets: [fraction],
        raises: [fraction],
        previousAggressor,
      };
    }
  }
}

/** The text fields of the form; numbers are kept as typed until they are validated. */
export interface SolveForm {
  /** Cards separated by spaces: three for a flop, four for a turn, five for a river. */
  board: string;
  sizing: Sizing;
  potType: PotType;
  depth: string;
  pot: string;
  stack: string;
  /** Bet sizes in percent of the pot, separated by commas. */
  bets: string;
  /** Raise sizes as multiples of the bet faced, separated by commas. */
  raises: string;
  maxAggressions: string;
  /** Rake in percent; 0 for none. */
  rake: string;
  iterations: string;
  seed: string;
  /** Target exploitability in percent of the pot; empty for none. */
  target: string;
  memoryMb: string;
}

export function formFromPreset(
  sizing: Sizing,
  potType: PotType,
  depth: number,
): Partial<SolveForm> {
  const preset = presetValues(sizing, potType, depth);
  return {
    sizing,
    potType,
    depth: String(depth),
    pot: String(preset.pot),
    stack: String(preset.stack),
    bets: preset.bets.map((f) => String(round(f * 100, 2))).join(", "),
    raises: preset.raises.join(", "),
  };
}

export const DEFAULT_FORM: SolveForm = {
  board: "",
  maxAggressions: "3",
  rake: "0",
  iterations: "1000",
  seed: "1",
  target: "0.5",
  memoryMb: "2000",
  ...(formFromPreset("standard", "srp", 100) as Pick<
    SolveForm,
    "sizing" | "potType" | "depth" | "pot" | "stack" | "bets" | "raises"
  >),
};

export type RangeWeights = Record<string, number>;
export interface Ranges {
  oop: RangeWeights;
  ip: RangeWeights;
}

/** A saved range as engine weights: how often each hand takes any action but fold. */
export function rangeWeights(strategy: Strategy): RangeWeights {
  const folds = new Set(
    strategy.actions.filter((a) => a.kind === "fold").map((a) => a.id),
  );
  const weights: RangeWeights = {};
  for (const [hand, frequencies] of Object.entries(strategy.hands)) {
    if (!frequencies || !(isHandClass(hand) || isCombo(hand))) continue;
    let weight = 0;
    for (const [action, frequency] of Object.entries(frequencies)) {
      if (!folds.has(action)) weight += frequency;
    }
    weight = round(Math.min(1, weight), 6);
    if (weight > 0) weights[hand] = weight;
  }
  return weights;
}

const CARD = /^[AKQJT98765432][shdc]$/;

function numbers(text: string): number[] | null {
  const parts = text.split(",").map((part) => part.trim());
  const values = parts.map((part) => (part === "" ? NaN : Number(part)));
  return values.length > 0 && values.every((v) => Number.isFinite(v) && v > 0)
    ? values
    : null;
}

export const boardCards = (text: string): string[] =>
  text.split(/\s+/).filter(Boolean);

/** Why the form cannot be sent yet, in words for the person filling it. */
export function validateForm(form: SolveForm, ranges?: Ranges): string[] {
  const errors: string[] = [];
  const board = boardCards(form.board);
  if (![3, 4, 5].includes(board.length)) {
    errors.push("The board needs 3 cards (flop), 4 (turn) or 5 (river).");
  } else if (!board.every((card) => CARD.test(card))) {
    errors.push(
      "A board card is two characters, rank then suit, such as As or 7d.",
    );
  } else if (new Set(board).size !== board.length) {
    errors.push("A card appears twice on the board.");
  }
  const positive = (name: string, value: string) =>
    Number.isFinite(Number(value)) && value.trim() !== "" && Number(value) > 0
      ? null
      : `${name} must be a number above 0.`;
  const whole = (name: string, value: string) =>
    /^\d+$/.test(value.trim()) && Number(value) >= 1
      ? null
      : `${name} must be a whole number, 1 or more.`;
  errors.push(
    ...[
      positive("The pot", form.pot),
      positive("The stack", form.stack),
      whole("Iterations", form.iterations),
      whole("Max aggressions", form.maxAggressions),
      whole("Memory budget", form.memoryMb),
      /^\d+$/.test(form.seed.trim())
        ? null
        : "The seed must be a whole number, 0 or more.",
    ].filter((e): e is string => e !== null),
  );
  if (form.target.trim() !== "" && positive("The target", form.target)) {
    errors.push(
      "The target exploitability must be a number above 0, or empty.",
    );
  }
  if (
    !(Number(form.rake) >= 0 && Number(form.rake) < 100) ||
    form.rake.trim() === ""
  ) {
    errors.push("The rake is a percentage from 0 to below 100.");
  }
  if (!numbers(form.bets))
    errors.push("Bet sizes are percentages of the pot, such as 33, 75.");
  if (!numbers(form.raises))
    errors.push("Raise sizes are multiples, such as 3.");
  if (ranges) {
    if (Object.keys(ranges.oop).length === 0)
      errors.push("Choose an OOP range.");
    if (Object.keys(ranges.ip).length === 0) errors.push("Choose an IP range.");
  }
  return errors;
}

/** Aggression depth 0 is a bet, depth 1 a raise; sizes beyond are the last set. */
function betting(form: SolveForm) {
  return {
    sizes: [
      numbers(form.bets)!.map((percent) => ({
        pot_fraction: round(percent / 100, 6),
      })),
      numbers(form.raises)!.map((multiple) => ({ multiple })),
    ],
    max_aggressions: Number(form.maxAggressions),
    always_all_in: false,
    all_in_stack_fraction: 0.67,
  };
}

export function buildRequest(
  form: SolveForm,
  ranges: Ranges,
  { dryRun = false }: { dryRun?: boolean } = {},
): Record<string, unknown> {
  const errors = validateForm(form, ranges);
  if (errors.length > 0) throw new Error(errors.join(" "));
  const board = boardCards(form.board);
  const street = (["flop", "turn", "river"] as const)[board.length - 3]!;
  const streets = Array.from({ length: 6 - board.length }, () => ({
    oop: betting(form),
    ip: betting(form),
    allow_donk: true,
    merge_tolerance: 0.1,
    all_in_below_spr: null,
  }));
  const aggressor = form.potType === "3bet" ? "oop" : "ip";
  const configuration: Record<string, unknown> = {
    street,
    board,
    oop_position: "BB",
    ip_position: "BTN",
    previous_aggressor: aggressor,
    streets,
    ranges,
    max_nodes: 2_000_000,
    memory_budget_mb: Number(form.memoryMb),
  };
  if (dryRun) {
    configuration.dry_run = true;
  } else {
    configuration.iterations = Number(form.iterations);
    configuration.seed = Number(form.seed);
    if (form.target.trim() !== "") {
      configuration.target_exploitability_percent_pot = Number(form.target);
    }
  }
  return {
    schema_version: "1.0",
    operation: "solve",
    game: {
      variant: "NLHE",
      format: "cash",
      players: 2,
      pot: Number(form.pot),
      effective_stack: Number(form.stack),
      rake: { percent: Number(form.rake), cap: null },
    },
    configuration,
  };
}
