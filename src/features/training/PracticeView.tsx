import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { Stack } from "../../components/Stack";
import { boardOf } from "../../core/training/betting";
import {
  branchAt,
  heroActed,
  heroOptions,
  showdownOf,
  startHand,
  summarize,
  type Hand,
} from "../../core/training/hand";
import {
  trainingClient,
  type OpenSession,
  type TrainingClient,
} from "../../database/training";
import type { DrillDraft } from "../../core/drills/drill";
import { useSingleKeyPreference } from "../../shortcuts/preference";
import { ProvenanceLine } from "../range-viewer/ProvenanceLine";
import {
  actionButtonLabel,
  bb,
  cardText,
  describeToken,
  STREET_NAMES,
} from "./format";
import { practiceConfig, SPOT_TITLE } from "./practice-config";
import { ResultPanel } from "./ResultPanel";
import { ReviewPanel } from "./ReviewPanel";
import {
  clearHistory,
  loadHistory,
  loadSetup,
  recordHand,
  saveSetup,
  type Setup,
} from "./session-store";
import { HistoryPanel } from "./HistoryPanel";
import { SetupPanel } from "./SetupPanel";
import { Table } from "./Table";

interface Session {
  /** One per session, so the history can tell sessions apart. */
  id: string;
  /** One per hand attempt (also a repeat), so a finished hand is recorded once. */
  attempt: number;
  seed: number;
  rng: Setup["rng"];
  number: number;
  hand: Hand;
  /** Earlier finished paths of this deal: the ones the user left to try another action. */
  branches: readonly Hand[];
}

let attempts = 0;

const begin = (
  id: string,
  seed: number,
  rng: Setup["rng"],
  number: number,
): Session => ({
  id,
  attempt: ++attempts,
  seed,
  rng,
  number,
  hand: startHand(practiceConfig(seed, number, rng)),
  branches: [],
});

const newSessionId = () =>
  `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6)}`;
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

/** What happened since the hero last acted, in words. */
function recent(hand: Hand): string {
  const { path } = hand.state;
  const heroAt = path.findLastIndex((token) => token.split(":")[1] === "hero");
  return path.slice(Math.max(heroAt, 0)).map(describeToken).join(". ");
}

const MODE_NAMES = { off: "Off", high: "High", low: "Low" } as const;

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
  if (hand.status === "showdown") {
    const result = showdownOf(hand);
    if (!result) return "Showdown.";
    const names: Record<string, string> = {
      highCard: "high card",
      pair: "a pair",
      twoPair: "two pair",
      threeOfAKind: "three of a kind",
      straight: "a straight",
      flush: "a flush",
      fullHouse: "a full house",
      fourOfAKind: "four of a kind",
      straightFlush: "a straight flush",
    };
    const held = `You show ${names[result.heroCategory]}, villain shows ${names[result.villainCategory]}.`;
    if (result.winner === "tie")
      return `Showdown. ${held} The pot is split, ${bb(result.payout.hero)} bb each.`;
    const won = result.winner === "hero";
    return `Showdown. ${held} ${won ? "You win" : "Villain wins"} the ${bb(hand.state.pot)} bb pot.`;
  }
  return `No reference beyond this point (${STREET_NAMES[hand.state.street].toLowerCase()}).`;
}

const ACTION_KEYS: Record<string, string> = {
  fold: "F",
  check: "X",
  call: "C",
  bet: "B",
  raise: "R",
  allin: "A",
};

/**
 * Single-key play: F X C B R A answer the decision, N deals the next hand, Shift+R repeats it and
 * Space opens the review. A key with nothing to do is left alone, so F still toggles focus mode
 * when folding is not an option. Typing and open dialogs keep the keys to themselves.
 */
