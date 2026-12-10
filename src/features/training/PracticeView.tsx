import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { Stack } from "../../components/Stack";
import { boardOf } from "../../core/training/betting";
import {
  branchAt,
  heroActed,
  heroOptions,
  startHand,
  summarize,
  type Hand,
} from "../../core/training/hand";
import { ProvenanceLine } from "../range-viewer/ProvenanceLine";
import { actionButtonLabel, bb, cardText, describeToken, STREET_NAMES } from "./format";
import { practiceConfig, SPOT_TITLE } from "./practice-config";
import { ResultPanel } from "./ResultPanel";
import { ReviewPanel } from "./ReviewPanel";
import { Table } from "./Table";

interface Session {
  seed: number;
  number: number;
  hand: Hand;
  /** Earlier finished paths of this deal: the ones the user left to try another action. */
  branches: readonly Hand[];
}

const begin = (seed: number, number: number): Session => ({
  seed,
  number,
  hand: startHand(practiceConfig(seed, number)),
  branches: [],
});

/** What happened since the hero last acted, in words. */
function recent(hand: Hand): string {
  const { path } = hand.state;
  const heroAt = path.findLastIndex((token) => token.split(":")[1] === "hero");
  return path.slice(Math.max(heroAt, 0)).map(describeToken).join(". ");
}

function summaryText(hand: Hand): string {
  const { state } = hand;
  const board = boardOf(state);
  return [
    `${STREET_NAMES[state.street]}.`,
    `Board: ${board.length > 0 ? board.map(cardText).join(" ") : "none yet"}.`,
    `Pot ${bb(state.pot)} bb.`,
    `You hold ${hand.hero.map(cardText).join(" ")}, on the button with ${bb(state.stacks.hero)} bb behind.`,
    `Villain, in the cutoff, has ${bb(state.stacks.villain)} bb behind.`,
  ].join(" ");
}

function outcome(hand: Hand): string {
  if (hand.status === "fold") {
    const folded = hand.state.path.at(-1)?.split(":")[1];
    return folded === "hero" ? "You folded." : "Villain folded.";
  }
  if (hand.status === "showdown") return "Showdown. The cards are not compared yet.";
  return `No reference beyond this point (${STREET_NAMES[hand.state.street].toLowerCase()}).`;
}

export function PracticeView({ seed }: { seed?: number }) {
  const [session, setSession] = useState<Session>(() =>
    begin(seed ?? Math.floor(Math.random() * 2 ** 31), 1),
  );
  const [reviewing, setReviewing] = useState(false);
  const [viewPath, setViewPath] = useState(0);
  const actions = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const { hand } = session;
  const options = heroOptions(hand);
  const over = hand.status !== "heroToAct";
  const paths = over ? [...session.branches, hand] : session.branches;

  // After the user acts, focus goes where the next decision is. Not on opening the section.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (over ? next.current : actions.current?.querySelector("button"))?.focus();
  }, [hand, over]);

  useEffect(() => {
    if (reviewing) review.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  }, [reviewing]);

  const act = (id: string) => {
    moveFocus.current = true;
    setSession({ ...session, hand: heroActed(hand, id) });
  };
  const restart = (number: number) => {
    moveFocus.current = true;
    setReviewing(false);
    setSession(begin(session.seed, number));
  };
  const openReview = () => {
    setViewPath(paths.length - 1);
    setReviewing(true);
  };
  const tryAnother = (path: number, decision: number) => {
    moveFocus.current = true;
    setReviewing(false);
    setSession({ ...session, branches: paths, hand: branchAt(paths[path]!, decision) });
  };

  const reference = options?.reference ?? null;

  return (
    <Stack>
      <div className="toolbar">
        <span>{`Hand ${session.number}`}</span>
      </div>
      <Table
        title={SPOT_TITLE}
        state={hand.state}
        hero={hand.hero}
        villain={hand.villain}
        showVillain={hand.status === "showdown"}
      />
      <section aria-label="Table summary" className="visually-hidden">
        {summaryText(hand)}
      </section>
      <p role="status">{recent(hand)}</p>
      {over ? (
        <>
          <ResultPanel
            summary={summarize(hand)}
            outcome={outcome(hand)}
            nextRef={next}
            onNext={() => restart(session.number + 1)}
            onRepeat={() => restart(session.number)}
            onReview={openReview}
          />
          {reviewing && (
            <div ref={review}>
              <ReviewPanel
                paths={paths}
                path={viewPath}
                onPath={setViewPath}
                onTry={tryAnother}
                onClose={() => setReviewing(false)}
              />
            </div>
          )}
        </>
      ) : (
        <div ref={actions} role="group" aria-label="Your action" className="toolbar">
          {options!.actions.map((action) => (
            <Button key={action.id} onClick={() => act(action.id)}>
              {actionButtonLabel(action, hand.state)}
            </Button>
          ))}
        </div>
      )}
      {reference && (
        <div>
          <p>{reference.label}</p>
          <ProvenanceLine provenance={reference.provenance} />
          <p className="muted">Illustrative frequencies, not solver output.</p>
        </div>
      )}
    </Stack>
  );
}
