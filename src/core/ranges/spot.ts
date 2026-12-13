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

/** Why comparing the two may mislead. A side that says nothing is stated, not assumed (BR-4). */
export function spotWarnings(yours: Spot, reference: Spot): string[] {
  const check = (name: string, mine: string | null, theirs: string | null) => {
    if (mine === theirs) return null;
    if (mine === null) return `${name} not specified for your range; the reference is ${theirs}.`;
    if (theirs === null) return `${name} not specified for the reference; your range is ${mine}.`;
    return `${name} differs: your range is ${mine}, the reference is ${theirs}.`;
  };
  const stack = ({ stackBb }: Spot) => (stackBb === null ? null : `${stackBb} bb`);
  return [
    check("Position", yours.position, reference.position),
    check("Stack", stack(yours), stack(reference)),
  ].filter((warning) => warning !== null);
}
