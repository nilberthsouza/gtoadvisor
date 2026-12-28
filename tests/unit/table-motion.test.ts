import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles/base.css", "utf8");

describe("table motion", () => {
  const start = css.indexOf("@media (prefers-reduced-motion: no-preference)");

  it("animates the deal, the bets and the result", () => {
    for (const name of ["deal-in", "reveal", "chip-in", "rise-in", "ring-fill"])
      expect(css).toContain(`@keyframes ${name}`);
  });

  it("moves nothing for people who ask for reduced motion", () => {
    expect(start).toBeGreaterThan(-1);
    expect(css.slice(0, start)).not.toMatch(/(animation|transition)\s*:/);
  });
});
