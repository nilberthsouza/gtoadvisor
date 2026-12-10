import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { Panel } from "../../components/Panel";
import type { Hand } from "../../core/training/hand";
import { actionLabel, percent } from "../range-viewer/actions";
import { bb, cardsOfCombo, cardText, CATEGORY_LABELS, STREET_NAMES } from "./format";

interface Props {
  /** Finished paths of this deal, oldest first. */
  paths: readonly Hand[];
  path: number;
  onPath: (index: number) => void;
  onTry: (path: number, decision: number) => void;
  onClose: () => void;
}

export function ReviewPanel({ paths, path, onPath, onTry, onClose }: Props) {
  const [step, setStep] = useState(0);
  const { decisions } = paths[path]!;
  const index = Math.min(step, Math.max(decisions.length - 1, 0));
  const decision = decisions[index];

  const move = (delta: number) =>
    setStep(Math.min(Math.max(index + delta, 0), decisions.length - 1));

  // Arrow keys step through the decisions while focus is anywhere in the review.
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef(move);
  useEffect(() => {
    latest.current = move;
  });
  useEffect(() => {
    const element = container.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") latest.current(1);
      if (event.key === "ArrowLeft") latest.current(-1);
    };
    element?.addEventListener("keydown", onKeyDown);
    return () => element?.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div ref={container}>
      <Panel title="Review">
        {paths.length > 1 && (
          <div role="group" aria-label="Paths" className="toolbar">
            {paths.map((_, i) => (
              <Button
                key={i}
                aria-pressed={i === path}
                onClick={() => {
                  onPath(i);
                  setStep(0);
                }}
              >
                {`Path ${i + 1}`}
              </Button>
            ))}
          </div>
        )}
        {decision ? (
          <>
            <p>{`Decision ${index + 1} of ${decisions.length}`}</p>
            <p>
              {`${STREET_NAMES[decision.street]}. Board: ${decision.board.map(cardText).join(" ")}. `}
              {`Pot ${bb(decision.pot)} bb. You hold ${cardsOfCombo(decision.combo).map(cardText).join(" ")}.`}
            </p>
            {decision.frequencies ? (
              <p>
                {`Reference (${decision.reference.label}): `}
                {decision.actions
                  .filter((a) => (decision.frequencies![a.id] ?? 0) > 0)
                  .map((a) => `${actionLabel(a)} ${percent(decision.frequencies![a.id]!)}`)
                  .join(", ")}
              </p>
            ) : (
              <p>{`No reference for your hand at this node (${decision.reference.label}); not scored.`}</p>
            )}
            <p>
              {`You chose ${actionLabel(decision.actions.find((a) => a.id === decision.actionId)!)}. `}
              {decision.score !== null && decision.category
                ? `Score ${Math.round(decision.score * 100)}%: ${CATEGORY_LABELS[decision.category].label}.`
                : "Not scored."}
            </p>
          </>
        ) : (
          <p>You made no decisions in this hand.</p>
        )}
        <div className="toolbar">
          <Button onClick={() => move(-1)} disabled={!decision || index === 0}>
            Previous decision
          </Button>
          <Button onClick={() => move(1)} disabled={!decision || index === decisions.length - 1}>
            Next decision
          </Button>
          <Button disabled={!decision} onClick={() => onTry(path, index)}>
            Try another action
          </Button>
          <Button onClick={onClose}>Close review</Button>
        </div>
      </Panel>
    </div>
  );
}
