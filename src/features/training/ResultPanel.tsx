import type { Ref } from "react";
import { Button } from "../../components/Button";
import { Panel } from "../../components/Panel";
import type { HandSummary } from "../../core/training/hand";
import { ProvenanceLine } from "../range-viewer/ProvenanceLine";
import { CATEGORY_LABELS, STREET_NAMES, STREET_STATES } from "./format";
import { ScoreRing } from "./ScoreRing";

interface Props {
  summary: HandSummary;
  outcome: string;
  onNext: () => void;
  onRepeat: () => void;
  onReview: () => void;
  nextRef?: Ref<HTMLButtonElement>;
}

export function ResultPanel({ summary, outcome, onNext, onRepeat, onReview, nextRef }: Props) {
  const { score, label, streets, reference } = summary;
  const move = label ? CATEGORY_LABELS[label] : null;
  return (
    <Panel title="Hand result">
      <div className="result-main">
        {score !== null && label ? (
          <ScoreRing score={score} label={label} />
        ) : (
          <div className="score-ring ring-none">
            <span className="ring-text">
              <span className="ring-caption">Reference score</span>
              <span className="ring-percent">—</span>
            </span>
          </div>
        )}
        <div>
          <p className="result-move">
            {move ? (
              <>
                <span aria-hidden="true">{move.symbol}</span> <strong>{move.label}</strong>
              </>
            ) : (
              <strong>NO SCORE</strong>
            )}
          </p>
          {!move && (
            <p className="muted">
              You made no decision with reference data, so nothing was scored.
            </p>
          )}
          <ul aria-label="Streets" className="street-badges">
            {streets.map(({ street, status }) => (
              <li key={street} className={`street-${status}`}>
                <span aria-hidden="true">{STREET_STATES[status].symbol} </span>
                {STREET_NAMES[street].toUpperCase()}
                <span className="visually-hidden">{`: ${STREET_STATES[status].words}`}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p>{outcome}</p>
      {reference && (
        <div>
          <p>{reference.label}</p>
          <ProvenanceLine provenance={reference.provenance} />
          <p className="muted">Illustrative frequencies, not solver output.</p>
        </div>
      )}
      <p className="muted">EV loss: not available for this reference.</p>
      <div className="toolbar">
        <Button ref={nextRef} variant="primary" onClick={onNext}>
          Next hand
        </Button>
        <Button onClick={onRepeat}>Repeat hand</Button>
        <Button onClick={onReview}>Review decisions</Button>
      </div>
    </Panel>
  );
}
