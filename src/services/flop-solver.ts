// The solver on the flop of the Study line: the request for the spot, which saved runs answer it,
// and the line read from a run. Only two players, which is what the engine solves.

import type { SolverRunSummary, StoredSolverRun } from "../database/solver-runs";
import { buildRequest, DEFAULT_FORM, type RangeWeights } from "../engine-client/solve-request";
import { HAND_CLASSES } from "../core/ranges/hands";
import { SEATS, type Seat, type Step } from "../core/ranges/preflop-line";
import { frequenciesFor, parseStrategy, type Action, type Strategy } from "../core/ranges/strategy";
import { comboOf, type Card } from "../core/training/cards";
import { sampleStrategy } from "./preflop-samples";
import { toAction } from "./solver-reference";

export interface Flop {
  seats: readonly Seat[];
  pot: number;
  stack: number;
}

/** Out of position first: the blinds speak before the others after the flop. */
export function positions({ seats }: Flop): [Seat, Seat] {
  const order = [...SEATS.slice(4), ...SEATS.slice(0, 4)].filter((seat) => seats.includes(seat));
  return [order[0]!, order[1]!];
}

/** How often each hand gets to the flop the way this seat did. */
function arrivingRange(preflop: readonly Step[], seat: Seat): RangeWeights {
  const taken = preflop
    .filter((s) => s.seat === seat && s.chosen !== null)
    .map((s) => ({ strategy: sampleStrategy(s), id: s.chosen! }));
  const weights: RangeWeights = {};
  for (const hand of HAND_CLASSES) {
    // Every combo of a class has the same sample frequencies.
    const combo = `${hand[0]}s${hand[1]}${hand.endsWith("s") ? "s" : "h"}`;
    const weight = taken.reduce(
      (w, { strategy, id }) => w * (frequenciesFor(strategy, combo)?.[id] ?? 0),
      1,
    );
    if (weight > 0.001) weights[hand] = Number(weight.toFixed(4));
  }
  return weights;
}

export function flopRequest(
  flop: Flop,
  board: readonly Card[],
  preflop: readonly Step[],
  { dryRun = false, iterations = 200 }: { dryRun?: boolean; iterations?: number } = {},
): Record<string, unknown> {
  const [oop, ip] = positions(flop);
  const request = buildRequest(
    {
      ...DEFAULT_FORM,
      board: board.join(" "),
      pot: String(flop.pot),
      stack: String(flop.stack),
      bets: "33",
      raises: "3",
      maxAggressions: "2",
      iterations: String(iterations),
      target: "1",
      memoryMb: "1500",
      // Without a list of nodes the engine reports every decision of the flop.
      reportEv: false,
    },
    { oop: arrivingRange(preflop, oop), ip: arrivingRange(preflop, ip) },
    { dryRun },
  );
  const raiser = preflop.filter((s) => s.chosen === "raise").at(-1)?.seat;
  Object.assign(request.configuration as object, {
    oop_position: oop,
    ip_position: ip,
    previous_aggressor: raiser === oop ? "oop" : "ip",
    precision: "compact",
  });
  return request;
}

interface Asked {
  game?: { pot?: number; effective_stack?: number };
  configuration?: { board?: string[]; oop_position?: string; ip_position?: string };
}

/** Saved runs of this board with about this pot and stack. */
export function matchingRuns(
  runs: readonly SolverRunSummary[],
  flop: Flop,
  board: readonly Card[],
) {
  const wanted = [...board].sort().join();
  return runs.filter(({ request }) => {
    const { game, configuration } = request as Asked;
    return (
      [...(configuration?.board ?? [])].sort().join() === wanted &&
      Math.abs((game?.pot ?? 0) - flop.pot) <= 0.25 &&
      Math.abs((game?.effective_stack ?? 0) - flop.stack) <= 1
    );
  });
}

export function runLabel(run: SolverRunSummary) {
  const { configuration } = run.request as Asked;
  return `Solver: ${run.name} (${configuration?.oop_position} vs ${configuration?.ip_position})`;
}

export interface RunStep {
  seat: Seat;
  actions: Action[];
  stack: number;
  chosen: string | null;
  strategy: Strategy;
}

/** The flop line as a run knows it. `missing` when the betting goes on beyond what it reports. */
export function walkRun(
  run: StoredSolverRun,
  flop: Flop,
  choices: readonly string[],
): { steps: RunStep[]; closed: boolean; missing: boolean } {
  const seats = positions(flop);
  const steps: RunStep[] = [];
  const path: string[] = [];
  const put = [0, 0];
  for (;;) {
    const node = run.strategies.find((n) => n.path.join() === path.join());
    const parsed = node?.actions.map(toAction);
    if (!node || !parsed || parsed.some((a) => a === null)) {
      return { steps, closed: false, missing: true };
    }
    const actions = parsed as Action[];
    const who = node.player.toLowerCase() === "oop" ? 0 : 1;

    const hands: Record<string, Record<string, number>> = {};
    for (const [combo, row] of Object.entries(node.frequencies)) {
      hands[comboOf(combo.slice(0, 2), combo.slice(2))] = Object.fromEntries(
        actions.map((action, i) => [action.id, row[i]!]),
      );
    }
    const strategy = parseStrategy({ actions, hands });
    if (!strategy.ok) return { steps, closed: false, missing: true };

    const id = choices[steps.length];
    const at = actions.findIndex((a) => a.id === id);
    steps.push({
      seat: seats[who]!,
      actions,
      stack: Math.round((flop.stack - put[who]!) * 10) / 10,
      chosen: at < 0 ? null : actions[at]!.id,
      strategy: strategy.strategy,
    });
    if (at < 0) return { steps, closed: false, missing: false };

    const { kind, sizeBb } = actions[at]!;
    if (kind === "fold" || kind === "call" || (kind === "check" && path.at(-1) === "check")) {
      return { steps, closed: true, missing: false };
    }
    if (sizeBb !== undefined) put[who] = sizeBb;
    path.push(node.actions[at]!);
  }
}
