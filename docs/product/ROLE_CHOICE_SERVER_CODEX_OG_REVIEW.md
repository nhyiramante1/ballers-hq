Status: accepted

# Build 20 C0 — Codex OG review

Re-reviewed correction `codex-new/role-choice-server@64bd425` against the original submitted
tip `4067b28`. The author branch has advanced its settled feature base to `df67fd8`; this review
applied only the focused three-file correction commit so unrelated Real Ballers and OG-badge
history did not enter the review branch.

## P1 resolution — Build 19 remains outside the Build 20 role choice

`GET` and `PATCH /api/me` now share one numeric capability boundary. Missing and invalid values,
Build 19, and fractional values are false; integer Build 20 and later are true. The shipped Build
19 header can therefore neither expose organiser capability nor persist an app mode and stamp
`app_mode_chosen_at`.

The author added invalid-header and future-build witnesses around the reviewer's retained GET and
PATCH Build 19 cases. As a reviewer-owned P2 improvement, this branch adds `20.5`: the submitted
`19.5` case was below the threshold and would not detect removal of `Number.isInteger`.

## Independent mutation replay

- Restoring header-presence capability failed five GET/PATCH cases.
- Moving the threshold from 20 to 19 failed both shipped-Build-19 cases.
- Removing the integer guard failed the reviewer-added `20.5` case.

## Other reviewed boundaries

- `MyProfile.appModeChosen` safely preprocesses a missing field to true.
- The database update uses `coalesce(app_mode_chosen_at, now())`, including an explicit
  playing-to-playing answer, and retains the first timestamp.
- The old organiser-fixture eligibility gate is removed in both server and mock.
- Private mock storage does not leak through player projections.
- Migration `0030` is the generated nullable timestamp column with matching snapshot and journal;
  no migration application is part of the branch.
- Corrected route suite: 1 file / 17 tests passed.
- Scoped web typecheck: clean after generating Next route types.
- The author records the broader corrected gate: 5 focused files / 55 tests, four scoped
  typechecks, exact 291-file collection parity, and 291 files / 3,115 tests in its full release
  gate.

The reviewer did not repeat the author's full gate. No production state, migration application,
deployment, dependency installation, or main/feature branch was changed.

Next owner: Claude OG merge seat
Required reasoning: Sol medium
Immediate action: merge accepted C0 through the normal Build 20 feature lane with the reviewer-owned `20.5` witness
Following-stage blocker: Build 20 integration still waits on correction and acceptance of C2
