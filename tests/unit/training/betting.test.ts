import { describe, expect, it } from "vitest";
import type { Action } from "../../../src/core/ranges/strategy";
import {
  applyAction,
  boardOf,
  createBetState,
  isLegal,
  nodePath,
  type BetState,
  type StartNode,
} from "../../../src/core/training/betting";

const check: Action = { id: "check", kind: "check" };
const call: Action = { id: "call", kind: "call" };
const fold: Action = { id: "fold", kind: "fold" };
const bet = (sizeBb: number): Action => ({ id: `bet${sizeBb}`, kind: "bet", sizeBb });
const raise = (sizeBb: number): Action => ({ id: `raise${sizeBb}`, kind: "raise", sizeBb });
const allin: Action = { id: "allin", kind: "allin" };

const FULL = ["9s", "7s", "2h", "3d", "Ah"];
const flop = (over: Partial<StartNode> = {}): StartNode => ({
  street: "flop",
  board: ["9s", "7s", "2h"],
  pot: 6.5,
  stacks: { hero: 27, villain: 27 },
  toAct: "villain",
  oop: "villain",
  ...over,
});
const total = (s: BetState) => s.pot + s.stacks.hero + s.stacks.villain;

describe("betting round", () => {
  it("starts with the board of the street and an empty path", () => {
    const s = createBetState(flop(), FULL);
    expect(boardOf(s)).toEqual(["9s", "7s", "2h"]);
    expect(nodePath(s)).toBe("");
    expect(s.toAct).toBe("villain");
  });

  it("moves chips into the pot and passes the turn on a bet", () => {
    const s = applyAction(createBetState(flop(), FULL), bet(3));
    expect(s.stacks.villain).toBe(24);
    expect(s.pot).toBe(9.5);
    expect(s.toAct).toBe("hero");
    expect(nodePath(s)).toBe("flop:villain:bet3");
  });

  it("deals the next street after a call, with the out-of-position player first", () => {
    let s = applyAction(createBetState(flop(), FULL), bet(3));
    s = applyAction(s, call);
    expect(s.street).toBe("turn");
    expect(boardOf(s)).toEqual(["9s", "7s", "2h", "3d"]);
    expect(s.pot).toBe(12.5);
    expect(s.toAct).toBe("villain");
    expect(s.bets).toEqual({ hero: 0, villain: 0 });
  });

  it("goes to the next street after check and check", () => {
    let s = applyAction(createBetState(flop(), FULL), check);
    expect(s.street).toBe("flop");
    s = applyAction(s, check);
    expect(s.street).toBe("turn");
  });

  it("ends in a showdown after the river is called or checked through", () => {
    const river = createBetState(flop({ street: "river", board: FULL }), FULL);
    let s = applyAction(applyAction(river, check), check);
    expect(s.over).toEqual({ kind: "showdown" });
    s = applyAction(applyAction(river, bet(4)), call);
    expect(s.over).toEqual({ kind: "showdown" });
  });

  it("gives the pot to the other player on a fold", () => {
    const s = applyAction(applyAction(createBetState(flop(), FULL), bet(3)), fold);
    expect(s.over).toEqual({ kind: "fold", winner: "villain" });
    expect(s.pot).toBe(0);
    expect(s.stacks.villain).toBe(27 + 6.5);
  });

  it("raises to a total size and lets the bettor answer", () => {
    let s = applyAction(createBetState(flop(), FULL), bet(3));
    s = applyAction(s, raise(9));
    expect(s.stacks.hero).toBe(18);
    expect(s.toAct).toBe("villain");
    s = applyAction(s, call);
    expect(s.street).toBe("turn");
    expect(s.pot).toBe(6.5 + 18);
  });

  it("runs the board out when a player is all in and called", () => {
    const s = applyAction(applyAction(createBetState(flop(), FULL), allin), call);
    expect(s.over).toEqual({ kind: "showdown" });
    expect(boardOf(s)).toEqual(FULL);
    expect(s.pot).toBe(6.5 + 54);
  });

  it("returns the part of a bet that cannot be called", () => {
    const start = flop({ stacks: { hero: 5, villain: 27 } });
    const s = applyAction(applyAction(createBetState(start, FULL), bet(10)), call);
    expect(s.over).toEqual({ kind: "showdown" });
    expect(s.pot).toBe(6.5 + 10);
    expect(s.stacks).toEqual({ hero: 0, villain: 22 });
  });

  it("keeps chips conserved at every step (AT-T8)", () => {
    const start = createBetState(flop(), FULL);
    let s = start;
    for (const action of [bet(3), raise(9), raise(20), call]) {
      s = applyAction(s, action);
      expect(total(s)).toBeCloseTo(total(start));
    }
  });
});

describe("legality", () => {
  const s = createBetState(flop(), FULL);
  const facing = applyAction(s, bet(3));

  it("allows check and bet when nobody has bet, not fold, call or raise", () => {
    expect(isLegal(s, check)).toBe(true);
    expect(isLegal(s, bet(3))).toBe(true);
    expect(isLegal(s, fold)).toBe(false);
    expect(isLegal(s, call)).toBe(false);
    expect(isLegal(s, raise(9))).toBe(false);
  });

  it("allows fold, call and a larger raise when facing a bet", () => {
    expect(isLegal(facing, fold)).toBe(true);
    expect(isLegal(facing, call)).toBe(true);
    expect(isLegal(facing, raise(9))).toBe(true);
    expect(isLegal(facing, raise(3))).toBe(false);
    expect(isLegal(facing, check)).toBe(false);
    expect(isLegal(facing, bet(9))).toBe(false);
  });

  it("refuses sizes beyond the stack", () => {
    expect(isLegal(s, bet(28))).toBe(false);
    expect(isLegal(s, bet(27))).toBe(true);
    expect(isLegal(s, allin)).toBe(true);
  });

  it("throws on an illegal action", () => {
    expect(() => applyAction(s, call)).toThrow(/illegal/i);
  });
});
