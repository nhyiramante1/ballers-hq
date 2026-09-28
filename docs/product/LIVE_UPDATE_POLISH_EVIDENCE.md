Status: submitted

# Build 20 live-update polish — evidence

## Scope and provenance

- Branch: `codex-new/live-update-polish`
- Assigned base: `feature/matchday@d9a0bdcbd441`
- Claim commit: `99f2c048` (`start: live-update polish batch`)
- Tested implementation: `af9b9ac7`
- Current review base: `feature/matchday@55c62049`; its accepted post-merge review advanced while this batch was gating and touches five disjoint files.
- Runtime target: build 20 runtime `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`.

This is JavaScript/TypeScript, tests, screenshots, and documentation only. It changes no native
configuration, package manifest, lockfile, migration, dependency, build, deployment, or production
state. Publishing remains the owner's operation.

## Implemented behavior

- **Distinct organiser tab icons.** SDK 57 native symbols give Competitions a trophy and
  Account/Profile a person, with explicit iOS and Android choices. No image or native asset was
  added.
- **Readable bracket names at 390 pt.** Both tie sides retain two lines and opt into native font
  fitting down to 78%. The 390 pt web witness keeps `Riverside` whole while preserving the 16 px
  real crest and score; the automated test pins the shared home/away font-fitting props, not native
  text-layout measurement.
- **Mode card says what the named mode is.** `Playing mode` describes squads, matches, and the player
  profile; `Organising mode` describes the fixtures and competitions being run. The two notification
  consequences remain visible below that description before the switch button.
- **Fixtures hierarchy.** `Fixtures` remains the section heading; `Run your first fixture` is now a
  bold body-level prompt instead of a competing second section heading.
- **In-play progress.** Competition list pills show confirmed results over the format's complete
  fixture count, for example `In play · 4/7`. The server derives confirmed count from the same
  `fixture.counted` boundary used by the table/bracket and derives league/knockout totals from
  accepted entrants. The contract field is additive and optional: an older deployed server remains
  valid and the app falls back to `In play` until the server half is integrated.

## 390 × 844 web-demo evidence

- [Fixtures hierarchy](../assets/live-update-polish/fixtures-390.png) — one dominant `Fixtures`
  heading and a smaller bold first-fixture prompt.
- [Competition progress](../assets/live-update-polish/competitions-progress-390.png) — the six-squad
  league, eight-squad cup, and sixteen-squad cup show `6/15`, `4/7`, and `8/15` respectively.
- [Bracket names](../assets/live-update-polish/bracket-names-390.png) — crests remain, and `Riverside
  FC` wraps between words rather than splitting `Riverside`.
- [Mode card](../assets/live-update-polish/account-mode-390.png) — the Organising card describes the
  current organising surface before the switch consequences.

The web tab bar does not render the native phone symbols. Their iOS/Android distinction is covered
by the focused symbol test and requires the reviewer's native/device inspection if a visual check is
desired. The temporary local Metro real-path allowance and headless-browser profile used for these
captures were removed before validation and are absent from the diff.

## Mutation evidence

Each probe was applied alone, observed failing, and restored before the clean checks.

| Rule | Mutation | Observed failure |
| --- | --- | --- |
| Competitions and Account have distinct phone icons | Replaced Account's person symbols with the trophy symbols | Native-tab symbol test rejected equal iOS icon objects |
| Both bracket sides opt into the same native font fitting | Removed `adjustsFontSizeToFit` | Rendered home/away tie-card witness lost `data-adjusts="true"` |
| A Mode card describes its named current mode | Replaced Playing's current-mode copy with Organising's copy | Current-mode copy witness failed |
| The empty Fixtures prompt is subordinate to the screen title | Promoted `Run your first fixture` back to `section` | Rendered hierarchy witness saw two section-level headings |
| The in-play pill carries progress | Returned the bare status from the progress formatter | Exact `In play · 4/7` witness failed |
| Completed progress counts confirmed fixtures | Forced completed count to zero | Real-database witness received `{ completed: 0, total: 3 }` instead of `2/3` |
| A four-squad knockout has three total ties | Used entrant count as the knockout total | Real-database witness received total `4` instead of `3` |

No mutation remains in the tree.

## Validation

- Focused mobile Vitest: **5/5 files, 43/43 tests passed**.
- Focused real-database competition suite: **1/1 file, 19/19 tests passed**.
- Typechecks: mobile, web (after `next typegen`), shared, and database all passed with the
  workspace-local binaries.
- Collection parity: **315 files**, passed.
- Single full release run: **315/315 files and 3,267/3,267 tests passed** in 241.95 seconds. It was
  not rerun.
- `git diff --check`: passed before the implementation commit and is repeated for submission.

The root pnpm wrapper was not used because this worktree has the owner's external `node_modules`
junction and pnpm refuses to operate on it as an unsafe modules directory. The installed workspace
binaries were invoked directly; no install or dependency mutation occurred.

## Review request

Codex OG: after the copyright-page task, review the native icon choices and wiring, 390 pt name
behavior with crests/scores, current-mode copy hierarchy, Fixtures typography, progress arithmetic,
older-server fallback, and the screenshots above. Fix P2/P3 in the one review round; return only a
P1 or visual-design disagreement. Integration and publishing remain blocked on independent
acceptance.

Next owner: Codex OG — Sol Medium. Immediate action: one-round review on the settled
`feature/matchday@55c62049` base after copyright-page work. Approval required before integration;
only the owner may publish the live update or deploy the optional server response.
