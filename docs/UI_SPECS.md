# UI specifications

## Tokens (initial)
background #111315, secondary #1B1E21, surface #262A2E, border #383D42, text #F2F4F5,
muted text #A5ADB5. Actions: fold blue, call green, raise red, check neutral gray, disabled dark
gray. Color is never the only signal: every action also has a label or symbol.

Values live in src/styles/tokens.css, which is the source of truth. Controls use
`border-control` (3:1); `border` is for decorative separators. The accent (amber) is not an action
color. tests/unit/tokens.test.ts checks the contrast pairs.

## Components (src/components)
- Button: `secondary` (default), `primary`, `nav`; `type="button"` unless set.
- TextField: visible label, optional hint and error linked to the input.
- Tabs: one tab stop; Left/Right (wrapping), Home and End move and select; the panel is focusable.
- Dialog: native modal; focus moves inside on open and returns to the opener; Escape or Close ask
  the owner to close it. Its own shortcuts go in the `shortcuts` prop; the page's are blocked.
- Select: the dropdown; a native `select` with the same label, hint and error as TextField.
- Tooltip: on hover and focus, hoverable, dismissed with Escape; describes its trigger.
- Table: caption, column headers, first column as row header, "No data" when empty. Sorting comes
  with the solution library (M02).
- Panel (titled region) and Stack (spaced column or row): layout.

## Focus mode and settings
"Focus mode" (button or F) hides the sidebar. Settings has the tabs Storage and Keyboard
shortcuts; the latter lists every shortcut as Available or Planned and can turn single-key
shortcuts off.

## Navigation
Study, Practice, Analyze, Range Builder, Solutions, Drills, Settings, in a left sidebar. The app
opens on Study. Choosing a section marks it with `aria-current` and moves focus to its heading.
Unbuilt sections say "Not available yet." Storage status is under Settings; storage failures are
announced on every section.

## Layouts
- Analysis: matrix at center/left; action distribution, hand and combo detail and range
  statistics on the right; configuration toolbar on top.
- Solution library: filter sidebar, results with search and sort, metadata and favorites.

## Targets
1920x1080, 1600x900, 1366x768, resizable. Desktop first. Minimum window 1024x700.

## Reference screenshots (reviewed 2026-12-08)
The owner supplied four screenshots of the reference product. They are not stored in the
repository. Only the information architecture is used; identity, colors, wording and assets are
our own, and nothing is locked behind a plan.

- Library: single-choice filter groups with "Any" (game, players, stack, bet sizes, rake, opening
  size, cash drop) above a dense list (favorite, stack, type, rake, open, 3-bet, cash drop) with a
  result count. We add search, sort, status, origin and details.
- Strategy viewer (for M03): one column per position across the top with its stack and actions;
  13x13 matrix at the left with each cell split by action frequency; at the right, tabs for
  overview, table diagram and equity chart, then one card per action with frequency and combos, a
  distribution bar, and per-combo detail.

## Range viewer (Study)
Strategy selector with its provenance, 13x13 matrix at the left, range summary and hand detail at
the right (below on narrow windows). Cells are split by frequency, most aggressive first, and also
say it in text: the main action's letter (A, R, B, C, X, F) and its percentage when mixed. A hand
without data is hatched and shows a dash. Colors: raise and bet red, call green, fold blue, check
gray, all-in violet. Matrix keys: arrows, Home/End (row), Ctrl+Home/End (corners), Space or Enter
to select, Delete to clear.

Above the matrix: "Compare with" (None by default), "Import range" and "Export range". Export is a
dialog with read-only text and Copy. Import asks for a name and the text, and stays open with the
problems found. Imported ranges are saved, with an optional
position and stack. "Position" and "Stack" filters offer only existing values; a strategy without
the value matches only "Any". "Delete range" appears for saved ranges and asks first. If saved
ranges cannot be read, the sample ones stay usable and the problem is stated. The comparison is a panel below the
matrix: actions in the shared combos, then up to 20 hands that differ most; choosing one selects
it in the matrix.

## Range Builder
Tools on top: Brush (one per action, plus Erase), Tool (Paint, Lock, Unlock), Suits (checkboxes;
none chosen means all), category buttons (Pairs, Suited, Offsuit, Broadway, Aces, Suited
connectors), Undo, Redo and Clear range. Clicking a hand, or Space/Enter on it, applies the tool
to its combos (only the chosen suits); Delete erases the focused hand. The matrix, summary and hand
detail are those of the viewer. A locked hand has a solid frame and a lock, a partly locked one a
dashed frame; the cell label says "locked" or "partly locked". Every edit is announced in a status
line ("Painted 6 combos with Raise 2.5 bb", "Nothing changed" when all aimed combos are locked or
already so). Ctrl+Z undoes, Ctrl+Shift+Z redoes, Ctrl+X asks before clearing (locks stay).

Actions: "Frequency" and "Rest goes to" set a two-action mix. "New action" (raise, bet, call,
check, all-in, fold) with "Size (bb)" for bet and raise adds one; "Resize" and "Remove" act on the
brush's action. A removed action's share goes to fold, or to the first other action. Both are
refused while a locked combo uses the action.

Saved ranges: a range the user built can be saved over ("Save changes", which also renames) or
saved as new; locks are saved with it. The load dialog deletes a saved range after confirmation.

Evaluate compares with a chosen reference and warns when position or stack differ or are missing on
one side. "Range statistics" shows each action's share of all 1326 combos and the combos with data
per category. "Opponent view" shows a provided or saved range, read-only, under the builder.

## Solution library
Filters in a sidebar (side by side below 1200 px), results with name and provenance in the same
cell, favorite toggle, details of the selected solution below. Filter values come from the
library itself. Removing sample data asks first. Ctrl+F focuses the search.

Original visual identity only.

## Training (Practice)
Defined in TRAINING_UI.md: table, hand result panel, review, session setup, paths, keyboard and
accessibility. Proposal of 2026-12-10, pending the owner's confirmation.
