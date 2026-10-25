# #390 — Commitment follows the current eligible In streak

Codex OG, 2026-10-25. Branch `codex-og/recommit-lateness`, parent `54b6452b`.
Final review includes Claude New's schedule delta `4da64294` and Codex New's
scoped podium-freeze fix on `codex-new/review-390` (review #391).

An Out at least one hour before kickoff clears `firstCommittedAt`, including
exactly one hour. The next accepted In starts a fresh commitment: before kickoff
it is a new pre-kickoff pledge; at/after kickoff it is a walk-in and carries no
lateness penalty. An Out in the last hour or after kickoff keeps the original
commitment, closing the late Out/In dodge. The existing Out behavior clears an
arranged ETA; returning does not resurrect the old promise. Legacy unknown
commitments stay unknown unless a qualifying reset supplies new evidence.

Server and mock use the same pure cutoff rule. RSVP events explicitly record
the action's authoritative clock so future historical replay matches the live
decision. No new request, dependency, schema, migration or client UI change.

## Owner-run repair — not executed against production

After review and deployment, with separate explicit owner approval for the
production operation:

```powershell
pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/repair-recommit-lateness.ts
```

The script loads `apps/web/.env.local`. Its default is SELECT-only: it reports
match/slug, player/user ID, old/new commitment and timestamp, ETA, attendance and
penalty, plus a fingerprint of source events, plans, recorded audits, profiles,
history and match facts. Inspect every row and the `skipped` list, then:

```powershell
pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/repair-recommit-lateness.ts --apply --expect <reviewed-fingerprint>
```

The apply path validates the fingerprint, locks affected matches and profiles in
deterministic order, recomputes the plan under those locks and applies one atomic
batch. It reconstructs qualifying Out/rejoin sequences from RSVP events up to
reveal time. Ambiguous same-timestamp ordering or a missing rejoin is reported for
owner review, not guessed. A new dry run is required if any reviewed input changed.

Each changed match uses the existing `rating.lateness.corrected` path with a clear
`Current In streak after timely withdrawal, and the 5-minute lateness schedule (#390)`
reason and fingerprint. It
retains the audit's recorded averaging and raw aggregate. The final schedule
delta selects v3 only when it lowers the recomputed penalty versus recorded rules;
otherwise the recorded rule remains. Schedule-only repairs require a lower penalty.
Future reveals use v3 (five free minutes, then the requested ten-minute steps),
while ordinary corrections continue to honor the recorded rule. The batch
scopes corrections to affected users, updates history and overall normally and
makes day rankings reflect the correction. A legacy reveal with no lateness audit
never acquires an invented penalty/raw aggregate. Same-fingerprint retry of a
completed batch is a no-op; fresh previews also find no remaining repaired rows.

## Podiums remain as they stood immediately before this repair

Before touching scores, the batch records affected users' private numerical podium inputs
(`rating.recommit.podium_frozen`) for **all already-revealed matches featuring an
affected user**, not just the repaired match. This protects the displayed overall
score on another historical podium as well as the repaired game's day score,
ordering and image version. It freezes numerical inputs at maintenance time; it
does not pretend to reconstruct an older reveal-time profile rating never stored.
Unrelated players are not frozen: their current-overall displays remain live,
including when they share a podium with a repaired player.

Public podium reads keep current names and privacy/moderation/block/participation
checks. Frozen score inputs are not a frozen public card: a now-private or blocked
person still disappears. Private maintenance capture returns only numerical
inputs and player IDs, never a moderation-bypassed card to an HTTP route. Future
reveals without a freeze event use their normal scores. Rankings use the newest
correction audit, not the frozen podium inputs.

## Validation

549 focused tests across 48 files pass:

- Shared arrival policy plus all mock tests: 41 files / 455 tests.
- RSVP and podium unit tests: 2 files / 24 tests.
- RSVP, fair-arrival, repair, lateness and podium database tests: 5 files / 70 tests.

Commands (all with `--maxWorkers=1 --reporter=dot`):

```text
pnpm exec vitest run --project=packages-fast packages/shared/src/arrivals.test.ts packages/shared/src/mock
pnpm exec vitest run --project=web-fast apps/web/src/server/match/rsvp.test.ts apps/web/src/server/match/podium-card.test.ts
pnpm exec vitest run --project=database apps/web/src/server/rating/recommit-repair.database.test.ts apps/web/src/server/match/rsvp.database.test.ts apps/web/src/server/match/fair-arrivals.database.test.ts apps/web/src/server/rating/lateness.database.test.ts apps/web/src/server/match/podium-card.database.test.ts
```

Shared and web typechecks and `git diff --check` pass. Script `--help` passes
without loading `.env.local` or contacting a configured database. No whole
release/database suite, production dry run/apply, deployment or publication.

Tests include the owner's 146-minute arrival, both sides of the exact one-hour
boundary, an after-kickoff Out, a fresh pre-kickoff commitment, ETA reset, dry-run
non-mutation, stale fingerprint refusal, atomic rollback, idempotence, corrected
ranking/history/overall, exact podium DTO/version preservation on two matches and
live privacy after freezing. Two restored mutations were killed: making the
one-hour cutoff exclusive fails three shared/mock witnesses; ignoring frozen
scores fails both historical-podium preservation witnesses.

Next owner: Codex New, reviewer (Claude New assigns).
Required reasoning: medium.
Immediate next action: review cutoff/replay, fingerprint and atomicity guarantees,
legacy handling and numerical-only podium freezing.
Blocker/approval: reviewer acceptance and merge-seat gate; separate explicit owner
confirmation before main merge/deployment or any production repair dry run/apply.
