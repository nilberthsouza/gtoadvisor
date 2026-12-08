# Reference documentation

Public help pages of GTO Wizard, used only as a functional and UX reference. Summaries are
in our own words. Vendor numbers quoted by those pages are vendor claims, not our targets.

**Review log**

| Date | Pages | Method | Result |
|---|---|---|---|
| 2026-12-08 | R1-R10 | Text fetch of public pages | All 10 loaded. Screenshots were **not** visually inspected (only alt text, mostly generic). Videos not reviewed. |
| 2026-12-08 | R2 | Text fetch, re-read for M04 | No preflop categories listed. Screenshots not inspected. |

Before implementing a feature, re-read its page, look at its screenshots, and add a log row.
Pages are mostly undated (some content dates from 2022-2024), so the product may differ today.

**Legal note (all entries):** workflows and general-purpose features may be reimplemented
independently. No text, image, icon, data or code is copied. No private area was accessed.

---

## R1. Manage Training Drills
- URL: https://help.gtowizard.com/manage-training-drills/ (accessed 2026-12-08). Covers: drills (M05).
- Requirements: a drill is a saved trainer configuration; user drills and built-in drills;
  per drill play, edit, rename/description, duplicate, export (clipboard), stats; import;
  tags with name and color; filter "all tags" / "any tag"; sort by name, format, hands
  played, score; drag to reorder.
- Workflow: duplicate a drill, change one variable, play, compare stats.
- Acceptance tests derived: AT-R1-1 ALL returns only drills holding every selected tag;
  AT-R1-2 ANY returns drills holding at least one; AT-R1-3 a duplicate is independent of its
  source; AT-R1-4 export then import reproduces configuration and tags; AT-R1-5 order persists.
- Differences: keyboard reordering is required (not only drag); delete is required by our
  specification (the page does not mention it); export also to a versioned JSON file.
- Unspecified by the page: delete behaviour, limits, default sort, export format.

## R2. How To Use The Range Builder
- URL: https://help.gtowizard.com/how-to-use-the-range-builder/ (accessed 2026-12-08). Covers: M04.
- Requirements: pick solution, spot, optional board/texture, difficulty; paint hands, combos or
  categories with a chosen strategy; pin a hand to edit its suits; lock combos so later category
  painting skips them; suit filter; view modes (range height, full height, normalized); opponent
  range; reveal reference frequencies; focus mode (F); undo, redo, clear all; submit for
  per-combo grading, 0-100% summary, best/worst categories, comparison by hands / draws / equity
  buckets; action grouping changes the grade; copy as Pio / GTO+ range text.
- Acceptance tests derived: AT-R2-1 category paint leaves locked combos unchanged; AT-R2-2 undo
  then redo restores exact frequencies; AT-R2-3 regrouping recomputes the score; AT-R2-4 an
  exported range re-imports with the same weights.
- Differences: undo is Ctrl+Z and redo Ctrl+Shift+Z (the page lists Ctrl+X / Ctrl+Y); our
  Ctrl+X clears the selection with confirmation. A heuristic reference yields a "similarity"
  score, never a GTO score.
- Unspecified: score formula, category definitions, undo depth, full hotkey list.

## R3. How To Use The Trainer
- URL: https://help.gtowizard.com/how-to-use-the-trainer/ (accessed 2026-12-08). Covers: M06.
- Requirements: Full Hand / Street / Spot modes; Standard / Grouped / Simple difficulty; Actions /
  Frequency input; 1-100 RNG with High, Low or off, chosen before the session; opponents play at
  solution frequencies; spot, board, subset and hand selection (including "close decisions");
  history and replay; pause after action or mistake; optional time bank; up to 4 tables.
- Acceptance tests derived: AT-R3-1 same seed and configuration deal the same sequence; AT-R3-2
  High RNG maps high rolls to more aggressive actions, Low RNG the reverse; AT-R3-3 grouped
  difficulty accepts any size in the group; AT-R3-4 RNG mode is fixed for a session.
