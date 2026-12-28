import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { combosOf, handClassOf, isCombo, isHandClass } from "../core/ranges/hands";
import { boardCards, type RangeWeights, type Ranges, type SolveForm } from "./solve-request";

// The poker value net (checkpoint v0.4): an approximation of the solver on river spots. It is not a
// solver and not GTO; every screen that shows its numbers must say so.

export const N_COMBOS = 1326;
const MAX_BETS = 4;
const MODEL_RANKS = "23456789TJQKA";
const MODEL_SUITS = "cdhs";
const CARD = /^[2-9TJQKA][cdhs]$/;

export interface ValueNetSpot {
  board: string[];
  pot: number;
  stacks_effective: number;
  /** Fractions of the pot. */
  bet_sizes: number[];
  range_oop: number[];
  range_ip: number[];
}

/** Values per combo, fractions of the pot; ignore combos whose range weight is 0. */
export interface ValueNetPrediction {
  cfv_oop: number[];
  cfv_ip: number[];
}

export interface ValueNetStatus {
  path: string | null;
  sha256: string | null;
  version: string;
  street: string;
  warning: string;
}

export interface ValueNetClient {
  /** Null outside the desktop app. */
  status(): Promise<ValueNetStatus | null>;
  predict(spot: ValueNetSpot): Promise<ValueNetPrediction>;
}

const cardIndex = (card: string) => MODEL_RANKS.indexOf(card[0]!) * 4 + MODEL_SUITS.indexOf(card[1]!);

/** index = hi*(hi-1)/2 + lo over card index rank*4+suit (model spec 1.0); either card order. */
export function comboIndex(combo: string): number {
  const a = cardIndex(combo.slice(0, 2));
  const b = cardIndex(combo.slice(2, 4));
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi * (hi - 1)) / 2 + lo;
}

/** Name of every combo index, built from the model's own ordering. */
const COMBO_NAMES: string[] = (() => {
  const names = new Array<string>(N_COMBOS);
  const cards = [...Array(52).keys()].map((i) => MODEL_RANKS[i >> 2]! + MODEL_SUITS[i & 3]!);
  for (let hi = 1; hi < 52; hi++) {
    for (let lo = 0; lo < hi; lo++) names[(hi * (hi - 1)) / 2 + lo] = cards[hi]! + cards[lo]!;
  }
  return names;
})();

function toVector(weights: RangeWeights, board: Set<string>): number[] {
  const vector = new Array<number>(N_COMBOS).fill(0);
  for (const [hand, weight] of Object.entries(weights)) {
    const combos = isHandClass(hand) ? combosOf(hand) : isCombo(hand) ? [hand] : [];
    for (const combo of combos) {
      if (board.has(combo.slice(0, 2)) || board.has(combo.slice(2, 4))) continue;
      vector[comboIndex(combo)] = weight;
    }
  }
  return vector;
}

/** The river spot of the Analyze form. Throws, in words for the person, when the model cannot take it. */
export function spotFromForm(form: SolveForm, ranges: Ranges): ValueNetSpot {
  const board = boardCards(form.board);
  if (board.length !== 5 || !board.every((card) => CARD.test(card))) {
    throw new Error("The value net needs a river board: five cards such as As 7d 2c Th 4s.");
  }
  if (new Set(board).size !== 5) throw new Error("The board repeats a card.");
  const pot = Number(form.pot);
  const stack = Number(form.stack);
  if (!(pot > 0) || !(stack >= 0)) throw new Error("Pot must be above 0 and stack 0 or more.");
  const bets = form.bets
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map(Number);
  if (bets.length > MAX_BETS) throw new Error(`The value net takes at most ${MAX_BETS} bet sizes.`);
  if (!bets.every((bet) => Number.isFinite(bet) && bet > 0)) {
    throw new Error("Bet sizes must be percentages above 0.");
  }
  const blocked = new Set(board);
  const range_oop = toVector(ranges.oop, blocked);
  const range_ip = toVector(ranges.ip, blocked);
  if (!range_oop.some((w) => w > 0) || !range_ip.some((w) => w > 0)) {
    throw new Error("Choose a range for each player; combos that use a board card do not count.");
  }
  return {
    board,
    pot,
    stacks_effective: stack,
    bet_sizes: bets.map((bet) => Math.round(bet * 1e4) / 1e6),
    range_oop,
    range_ip,
  };
}

export interface PlayerValues {
  /** Range-weighted average, fraction of the pot. */
  average: number;
  /** By hand class, best first. */
  hands: { hand: string; value: number; weight: number }[];
}

export interface ValueSummary {
  oop: PlayerValues;
  ip: PlayerValues;
}

function summarize(weights: number[], values: number[]): PlayerValues {
  const byHand = new Map<string, { sum: number; weight: number }>();
  let total = 0;
  let sum = 0;
  weights.forEach((weight, index) => {
    if (weight <= 0) return;
    const value = values[index] ?? 0;
    total += weight;
    sum += weight * value;
    const hand = handClassOf(COMBO_NAMES[index]!);
    const entry = byHand.get(hand) ?? { sum: 0, weight: 0 };
    entry.sum += weight * value;
    entry.weight += weight;
    byHand.set(hand, entry);
  });
  return {
    average: total > 0 ? sum / total : 0,
    hands: [...byHand]
      .map(([hand, entry]) => ({ hand, value: entry.sum / entry.weight, weight: entry.weight }))
      .sort((a, b) => b.value - a.value),
  };
}

export function summarizePrediction(spot: ValueNetSpot, prediction: ValueNetPrediction): ValueSummary {
  return {
    oop: summarize(spot.range_oop, prediction.cfv_oop),
    ip: summarize(spot.range_ip, prediction.cfv_ip),
  };
}

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

const isNumbers = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length === N_COMBOS &&
  value.every((n) => typeof n === "number" && Number.isFinite(n));

/** The model through the desktop shell. Pass undefined outside it. */
export function createValueNetClient(invoke: Invoke | undefined): ValueNetClient {
  return {
    async status() {
      if (!invoke) return null;
      return (await invoke("value_net_status")) as ValueNetStatus;
    },
    async predict(spot) {
      if (!invoke) throw new Error("The value net runs only in the desktop app.");
      const out = (await invoke("value_net_predict", { spot })) as Partial<ValueNetPrediction> | null;
      if (!out || !isNumbers(out.cfv_oop) || !isNumbers(out.cfv_ip)) {
        throw new Error("Invalid value net output from the desktop shell");
      }
      return { cfv_oop: out.cfv_oop, cfv_ip: out.cfv_ip };
    },
  };
}

export const valueNetClient: ValueNetClient = createValueNetClient(
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window ? tauriInvoke : undefined,
);
