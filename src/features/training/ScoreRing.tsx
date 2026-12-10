import type { Category } from "../../core/training/score";

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** A meter: the percentage is text inside the ring, and the ring only repeats it. */
export function ScoreRing({ score, label }: { score: number; label: Category }) {
  const percent = Math.round(score * 100);
  const tone = label === "best" || label === "good" ? "ring-ok" : "ring-bad";
  return (
    <div
      role="meter"
      aria-label="Reference score"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}%`}
      className={`score-ring ${tone}`}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ring-track" cx="50" cy="50" r={RADIUS} />
        <circle
          className="ring-value"
          cx="50"
          cy="50"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - score)}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <span className="ring-text">
        <span className="ring-caption">Reference score</span>
        <span className="ring-percent">{`${percent}%`}</span>
      </span>
    </div>
  );
}
