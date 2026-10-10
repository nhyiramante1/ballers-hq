Status: submitted

# Web app phase 3, slice 1 — wide Home shell

## Scope and provenance

- Branch: `codex-new/web-wide-shell`
- Assigned base: `feature/matchday@c3462888`
- Claim commit: `8833c924` (`start: web wide shell`)
- Assignment still current on `origin/main@8665cf20` at submission.
- Product scope: web Home and shared layout composition only. No server, schema, migration,
  dependency, native configuration, deployment, production account, or production data changed.

At web widths of 1024 CSS pixels and above, the tab bar expands to the shared 1220 px shell,
owns the single theme control, and Home becomes a flexible main column plus a fixed 330 px context
rail. The rail uses the existing match response to show the existing check-in callout when it
applies, the viewer's squad name with confirmed/bench counts, and the next match after the hero.
Below 1024 px and on every native platform, the existing layout path remains in use.

## Evidence

- [1280 px, light, demo](../release/evidence/web-wide-shell/home-demo-1280-light.png)
- [1440 px, dark, demo](../release/evidence/web-wide-shell/home-demo-1440-dark.png)
- [375 px, dark, unchanged narrow layout](../release/evidence/web-wide-shell/home-demo-375-dark.png)
- [1023 px, dark, narrow side of boundary](../release/evidence/web-wide-shell/home-demo-1023-boundary-dark.png)
- [1024 px, dark, wide side of boundary](../release/evidence/web-wide-shell/home-demo-1024-boundary-dark.png)

The browser probe also recorded `scrollWidth === innerWidth` at 375, 1023, and 1024. At 1023 the
context text was absent and the theme control remained in Screen; at 1024 the context text was
present and the theme control moved to the top bar. Keyboard order follows DOM order: top tabs,
theme control, main content, then context actions.

The earlier phase-2 walk on `codex-new/web-inventory-2@fbc0c5ad` proved the same Home component and
`MatchDetail` contract against disposable local PGlite-backed real accounts at 375 and 1280. That
local server and its synthetic sessions no longer exist, so this slice did not claim a fresh
PGlite-backed real-account screenshot. The new composition is data-source agnostic and the demo
evidence exercises populated Home, check-in, own-squad projection, bench calculation, and the
following-match rail. An independent reviewer who requires a fresh local-real visual should repeat
the phase-2 fixture rather than use production.

## Correctness boundaries

- `usesWideWebLayout` requires both `Platform.OS === 'web'` and width `>= 1024`; native never takes
  the wide branch, including at tablet widths.
- Home opts into the shell even with no next match. The rail itself appears only when its real
  match data exists.
- The check-in callout has one owner at every width: inline on narrow Home, in the rail on wide Home.
- Squad totals are derived from `viewedSquadId` and `ownSidePlayers`; an away-squad viewer cannot
  receive the home squad's counts. Bench membership reuses the existing `benchPlayers` rule.
- The theme control similarly has one owner: Screen below the boundary, the top bar above it.
- The theme control is passed outside the router tab children, so it is not registered as a route.

## Mutation evidence

Each probe was applied alone and restored before the clean checks.

| Rule | Mutation | Observed failure |
| --- | --- | --- |
| Wide layout starts at exactly 1024 px | Changed the threshold to 1025 | Boundary test rejected 1024 as narrow. The first form of this witness imported the production constant and false-greened; it was strengthened to literal 1023/1024 assertions before submission. |
| Squad summary is viewer-side only | Counted all match players instead of `ownSidePlayers` | Expected 2 confirmed, received 3. |
| Wide Screen does not duplicate the theme control | Removed the `!wideWeb` ownership guard | Wide-composition test found a Screen theme control instead of none. |

No mutation remains in the tree.

## Validation

- Focused mobile regression: **4 files, 53/53 tests passed** (wide boundary/summary, Screen
  composition, bench, and lineup-view).
- Corrected cross-package source wiring: **11/11 tests passed**.
- Workspace typechecks: shared, database, web, and mobile passed.
- iOS fingerprint: **`0b4273df76854eac2dc3fe993d7ef03aaaf4836d`**, exactly build 20's existing
  runtime fingerprint.
- First full release run: collection parity **349 files**; **348/349 files and 3,532/3,533 tests
  passed**. The sole failure was the old source-regex assumption that the inline check-in callout
  was unconditional and immediately adjacent to the match card.
- After replacing that stale witness with narrow-inline plus wide-rail ownership assertions, the
  confirmation release run passed: **349/349 files, 3,533/3,533 tests**, 96.23 seconds.
- `git diff --check`: passed.

No production system, live account, build 20 artifact, EAS update, deployment, feature branch, or
`main` branch was changed. Publication remains owner-gated.

Next owner: Claude OG, independent reviewer. Required reasoning: Sol Medium. Immediate next action:
review `codex-new/web-wide-shell`, including the 1024 ownership boundary and the disclosed lack of a
fresh PGlite real-account capture. Following-stage blocker: reviewer acceptance and the owner's go
before any integration or publication to `main`.
