import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { HandSummary } from "../../src/core/training/hand";
import { ResultPanel } from "../../src/features/training/ResultPanel";

const noop = () => undefined;
const sampleReference = {
  label: "Sample tree",
  provenance: {
    origin: "user_created",
    classification: "custom_strategy",
    status: "completed",
    convergence: "unknown",
    isSample: true,
  },
} as const;

describe("ResultPanel without a score", () => {
  it("says there is no score instead of showing 0%", () => {
    const summary: HandSummary = {
      score: null,
      label: null,
      streets: [
        { street: "preflop", status: "notReached" },
        { street: "flop", status: "neutral" },
        { street: "turn", status: "notReached" },
        { street: "river", status: "notReached" },
      ],
      reference: sampleReference,
    };
    render(
      <ResultPanel
        summary={summary}
        outcome="No reference beyond this point (flop)."
        onNext={noop}
        onRepeat={noop}
        onReview={noop}
      />,
    );
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(screen.getByText("NO SCORE")).toBeInTheDocument();
    expect(screen.getByText(/no decision with reference data/i)).toBeInTheDocument();
    expect(screen.queryByText(/0%/)).not.toBeInTheDocument();
  });
});
