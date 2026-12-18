import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { Stack } from "../../components/Stack";
import type { HandClass } from "../../core/ranges/hands";
import { SEATS, STACK_BB, toFlop, walkLine, type Choice, type Seat } from "../../core/ranges/preflop-line";
import type { Action } from "../../core/ranges/strategy";
import type { Card } from "../../core/training/cards";
import { walkFlop, type FlopChoice } from "../../core/ranges/flop-line";
import { flopStrategy } from "../../services/flop-samples";
import { cardName } from "../training/format";
import { PlayingCard } from "../training/PlayingCard";
import { actionLabel } from "./actions";
import { Select } from "../../components/Select";
import { noSolverRuns, type SolverRunClient } from "../../database/solver-runs";
import { engineClient } from "../../engine-client";
import type { EngineClient } from "../../engine-client/client";
import { runLabel, walkRun } from "../../services/flop-solver";
import { ProvenanceLine } from "./ProvenanceLine";
import { useFlopSolver } from "./useFlopSolver";
import { FlopPicker } from "./FlopPicker";
import { sampleStrategy } from "../../services/preflop-samples";
import { HandDetail } from "./HandDetail";
import { RangeMatrix } from "./RangeMatrix";
import { RangeSummary } from "./RangeSummary";

const NAMES = { fold: "Fold", call: "Call", raise: "Raise" } as const;
const label = ({ id, sizeBb }: Action) =>
  sizeBb === undefined ? NAMES[id as Choice] : `${NAMES[id as Choice]} ${sizeBb}`;

interface Props {
  engine?: EngineClient;
  runs?: SolverRunClient;
}

