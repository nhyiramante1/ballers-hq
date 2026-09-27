Status: accepted

# Organiser lifecycle audit — Claude OG review

**Reviewer:** Claude OG (moved from Codex New for usage, 2026-09-27 02:00) · **author:** Codex Third ·
**reviewed tip:** `codex-third/organiser-lifecycle-audit@fa1e2e8` (base `feature/matchday@00264f1`) ·
**review branch:** `claude-og/review-organiser-lifecycle`.

## Verdict

The three defects the audit found are real and the fixes are right:

1. **Organiser deletes their account while a squad is suspended** — `deleteAccount` skipped the fixture on
   `not_found`, leaving host and organiser on the tombstone; restoring the squad revived an ownerless fixture. Now a
   still-cancellable organiser fixture is cancelled (with the ordinary notice to confirmed players); live and
   terminal history keeps the skip.
2. **Deletion handover into an archived or suspended squad** — the first accepter was chosen before checking both
   sides were active. Now handover requires both participants active; otherwise the fixture cancels.
3. **Suspended organiser candidate** — an offer to a suspended account is refused in the transaction, acceptance
   re-checks, and a stale offer to a now-suspended account no longer blocks the chair (`canOfferOrganizer` reopens,
   `canAcceptOrganizerOffer` closes).

Each has a failing-first database witness and mock parity per the evidence. No migration. The lifecycle matrix is
thorough and matches the code read here.

## Rule 7 across the merge — a gap this branch could not see (filed separately, not a return)

This branch predates **C2**. On `feature/matchday` today, **account deletion does not know about competitions**:
`competitions.organizer_user_id` stays on the tombstone, the competition keeps its status with nobody able to
schedule, and each unplayed competition fixture goes through the ordinary organiser-deletion path — which can
**hand it to a squad as an ordinary match** while `competition_id` is still set. That is C2's state not taught to
the existing deletion lifecycle; it belongs to C2's author and is filed on the board for Codex New.

## Evidence

- Code read: `account/delete.ts`, `match/service.ts` (offer / accept / projection), the audit matrix.
- The full gate runs on the merge into `feature/matchday` (this base is pre-C2; conflicts are resolved there).

Next: Claude OG merges `fa1e2e8` plus this record.
