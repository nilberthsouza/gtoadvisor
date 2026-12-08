# Business rules

- BR-1 Every strategy shows its origin and classification wherever it is displayed or scored.
- BR-2 Only `solver_output` may be called a solver solution; nothing heuristic is called GTO.
  A converged label requires engine diagnostics.
- BR-3 A partial result is always labelled partial.
- BR-4 Missing data is distinct from zero frequency.
- BR-5 Strategic accuracy, frequency similarity and EV loss are separate metrics.
- BR-6 EV is shown only when it comes from a reliable source; it is never estimated silently.
- BR-7 Statistics derive only from recorded training decisions.
- BR-8 A session keeps the configuration it was played with.
- BR-9 AI-generated strategies store model, version, date and prompt/configuration.
- BR-10 Destructive actions require confirmation.

Feature-specific rules are added by each milestone.

## Strategies (M03)
- Names are canonical: higher rank first ("AKs"); pair combos list suits as s, h, d, c ("AsAh").
- A strategy entry is keyed by hand class or combo; a combo entry overrides its class.
- Each entry's frequencies are within [0, 1] and add up to 100% (0.1% tolerance for rounding);
  accepted entries are normalized to exactly 100%. An omitted action in an entry is 0.
- A hand without an entry has no data. Totals are computed over the combos that have data, and the
  number of missing combos is reported next to them.
- All outside data (imports, AI output, storage) goes through `parseStrategy`.
- Range text has one line per action ("Fold", "Check", "Call", "Bet 2", "Raise 2.5", "All-in")
  followed by `hand:weight` items. A missing weight is 1, a combo overrides its class, a hand in no
  line has no data. Nothing is guessed: a line without an action is rejected.
- Imported text is always "Imported · Imported reference", whatever its source was.
- A stored range with invalid data is left out and named, never repaired.
- Comparison covers only the combos with data in both; the rest are counted, not treated as zero.
  Actions match by kind and size. A hand's difference is the share of it played another way
  (frequency similarity, never accuracy or EV).

## Solution library (M02)
- Provenance wording comes only from `src/core/solutions/provenance.ts`.
- Every solution that is not completed is labelled as partial or incomplete.
- Sample solutions are labelled "Sample data". They are loaded only on request, describe spots
  without strategies, never pose as solver, benchmark or imported data, and can be removed.
- Filters: values of one filter are alternatives, filters combine, and a solution that does not
  specify an attribute never matches a filter on it. Unspecified values sort last.
- Search matches part of the name; case is ignored for unaccented letters only.

## Range builder (M04)
- Editing works on the 1326 combos. A locked combo is never changed by painting, erasing or
  clearing.
- Painting sets a mix of the actions, normalized to 100%; erasing returns a combo to no data.
- Locking and unlocking are undo steps, so undo never rewrites a combo while it is locked. An edit
  that changes nothing adds no step; a new edit drops the redo steps.
- Preflop categories (ours, the reference lists none): pairs, suited, offsuit, broadway (both cards
  T or higher, pairs included), aces (at least one), suited connectors (AKs to 32s).
- The suit filter keeps combos whose two cards are both of the chosen suits; no suit means all.
