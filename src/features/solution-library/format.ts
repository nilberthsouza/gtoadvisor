import type { GameType, SolutionSummary } from "../../database/solutions";

export const NOT_SET = "Not set";

export const GAME_LABELS: Record<GameType, string> = {
  cash: "Cash",
  mtt: "Tournament",
  spin: "Spin",
  other: "Other",
};

export const statusLabel = (status: string) => status.charAt(0).toUpperCase() + status.slice(1);
export const playersLabel = (size: number) => (size === 2 ? "Heads-up" : `${size}-max`);
export const bb = (value: number) => `${value} bb`;
export const percent = (value: number) => `${value}%`;
export const times = (value: number) => `${value}x`;

/** An unspecified value is never shown as zero (BR-4). */
export function show<T>(value: T | null, format: (value: T) => string): string {
  return value === null ? NOT_SET : format(value);
}

export const yesNo = (value: boolean) => (value ? "Yes" : "No");

export function rake({ rakePercent, rakeCapBb }: SolutionSummary): string {
  if (rakePercent === null) return NOT_SET;
  if (rakePercent === 0) return "No rake";
  const cap = rakeCapBb === null ? "" : ` (cap ${bb(rakeCapBb)})`;
  return `${percent(rakePercent)}${cap}`;
}
