import type { Action, ActionKind, Frequencies } from "../../core/ranges/strategy";

/** Display order, most aggressive first. */
const ORDER: ActionKind[] = ["allin", "raise", "bet", "call", "check", "fold"];

const NAMES: Record<ActionKind, { name: string; letter: string }> = {
  allin: { name: "All-in", letter: "A" },
  raise: { name: "Raise", letter: "R" },
  bet: { name: "Bet", letter: "B" },
  call: { name: "Call", letter: "C" },
  check: { name: "Check", letter: "X" },
  fold: { name: "Fold", letter: "F" },
};

export const actionLabel = ({ kind, sizeBb }: Action) =>
  sizeBb === undefined ? NAMES[kind].name : `${NAMES[kind].name} ${sizeBb} bb`;

export const actionLetter = (action: Action) => NAMES[action.kind].letter;

export const sortActions = (actions: readonly Action[]) =>
  [...actions].sort(
    (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (b.sizeBb ?? 0) - (a.sizeBb ?? 0),
  );

/** One decimal at most. The nudge keeps exact halves from rounding down through float error. */
export const percent = (share: number) => `${Math.round(share * 1000 + 1e-7) / 10}%`;

/** Actions taken with a frequency above zero, in display order. */
export const taken = (actions: readonly Action[], frequencies: Frequencies) =>
  sortActions(actions)
    .map((action) => ({ action, frequency: frequencies[action.id] ?? 0 }))
    .filter(({ frequency }) => frequency > 0);

/** Colored segments proportional to the frequencies. Always paired with text. */
export const segments = (items: { action: Action; frequency: number }[]) =>
  items.map(({ action, frequency }) => (
    <span key={action.id} className={`action-${action.kind}`} style={{ flexGrow: frequency }} />
  ));
