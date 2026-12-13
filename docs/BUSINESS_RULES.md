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
- Frequency similarity of a comparison is 1 minus the mean difference over the combos with data in
  both, shown as a percentage; it is absent when no combo is shared. In the range builder it is
  computed against a reference the user picks, and the reference's origin and classification are
  shown with it (BR-1). A reference that is heuristic or sample data is never presented as GTO.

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
- There is no normalise tool: every way in (painting, import, load) goes through a mix that adds
  up to 100% or is rejected, so there is nothing left to rescale.
- An action used by a locked combo cannot be removed or resized.
- Only user-created ranges can be overwritten; an imported one keeps what was imported.

## Training (M06), confirmed by the owner on 2026-12-10
- The reference score of a decision is `min(1, f[chosen] / max(f))` over the hero combo's frequencies
  at that node; a combo without data is not scored (BR-4). Categories and hand score thresholds are
  in TRAINING_UI.md.
- Opponent actions are sampled from the opponent combo's reference frequencies with a generator
  seeded by (session seed, hand number, node path): the same seed gives the same hand.
- The run-out does not depend on the betting.
- A node without a reference ends the hand there and is stated, never filled in.
- The score names its reference and that reference's origin and classification (BR-1). It is not
  accuracy or EV (BR-5); EV loss appears only with a reliable source (BR-6).
- Betting is heads-up, in big blinds; bet and raise sizes are totals for the street. A call for less
  than owed returns the excess; an all-in that cannot raise is a call. Minimum-raise rules are not
  modelled yet. Chips are conserved (pot plus stacks).
- The decision score and category thresholds are in `src/core/training/score.ts`: best >= 0.95, good
  >= 0.50, wrong >= 0.10, blunder below; hand label best >= 95%, good >= 70%, wrong >= 40%.