function usePracticeKeys(
  enabled: boolean,
  keys: { actions: readonly { id: string; kind: string }[]; over: boolean },
  run: {
    act: (id: string) => void;
    next: () => void;
    repeat: () => void;
    review: () => void;
  },
) {
  const latest = useRef({ keys, run });
  useEffect(() => {
    latest.current = { keys, run };
  });
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          "input:not([type='checkbox']):not([type='radio']), textarea, select",
        )
      )
        return;
      if (target?.closest("[role='dialog']")) return;
      const { keys, run } = latest.current;
      const key = event.key === " " ? "Space" : event.key.toUpperCase();
      let handler: (() => void) | undefined;
      if (keys.over) {
        if (key === "N" && !event.shiftKey) handler = run.next;
        else if (key === "R" && event.shiftKey) handler = run.repeat;
        else if (
          key === "Space" &&
          !target?.closest("button, a[href], summary")
        )
          handler = run.review;
      } else if (!event.shiftKey) {
        const match = keys.actions.find((a) => ACTION_KEYS[a.kind] === key);
        if (match) handler = () => run.act(match.id);
      }
      if (!handler) return;
      event.preventDefault();
      handler();
    };
    // Capture, so that a key the trainer uses does not also reach the global shortcuts.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled]);
}

/** Gives the stored decisions of the newest hand back to the hero, in order, on its last branch. */
function replay(stored: OpenSession): Session {
  const { seed, rng } = stored.configuration;
  const number = Math.max(1, stored.totalHands);
  const mine = stored.decisions.filter((d) => d.handNumber === number);
  const branch = Math.max(0, ...mine.map((d) => d.branch));
  let session = begin(stored.id, seed, rng, number);
  for (const d of mine.filter((d) => d.branch === branch)) {
    try {
      session = { ...session, hand: heroActed(session.hand, d.selectedAction) };
    } catch {
      break; // The tree changed since: carry on from where the replay stopped.
    }
  }
  return session;
}

