Status: accepted with tests

# Invite notice foreground re-check — Codex New review

## Scope and verdict

- Author commit: `4c9d0810`
- Settled review base: accepted `feature/matchday` integration at `c20d52fe`
- Review branch: `codex-new/review-invite-foreground`
- Verdict: accepted with reviewer-owned false-green coverage. No product correction, P1, design disagreement, native, schema, migration, dependency, production, build, or deployment change was required.

The existing opening notice had already been independently accepted with two important rules: it runs only for a ready playing account, and either explicit response records the pending invitation ids so the same invitation does not nag. This change retains those rules and adds a listener in the same effect so returning to an active app starts a fresh best-effort probe after an earlier completed probe.

## Runtime review

The listener responds only to `active`, never `background` or `inactive`. It changes the completed probe back to idle and calls the same guarded `run`, so the account, tour, guest, entry-path, error, and announce-once boundaries are not duplicated or bypassed.

The state ref also serializes the lifecycle. A foreground re-check moves `done → idle → checking` synchronously before any promise work. A second `active` signal while that request is pending sees `checking` and returns, so it cannot overlap the first. Completion returns the probe to `done`; failure does the same, allowing the next real foreground transition to retry. Effect cleanup removes the subscription and prevents a completed stale request from changing UI.

There is no new visual state: the same accepted dialog and `/squads` destination are reused. The earlier 390 × 844 captures remain representative, and manufacturing a new screenshot would not exercise AppState lifecycle behavior.

## Reviewer tests

The submitted witness proved that a late invitation is found on one foreground transition. This review adds the missing negative and concurrency evidence:

- `background` and `inactive` signals perform no account or invitation re-check;
- two `active` signals while the foreground request is pending result in one request;
- an invitation id already stored as announced remains quiet when foreground discovers it;
- test setup resets the AppState listener and announced-id store between runtime cases, preventing cross-test state from supplying a false pass.

## Chair and mutation evidence

Home/away chair identity is not a behavioral axis for this feature. The endpoint is scoped to the signed-in viewer's own pending squad invitations and has no match side, roster projection, opponent identity, or squad authority branch. The stronger applicable boundaries are real versus guest, playing versus organising, ready versus entry-obligated accounts, and new versus already-announced invitation ids; those remain covered by the focused component and view-model suites.

Two mutations were applied independently and restored before validation:

- Removing the `next === 'active'` requirement made the strengthened witness fail because a background signal issued a second invitation query.
- Removing the `probe.current === 'done'` requirement made two active signals overlap, producing **3 total invitation queries instead of 2**.

## Validation

- Focused component and view-model tests: **2/2 files, 18/18 tests passed**.
- Mobile typecheck: passed during focused review.
- Repository typecheck: passed across all four workspace packages.
- Collection parity: **330 files**, passed.
- Single full release gate: **330/330 files and 3,368/3,368 tests passed** in 163.30 seconds. It was not rerun.
- `git diff --check`: passed before the final gate.

## Release boundary

The implementation and reviewer tests are JavaScript/TypeScript only. Build 20's native fingerprint remains `0b4273df…`. Claude OG may integrate this accepted review branch; no author correction round is required.

Next owner: Claude OG — Sol Medium merge seat; integrate the accepted review. Following-stage blocker: publishing any live update remains owner-only.
