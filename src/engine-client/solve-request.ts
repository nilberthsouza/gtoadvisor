// Builds the engine's postflop solve request from the values of the form. Nothing is left to the
// engine's defaults: every field the contract asks for is written (docs/ENGINE_INTEGRATION.md).
// Presets mirror the engine's own (`gtoadvisor-engine preset`): button against big blind.

import type { Strategy } from "../core/ranges/strategy";
import type { BatchItem } from "./messages";
import { isCombo, isHandClass } from "../core/ranges/hands";

export const SIZINGS = ["small", "standard", "large", "geometric"] as const;
export type Sizing = (typeof SIZINGS)[number];
export const POT_TYPES = ["srp", "3bet", "4bet"] as const;
export type PotType = (typeof POT_TYPES)[number];

export const BATCH_MODES = ["none", "boards", "stacks", "rake"] as const;
export type BatchMode = (typeof BATCH_MODES)[number];
export const BATCH_MODE_NAMES: Record<BatchMode, string> = {
  none: "A single spot",
  boards: "A list of boards",
  stacks: "Sweep the effective stack",
  rake: "Sweep the rake",
};
export const MAX_BATCH = 200;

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
  /** Solve a set of boards, or the same spot with one value swept. */
  batchMode: BatchMode;
  /** Boards, one per line (3 to 5 cards each); or values separated by commas for a sweep. */
  batchValues: string;
  /** Ask for EV on the first decisions, so saved runs can be compared on EV. */
  reportEv: boolean;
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
  batchMode: "none",
  batchValues: "",
  reportEv: true,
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

function boardErrors(cards: string[], name: string): string[] {
  if (![3, 4, 5].includes(cards.length)) {
    return [`${name} needs 3 cards (flop), 4 (turn) or 5 (river).`];
  }
  if (!cards.every((card) => CARD.test(card))) {
    return [
      `A card of ${name.toLowerCase()} is two characters, rank then suit, such as As or 7d.`,
    ];
  }
  if (new Set(cards).size !== cards.length)
    return [`A card appears twice in ${name.toLowerCase()}.`];
  return [];
}

/** The boards of a batch, one per line. */
export const batchBoards = (text: string): string[][] =>
  text
    .split("\n")
    .map(boardCards)
    .filter((cards) => cards.length > 0);

function batchBoardErrors(form: SolveForm): string[] {
  const boards = batchBoards(form.batchValues);
  if (boards.length === 0) return ["List at least one board, one per line."];
  if (boards.length > MAX_BATCH)
    return [`A batch has at most ${MAX_BATCH} items.`];
  const errors = boards.flatMap((cards, i) =>
    boardErrors(cards, `Board ${i + 1}`),
  );
  if (errors.length === 0 && new Set(boards.map((b) => b.length)).size > 1) {
    errors.push("Every board of a batch has the same number of cards.");
  }
  return errors;
}

const CARD = /^[AKQJT98765432][shdc]$/;

function numbers(text: string, allowZero = false): number[] | null {
  const parts = text.split(",").map((part) => part.trim());
  const values = parts.map((part) => (part === "" ? NaN : Number(part)));
  return values.length > 0 &&
    values.every((v) => Number.isFinite(v) && (allowZero ? v >= 0 : v > 0))
    ? values
    : null;
}

export const boardCards = (text: string): string[] =>
  text.split(/\s+/).filter(Boolean);

/** Why the form cannot be sent yet, in words for the person filling it. */
export function validateForm(form: SolveForm, ranges?: Ranges): string[] {
  const errors: string[] = [];
  if (form.batchMode === "boards") {
    errors.push(...batchBoardErrors(form));
  } else {
    errors.push(...boardErrors(boardCards(form.board), "The board"));
  }
  if (form.batchMode === "stacks" || form.batchMode === "rake") {
    const values = numbers(form.batchValues, form.batchMode === "rake");
    const rakeTooHigh =
      form.batchMode === "rake" && values?.some((v) => v > 100);
    if (!values || rakeTooHigh) {
      errors.push(
        form.batchMode === "stacks"
          ? "The stacks to sweep are numbers above 0 separated by commas, such as 40, 60, 100."
          : "The rake values to sweep are percentages from 0 to 100 separated by commas, such as 0, 2.5, 5.",
      );
    } else if (values.length > MAX_BATCH) {
      errors.push(`A batch has at most ${MAX_BATCH} items.`);
    }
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

/**
 * The nodes whose strategy and EV the engine reports: the first decision, and the answers to each
 * way the first player can act (check, or each bet size). Without `nodes` the engine lists every
 * decision of the street without EV; with them it lists only these, so the choice is the user's.
 */
export function evNodes(form: SolveForm): { path: string[]; ev: boolean }[] {
  const pot = Number(form.pot);
  const bets = (numbers(form.bets) ?? []).map(
    (percent) =>
      `bet:${round(Math.round(((pot * percent) / 100) * 1000) / 1000, 3)}`,
  );
  return [[], ["check"], ...bets.map((bet) => [bet])].map((path) => ({
    path,
    ev: true,
  }));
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
  const listed =
    form.batchMode === "boards" ? batchBoards(form.batchValues) : [];
  // A batch of boards carries them in `batch`; the single board stays empty. A dry run examines
  // one spot, so it takes the first board of the list.
  const board = listed.length > 0 ? listed[0]! : boardCards(form.board);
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
    board: listed.length > 0 && !dryRun ? [] : board,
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
    if (form.batchMode === "boards")
      configuration.batch = { boards: { list: listed } };
    if (form.batchMode === "stacks") {
      configuration.batch = {
        sweep: { effective_stack: numbers(form.batchValues)! },
      };
    }
    if (form.batchMode === "rake") {
      configuration.batch = {
        sweep: { rake_percent: numbers(form.batchValues, true)! },
      };
    }
    configuration.iterations = Number(form.iterations);
    configuration.seed = Number(form.seed);
    if (form.reportEv) configuration.nodes = evNodes(form);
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

/** What distinguishes one item of a batch, for naming a saved run. */
export function itemLabel(item: BatchItem): string {
  if (item.board) return item.board.join(" ");
  if (item.parameter === "effective_stack")
    return `${String(item.value)} bb deep`;
  if (item.parameter === "rake_percent") return `${String(item.value)}% rake`;
  return `${item.parameter ?? "item"} ${String(item.value)}`;
}

/** The request that made one item of a batch, as a single solve: the saved run can be run again. */
export function itemRequest(
  request: Record<string, unknown>,
  item: BatchItem | undefined,
): Record<string, unknown> {
  if (!item) return request;
  const copy = structuredClone(request) as {
    game: { effective_stack: number; rake: { percent: number } };
    configuration: Record<string, unknown>;
  };
  delete copy.configuration.batch;
  if (item.board) copy.configuration.board = item.board;
  if (item.parameter === "effective_stack")
    copy.game.effective_stack = Number(item.value);
  if (item.parameter === "rake_percent")
    copy.game.rake.percent = Number(item.value);
  return copy;
}
