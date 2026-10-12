Status: submitted

# Web app phase 3, slice 5 — organiser screens in the wide shell

## Scope and provenance

- Branch: `codex-og/web-wide-organiser`
- Assigned base: `feature/matchday@ecb8c3a`
- Screens: organiser Fixtures home, Competitions tab, and competition detail.
- Product scope: responsive composition only. No server, contract, schema, migration, dependency,
  native configuration, deployment, production account, or production data changed.

At 1024 CSS pixels and above, all three organiser surfaces use the shared main-plus-context shell.
The fixture list, competition list, table, bracket, and rounds stay in the flexible main column.
Arrange, New competition, and Schedule round move into the fixed context rail, with one owner for
each action. Below the boundary and on native, the existing inline hierarchy remains unchanged.

## Visual evidence

- [Fixtures at 1280, light](../release/evidence/web-wide-organiser/fixtures-1280-light.png)
- [Fixtures at 1280, dark](../release/evidence/web-wide-organiser/fixtures-1280-dark.png)
- [Competitions at 1440, light](../release/evidence/web-wide-organiser/competitions-1440-light.png)
- [Competitions at 1440, dark](../release/evidence/web-wide-organiser/competitions-1440-dark.png)
- [League detail at 1440, light](../release/evidence/web-wide-organiser/competition-detail-1440-light.png)
- [League detail at 1440, dark](../release/evidence/web-wide-organiser/competition-detail-1440-dark.png)
- [League detail at 375, unchanged narrow hierarchy](../release/evidence/web-wide-organiser/competition-detail-375-light.png)
- [League detail at the exact 1024 boundary](../release/evidence/web-wide-organiser/competition-detail-1024-boundary-light.png)

Browser probes measured the CSS viewport rather than assuming the host window size. At 375 the
competition context was absent and the existing inline Schedule Round 3 card was present. At 1024
the context was present and the DOM contained exactly one Schedule Round 3 button.

## Correctness boundaries

- The shared `useWideWebLayout` gate still requires web and width `>= 1024`; this slice does not
  alter the breakpoint or enable the shell on native.
- Fixtures owns Arrange and New competition in the context rail when wide. The existing corner and
  empty-state buttons remain the owners on narrow/native.
- Competitions owns New competition and Arrange in the context rail when wide. Its existing list and
  empty format explanation remain in the main column.
- Competition detail owns Schedule round in the rail when wide. Invitations, table/bracket, and
  fixture rounds remain in the main column; narrow/native retain the existing next-round card.
- The rail consumes the existing `MatchDetail`, `Competition`, and `CompetitionDetail` projections.
  It does not derive new permissions or request new data.
- A fixture needing an unreported result is preferred over a draft waiting on squads in Fixtures'
  attention card. Otherwise the rail stays action-only instead of inventing work.

## Mutation evidence

Each mutation was applied alone and restored before the clean checks.

| Rule | Mutation | Observed failure |
| --- | --- | --- |
| Wide Fixtures has one Arrange owner | Removed the `!wideWeb` guard from the existing corner Arrange action | `organiser-wide-layout.test.tsx` failed: two `Arrange a fixture` controls were rendered instead of one. |
| Wide competition detail has one Schedule owner | Removed the `!wideWeb` guard from the existing league next-round card | The strengthened ownership assertion failed: three `Schedule Round 3` labels were rendered instead of the rail's expected heading plus one button. |

No mutation remains in the tree.

## Validation

- Focused organiser regression: wide screen composition, Fixtures hierarchy, organiser ordering,
  competition behavior, and the shared 1024 boundary — **5 files, 45/45 tests passed**.
- Mobile TypeScript check: **0 errors**.
- Exact responsive browser pass: 375, 1024, 1280, and 1440 CSS pixels; light and dark.
- `git diff --check`: passed.

The author did not run the full release gate; the assigned reviewer owns the independent review and
the merger owns the consolidated gate.

Next owner: Claude OG, independent reviewer. Required reasoning: Sol Medium. Immediate next action:
review `codex-og/web-wide-organiser`, including the 1024 ownership boundary and organiser-mode demo
screens. Following-stage blocker: reviewer acceptance before feature-line integration.
