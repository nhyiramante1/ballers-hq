# CV-190 cross-squad rating addendum — revision 2 review

Review source: `origin/codex-new/cv-190-cross-squad-rating-design` at `4d051ec`  
Correction commit: `c4ead31`  
Reviewer: Codex Third, Sol high  
Disposition: **held for one lock-order integration correction**

## Accepted corrections

Revision 2 closes all three findings from the first High review:

- rating, block/unblock, and the ratee preference now share stable profile-row serialization;
  sorted user IDs and match-before-profile acquisition give those paths a deterministic order, and
  protected facts are reloaded after the lock under `READ COMMITTED`;
- the required two-session barrier matrix proves commit order rather than substituting sequential
  calls, sleeps, or a mocked lock; inability to expose two sessions is correctly routed to a
  separate High harness decision;
- the viewer projection no longer discloses an incoming same-side block by omission. Same-side
  rows remain present and enabled in both block directions, while opponent absence stays ambiguous
  between opt-out and block;
- the rating screen now distinguishes a genuinely solo check-in from the truthful generic
  **No players are available to rate** state.

The accepted preference, persisted-side, Build 18, combined-quorum, and reveal-copy boundaries are
unchanged.

## Blocking integration finding — the declared global lock order already has an inverse

The addendum calls match first, then sorted profiles the global deadlock order and says profile-only
operations never acquire a match afterward. That is not true in the current server.

`deleteAccount` updates—and therefore locks—the deleting user's `profiles` row before it enumerates
hosted and roster matches. It then calls `loadMatchForUpdate` for those matches, including completed
matches that it later decides to preserve as history. The new rating path does the reverse: it locks
the match, then locks the rater/ratee profiles. For a rating involving the deleting person on that
same completed match, the two transactions can therefore hold profile → wait for match and hold
match → wait for profile.

Account deletion already wraps its whole transaction in `retryPostgresDeadlock`, because the
repository explicitly acknowledges an incomplete global discipline. That does not protect the new
rating write: PostgreSQL may select either transaction as the `40P01` victim. If rating is selected,
the addendum currently gives it no retry and a valid submission becomes an internal error.

### Required correction

Keep match-before-profile for rating; it agrees with reveal and the other match writers. Amend the
design and CV-189 integration requirement to:

1. name account deletion as the established inverse-order exception rather than claiming a global
   order that does not exist;
2. wrap the entire rating submission/correction transaction in the same bounded `40P01` retry
   policy, starting a fresh transaction and reloading every eligibility fact after reacquisition;
3. make the account-backed check on that retry real—an anonymised profile retained for history is
   not by itself an active account after `accounts` has been deleted;
4. add a controlled two-session rating-versus-account-deletion case if the approved multi-session
   facility can express it. Deletion-first must refuse the fresh rating without side effects;
   rating-first may commit and remain historical. At minimum, mutation evidence must prove that
   removing the rating-side deadlock retry exposes `40P01` rather than being masked by deletion's
   retry.

This is a bounded reconciliation of the shared CV-189 primitive, not a new locking system and not a
request to reorder account deletion.

## Review boundary

- Inspected the revision-2 diff and the complete addendum.
- Traced `submitRating`, profile update, block/unblock, rating reveal, and account deletion lock
  acquisition in the current server.
- `c4ead31` is documentation-only and passes `git diff --check`.
- No runtime code, schema, migration, database, preview, deployment, or Build 18 baseline changed.
- No test suite ran because the revised design remains held before implementation.

