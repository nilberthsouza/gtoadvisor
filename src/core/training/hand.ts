// One hand as a walk through the betting tree. Everything is immutable: each hero decision returns
// a new hand that remembers the one before it, which is what makes repeating a hand and trying
// another action cheap and exact (TRAINING_UI.md, "Paths").

import { settleShowdown, type ShowdownResult } from "./showdown";
import {
  frequenciesFor,
  type Action,
  type Frequencies,
} from "../ranges/strategy";
import type { Provenance } from "../solutions/provenance";
import {
  applyAction,
  boardOf,
  createBetState,
  isLegal,
  nodePath,
  STREETS,
  type BetState,
  type Street,
  type StartNode,
} from "./betting";
import { comboOf, DECK, type Card } from "./cards";
import type { NodeReference, NodeStrategyProvider, Player } from "./provider";
import { pickAction, rollFor, shuffled, type RngMode } from "./rng";
import {
  decisionScore,
  handLabel,
  handScore,
  scoreCategory,
  type Category,
} from "./score";

export interface HandConfig {
  seed: number;
  handNumber: number;
  start: StartNode;
  provider: NodeStrategyProvider;
  rng: RngMode;
  /** Grouped difficulty: sizes of one kind count together when scoring. */
  grouped?: boolean;
  /** Fixed cards, for tests and for hands chosen by the user. Otherwise dealt from the seed. */
  heroCards?: readonly [Card, Card];
  villainCards?: readonly [Card, Card];
}

export interface Decision {
  path: string;
  street: Street;
  board: Card[];
  pot: number;
  stacks: Record<Player, number>;
  combo: string;
  /** Every action of the node, so the frequencies can be named. */
  actions: Action[];
  actionId: string;
  /** Null when the combo has no data at the node. */
  frequencies: Frequencies | null;
  score: number | null;
  category: Category | null;
  reference: { label: string; provenance: Provenance };
}

/** Who wins the pot when the hand reached showdown; null for any other ending. */
export function showdownOf(hand: Hand): ShowdownResult | null {
  if (hand.state.over?.kind !== "showdown") return null;
  return settleShowdown({
    hero: hand.hero,
    villain: hand.villain,
    board: hand.state.fullBoard.slice(0, 5),
    pot: hand.state.pot,
    stacks: hand.state.stacks,
  });
}

export type HandStatus = "heroToAct" | "fold" | "showdown" | "noReference";

export interface Hand {
  config: HandConfig;
  hero: readonly [Card, Card];
  villain: readonly [Card, Card];
  state: BetState;
  decisions: readonly Decision[];
  status: HandStatus;
  /** The node the hero must answer, while `status` is "heroToAct". */
  pending: NodeReference | null;
  /** Where the hand stopped for lack of a reference. */
  endedAt: string | null;
  /** The hand as it was before the last hero decision. */
  before: Hand | null;
}

const MAX_STEPS = 200;

function advance(hand: Hand): Hand {
  let { state } = hand;
  const { config } = hand;
  for (let step = 0; step < MAX_STEPS; step++) {
    if (state.over) {
      return {
        ...hand,
        state,
        status: state.over.kind === "fold" ? "fold" : "showdown",
        pending: null,
        endedAt: null,
      };
    }
    const path = nodePath(state);
    const player = state.toAct;
    const reference = config.provider.at({
      player,
      path,
      board: boardOf(state),
    });
    if (!reference)
      return {
        ...hand,
        state,
        status: "noReference",
        pending: null,
        endedAt: path,
      };
    if (player === "hero") {
      return {
        ...hand,
        state,
        status: "heroToAct",
        pending: reference,
        endedAt: null,
      };
    }
    const frequencies = frequenciesFor(
      reference.strategy,
      comboOf(...hand.villain),
    );
    if (!frequencies)
      return {
        ...hand,
        state,
        status: "noReference",
        pending: null,
        endedAt: path,
      };
    const roll = rollFor(config.seed, config.handNumber, `${path}|villain`);
    state = applyAction(
      state,
      pickAction(reference.strategy.actions, frequencies, roll, config.rng),
    );
  }
  throw new Error("The hand did not end");
}

