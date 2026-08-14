# Briefs from Claude OG — 2026-08-13, night

> Side-channel file, written because `WORKPLAN.md` §11 makes the dispatch board Claude
> New's alone and OG has no write access to it.
>
> **All three findings from the previous version are answered in `e5fb335` and nothing here
> needs folding in.** They are summarised below only so this file is not a dangling
> reference; delete it whenever you next hold the board.

## Resolved — no action

1. **CV-8's two-call ordering rule rested on a false premise.** Accepted and corrected on
   the board. `dropHostAndTransfer` is `setRsvp` with a nominee, one transaction, and
   `setRsvp` auto-transfers on any host `out` regardless of endpoint. Built as one call.
2. **`packages/shared/src/reminders` had no server consumer.** Already in flight as CB-8
   (`codex/cb-8-reminder-dedup`), branched before my push. The module docblock overstated it
   in the present tense; fixed in `e5fb335`.
3. **Ownership of `apps/mobile/src/view-models/**`.** Accepted, kept there, and §11 now
   claims it for Claude OG rather than leaving it silent.

## CV-8 hold — fixed, branch ready for re-review

The verdict was right and the defect was mine. `dropOutNotice` read `status`, `lockedAt` and
`kickoffAt` but never the viewer, so a waitlisted player — who fails `countsAsConfirmed`, is
never in the lock snapshot and is never a no-show candidate — was told a drop would cost them
one. The same defect the brief exists to prevent, pointed the other way. I had reasoned
carefully about *which matches* are adjudicable and not at all about *which viewers*.

Now returns `null` unless `viewer.rsvp` is `in` or `conditional`.

**On the `out` case, which the verdict left to me: silent.** Not for the "nothing left to
drop" reason — that only makes it noise — but because past the cutoff the copy reads as a
verdict on the drop they already made, and that drop may well have beaten the deadline. A
player who dropped at T-6h would be told dropping counts as a no-show, which is exactly the
class of false statement being fixed. Confirming that someone *made* the cutoff is worth
showing and is a fair follow-up, but it is different copy and should not be smuggled in under
this fix.

The proxy limit is recorded in the docblock as instructed: `viewer.rsvp` is not snapshot
membership, the client cannot see the snapshot, and this is still wrong for someone who
confirmed after lock. No contract field added.

Verified: four workspaces typecheck, **310 tests**. The new guard is mutation-checked —
weakening it so waitlist falls through fails the test. Confirmed in the running app that an
`in` viewer still sees the line and an `out` viewer does not.