- Differences: multi-table and time bank are outside M06 scope. "Close decisions" requires
  reliable EV data and stays unavailable without it.
- Unspecified: scoring formula, frequency-mode grading, most defaults.

## R4. Custom Solving Overview
- URL: https://help.gtowizard.com/custom-solving-overview/ (accessed 2026-12-08). Covers: M08, M09.
- Requirements: user-editable ranges, stack, pot, actions and betting tree.
- Acceptance test derived: AT-R4-1 every one of these inputs is part of the solve request.
- Differences: solving runs locally. Unspecified: performance and formats.

## R5. Custom Solving FAQ
- URL: https://help.gtowizard.com/custom-solving-faq/ (accessed 2026-12-08). Covers: M08.
- Requirements: prefill ranges/stack/pot from an existing spot; range editor with weights and
  text import; bet sizes as percent of pot, geometric or multiple of previous bet; save and load
  parameters; history of solves. Stated limits of that product: heads-up postflop, chip EV,
  stack-to-pot ratio up to 100.
- Acceptance test derived: AT-R5-1 saved parameters reload to an identical request.
- Differences: our limits are whatever the engine reports through `capabilities`.

## R6. How To Build Custom Solutions
- URL: https://help.gtowizard.com/how-to-build-custom-solutions/ (accessed 2026-12-08). Covers: M08, engine M04/M06.
- Requirements: fixed or automatically simplified bet sizes, per player and per street; all-in
  thresholds (force and add); merging of near-equal sizes; node editing; preflop setup with
  players, stacks, blinds, antes (per player, total, BB), straddles, rake and cap, chip EV or ICM.
- Acceptance tests derived: AT-R6-1 sizes a and b (a > b, fractions of pot) merge when the
  threshold exceeds (1+a)/(1+b)-1; AT-R6-2 a bet above the force-all-in threshold becomes all-in;
  AT-R6-3 total ante is split across seats and sums to the configured value.
- Differences: engine starts with fixed trees only; automatic size selection is not planned
  before engine M08. The page contradicts itself on preflop support.

## R7. How To Train Against Custom Solutions
- URL: https://help.gtowizard.com/how-to-train-against-custom-solutions/ (accessed 2026-12-08). Covers: M06, M08.
- Requirements: start training from a solution view or from trainer settings; clear board for
  random flops; one solution and stack depth per session on that product.
- Acceptance test derived: AT-R7-1 training from a solution inherits its board and ranges.
- Differences: partial solutions are labelled during training.

## R8. Accuracy and Benchmarks
- URL: https://help.gtowizard.com/accuracy-benchmarks/ (accessed 2026-12-08). Covers: engine M05/M07.
- Content: vendor claims (win rate against a public bot, EV capture and Nash distance against a
  commercial solver). No definitions or method on the page.
- Requirement taken: publish our own benchmarks with metric definitions and full configuration.
- Acceptance test derived: AT-R8-1 each benchmark records metric, units, config, version, seed.

## R9. Measure Performance
- URL: https://help.gtowizard.com/measure-performance/ (accessed 2026-12-08). Covers: M07.
- Requirements: move categories (best, correct, inaccuracy below 3.5% frequency, wrong,
  blunder); total EV loss, per hand and per mistake; frequency difference = frequency of the
  most frequent action minus frequency of the chosen action, averaged; stats filtered by format
  and date; sortable hands and sessions with replay.
- Acceptance tests derived: AT-R9-1 for raise .2 / call .5 / fold .3, choosing raise gives a
  difference of .3; AT-R9-2 without EV data, EV metrics and EV-based categories show
  "unavailable", never zero.
- Differences: our categories and thresholds will be defined in BUSINESS_RULES.md at M06.
- Unspecified: score formula, "significant EV loss" threshold.

## R10. Practice Mode Overview
- URL: https://help.gtowizard.com/practice-mode-overview/ (accessed 2026-12-08). Covers: navigation.
- Content: index of trainer, drills, performance and range builder. No new requirements.
