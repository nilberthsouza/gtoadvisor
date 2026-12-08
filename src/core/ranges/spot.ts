/** Preflop seats, first to act first. Mirrors the database (migration 0003). */
export const POSITIONS = [
  "UTG",
  "UTG+1",
  "UTG+2",
  "LJ",
  "HJ",
  "CO",
  "BTN",
  "SB",
  "BB",
] as const;
export type Position = (typeof POSITIONS)[number];

/** Where a strategy applies. `null` means not specified, so it matches no filter. */
export interface Spot {
  position: Position | null;
  stackBb: number | null;
}

export const describeSpot = ({ position, stackBb }: Spot) =>
  [position, stackBb === null ? null : `${stackBb} bb`].filter(Boolean).join(" · ");
