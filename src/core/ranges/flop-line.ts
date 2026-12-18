// The betting line on the flop: check, one third pot bet, one raise. Turn and river are not modelled.

import { SEATS, type Seat } from "./preflop-line";
import type { Action } from "./strategy";

export type FlopChoice = "check" | "bet" | "fold" | "call" | "raise";

export interface FlopStep {
  seat: Seat;
  actions: Action[];
  stack: number;
  /** 0 when nobody has bet, 1 facing a bet, 2 facing a raise. */
  raises: number;
  chosen: FlopChoice | null;
}

/** Who speaks first after the flop. */
const ORDER: readonly Seat[] = [...SEATS.slice(4), ...SEATS.slice(0, 4)];

const round = (value: number) => Math.round(value * 10) / 10;

export function walkFlop(
  flop: { seats: readonly Seat[]; pot: number; stack: number },
  choices: readonly FlopChoice[],
): FlopStep[] {
  let queue = ORDER.filter((seat) => flop.seats.includes(seat));
  const live = new Set(queue);
  const put = new Map<Seat, number>();
  const bet = Math.min(flop.stack, round(flop.pot / 3));
  const steps: FlopStep[] = [];
  let raises = 0;
  let toCall = 0;

  while (queue.length > 0 && live.size > 1) {
    const seat = queue.shift()!;
    const size = raises === 0 ? bet : Math.min(flop.stack, round(toCall * 3));
    const actions: Action[] =
      raises === 0
        ? [
            { id: "check", kind: "check" },
            { id: "bet", kind: "bet", sizeBb: size },
          ]
        : [
            { id: "fold", kind: "fold" },
            { id: "call", kind: "call" },
            ...(raises === 1 ? [{ id: "raise", kind: "raise", sizeBb: size } as const] : []),
          ];
    const chosen = choices[steps.length] ?? null;
    steps.push({ seat, actions, stack: round(flop.stack - (put.get(seat) ?? 0)), raises, chosen });
    if (chosen === null) break;

    if (chosen === "fold") live.delete(seat);
    else if (chosen === "call") put.set(seat, toCall);
    else if (chosen === "bet" || chosen === "raise") {
      toCall = size;
      put.set(seat, size);
      raises += 1;
      const at = ORDER.indexOf(seat);
      queue = [...ORDER.slice(at + 1), ...ORDER.slice(0, at)].filter((s) => live.has(s));
    }
  }
  return steps;
}
