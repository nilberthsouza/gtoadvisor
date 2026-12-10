# Training UI (M06): definition

Status: proposal of 2026-12-10, to be confirmed by the owner. Items marked **Decision** are open.

## Where this comes from
The owner supplied two screenshots of a trainer prototype (a hand-result panel with a score ring,
a move label and street badges, over a six-seat table) and the prototype file itself, built by
another assistant, which stopped working. The file is a fragment (hand scenarios, a preset menu,
the result-panel code). It is a visual reference only, like the screenshots in UI_SPECS.md: no
code, wording, colors or assets are copied (LEGAL_AND_IP.md). It also shows why it cannot be
adopted as is:

| Prototype | Problem | Our answer |
|---|---|---|
| Caption "GTOW SCORE" | Third-party name and branding | "Reference score" |
| Four hard-coded hands with invented scores (33%, 52%, 100%) | Not computed from any strategy; looks like GTO output (BR-2) | Score is computed from the reference strategy used and says which one |
| A "Simulate WRONG / BEST / BLUNDER" menu that forces a result | Fakes a result | Not in the product. Fixtures feed tests and screenshots only |
| One fixed line per hand (flop, turn, river and the villain reply are written down) | No real postflop paths | Hand tree, see "Paths" below |
| Best move is "✓✓" in one hand and "✓" in another | Inconsistent symbol | One mapping, see "Move categories" |
| Color carries the verdict | Color-only signal | Label and symbol always, color as a third cue |
| Villain card cut in half, content clipped at the right edge | Layout bug | Nothing clips from 1024x700 |
| Global `onclick` functions, one HTML file | Not our architecture | React feature + pure core, tests first |

## Screens (section Practice)

### 1. Table
- Oval table with six seats: UTG, HJ, CO, BTN, SB, BB. Each seat shows position and stack in bb.
  Seats that folded are dimmed; the acting seats have a colored ring and the dealer button sits
  next to its seat. The villain seat shows the opponent's cards face down until showdown.
- Center: spot title ("BTN vs. CO, 3-bet, 30bb") with an info tooltip (source, reference type),
  pot in bb, up to five board cards, and the pot chip with its amount.
- Hero cards beside the hero seat. Cards show rank and suit symbol; suit is never color only.
  Four-color deck is the default, a classic two-color deck is a setting.
- Action bar under the table: one button per action of the node (Fold, Check, Call, Bet or Raise
  with each allowed size, All-in), with a letter shortcut shown. Sizes come from the drill
  configuration. In Frequency input mode the bar is replaced by one slider per action.
- Side arrows step back and forward through the decisions of the hand (review).
- Above the table: mode, difficulty, RNG mode, hand number and a Pause button.

### 2. Hand result (replaces the action bar when the hand ends)
- Score ring with the percentage in the middle and the caption "Reference score". The ring is a
  `meter` with an accessible name; the percentage is also text.
- Move label with its symbol (BEST MOVE, GOOD MOVE, WRONG MOVE, BLUNDER).
- Street badges PREFLOP, FLOP, TURN, RIVER, one per street, each in one of five states:

| State | Meaning | Look |
|---|---|---|
| best | the decision matched the reference's top action | "✓✓" + green |
| good | a legitimate action of the reference mix | "✓" + green |
| wrong | an action the reference rarely takes | "!" + red |
| blunder | an action the reference practically never takes | "▲" + red |
| neutral | the hero had no decision on that street (forced, or the other player acted) | no symbol |
| not reached | the hand ended earlier | dimmed, no symbol |

- Buttons: Repeat hand (same cards, same seed, from the start), Next hand (primary), and a "More"
  menu: Review decisions, Try another action, Open the spot in Study, Copy hand history.
- Under the panel, one line with the reference used and its origin and classification (BR-1), and
  for non-solver data the notice "Sample reference, not solver output" (BR-2).
- EV loss is shown only when the reference has EV from a reliable source (BR-6); otherwise the
  line "EV loss: not available for this reference" is shown, never an estimate.

### 3. Review
Arrows or Left/Right move between decisions. For each: the board and pot at that node, the hero
combo, the reference frequencies as a bar with labels, the action taken, its score and category.
"Try another action" replays the node with a different action (see Paths).

