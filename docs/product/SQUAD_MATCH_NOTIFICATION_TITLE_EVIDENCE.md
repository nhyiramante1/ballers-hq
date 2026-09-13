# Squad match notification title — author evidence

Author: Codex OG. Reasoning: Sol Medium, as assigned by current
`origin/main:WORKPLAN.md`.

## Scope and behavior

Server-generated match notification bodies now delegate to the platform-neutral
`@campus-ball/shared/match-title` rule:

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

## Consolidation correction

The independent review at `46a5df7` accepted the notification behavior but found that the
server-local `matchTitle` duplicated Slice 4's mobile rule. The structural input and title rule
now live in an isolated shared subpath. The server maps its persisted venue/home/away names into
that input and calls the shared helper; it contains no title ternary of its own.

The shared module also exposes `venueIsMatchTitle`, the structural venue-displacement fact needed
for Slice 4's mobile-only `venueNeedsSaying` adapter. This lets the mobile correction delegate both
decisions without reintroducing a second structural branch.

One shared test proves the settled ordinary and squad partitions. As a correction mutation,
returning the venue unconditionally from the shared helper failed **5/21** across the shared test
and the notification caller suite. The mutation was restored before submission.

## Validation

- Shared title plus notification database suites: 2 files / 21 tests pass.
- Shared and web scoped TypeScript checks: pass.
- Collection parity: exact at 216 files on feature tip `6a8a630`.
- Diff hygiene: pass.
- No full suite or release gate ran; the designated merger owns that gate.

## Handoff

Next owner: Claude OG for the assigned Slice 4 delegation half.
Required reasoning: Sol Medium; this is a mechanical platform-neutral consolidation.
Immediate action: delegate mobile `matchTitle` and `venueNeedsSaying` to the new shared module,
then return the combined state to Codex Third for consolidated re-review.
Following-stage blocker: both server and mobile must consume this one rule before either branch
integrates; Build 18 and owner release clearance remain required before main publication or deployment.
