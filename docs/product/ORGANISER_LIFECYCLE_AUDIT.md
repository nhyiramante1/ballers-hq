Status: submitted

# Organiser lifecycle audit

**Author:** Codex Third · **branch:** `codex-third/organiser-lifecycle-audit`  
**Base:** `origin/feature/matchday@0554ee0` · **reviewer:** Codex OG
**Reasoning:** Sol Medium, as required by the active-assignment protocol. The board marks the
later independent review High because this pass crosses authority, privacy, and deletion.

## Scope and method

This is the rule-7 pass over organiser work already merged into `feature/matchday`: the neutral
seat and host compatibility column, dual-squad acceptance/settings, fixture-officer projections,
result/forfeit/dispute ownership, and account mode. The unmerged trail and voluntary handover
branches are not treated as shipped state.

For every lifecycle event below I traced the stored columns, the shared authority predicates, the
detail/list projection, result writes, deletion/succession, and mock parity. Existing tests are
named where they already pin the boundary. New failures were written only for gaps found.

Legend: **retained** means deliberate historical state; **closed** means the action is refused;
**recomputed** means no copied controller identity exists to go stale.

## Lifecycle matrix

| Event | Seat and fixture authority | Acceptance, readiness, and fixture-officer view | Result / forfeit / dispute | Account mode | Audit conclusion |
|---|---|---|---|---|---|
| Home squad suspended | The stored organiser and response facts are retained, but direct reads and writes fail `not_found`; organising-mode lists exclude the row because the home join is suspended. | No detail projection crosses the boundary. Restoration revives the same invitation/settings rather than inventing a replacement squad. | Reporting, dispute, withdrawal, and forfeits all require two active squads and are closed. | The organiser may retain the preference, but the unavailable fixture is absent. | Correct for reversible moderation. New deletion interaction below was not correct. |
| Away squad suspended | Seat and facts are retained. Direct reads/writes close; the internal degraded list load reduces to a `MatchSummary`, so organiser contacts, check-ins, sheets, and players are not returned. | Away availability is removed; no detail-only organiser field enters the summary. Restoration recovers the prior response/share choice. | All result writes close on the two-active-squads guard. | The historical summary can remain in organising mode with the away ref unavailable; no private detail fields are present. | Correct. The summary boundary was checked directly after the §4a P1. |
| Either squad archived | Membership authority and result capabilities disappear immediately; match facts remain historical. Archival is one-way and intentionally does not rewrite matches. | Acceptance/settings and roster history are retained. Contacts are resolved from current controllers only when the organiser can still read the historical detail. | New result writes close; a contested result is hidden from the archived side and public projection until valid finality. | Organising history remains discoverable rather than silently deleting a fixture record. | Correct as history. Deletion handover into an archived participant was a genuine orphan and is fixed below. |
| Ordinary member leaves or is removed | The organiser seat is unaffected. Side authority is recomputed from current active owner/manager membership on every request. | The squad's acceptance is collective, so it remains. Match-player rows remain as match history; readiness and shared sheets continue to reflect the fixture roster, not current squad membership. | Only current controllers can dispute/withdraw; a departed member has no residual authority. | Unchanged. | No copied member/controller identity was found in organiser state. |
| A squad controller leaves, is removed, or deletes their account | Owner succession is handled by the squad lifecycle; the next owner/manager automatically becomes the contact and authority holder. No acceptance is attributed to the individual actor. | Contact selection is recomputed owner-first/manager-second and excludes suspended profiles. Existing response timestamps/settings remain squad facts. | Report remains organiser-only; dispute ownership is the squad id, so a successor controller can continue or withdraw it. | Unchanged for the organiser. | Correct. This is the benefit of storing squad-side ownership rather than controller ids. |
| Organiser deletes their account, both sides active | Before play, explicit cancel/handover is honoured; otherwise the first accepting active squad inherits. The seat clears, host changes to an account-backed controller, and away/home orientation/settings move atomically where required. A no-acceptance draft cancels. | Accepted choices survive the orientation change; pending-side sharing gets the ordinary safe default. | Terminal history is not rewritten. Existing result reporter ids remain historical tombstone references. | The deleted account loses sessions/tokens; its profile preference is irrelevant. | Existing server evidence covers zero, one, and two acceptances. |
| Organiser deletes their account while a side is suspended or archived | **Fixed in this pass:** a still-cancellable fixture is cancelled rather than skipped or handed to an unavailable squad. Live and terminal history retains the prior skip behavior. | Cancellation preserves the response/settings facts for audit but prevents a restored squad from reviving an ownerless fixture. | No new result can be filed after cancellation. | No tombstoned organiser can regain an actionable row. | Three red server witnesses (suspended plus archived home/away) and four mock parity partitions preceded the fix. |
| Organiser cancels the match | The organiser remains the historical seat; `cancelledAt` closes fixture and side capabilities. Squad chairs cannot cancel an organiser fixture. | Responses, counts, and share choices remain facts; no further response, RSVP, check-in, roster, or lineup write opens. | Reporting/forfeit requires an accepted non-cancelled match and is closed. | Cancelled history remains in the organiser's mode rather than disappearing. | Correct; covered by the neutral-organiser database witness. |
| Either side declines | That side's decline timestamp is stored and the organiser fixture is cancelled immediately. The other side's existing response remains truthful. | No minimum/share choice is fabricated for the declining side; invitation capabilities close for both sides. | All result/forfeit paths close. | The cancelled fixture remains organiser history. | Correct; home-decline and ordinary away-decline paths share the same write boundary. |
| Organiser voluntarily steps down | There is **no merged step-down action** on this base. The accepted design and the unmerged handover work describe it, but this audit does not invent a transition that is not shipped. | N/A on `feature/matchday@0554ee0`. | Design forbids handover after a result exists. | Future integration must prevent an empty, inescapable organising-mode world after the last seat is cleared; playing remains an available switch today. | Owner/integration checkpoint, not a defect in the merged code. |
| Result reported or corrected | Seat and both accepted responses are unchanged. Only the organiser can report/correct; `resultReportedBy` records the actor. | Fixture-officer readiness remains independent of adjudication. | Revision, score/outcome/forfeit reason, challenge deadline, and reporter update atomically with the event. Corrections deliberately do not erase a dispute. | Unchanged. | Correct; server and mock have non-player organiser witnesses. |
| Result disputed | Organiser seat remains reporter. The active home or away controller must identify the represented squad when ambiguous. | No roster or sharing state changes. | `resultDisputedAt` and `resultDisputedBySquadId` are an inseparable pair; the result never becomes public while disputed. | Unchanged. | Correct; both sides and dual-controller ownership are covered. |
| Dispute withdrawn | Seat, reporter, result facts, and challenge deadline remain. | No fixture state changes. | Only a current controller of the stored disputing squad can withdraw. The owner pair clears atomically and a fresh dispute can be raised during the same deadline. | Unchanged. | Correct; persisted-owner and side-less reload regressions cover it. |

