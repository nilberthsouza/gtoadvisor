// Strategy as text: one line per action, "Raise 2.5: AA,AKs:0.65,AsKs:0". After the action name,
// a line is a range in the usual hand:weight notation, where a missing weight means 1 and a combo
// overrides its class. A hand that appears in no line has no data.

import { combosOf, HAND_CLASSES, handClassOf, isCombo } from "./hands";
import {
  parseStrategy,
  type Action,
  type ActionKind,
  type ParseResult,
  type Strategy,
} from "./strategy";

const NAMES: Record<ActionKind, string> = {
  fold: "Fold",
  check: "Check",
  call: "Call",
  bet: "Bet",
  raise: "Raise",
  allin: "All-in",
};

const HEADER = /^(fold|check|call|bet|raise|all-?in)(?:\s+(\d+(?:\.\d+)?)\s*(?:bb)?)?$/i;
const WEIGHT = /^(\d+(\.\d*)?|\.\d+)$/;

export function formatRange({ hands }: Strategy, actionId: string): string {
  const items: string[] = [];
  const add = (hand: string, weight: number) => {
    const rounded = +weight.toFixed(6);
    items.push(rounded === 1 ? hand : `${hand}:${rounded}`);
  };
  for (const hand of HAND_CLASSES) {
    const ofClass = hands[hand]?.[actionId] ?? 0;
    if (ofClass > 0) add(hand, ofClass);
    for (const combo of combosOf(hand)) {
      const own = hands[combo];
      // A zero must be written when the class would otherwise apply to this combo.
      if (own && ((own[actionId] ?? 0) > 0 || ofClass > 0)) add(combo, own[actionId] ?? 0);
    }
  }
  return items.join(",");
}

export function formatStrategy(strategy: Strategy): string {
  return strategy.actions
    .map(({ id, kind, sizeBb }) => {
      const name = sizeBb === undefined ? NAMES[kind] : `${NAMES[kind]} ${sizeBb}`;
      return `${name}: ${formatRange(strategy, id)}`.trimEnd();
    })
    .join("\n");
}

function parseWeights(list: string, line: string, errors: string[]): Map<string, number> {
  const weights = new Map<string, number>();
  for (const item of list.split(",").map((part) => part.trim())) {
    if (item === "") continue;
    const [hand = "", weight = "1", ...rest] = item.split(":").map((part) => part.trim());
    if (rest.length > 0) errors.push(`${line}: ${item} is not a hand with a weight`);
    else if (!WEIGHT.test(weight)) errors.push(`${line}: ${hand} has an invalid weight`);
    else if (weights.has(hand)) errors.push(`${line}: ${hand} is repeated`);
    else weights.set(hand, Number(weight));
  }
  return weights;
}

/** Reads the text written by `formatStrategy`. The result is validated like any outside data. */
export function parseRangeText(text: string): ParseResult {
  const errors: string[] = [];
  const lines: { action: Action; weights: Map<string, number> }[] = [];

  text.split(/\r?\n/).forEach((raw, index) => {
    if (raw.trim() === "") return;
    const line = `Line ${index + 1}`;
    const colon = raw.indexOf(":");
    const header = raw.slice(0, colon).trim();
    const match = HEADER.exec(header);
    if (colon < 0 || !match) {
      errors.push(
        colon < 0 || header.includes(",") || /^[AKQJT2-9]{2}/.test(header)
          ? `${line}: start the line with an action, such as "Call:"`
          : `${line}: unknown action ${header}`,
      );
      return;
    }
    const kind = match[1]!.toLowerCase().replace("-", "") as ActionKind;
    const sizeBb = match[2] === undefined ? undefined : Number(match[2]);
    const id = `${kind}${sizeBb ?? ""}`;
    if (lines.some((l) => l.action.id === id)) {
      errors.push(`${line}: action ${header} is repeated`);
      return;
    }
    lines.push({
      action: sizeBb === undefined ? { id, kind } : { id, kind, sizeBb },
      weights: parseWeights(raw.slice(colon + 1), line, errors),
    });
  });
  if (errors.length > 0) return { ok: false, errors };

  const names = new Set(lines.flatMap((l) => [...l.weights.keys()]));
  if (names.size === 0) return { ok: false, errors: ["Nothing to import"] };

  const hands = Object.fromEntries(
    [...names].map((name) => [
      name,
      Object.fromEntries(
        lines.map(({ action, weights }) => [
          action.id,
          weights.get(name) ?? (isCombo(name) ? weights.get(handClassOf(name)) : undefined) ?? 0,
        ]),
      ),
    ]),
  );
  return parseStrategy({ actions: lines.map((l) => l.action), hands });
}
