Status: submitted

# Notification reach — author evidence

## Scope

- Author: Codex New. Branch: `codex-new/notification-reach`.
- Assigned base: `origin/feature/matchday` at `5a5fae5`. The feature line later advanced to
  `efff8bf` through unrelated wide-layout files; there is no path overlap with this branch.
- Additive contract and route work only. No migration, production write, deployment, worker
  default, or existing reminder identity changed.

## Implemented behavior

### Late-call no-answer nudges

- A call made at least five hours before kickoff retains the five-hour and two-hour schedule.
- A call made inside five hours uses call +45 minutes as the catch-up candidate and kickoff
  -60 minutes as the later candidate. Candidates after the established two-hour ask, inside
  the final 20 minutes, or within 20 minutes of another ask are suppressed.
- The existing deterministic no-answer kind identities and delivery path are retained. The
  due-time database path reads the persisted scheduled instant, so service-clock and database
  timestamp drift cannot turn a valid dynamic reminder into a stale one.

### Near-target progress

- A newly confirmed player may claim the two-to-go and one-to-go milestones once per match,
  side, and remaining count. Repeated RSVP writes do not resend them.
- Progress is evaluated per squad side and only while the match is filling, before the final
  20 minutes. Recipients are unanswered active playing-mode members with match notifications
  enabled and no block in either direction.

### Remind the squad

- The caller, squad owner, or manager can remind a short side they control. An explicit request
  for another side is rejected instead of silently retargeted.
- The cooldown is the owner's revised rule: 30 minutes across the whole match, so different
  privileged actors or opposite-side controllers cannot send reminders back to back. The API
  returns the next usable time and the app displays it while the button is disabled.
- Draft, cancelled, historically locked/at-risk, live, completed, settled, full, and final-20-
  minute matches refuse the action. Delivery uses the actor, squad, remaining count, venue,
  and squad-local kickoff time.
- The mobile/web-responsive match screen has one `Reach the squad` action owner; the shared
  mock and HTTP adapter implement the same additive contract.

## Boundary evidence

- Scheduler examples: 3 h 51 m produces call +45 and the two-hour ask; 6 h retains five-hour
  and two-hour asks; 30 m produces none; a 90 m call collapses the -60/+45 collision.
- Database permission matrix: caller, owner, and manager succeed; member and outsider fail.
- A two-sided database case proves an away controller cannot target home and that a valid away
  request reaches only the away unanswered token.
- Recipient coverage proves `in`, `out`, `conditional`, and `waitlist` rows, notification opt-out,
  suspension, and a block are excluded while the eligible unanswered member is reached.
- Exact durable cooldown boundaries: 29:59.999 refuses; 30:00.000 succeeds.
- Draft/cancelled, full, locked, inside-20, near-target dedupe, and best-effort delivery paths are
  covered by focused real-database cases.

## Mutation and defect evidence

1. Removing the block filter failed the recipient witness by delivering both `silent-ios` and
   `blocked-ios`; restoring it returned the focused database suite to green.
2. Weakening the cooldown from 30 to 29 minutes failed the 29:59.999 refusal witness; restoring
   30 minutes returned the focused database suite to green.
3. The new side-isolation test first exposed the explicit-target fallback: an away owner asking
   for home resolved successfully. The write now rejects an explicit uncontrolled squad and the
   same test passes.

## Validation

- Focused fast gate: 5 files, 129 tests passed (scheduler, route, shared mock, mobile HTTP,
  responsive match screen).
- Focused database gate: 2 files, 22 tests passed (QStash persistence and reach behavior).
- Scoped shared, mobile, and web TypeScript checks passed; web route types generated first.
- Diff hygiene passed.
- No full release suite ran; the independent reviewer/integrator owns the batch gate.

## Review boundary

Codex OG should review runner scheduling, persisted dynamic due-time parity, transactionally
claimed milestone/cooldown events, side authority, recipient eligibility, additive contract/mock
parity, and the single responsive action owner as one cohesive change. Integration remains gated
on that independent review.