## Genuine defects found and fixed

### 1. Reversible suspension revived a tombstone-owned fixture

`deleteAccount` treated `loadMatchForUpdate(...): not_found` as a harmless skip for every hosted
match. For a neutral organiser fixture inside a suspended squad, that left both `host_id` and
`organizer_user_id` attached to the deleted identity. Suspension is reversible, so restoring the
squad revived a fixture nobody could manage or report.

The new database test first failed with no cancellation outcome. The fix cancels only organiser
fixtures whose cached state is still cancellable (or draft) when an unavailable squad prevents the
normal locked load. Live and terminal history still uses the established skip path.

### 2. Deletion could hand a fixture to an archived participant

The ordinary organiser-deletion path selected the first accepter before checking whether both
participant squads were still active. Archiving either side therefore created an ordinary match
owned by, or permanently paired with, an archived squad. Both home/away reproductions failed.

Server and mock now require both participant squads to be active before handover. Otherwise the
still-cancellable fixture is called off. This is deliberately smaller than selecting a different
winner: it does not reinterpret the owner's first-accepting-squad rule.

## Questions intentionally not changed

1. **Should suspending or archiving a squad proactively cancel every future organiser fixture even
   while the organiser account remains active?** Current product semantics retain matches and close
   capabilities; suspension may be reversed and archival preserves history. Automatically
   cancelling is a broader squad-lifecycle decision shared with ordinary matches, so this pass did
   not introduce it.
2. **What resolves an active dispute if the organiser deletes their account after reporting?** The
   design explicitly forbids handing over a fixture after a result exists. A squad can withdraw its
   own dispute, but choosing an adjudicator or a default result is an owner decision, not a safe
   audit-time inference.
3. **Voluntary organiser step-down is not merged.** When that branch is integrated, it must be
   checked against app-mode eligibility, result existence, archived/suspended participants, and the
   same orientation/settings invariants used by deletion handover.

## Evidence and validation

- Existing seat/acceptance witness: `apps/web/src/server/match/create.database.test.ts`.
- Existing dynamic authority and deletion succession: `apps/web/src/server/match/authority.ts` and
  `apps/web/src/server/account/delete.database.test.ts`.
- Existing result lifecycle: `apps/web/src/server/match/result.database.test.ts` and
  `packages/shared/src/mock/match-results.test.ts`.
- Existing app-mode server/mock witnesses: `apps/web/src/server/match/app-mode.database.test.ts`
  and `packages/shared/src/mock/app-mode.test.ts`.
- New lifecycle corrections: server account-deletion suite and
  `packages/shared/src/mock/organizer-lifecycle.test.ts`.

### New evidence

- Restored consolidated lifecycle set: 8 files / 148 tests passed. It includes organiser creation,
  both home/away chairs, account deletion, account mode, fixture-officer projection, score and
  forfeit reporting, both dispute sides, withdrawal, and mock parity.
- Removing the suspended-fixture cancellation made its database reproduction fail with no
  cancellation outcome.
- Bypassing participant availability made six partitions fail: archived home/away on the server,
  plus archived and suspended home/away in the mock.
- All four workspace TypeScript projects passed. The underlying compilers were invoked directly
  after normal Next route type generation because pnpm refuses to manage a cross-worktree
  dependency junction; no dependency was installed or changed.
- Single release gate: exact collection parity at 280 files; 280/280 files and 3,038/3,038 tests
  passed in 119.98 seconds.
- `git diff --check`: clean.

No migration, generated database artifact, feature-line/main merge, preview, deployment, EAS
publication, production database action, or release action was performed.

Next owner: Codex OG. Required reasoning: Sol High. Immediate next action: independently review the
matrix, the unavailable-participant cancellation decision, both mutations, and server/mock parity.
Following-stage blocker: High acceptance is required before merge-seat integration; the three
owner questions above remain explicit and were not converted into product behavior.
