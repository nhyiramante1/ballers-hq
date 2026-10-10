Status: submitted

# Web app phase 3, slice 2: wide match screen

## Scope and provenance

- Branch: `codex-new/web-wide-match`
- Assigned and implemented base: `feature/matchday@5bf5f126b3a276a8c7d180f47d8307077cbd2269`
- Claim commit: `899f877f` (`start: web app phase 3 slice 2 match screen`)
- Product scope: the existing mobile match screen composed into slice 1's web-wide shell. No server,
  contract, schema, migration, dependency, native configuration, deployment, production account,
  or production data changed.

At web widths of 1024 CSS pixels and above, the match screen opts into the existing flexible main
column plus 330 px context rail. The main column keeps the matchup, pitch and lineup, roster, and
the remaining match content. The rail owns match status and lock progress, the viewer's check-in
and RSVP controls, match roles such as the kit, and sharing. Below 1024 px and on native platforms,
the existing single-column composition remains in use.

## Visual evidence

All captures use the fictional guest/demo match. They were inspected after capture.

- [1280 px, light](../release/evidence/web-wide-match/match-demo-1280-light.png)
- [1280 px, dark](../release/evidence/web-wide-match/match-demo-1280-dark.png)
- [1440 px, light](../release/evidence/web-wide-match/match-demo-1440-light.png)
- [1440 px, dark](../release/evidence/web-wide-match/match-demo-1440-dark.png)
- [375 px, dark, unchanged narrow composition](../release/evidence/web-wide-match/match-demo-375-dark.png)
- [1023 px, dark, narrow side of boundary](../release/evidence/web-wide-match/match-demo-1023-dark.png)
- [1024 px, dark, wide side of boundary](../release/evidence/web-wide-match/match-demo-1024-dark.png)

Browser measurements recorded `scrollWidth === innerWidth` for every captured width: 375, 1023,
1024, 1280, and 1440. At 1023, status and lock progress remain in the pinned narrow header and the
check-in call leads the existing centered column. At 1024, status and lock progress move to the
rail beside the lineup. The stack route retains its own theme control at wide widths, following the
slice 1 review correction.

## Correctness boundaries

- The screen uses slice 1's `useWideWebLayout`, which requires both web and a width of at least
  1024. No native or narrow-web predicate changed.
- The status pill and lock progress have one owner: pinned header below the boundary, rail at and
  above it.
- Check-in has one owner: the existing leading call or fallback section in the narrow column, and
  the corresponding call or fallback section in the wide rail.
- RSVP, role claim/release, and share each reuse the existing component and handler. The main copy
  is suppressed while the rail owns it. The wide path also suppresses the redundant rejoin prompt
  because the rail's RSVP control already owns the return action.
- The roster, pitch, lineup edit/generation controls, invitation response, result, ratings, recap,
  match details, cancellation, and safety controls remain in the main column with their existing
  conditions and handlers.
- `Screen` still places main content before context content in DOM order, preserving the slice 1
  keyboard order rather than visually reordering focus.
- Cancelled matches opt into the wide shell too, with their status in the rail and cancellation
  explanation in the main column.

## Mutation evidence

Each probe was applied alone, run against the rendered match screen, and restored before clean
validation.

| Rule | Mutation | Observed failure |
| --- | --- | --- |
| Wide status is owned by the rail | Swapped the single wide `StatusPill` from the rail into the pinned header, preserving the total count | Composition test rejected the pinned owner at the 1024 boundary. |
| Wide RSVP has one owner | Removed the `!wideWeb` guard from the main-column RSVP panel | Composition test expected one RSVP control and received two. |
| Roles remain reachable in the rail | Removed `rolesPanel` from the wide context | Composition test failed because `Match roles` was absent. |

No mutation remains in the tree.

## Validation

- Focused regression suite: **7 files, 71/71 tests passed**. This covers the rendered match screen,
  result actions, reachability, check-in source composition, shared wide `Screen`, the 1024 boundary,
  and time-bounded sharing.
- Mobile TypeScript check: passed.
- `git diff --check`: passed.
- Visual capture: 375, 1023, 1024, 1280, and 1440 had no horizontal overflow; both themes were
  captured at 1280 and 1440.
- Runtime: the assigned base carries iOS fingerprint
  `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`. This branch changes TS/TSX composition, tests,
  documentation, and PNG evidence only; no native or dependency input changed.

The author did not run the full release suite; the assignment asks for focused tests plus typecheck,
and the independent reviewer or merge seat retains the release gate. No real account capture was
required or claimed. No production system, live account, EAS update, build, deployment, feature
branch, or `main` branch was changed.

Next owner: Claude OG, independent reviewer. Required reasoning: Sol Medium. Immediate next action:
review the 1023/1024 ownership boundary, the one-owner rendered witness, and the visual evidence.
Following-stage blocker: reviewer acceptance and the owner's go before integration or publication.
