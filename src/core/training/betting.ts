// Heads-up betting between the hero and one opponent, in big blinds. Sizes of bets and raises are
// the total committed on the street. Chips are conserved: pot plus both stacks never changes.
// Minimum-raise rules are not modelled; a raise only has to exceed the bet it faces.

import type { Action } from "../ranges/strategy";
import type { Card } from "./cards";
import type { Player } from "./provider";

export const STREETS = ["preflop", "flop", "turn", "river"] as const;
export type Street = (typeof STREETS)[number];

const BOARD_SIZE: Record<Street, number> = { preflop: 0, flop: 3, turn: 4, river: 5 };
const EPSILON = 1e-9;

export interface StartNode {
  street: Street;
  /** The cards already on the table at the start. */
  board: readonly Card[];
  /** Everything in the middle, bets of this street included. */
  pot: number;
  stacks: Record<Player, number>;
  /** Committed on the street already. */
  bets?: Record<Player, number>;
  toAct: Player;
  /** Acts first on every later street. */
  oop: Player;
}

export type Over = { kind: "fold"; winner: Player } | { kind: "showdown" };

export interface BetState {
  street: Street;
  /** Start board plus the run-out; fixed before any action, so betting never changes it. */
  fullBoard: readonly Card[];
  pot: number;
  stacks: Record<Player, number>;
  bets: Record<Player, number>;
  toAct: Player;
  oop: Player;
  acted: Record<Player, boolean>;
  path: readonly string[];
  /** Streets whose betting was played, in order. */
  visited: readonly Street[];
  over: Over | null;
}

const other = (player: Player): Player => (player === "hero" ? "villain" : "hero");
const round = (value: number) => Math.round(value * 1e6) / 1e6;

export function createBetState(start: StartNode, fullBoard: readonly Card[]): BetState {
  if (!start.board.every((card, i) => fullBoard[i] === card)) {
    throw new Error("The full board must begin with the start board");
  }
  return {
    street: start.street,
    fullBoard,
    pot: start.pot,
    stacks: { ...start.stacks },
    bets: start.bets ? { ...start.bets } : { hero: 0, villain: 0 },
    toAct: start.toAct,
    oop: start.oop,
    acted: { hero: false, villain: false },
    path: [],
    visited: [start.street],
    over: null,
  };
}

export const boardOf = (state: BetState): Card[] =>
  state.fullBoard.slice(0, state.over?.kind === "showdown" ? 5 : BOARD_SIZE[state.street]);

export const nodePath = (state: BetState) => state.path.join(">");

const facing = (state: BetState, player: Player) => state.bets[other(player)] - state.bets[player];

/** An all-in that cannot raise, or that meets an all-in, is a call. */
const isCallLike = (state: BetState, player: Player) =>
  state.stacks[other(player)] <= EPSILON ||
  state.bets[player] + state.stacks[player] <= state.bets[other(player)] + EPSILON;

export function isLegal(state: BetState, action: Action): boolean {
  if (state.over) return false;
  const player = state.toAct;
  const stack = state.stacks[player];
  const owed = facing(state, player);
  const size = action.sizeBb;
  const reach = stack + state.bets[player];
  switch (action.kind) {
    case "fold":
      return owed > EPSILON;
    case "check":
      return owed <= EPSILON;
    case "call":
      return owed > EPSILON && stack > EPSILON;
    case "bet":
      return (
        owed <= EPSILON &&
        stack > EPSILON &&
        state.stacks[other(player)] > EPSILON &&
        size !== undefined &&
        size > 0 &&
        size <= reach + EPSILON
      );
    case "raise":
      return (
        owed > EPSILON &&
        state.stacks[other(player)] > EPSILON &&
        size !== undefined &&
        size > state.bets[other(player)] + EPSILON &&
        size <= reach + EPSILON
      );
    case "allin":
      return stack > EPSILON;
  }
}

function closeStreet(state: BetState): BetState {
  const next = STREETS[STREETS.indexOf(state.street) + 1];
  if (!next || state.stacks.hero <= EPSILON || state.stacks.villain <= EPSILON) {
    return { ...state, over: { kind: "showdown" } };
  }
  return {
    ...state,
    street: next,
    bets: { hero: 0, villain: 0 },
    acted: { hero: false, villain: false },
    toAct: state.oop,
    visited: [...state.visited, next],
  };
}

/** The player to act takes `action`. Throws when it is not legal there. */
export function applyAction(state: BetState, action: Action): BetState {
  if (!isLegal(state, action)) {
    throw new Error(`Illegal action ${action.id} at "${nodePath(state)}"`);
  }
  const player = state.toAct;
  const opponent = other(player);
  const path = [...state.path, `${state.street}:${player}:${action.id}`];
  const stacks = { ...state.stacks };
  const bets = { ...state.bets };
  let pot = state.pot;

  if (action.kind === "fold") {
    stacks[opponent] = round(stacks[opponent] + pot);
    return { ...state, stacks, pot: 0, path, over: { kind: "fold", winner: opponent } };
  }
  if (action.kind === "check") {
    const acted = { ...state.acted, [player]: true };
    return state.acted[opponent]
      ? closeStreet({ ...state, acted, path })
      : { ...state, acted, path, toAct: opponent };
  }

  const callLike = action.kind === "call" || (action.kind === "allin" && isCallLike(state, player));
  if (callLike) {
    const owed = facing(state, player);
    const paid = Math.min(stacks[player], owed);
    stacks[player] = round(stacks[player] - paid);
    bets[player] = round(bets[player] + paid);
    pot = round(pot + paid);
    if (paid < owed - EPSILON) {
      const excess = round(owed - paid);
      bets[opponent] = round(bets[opponent] - excess);
      stacks[opponent] = round(stacks[opponent] + excess);
      pot = round(pot - excess);
    }
    return closeStreet({ ...state, stacks, bets, pot, path });
  }

  const target = action.kind === "allin" ? bets[player] + stacks[player] : action.sizeBb!;
  const commit = round(target - bets[player]);
  stacks[player] = round(stacks[player] - commit);
  bets[player] = round(target);
  pot = round(pot + commit);
  return {
    ...state,
    stacks,
    bets,
    pot,
    path,
    acted: { ...state.acted, [player]: true, [opponent]: false },
    toAct: opponent,
  };
}
