# Implementation plan

One milestone (or one slice of it) per task, tests first. Definitions in `milestones/`.

M00 Foundation -> M01 Design system -> M02 Solution library -> M03 Range viewer ->
M04 Range builder -> M05 Drills -> M06 Training -> M07 Statistics -> M08 Engine integration ->
M09 Advanced analysis.

M08 depends on engine M00-M05 and on contract 1.0 being implemented there. M00-M07 never wait
for the solver: they use fixtures, manual and provisional strategies.

Git: conventional commits, feature branches, pull requests, CI before merge, tags per milestone.
GitHub remotes and Milestones exist; close each milestone there when it is done. Projects are not used yet.

## Deviations proposed on 2026-12-10 (training UI)
Source: the trainer prototype and screenshots described in TRAINING_UI.md. Each deviation says what
changes from the plan above and why. Awaiting the owner's confirmation.

1. **M06 no longer waits for M05.** A session setup dialog (TRAINING_UI.md, screen 4) carries the
   configuration, so training can be built and tried before drill management. M05 then saves those
   configurations as named drills. M06 keeps depending on M03.
2. **M06 is cut into slices:** (a) core: hand tree, seeded RNG, score and categories, pure and
   tested; (b) table UI with fixture trees; (c) result panel and review; (d) persistence of
   decisions; (e) modes, difficulty, RNG and start from a solution (AT-R7-1).
3. **Postflop references do not exist yet.** The solver delivers them only with engine M06-M07,
   after M08 of this app. M06 therefore reads node strategies through a provider and ships small,
   labelled sample trees. Real postflop training needs a contract change in the engine (per-node
   strategies addressable by path and run-out). The contract is still a draft, so no new version is
   needed (API_CONTRACT.md).
4. **A hand evaluator moves into M06.** Showdown needs winner and pot accounting in the app. It
   produces no EV (BR-6).
5. **Score is a frequency score**, defined in TRAINING_UI.md with thresholds the owner must
   confirm. It is not accuracy and not EV loss (BR-5). EV loss waits for solver output.
6. **The preset "simulate" menu of the prototype is dropped.** Fixtures feed tests and screenshots.
7. **M07 gains per-node and per-path breakdowns** (which spots and lines are weak), derived from
   stored decisions (BR-7).
8. **Practice section** hosts the trainer; Drills stays for management (M05). UI_SPECS keeps
   "Practice" and "Drills" as is.
