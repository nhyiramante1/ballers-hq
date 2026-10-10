Status: submitted

# Web app phase 3, slice 3 — wide Squad tab

## Scope and provenance

- Branch: `codex-og/web-wide-squad`
- Assigned base: `feature/matchday@5bf5f126`
- Product scope: the Squad tab's wide-web composition and the existing Home squad-card route.
- No server, schema, migration, dependency, native configuration, runner, deployment, production
  account, or production data changed.

At the shared wide-web breakpoint, Squad keeps Overview or Members in the flexible main column and
moves the next match, Invite, Manage, and reliability summary into the fixed context rail. Narrow
web and native continue through the existing inline path. The Home rail now identifies the squad it
names when it opens Squad, so a multi-squad viewer does not land on a different persisted choice.

## Visual evidence

- [1280-class wide view, light, Members](../release/evidence/web-wide-squad/squad-members-1280-light.png)
- [1280-class wide view, dark, Members](../release/evidence/web-wide-squad/squad-members-1280-dark.png)
- [1440-class wide view, light, Overview](../release/evidence/web-wide-squad/squad-overview-1440-light.png)
- [Narrow view, dark, existing inline controls](../release/evidence/web-wide-squad/squad-narrow-376-dark.png)

The Windows browser session was running at 110% display scale, so its closest stable narrow capture
reported 376 CSS pixels rather than 375. The exact 1023/1024 transition is asserted independently in
`web-wide-layout.test.ts`; the browser DOM probe confirmed the wide view has one `Squad context`
region and no inline Invite/Manage or inline next-match owner, while the narrow view has no context
region and retains the existing inline actions and next match.

## Correctness boundaries

- `useWideWebLayout` remains the shared platform-and-width gate; this slice does not alter its
  1024-pixel threshold or enable the layout on native.
- Wide Squad has one owner for next match, Invite, and Manage. Narrow Squad preserves the existing
  controls and full next-match card.
- Overview and Members retain their existing content, including member search and profile actions.
- A valid route-requested squad outranks stored and mounted-screen choices. A stale requested id is
  ignored, so it cannot expose a squad the viewer no longer belongs to.
- The Home context card passes its own squad id instead of asking Squad to infer one from ordering.
- Reliability is a summary of the already-projected selected squad membership; it does not invent
  or broaden data access.

## Mutation evidence

Each mutation was applied alone and restored before the clean checks.

| Rule | Mutation | Observed failure |
| --- | --- | --- |
| Wide Squad has one Invite/Manage owner | Removed the `!wideWeb` guard from the inline header actions | `squad-tab-actions.test.tsx` failed because the wide markup contained `Invite a player to this squad` in addition to the context-rail actions. |
| A Home squad-card request outranks persisted selection | Reordered selection candidates to check stored/local before requested | `selected-squad.test.ts` failed: expected requested `a-mandem`, received stored `b-legacy`. |

No mutation remains in the tree.

## Validation

- Focused regression: `web-wide-layout`, `selected-squad`, `home-wide-context`,
  `squad-tab-actions`, and `squad-member-search` — **5 files, 28/28 tests passed**.
- Mobile TypeScript check: **0 errors**.
- Browser review: Overview and Members at wide light/dark sizes plus narrow ownership behavior.
- `git diff --check`: passed.

No full release gate was run by the author; the assigned reviewer owns the consolidated gate.

Next owner: Claude OG, independent reviewer. Required reasoning: Sol Medium. Immediate next action:
review `codex-og/web-wide-squad`, with special attention to one-owner composition and explicit Home
squad routing. Following-stage blocker: reviewer acceptance before feature-line integration.