### 4. Session setup (before M05 exists)
A single dialog: spot or solution (from the library), mode (Full Hand, Street, Spot), difficulty
(Standard, Grouped, Simple), input (Actions, Frequency), RNG (off, High, Low, with seed), board and
hand selection. M05 later saves these as named drills. The configuration is snapshotted with the
session (BR-8).

## Move categories and score (Decision: thresholds)
Our own definition, since the reference leaves the formula unspecified (REFERENCE_DOCUMENTATION R3).

- For a hero decision with the reference frequencies `f` of the hero's combo at that node:
  `decisionScore = min(1, f[chosen] / max(f))`. A combo with no data at that node is not scored
  (BR-4) and the hand says so.
- Grouped difficulty: sizes of one kind add up before the ratio (AT-R3-3).
- Category per decision: best >= 0.95, good >= 0.50, wrong >= 0.10, blunder < 0.10.
- Hand score: the mean of the scored decisions, shown as a percentage. Hand label: best >= 95%,
  good >= 70%, wrong >= 40%, blunder < 40%.
- This is a frequency score, not accuracy against truth and not EV loss (BR-5). With provisional
  or sample references the panel says so (BR-2).

## Paths (multiple postflop simulations)
The hand is a walk through a tree, not a script.

- A node is: street, board so far, pot, stacks, player to act, and the action history (its path).
- Hero decisions are graded against the reference strategy of that node. Opponent actions are
  sampled from the reference strategy of the opponent's combo at that node, using a seeded
  generator derived from (session seed, hand number, node path). The same seed replays the same
  hand (AT-R3-1); a different hero action leads to a different node and therefore a different
  continuation.
- The board run-out (flop, turn, river) comes from the seeded deck and does not depend on the
  betting, so changing an action does not change the cards. This keeps "Try another action"
  comparable.
- Repeat hand replays from the start with the same cards and the same opponent rolls.
  Try another action returns to a chosen hero node and lets the user pick again; the new path is
  stored as a branch of the same hand and both appear in the review.
- Terminals: a fold (no showdown) or a showdown, decided by a hand evaluator, with pot and stack
  accounting in bb. No EV is derived from the showdown result.
- A node without a reference strategy ends the hand there: "No reference beyond this point", and
  later streets are shown as not reached (BR-4). Street and Spot modes start at any node.
- Modes: Full Hand starts preflop; Street starts at a chosen street with a generated history; Spot
  starts at one node.
- Postflop references come from solver output (engine M06 and M07, contract change needed),
  imported or custom strategies. Until then only small, labelled sample trees exist, enough to
  test branching.

## Persistence
Every decision is stored with: session, hand, node path, board, pot, stacks, hero combo, action
taken, the reference strategy (id and the frequencies used), RNG roll, score and category. Statistics
(M07) are queries over these rows (BR-7). The exact tables are reviewed against DATA_MODEL.md before
the migration; a released migration is never edited.

## Keyboard
Single-key shortcuts follow the existing preference (they can be turned off); each action also has a
button and Tab order.

| Key | Action |
|---|---|
| F, X, C | Fold, Check, Call |
| B or R | Bet or Raise (cycles sizes with the same key; Enter confirms) |
| A | All-in |
| N | Next hand |
| Shift+R | Repeat hand |
| Left, Right | Previous or next decision in review |
| Space | Pause or resume |
| Ctrl+Z | Back one decision when the mode allows it |

## Accessibility
- The table is described in a visually hidden live summary: street, board, pot, hero hand and
  position, stacks, last action of the opponent. It updates after every action.
- Opponent actions and the hand result are announced in a status region.
- Seats and cards have text names ("Hero, button, 22 bb", "ace of hearts").
- The ring is not the only carrier of the score; the percentage and label are text.
- Focus moves to the first action button for each decision and to Next hand when the hand ends.
- Axe test for the table, the result panel and the review.

## Layout
Targets as in UI_SPECS (1920x1080 down to 1366x768, minimum 1024x700). The table scales with the
window; the result panel sits under the table, and below 1200 px the review detail moves under it.
Nothing may be clipped at the minimum size.

Original visual identity only.