export function startHand(config: HandConfig): Hand {
  const taken = new Set<Card>([
    ...config.start.board,
    ...(config.heroCards ?? []),
    ...(config.villainCards ?? []),
  ]);
  const deck = shuffled(
    DECK.filter((card) => !taken.has(card)),
    config.seed,
    config.handNumber,
  );
  let next = 0;
  const deal = (): Card => deck[next++]!;
  const hero = config.heroCards ?? ([deal(), deal()] as const);
  const villain = config.villainCards ?? ([deal(), deal()] as const);
  const runout = deck.slice(next, next + 5 - config.start.board.length);
  const state = createBetState(config.start, [
    ...config.start.board,
    ...runout,
  ]);
  return advance({
    config,
    hero,
    villain,
    state,
    decisions: [],
    status: "heroToAct",
    pending: null,
    endedAt: null,
    before: null,
  });
}

/** The actions the hero can take now, with the reference they come from. */
export function heroOptions(
  hand: Hand,
): { actions: Action[]; reference: NodeReference } | null {
  if (hand.status !== "heroToAct" || !hand.pending) return null;
  return {
    actions: hand.pending.strategy.actions.filter((action) =>
      isLegal(hand.state, action),
    ),
    reference: hand.pending,
  };
}

/** The hero takes an action: it is scored, then the opponent plays on until the hero's next turn. */
export function heroActed(hand: Hand, actionId: string): Hand {
  const options = heroOptions(hand);
  if (!options) throw new Error("It is not the hero's turn");
  const action = options.actions.find(({ id }) => id === actionId);
  if (!action) throw new Error(`The node does not offer ${actionId}`);
  const frequencies = frequenciesFor(
    options.reference.strategy,
    comboOf(...hand.hero),
  );
  const score = decisionScore(
    options.reference.strategy.actions,
    frequencies,
    actionId,
    {
      grouped: hand.config.grouped,
    },
  );
  const { state } = hand;
  const decision: Decision = {
    path: nodePath(state),
    street: state.street,
    board: boardOf(state),
    pot: state.pot,
    stacks: { ...state.stacks },
    combo: comboOf(...hand.hero),
    actions: [...options.reference.strategy.actions],
    actionId,
    frequencies,
    score,
    category: scoreCategory(score),
    reference: {
      label: options.reference.label,
      provenance: options.reference.provenance,
    },
  };
  return advance({
    ...hand,
    state: applyAction(state, action),
    decisions: [...hand.decisions, decision],
    pending: null,
    before: hand,
  });
}

/** The hand as it stood just before decision number `index`, ready to take another action. */
export function branchAt(hand: Hand, index: number): Hand {
  if (!Number.isInteger(index) || index < 0 || index >= hand.decisions.length) {
    throw new Error(`There is no decision ${index}`);
  }
  let back = hand;
  while (back.decisions.length > index) {
    if (!back.before) throw new Error("The hand has no earlier state");
    back = back.before;
  }
  return back;
}

export type StreetStatus = Category | "neutral" | "notReached";

export interface HandSummary {
  score: number | null;
  label: Category | null;
  streets: { street: Street; status: StreetStatus }[];
  reference: { label: string; provenance: Provenance } | null;
}

/** What the result panel shows: a state per street, the hand score and the reference used. */
export function summarize(hand: Hand): HandSummary {
  const score = handScore(hand.decisions.map((decision) => decision.score));
  const streets = STREETS.map((street) => {
    const decisions = hand.decisions.filter(
      (decision) => decision.street === street,
    );
    if (decisions.length === 0) {
      return {
        street,
        status: hand.state.visited.includes(street) ? "neutral" : "notReached",
      } as const;
    }
    const scores = decisions
      .map((decision) => decision.score)
      .filter((s): s is number => s !== null);
    if (scores.length === 0) return { street, status: "neutral" } as const;
    return { street, status: scoreCategory(Math.min(...scores))! };
  });
  const first = hand.decisions[0]?.reference ?? hand.pending;
  return {
    score,
    label: handLabel(score),
    streets,
    reference: first
      ? { label: first.label, provenance: first.provenance }
      : null,
  };
}
