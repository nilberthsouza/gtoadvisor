# Implementation plan

One milestone (or one slice of it) per task, tests first. Definitions in `milestones/`.

M00 Foundation -> M01 Design system -> M02 Solution library -> M03 Range viewer ->
M04 Range builder -> M05 Drills -> M06 Training -> M07 Statistics -> M08 Engine integration ->
M09 Advanced analysis.

M08 depends on engine M00-M05 and on contract 1.0 being implemented there. M00-M07 never wait
for the solver: they use fixtures, manual and provisional strategies.

Git: conventional commits, feature branches, pull requests, CI before merge, tags per milestone.
GitHub remotes and Milestones exist; close each milestone there when it is done. Projects are not used yet.
