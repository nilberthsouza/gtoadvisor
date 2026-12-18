// The preflop betting line of a 6-max, 100 bb table: who acts, what they may do, what they did.

import type { Action } from "./strategy";

export const SEATS = ["UTG", "HJ", "CO", "BTN", "SB", "BB"] as const;
export type Seat = (typeof SEATS)[number];
export const STACK_BB = 100;

export type Choice = "fold" | "call" | "raise";

export interface Step {
  seat: Seat;
  actions: Action[];
  /** Stack behind before acting. */
  stack: number;
  /** Raises made before this decision: 0 unopened, 1 facing an open, and so on. */
  raises: number;
  /** Who made the last raise. */
  aggressor: Seat | null;
  chosen: Choice | null;
}

const BLINDS: Partial<Record<Seat, number>> = { SB: 0.5, BB: 1 };

function raiseSize(seat: Seat, raises: number): number {
  const blind = seat === "SB" || seat === "BB";
  if (raises === 0) return seat === "SB" ? 3 : 2.5;
  if (raises === 1) return blind ? 11 : 8;
  return 22;
}

/** Replays the choices. The last step is the pending one unless the betting is closed. */
export function walkLine(choices: readonly Choice[]): Step[] {
  return replay(choices).steps;
}

/** Who sees the flop, or null while the betting is open or when everyone else folded. */
export function toFlop(choices: readonly Choice[]) {
  const { steps, folded, put } = replay(choices);
  const seats = SEATS.filter((seat) => !folded.has(seat));
  if (steps.at(-1)?.chosen === null || seats.length < 2) return null;
  const pot = [...put.values()].reduce((sum, chips) => sum + chips, 0);
  return { seats, pot, stack: STACK_BB - put.get(seats[0]!)! };
}

function replay(choices: readonly Choice[]) {
  const put = new Map<Seat, number>(SEATS.map((seat) => [seat, BLINDS[seat] ?? 0]));
  const folded = new Set<Seat>();
  const steps: Step[] = [];
  let queue: Seat[] = [...SEATS];
  let raises = 0;
  let toCall = 1;
  let aggressor: Seat | null = null;

  // With one player left the pot is theirs.
  while (queue.length > 0 && folded.size < SEATS.length - 1) {
    const seat = queue.shift()!;
    // The big blind of an unraised pot has nothing to decide here.
    if (seat === "BB" && raises === 0) break;
    const actions: Action[] = [{ id: "fold", kind: "fold" }];
    if (raises > 0) actions.push({ id: "call", kind: "call" });
    // No 5-bet: from there on it is all-in territory, which these samples leave out.
    if (raises < 3) actions.push({ id: "raise", kind: "raise", sizeBb: raiseSize(seat, raises) });
    const chosen = choices[steps.length] ?? null;
    steps.push({ seat, actions, stack: STACK_BB - put.get(seat)!, raises, aggressor, chosen });
    if (chosen === null) break;

    if (chosen === "fold") folded.add(seat);
    else if (chosen === "call") put.set(seat, toCall);
    else {
      toCall = raiseSize(seat, raises);
      put.set(seat, toCall);
      raises += 1;
      aggressor = seat;
      const at = SEATS.indexOf(seat);
      queue = [...SEATS.slice(at + 1), ...SEATS.slice(0, at)].filter((s) => !folded.has(s));
    }
  }
  return { steps, folded, put };
}
