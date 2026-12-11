// Device-level storage for the training setup and the hand history. It stands in until the
// sessions tables exist in SQLite (issue 18), so nothing here is a source of truth for statistics.

import type { RngMode } from "../../core/training/rng";
import type { Category } from "../../core/training/score";

const SETUP_KEY = "gtoadvisor.training.setup";
const HISTORY_KEY = "gtoadvisor.training.history";
export const HISTORY_LIMIT = 200;

export interface Setup {
  rng: RngMode;
  /** A fixed seed replays the same cards; null draws a new one for each session. */
  seed: number | null;
}

export const DEFAULT_SETUP: Setup = { rng: "off", seed: null };

const MODES: readonly RngMode[] = ["off", "high", "low"];
const CATEGORIES: readonly Category[] = ["best", "good", "wrong", "blunder"];

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function loadSetup(): Setup {
  const value = read(SETUP_KEY) as Partial<Setup> | null;
  if (
    value &&
    MODES.includes(value.rng as RngMode) &&
    (value.seed === null || Number.isSafeInteger(value.seed))
  ) {
    return { rng: value.rng as RngMode, seed: value.seed as number | null };
  }
  return DEFAULT_SETUP;
}

export function saveSetup(setup: Setup): void {
  localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
}

export interface HandRecord {
  session: string;
  hand: number;
  score: number | null;
  label: Category | null;
  decisions: number;
  at: string;
}

function isRecord(value: unknown): value is HandRecord {
  const r = value as HandRecord | null;
  return (
    typeof r === "object" &&
    r !== null &&
    typeof r.session === "string" &&
    Number.isInteger(r.hand) &&
    (r.score === null || typeof r.score === "number") &&
    (r.label === null || CATEGORIES.includes(r.label)) &&
    Number.isInteger(r.decisions) &&
    typeof r.at === "string"
  );
}

export function loadHistory(): HandRecord[] {
  const value = read(HISTORY_KEY);
  return Array.isArray(value) && value.every(isRecord) ? value : [];
}

export function recordHand(record: HandRecord): HandRecord[] {
  const next = [...loadHistory(), record].slice(-HISTORY_LIMIT);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function clearHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
}

/** Hands without a score (no reference data) count as played but not in the average (BR-4). */
export function sessionStats(history: readonly HandRecord[]) {
  const scores = history.map((r) => r.score).filter((s): s is number => s !== null);
  return {
    hands: history.length,
    scored: scores.length,
    average: scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
  };
}
