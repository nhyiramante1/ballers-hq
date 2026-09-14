# Two-connection consent lane — High review checkpoint

Status: **not accepted; execution blocked on explicit install approval**.
Reviewer: Codex New, High, 2026-09-14. Dispatch read directly from current
`origin/main:WORKPLAN.md` at `e6e55a3`, including section 12 and new dispatch entries.
Exact source: `origin/codex-og/svs-consent-two-connection` at
`7bb1531e8f3bfd25273cebcc57f3751296609d89`, including hardening `ebb8cfd`.
Review branch: `codex-new/review-svs-consent-two-connection`, from that exact source.
Screens re-review is now OG's assignment; this seat does not duplicate it.

## Execution authority blocker

Created a fresh independent worktree, without a dependency junction or installation.
The dispatched `pnpm install --frozen-lockfile` was rejected by the safety gate:
the user's standing no-installs instruction still applies. The command did not run.
No workaround or indirect installation was attempted. Owner approval must explicitly
permit this isolated review worktree's install before the clean-install/no-manual-setup
claim can be independently tested. No PostgreSQL, migration, service, production
connection, full release gate, or dependency mutation ran in this review.

## Static finding — P2: failure cleanup does not cover the whole acquired lifetime

`packages/db/src/concurrency-testing.ts:50–65` creates the temp directory before
the cleanup try, but port allocation and the EmbeddedPostgres constructor are
outside it. Either throwing leaks that directory. At lines 67–79, a partially
failed `start()` is not stopped because `started` becomes true only after it
resolves. This latter case needs an injected failure/actual package behavior check;
it is not an observed leaked process claim.

In `consent.concurrency.test.ts:290–305` (and analogous other cases), the first
operation starts and `beforeDeadline(controlled.reached)` runs before the finally
that releases it. If the operation reaches its pause only after the three-second
deadline, the test has already exited and nothing releases that transaction.
Likewise, backend-PID acquisition can fail after the pause but before the finally.
The next reset can then wait behind the retained transaction. Operations are also
not settled on every failure path. These are source-visible lifetime gaps, not a
measured hang. The useful correction is one coherent failure-cleanup boundary,
with injected pre-start, partial-start, delayed-checkpoint and PID/observer errors:
always release paused work, settle/reject owned promises, close clients/server and
remove only the exact owned temp directory, retaining primary and cleanup errors.
`reset()` also needs to reject a closed harness before opening a new connection;
`client()` already has that guard. No harness correction was authored here.

## Static finding — P3: evidence still describes an obsolete validation boundary

The evidence's mutation section still says the guards are not represented as a
true two-session PostgreSQL interleaving test. Its persistence section says validation
used disposable PGlite only, although the new section claims real PostgreSQL migration
and execution. Distinguish inherited PGlite/source evidence from the new real-session
evidence consistently; do not erase earlier results or imply all inherited mutations
were replayed on PostgreSQL.

## The five dispatched questions

1. **Clean install and lane execution:** blocked as above. Author's five passing
   tests are not independent results. This review remains open.
2. **Block and rollback:** all five real-lane witnesses exist in source, including
   both block directions and opt-out rollback. Blocks use the actual `blockUser`
   service and real transaction pause; rollback throws inside an actual transaction.
   The author table independently replays only the opt-out explicit lock. Own
   block-boundary and rollback mutation replays remain required, not supplied by
   inherited CV-189 evidence. Not yet run or represented as closed.
3. **Three-second timeout:** a missed checkpoint fails red, not green. Loaded
   machines can exceed three seconds before reaching the first pause or servicing
   an observer query. Additionally, `waitForLockWait` does not bound a single awaited
   SQL query, so its elapsed deadline is not a hard three-second operation timeout.
   Preserve positive PostgreSQL lock-wait observation; do not turn a timeout into
   success. Failure cleanup above must work even with a late checkpoint. Loaded-machine
   behavior is not measured yet.
4. **Contradictory evidence:** P3 above.
5. **Release semantics:** confirmed by scripts/config: `test:release` runs parity
   then bare `vitest run`, which includes concurrency at group order 2 and starts
   real PostgreSQL. `test:fast` excludes it, and the PGlite database glob excludes
   `.concurrency.test` files. Owner must confirm mandatory real-PostgreSQL release
   gating is intended; this review does not silently redefine release prerequisites.

## Hardening and inventory

Source guards pin the ratee profile selector before opt-out FOR UPDATE, the separate
ratee consent SELECT after canonical pair locks, and absence of explicit isolation
configuration at the current repository connection/submission boundary. The READ
COMMITTED interleaving argument covers both commit orders; REPEATABLE READ/40001
would require revisiting the deadlock-only retry contract. Source guards are
structural tripwires, not proof that all possible connection configuration is frozen.

Read-only inventory check passes: 218 files, 1 concurrency / 29 database / 86 web-fast,
zero classification drift. This is inventory, **not independently observed Vitest
collection parity**. Diff hygiene passes. No runtime/schema/runner changes authored.

Next owner: **owner, approve or decline the isolated clean install**; then Codex New,
**Sol High**, run the lane and individual consent/block/rollback mutations and
consolidate this same review. Following-stage gate: independent High acceptance,
owner release-lane decision and merge-seat migration regeneration as 0021 before
feature integration. Build 18/main/deployment/production remain held.