export function PracticeView({
  seed,
  training = trainingClient,
  drill,
  onSaveDrill,
}: {
  seed?: number;
  training?: TrainingClient;
  /** A saved drill to play: its configuration replaces the last setup used. */
  drill?: DrillDraft;
  onSaveDrill?: (name: string, setup: Setup) => Promise<void>;
}) {
  const [setup, setSetup] = useState<Setup>(() =>
    drill ? { rng: drill.configuration.rng, seed: drill.configuration.seed } : loadSetup(),
  );
  // Sessions started after changing the setup no longer belong to the drill.
  const [playing, setPlaying] = useState(drill);
  const [session, setSession] = useState<Session>(() =>
    begin(newSessionId(), setup.seed ?? seed ?? randomSeed(), setup.rng, 1),
  );
  const [history, setHistory] = useState(loadHistory);
  const [settingUp, setSettingUp] = useState(false);
  const recorded = useRef<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [viewPath, setViewPath] = useState(0);
  const actions = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [resumable, setResumable] = useState<OpenSession | null>(null);
  // Writes go one after another, so a decision never reaches the database before its session.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const started = useRef(new Set<string>());
  const enqueue = (job: () => Promise<void>) => {
    queue.current = queue.current
      .then(job)
      .then(() => setSaveError(null))
      .catch((error: unknown) =>
        setSaveError(error instanceof Error ? error.message : String(error)),
      );
  };

  // A session left unfinished by a restart can be picked up again.
  useEffect(() => {
    let live = true;
    training
      .open()
      .then((stored) => live && setResumable(stored))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [training]);

  const { hand } = session;
  const options = heroOptions(hand);
  const over = hand.status !== "heroToAct";
  const paths = over ? [...session.branches, hand] : session.branches;

  // Each finished path is recorded once, however often the screen redraws.
  useEffect(() => {
    if (!over) return;
    const key = `${session.id}:${session.attempt}:${session.branches.length}`;
    if (recorded.current === key) return;
    recorded.current = key;
    const { score, label } = summarize(hand);
    setHistory(
      recordHand({
        session: session.id,
        hand: session.number,
        score,
        label,
        decisions: hand.decisions.length,
        at: new Date().toISOString(),
      }),
    );
  }, [over, hand, session]);

  // After the user acts, focus goes where the next decision is. Not on opening the section.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (over ? next.current : actions.current?.querySelector("button"))?.focus();
  }, [hand, over]);

  useEffect(() => {
    if (reviewing)
      review.current
        ?.querySelector<HTMLElement>("button:not(:disabled)")
        ?.focus();
  }, [reviewing]);

  const act = (id: string) => {
    moveFocus.current = true;
    const acted = heroActed(hand, id);
    const decision = acted.decisions.at(-1)!;
    const { id: sessionId, seed: sessionSeed, rng, number } = session;
    const branch = session.branches.length;
    const sequence = acted.decisions.length - 1;
    enqueue(async () => {
      if (!started.current.has(sessionId)) {
        started.current.add(sessionId);
        await training.start(sessionId, {
          seed: sessionSeed,
          rng,
          spot: SPOT_TITLE,
          ...(playing && { drill: { id: playing.id, name: playing.name } }),
        });
      }
      await training.record({
        id: `${sessionId}:${number}:${branch}:${sequence}`,
        sessionId,
        handNumber: number,
        branch,
        sequence,
        hand: decision.combo,
        position: "BTN",
        street: decision.street,
        board: decision.board.join(""),
        nodePath: decision.path,
        selectedAction: decision.actionId,
        referenceStrategy: decision.reference,
        correctness: decision.category ?? "neutral",
        score: decision.score,
        metadata: {
          pot: decision.pot,
          stacks: decision.stacks,
          frequencies: decision.frequencies,
          actions: decision.actions,
        },
      });
    });
    setSession({ ...session, hand: acted });
  };
  const resume = (stored: OpenSession) => {
    moveFocus.current = true;
    started.current.add(stored.id);
    setResumable(null);
    setReviewing(false);
    setPlaying(stored.configuration.drill && { ...drill!, ...stored.configuration.drill });
    setSession(replay(stored));
  };
  const restart = (number: number) => {
    moveFocus.current = true;
    setReviewing(false);
    setSession(begin(session.id, session.seed, session.rng, number));
  };
  const startSession = (next: Setup) => {
    if (started.current.has(session.id)) {
      const finished = session.id;
      enqueue(() => training.finish(finished));
    }
    setResumable(null);
    setPlaying(undefined);
    saveSetup(next);
    setSetup(next);
    moveFocus.current = true;
    setReviewing(false);
    setSettingUp(false);
    setSession(begin(newSessionId(), next.seed ?? randomSeed(), next.rng, 1));
  };
  const openReview = () => {
    setViewPath(paths.length - 1);
    setReviewing(true);
  };
  const tryAnother = (path: number, decision: number) => {
    moveFocus.current = true;
    setReviewing(false);
    setSession({
      ...session,
      branches: paths,
      hand: branchAt(paths[path]!, decision),
    });
  };

  const [singleKeys] = useSingleKeyPreference();
  usePracticeKeys(
    singleKeys && !settingUp && !reviewing,
    { actions: options?.actions ?? [], over },
    {
      act,
      next: () => restart(session.number + 1),
      repeat: () => restart(session.number),
      review: openReview,
    },
  );

  const reference = options?.reference ?? null;

  return (
    <Stack>
      <div className="toolbar">
        {playing && <span>{`Drill: ${playing.name}`}</span>}
        <span>{`Hand ${session.number}`}</span>
        <span>{`Seed ${session.seed}`}</span>
        <span>{`Randomness: ${MODE_NAMES[session.rng]}`}</span>
        <Button onClick={() => setSettingUp(true)}>Session setup</Button>
        {resumable && resumable.id !== session.id && (
          <Button onClick={() => resume(resumable)}>
            {`Resume saved session (hand ${Math.max(1, resumable.totalHands)})`}
          </Button>
        )}
      </div>
      {saveError && (
        <p role="alert">{`The decision was not saved: ${saveError}`}</p>
      )}
      {settingUp && (
        <SetupPanel
          setup={setup}
          onStart={startSession}
          onCancel={() => setSettingUp(false)}
          onSaveDrill={onSaveDrill}
        />
      )}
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
          <div className="practice-result">
          <ResultPanel
            summary={summarize(hand)}
            outcome={outcome(hand)}
            nextRef={next}
            onNext={() => restart(session.number + 1)}
            onRepeat={() => restart(session.number)}
            onReview={openReview}
          />
          </div>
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
        <div
          ref={actions}
          role="group"
          aria-label="Your action"
          className="toolbar"
        >
          {options!.actions.map((action) => (
            <Button
              key={action.id}
              onClick={() => act(action.id)}
              aria-keyshortcuts={
                singleKeys ? ACTION_KEYS[action.kind] : undefined
              }
            >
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
      {history.length > 0 && (
        <HistoryPanel
          history={history}
          onClear={() => {
            clearHistory();
            setHistory([]);
          }}
        />
      )}
    </Stack>
  );
}
