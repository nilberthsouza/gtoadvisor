import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles/tokens.css", "utf8");

function token(name: string): string {
  const value = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`).exec(css)?.[1];
  if (!value) throw new Error(`Missing token --color-${name}`);
  return value;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(token(a)), luminance(token(b))].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// WCAG 2.2 AA: 4.5:1 for text, 3:1 for control boundaries and focus indicators.
describe("design token contrast", () => {
  const backgrounds = ["bg", "bg-secondary", "surface"];

  it.each(backgrounds)("keeps text readable on %s", (background) => {
    for (const text of ["text", "text-muted", "danger", "success"]) {
      expect(contrast(text, background), text).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(backgrounds)("keeps control borders and focus visible on %s", (background) => {
    for (const edge of ["border-control", "focus"]) {
      expect(contrast(edge, background), edge).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps labels readable on the accent and on every action color", () => {
    expect(contrast("on-accent", "accent")).toBeGreaterThanOrEqual(4.5);
    for (const action of ["fold", "call", "raise", "check", "allin"]) {
      expect(contrast("on-action", action), action).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps card ranks readable on every suit color", () => {
    for (const suit of ["spades", "hearts", "diamonds", "clubs"]) {
      expect(contrast("on-suit", `suit-${suit}`), suit).toBeGreaterThanOrEqual(4.5);
    }
  });
});