export function PreflopStudy({ engine = engineClient, runs = noSolverRuns }: Props) {
  const [choices, setChoices] = useState<Choice[]>([]);
  /** An earlier step being looked at; null follows the decision to be made. */
  const [viewed, setViewed] = useState<number | null>(null);
  const [hand, setHand] = useState<HandClass | null>(null);

  const [board, setBoard] = useState<Card[]>([]);
  const [flopChoices, setFlopChoices] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);

  const steps = walkLine(choices);
  const pending = steps.at(-1)?.chosen === null ? steps.length - 1 : null;
  const flop = toFlop(choices);
  const solver = useFlopSolver(engine, runs, flop, board, steps);
  const solved = solver.run && flop ? walkRun(solver.run, flop, flopChoices) : null;
  const sampled = flop && board.length === 3 ? walkFlop(flop, flopChoices as FlopChoice[]) : [];
  const flopSteps = solved ? solved.steps : sampled;
  const flopPending = flopSteps.at(-1)?.chosen === null ? flopSteps.length - 1 : null;
  // Positions in the whole line: preflop steps first, then the flop ones.
  const latest = flopSteps.length
    ? steps.length + (flopPending ?? flopSteps.length - 1)
    : (pending ?? steps.length - 1);
  const shown = viewed ?? latest;
  const flopStep = flopSteps[shown - steps.length];
  const step = flopStep ?? steps[Math.min(shown, steps.length - 1)]!;
  const strategy = !flopStep
    ? sampleStrategy(steps[Math.min(shown, steps.length - 1)]!)
    : solved
      ? solved.steps[shown - steps.length]!.strategy
      : flopStrategy(
          sampled[shown - steps.length]!,
          board,
          steps,
          sampled.slice(0, shown - steps.length),
        );
  const isPending = flopStep ? shown - steps.length === flopPending : shown === pending;
  const closed = pending === null && (solved ? solved.closed : flopPending === null);
  const title = `${step.seat} ${isPending ? "to act" : "decision"}${flopStep ? " on the flop" : ""}`;

  // Seats still to speak for the first time, after the pending one.
  const waiting: Seat[] =
    pending !== null && steps[pending]!.raises === 0
      ? SEATS.slice(SEATS.indexOf(steps[pending]!.seat) + 1)
      : [];

  const choose = (at: number, choice: Choice) => {
    setViewed(null);
    setFlopChoices([]);
    setChoices([...choices.slice(0, at), choice]);
  };
  /** Picking for a later seat folds everyone before it. */
  const skipTo = (seat: Seat, choice: Choice) => {
    const folds = SEATS.indexOf(seat) - SEATS.indexOf(steps[pending!]!.seat);
    setViewed(null);
    setChoices([...choices, ...Array<Choice>(folds).fill("fold"), choice]);
  };

  // A long line scrolls: keep the decision on screen in view.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bar.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [shown]);

  const turns = new Map<Seat, number>();
  const turnName = (seat: Seat) => {
    const turn = (turns.get(seat) ?? 0) + 1;
    turns.set(seat, turn);
    return turn === 1 ? seat : `${seat}, turn ${turn}`;
  };

  return (
    <Stack>
      <p className="muted">
        Sample ranges for 6-max, {STACK_BB} bb: built from a simple hand score, not computed by any
        solver and not playing advice.
      </p>
      <div className="line-bar" ref={bar}>
        {steps.map((s, at) => (
          <div
            key={at}
            role="group"
            aria-label={turnName(s.seat)}
            aria-current={at === shown ? "step" : undefined}
            className="line-card"
          >
            <button
              type="button"
              className="line-seat"
              aria-label={`Show ${s.seat} range`}
              onClick={() => setViewed(at)}
            >
              <span>{s.seat}</span>
              <span>{s.stack}</span>
            </button>
            {s.actions.map((action) => (
              <button
                key={action.id}
                type="button"
                className="line-action"
                aria-pressed={s.chosen === action.id}
                onClick={() => choose(at, action.id as Choice)}
              >
                {label(action)}
              </button>
            ))}
          </div>
        ))}
        {waiting.map((seat) => {
          // What this seat could do if everyone before it folded.
          const at = SEATS.indexOf(seat);
          const open = walkLine(Array<Choice>(at).fill("fold"))[at];
          return (
            <div key={seat} role="group" aria-label={seat} className="line-card">
              <span className="line-seat">
                <span>{seat}</span>
                <span>{seat === "SB" ? STACK_BB - 0.5 : seat === "BB" ? STACK_BB - 1 : STACK_BB}</span>
              </span>
              {open?.actions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className="line-action"
                  aria-pressed={false}
                  onClick={() => skipTo(seat, action.id as Choice)}
                >
                  {label(action)}
                </button>
              ))}
            </div>
          );
        })}
        <div role="group" aria-label="Flop" className="line-card">
          <span className="line-seat">
            <span>FLOP</span>
            {flop && <span>{`Pot ${flop.pot}`}</span>}
          </span>
          <span className="line-board">
            {board.map((card) => (
              <PlayingCard key={card} card={card} />
            ))}
          </span>
          <button
            type="button"
            className="line-action"
            disabled={!flop}
            onClick={() => setPicking(true)}
          >
            {board.length ? "Change flop" : "Choose flop"}
          </button>
        </div>
        {flopSteps.map((s, at) => (
          <div
            key={at}
            role="group"
            aria-label={`${s.seat}, flop ${at + 1}`}
            aria-current={steps.length + at === shown ? "step" : undefined}
            className="line-card"
          >
            <button
              type="button"
              className="line-seat"
              aria-label={`Show ${s.seat} flop range`}
              onClick={() => setViewed(steps.length + at)}
            >
              <span>{s.seat}</span>
              <span>{s.stack}</span>
            </button>
            {s.actions.map((action) => (
              <button
                key={action.id}
                type="button"
                className="line-action"
                aria-pressed={s.chosen === action.id}
                onClick={() => {
                  setViewed(null);
                  setFlopChoices([...flopChoices.slice(0, at), action.id]);
                }}
              >
                {actionLabel(action).replace(" bb", "")}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="toolbar spot-line">
        <h3>{title}</h3>
        {board.length === 3 && flop && <p>{board.map(cardName).join(", ")}</p>}
        {closed && <p>Betting is closed.</p>}
        <Button
          disabled={choices.length === 0}
          onClick={() => {
            setViewed(null);
            setChoices([]);
            setBoard([]);
            setFlopChoices([]);
          }}
        >
          Reset line
        </Button>
      </div>
      {board.length === 3 && flop && (
        <div className="toolbar spot-line">
          {!solver.solvable ? (
            <p>The solver handles two players; this flop has {flop.seats.length}.</p>
          ) : (
            <>
              {solver.matching.length > 0 && (
                <Select
                  label="Flop strategy"
                  options={[
                    ...solver.matching.map((r) => ({ value: r.solutionId, label: runLabel(r) })),
                    { value: "sample", label: "Sample" },
                  ]}
                  value={solver.source ?? "sample"}
                  onChange={(event) => {
                    solver.choose(event.target.value);
                    setFlopChoices([]);
                    setViewed(null);
                  }}
                />
              )}
              {solver.status === null ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    setFlopChoices([]);
                    setViewed(null);
                    void solver.solve();
                  }}
                >
                  Solve this flop
                </Button>
              ) : (
                <Button onClick={solver.cancel}>Cancel solve</Button>
              )}
            </>
          )}
          <p role="status">{solver.status}</p>
          {solver.problem && (
            <p role="alert" className="alert">
              {solver.problem}
            </p>
          )}
          {solved && solver.run && (
            <>
              <ProvenanceLine
                provenance={{
                  origin: "local_simulation",
                  classification: "solver_output",
                  status: solver.run.status,
                  convergence: solver.run.convergence,
                  isSample: false,
                }}
              />
              <p className="muted">
                Solved for the ranges of that run. Ranges taken from this line are samples, so the
                result is only as good as them.
              </p>
              {solved.missing && <p>This run has no strategy beyond this point.</p>}
            </>
          )}
        </div>
      )}
      <div className="viewer">
        <RangeMatrix strategy={strategy} selected={hand} onSelect={setHand} />
        <Stack>
          <RangeSummary strategy={strategy} />
          <HandDetail strategy={strategy} hand={hand} />
        </Stack>
      </div>
      <FlopPicker
        open={picking}
        board={board}
        onConfirm={(cards) => {
          setBoard(cards);
          setFlopChoices([]);
          setViewed(null);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
    </Stack>
  );
}
