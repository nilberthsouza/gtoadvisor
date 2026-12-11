import { Button } from "../../components/Button";
import { sessionStats, type HandRecord } from "./session-store";
import { CATEGORY_LABELS } from "./format";

const SHOWN = 10;

export function HistoryPanel({
  history,
  onClear,
}: {
  history: readonly HandRecord[];
  onClear: () => void;
}) {
  const { hands, scored, average } = sessionStats(history);
  return (
    <section className="panel" aria-label="Session history">
      <h3>History</h3>
      <p>
        {`Hands: ${hands}. `}
        {average === null
          ? "No scored hands yet."
          : `Average reference score: ${Math.round(average * 100)}% over ${scored} scored.`}
      </p>
      <ul className="history-list">
        {history
          .slice(-SHOWN)
          .reverse()
          .map((record, i) => (
            <li key={`${record.at}-${i}`}>
              {`Hand ${record.hand}: `}
              {record.score === null || record.label === null
                ? "no score"
                : `${Math.round(record.score * 100)}% ${CATEGORY_LABELS[record.label].label}`}
              {`, ${record.decisions} ${record.decisions === 1 ? "decision" : "decisions"}`}
            </li>
          ))}
      </ul>
      <p className="muted">Kept on this device only until sessions are stored in the database.</p>
      <Button onClick={onClear}>Clear history</Button>
    </section>
  );
}
