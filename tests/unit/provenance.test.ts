import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CLASSIFICATIONS_BY_ORIGIN,
  describeProvenance,
  isLegalPair,
  type Provenance,
} from "../../src/core/solutions/provenance";

const base: Provenance = {
  origin: "local_simulation",
  classification: "solver_output",
  status: "completed",
  convergence: "converged",
  isSample: false,
};

const labels = (change: Partial<Provenance>) => describeProvenance({ ...base, ...change });

describe("provenance rules", () => {
  it("allows exactly the pairs the database allows", () => {
    const sql = readFileSync("src-tauri/migrations/0001_initial.sql", "utf8");
    const database = new Set(sql.match(/'[a-z_]+\/[a-z_]+'/g)?.map((p) => p.slice(1, -1)));
    const app = Object.entries(CLASSIFICATIONS_BY_ORIGIN).flatMap(([origin, classes]) =>
      classes.map((c) => `${origin}/${c}`),
    );
    expect(app.sort()).toEqual([...database].sort());
    expect(isLegalPair("ai_generated", "solver_output")).toBe(false);
  });

  it("always names origin and classification (BR-1)", () => {
    expect(labels({ origin: "ai_generated", classification: "heuristic" })).toMatchObject({
      origin: "AI-generated",
      classification: "Heuristic",
    });
  });

  it("calls only solver output a solver solution (BR-2)", () => {
    expect(labels({}).isSolverSolution).toBe(true);
    expect(labels({ classification: "statistical_estimate" }).isSolverSolution).toBe(false);
    expect(labels({ origin: "imported", classification: "imported_reference" })).toMatchObject({
      isSolverSolution: false,
    });
  });

  it("shows converged only for a completed solver output", () => {
    expect(labels({}).convergence).toBe("Converged");
    expect(labels({ status: "partial" }).convergence).toBe("Convergence unknown");
    expect(labels({ classification: "statistical_estimate" }).convergence).toBe(
      "Convergence unknown",
    );
    expect(labels({ convergence: "not_converged" }).convergence).toBe("Not converged");
  });

  it("labels incomplete results (BR-3) and sample data", () => {
    expect(labels({}).notices).toEqual([]);
    expect(labels({ status: "partial" }).notices).toEqual(["Partial result"]);
    expect(labels({ status: "paused" }).notices).toEqual(["Incomplete: paused"]);
    expect(labels({ isSample: true }).notices).toEqual(["Sample data"]);
  });

  it("refuses an illegal pair instead of labelling it", () => {
    expect(() => labels({ origin: "ai_generated" })).toThrow("ai_generated/solver_output");
  });
});
