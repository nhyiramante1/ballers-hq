# Squad match notification title — author evidence

Author: Codex OG. Reasoning: Sol Medium, as assigned by current
`origin/main:WORKPLAN.md`.

## Scope and behavior

Server-generated match notification bodies now use one `matchTitle` rule:

- an ordinary in-squad match is named by its venue;
- a squad-versus-squad match is named `Home Squad vs Away Squad`.

The rule is applied to match-lock, creation, invitation, decline, lineup-release,
cancellation, host-transfer, and guest-request notification copy. Invitation and decline
copy retains the venue as additional location context. Event-type notification headings,
recipient selection, delivery behavior, match settings, visibility, viewer projection,
schema, and migrations are unchanged.

The server resolves both squad names from the persisted match identities before composing
copy. If a required squad cannot be resolved, the existing best-effort notification path
returns no delivery rather than inventing a title.

## Evidence

The database suite exercises the rule through five separately reachable squad-match
notification entry points: lock, lineup release, cancellation, host transfer, and guest
request. It also checks invitation, decline, and acting-squad cancellation copy directly.
The ordinary-match control proves that venue naming remains intact.

Two temporary mutations were replayed and restored:

1. Returning the venue for every match killed both the pure title assertion and the
   consolidated squad-notification composition assertion.
2. Reverting guest-request copy alone to the venue killed the consolidated composition
   assertion.

These mutations establish both the title partition and reachability through a notification
caller; they do not claim exhaustive copy mutation coverage for every entry point.

## Validation

- `apps/web/src/server/push/match-events.database.test.ts`: 1 file / 20 tests pass.
- Web scoped TypeScript check: pass.
- Collection parity: exact at 215 files after rebasing onto current feature tip `6a8a630`.
- Diff hygiene: pass.
- No full suite or release gate ran; the designated merger owns that gate.

## Handoff

Next owner: independent reviewer designated by the merge seat.
Required reasoning: Sol Medium; the change is server copy and failures are visible.
Immediate action: verify the title partition, persisted-name resolution, caller reachability,
and unchanged recipient behavior on the submitted commit.
Following-stage blocker: independent acceptance before feature integration; Build 18 and owner
release clearance before any main publication or deployment.
