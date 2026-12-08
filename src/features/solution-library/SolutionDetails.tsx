import { Panel } from "../../components/Panel";
import { describeProvenance } from "../../core/solutions/provenance";
import type { SolutionSummary } from "../../database/solutions";
import { bb, GAME_LABELS, percent, playersLabel, rake, show, statusLabel, times, yesNo } from "./format";

export function SolutionDetails({ solution }: { solution: SolutionSummary }) {
  const provenance = describeProvenance(solution);
  const entries: [string, string][] = [
    ["Origin", provenance.origin],
    ["Classification", provenance.classification],
    ["Status", statusLabel(solution.status)],
    ["Convergence", provenance.convergence],
    ["Game", show(solution.gameType, (v) => GAME_LABELS[v])],
    ["Players", show(solution.tableSize, playersLabel)],
    ["Stack", show(solution.stackBb, bb)],
    ["Rake", rake(solution)],
    ["Opening size", show(solution.openSizeBb, times)],
    ["Preflop raise sizes", show(solution.preflopSizes, (v) => v.map(bb).join(", "))],
    ["Postflop bet sizes", show(solution.postflopSizes, (v) => v.map(percent).join(", "))],
    ["Cold calls", show(solution.coldCall, yesNo)],
    ["Cash drop", show(solution.cashDrop, yesNo)],
    ["Added", solution.createdAt.slice(0, 10)],
  ];

  return (
    <Panel title="Solution details">
      <p>
        <strong>{solution.name}</strong>
        {provenance.notices.map((notice) => (
          <span key={notice} className="notice">
            {notice}
          </span>
        ))}
      </p>
      <dl className="details">
        {entries.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
