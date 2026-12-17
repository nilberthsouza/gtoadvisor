# Training mode (Practice)

The Practice section plays heads-up hands against a reference strategy and scores each decision.
The spot today is a sample: BTN against CO, 3-bet pot, 30 bb, from the flop. The reference
strategies are **illustrative sample data, not solver output**, and the screen says so.

## A hand
- The hero is on the button; the villain acts first. Cards come from a seeded shuffle, so a seed
  replays the same deal. Randomness of the villain: off, high or low.
- Each hero decision is scored against the reference frequencies at that node. Categories: best,
  good, wrong, blunder (symbol and wording, never colour alone).
- After a hand you can repeat it, deal the next one, or open the review and try another action at
  any earlier decision; every attempt is a separate path.

## Showdown (issue 14)
`src/core/training/showdown.ts` evaluates 5 to 7 cards (all nine categories, kickers, the wheel,
best five of seven) and settles the pot: the better hand takes it, equal hands split it exactly in
big blinds (no odd chips). The result line names what each side shows. No EV comes from a showdown.

## Keyboard (issue 20)
| Key | Action |
|---|---|
| F, X, C, B, R, A | fold, check, call, bet, raise, all-in |
| N | next hand |
| Shift+R | repeat the hand |
| Space | open the review |
| Left, Right | step through decisions in the review |

Keys follow the single-key preference in Settings, are ignored while typing or in a dialog, and a
key with nothing to do falls through (F still toggles focus mode when folding is not an option).
With several bet sizes, B and R pick the first. Every action also has a button with its shortcut
announced (`aria-keyshortcuts`). The manual screen reader pass is still open.

## Saved sessions (issue 18)
Each hero decision is written to SQLite: session, hand, branch, sequence, node path, board, the
reference used, the answer, category, score and the pot, stacks and frequencies. A session keeps an
immutable configuration snapshot (seed, randomness, spot). If a write fails an alert says so and
play continues. After a restart, **Resume saved session** replays the newest hand from the seed and
the stored actions.

Limits: resume restores only the last branch of the newest hand; a session is finished only when
you start another; the history panel and statistics still read localStorage.
