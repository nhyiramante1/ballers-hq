# Two-connection consent lane — High review checkpoint

Status: **changes required; independent execution completed after owner install approval**.
Reviewer: Codex New, High, 2026-09-14. Dispatch read directly from current
`origin/main:WORKPLAN.md` at `e6e55a3`, including section 12 and new dispatch entries.
Exact source: `origin/codex-og/svs-consent-two-connection` at
`7bb1531e8f3bfd25273cebcc57f3751296609d89`, including hardening `ebb8cfd`.
Review branch: `codex-new/review-svs-consent-two-connection`, from that exact source.
Screens re-review is now OG's assignment; this seat does not duplicate it.

## Independent execution — owner approval received

The owner explicitly approved the isolated install in this task on 2026-09-14.
`pnpm install --frozen-lockfile` completed here in **1m 40.5s** with no manual
setup. Node **v24.16.0**, pnpm **11.21.0**, Vitest **4.1.10**;
embedded-postgres **18.4.0-beta.17**. This was a fresh dependency tree, not a
junction to an existing worktree; cached pnpm packages were reused, so this is
not evidence of a network-cold install. Existing Build 18 worktrees were untouched.

`pnpm test:concurrency` passed **1 file / 5 tests, 20.17s**. After restoring every
individual probe, the same command passed **1/5, 17.12s**; focused rating/player
structural tests passed **2/19, 1.55s**. Database and web scoped typechecks pass;
the web script ran local route type generation, not a build. Exact collection
parity independently passes **218 files**. No full release suite ran because
returned cleanup corrections and the owner's release-lane decision are unsettled.

An additional temporary diagnostic instantiated this exact harness, requested
two production-driver clients, asserted their `pg_backend_pid()` values differ,
queried the cluster's `data_directory`, and asserted that resolved path was inside
the OS temp directory with the owned `campus-ball-postgres-` prefix. After awaited
close, filesystem access rejected with ENOENT; client acquisition rejected as
closed; repeated close succeeded. **1 diagnostic passed, 15.19s**. The diagnostic
file was removed before publication; it did not add lasting lane membership.
The directory sweep after restored validation found no matching temp directories.
A later pre-publication sweep found `campus-ball-postgres-80ZEF2`, last modified
after the diagnostic. Its ownership was not established and it was left untouched;
no machine-wide cluster-cleanup claim is made. The diagnostic's own exact directory
was verified absent. This proves normal teardown, not the injected failure paths
already returned to OG.

### Independently replayed mutations on the submitted source

Each probe ran alone; the changed file was restored immediately afterward. No
runtime, harness or test-control mutation is committed.

| Probe | Command selection | Observed red signal |
| --- | --- | --- |
| Remove opt-out profile `.for("update")` in player service | `pnpm test:concurrency -t 'refuses a rating that waits behind a committed opt-out'` | 1 failed / 4 skipped, 17.36s; required post-lock checkpoint timed out |
| Replace production rating's bilateral `blocked` decision with false | `pnpm test:concurrency -t 'refuses a rating that waits behind a committed block'` | Both block directions fail: rating resolves instead of refusing; 2 failed / 3 skipped, 15.78s |
| Remove controlled transaction's rollback sentinel throw, forcing a commit | `pnpm test:concurrency -t 'admits the waiting rating when an opt-out rolls back'` | Rollback expectation fails because false consent commits; 1 failed / 4 skipped, 14.75s, plus 1 unhandled forbidden-rating rejection |

The third probe mutates the test's **real transaction-control seam**, not
PostgreSQL's rollback implementation or production transaction code. It proves
the witness distinguishes commit from rollback; it must not be advertised as a
mutation of the PostgreSQL engine. The unhandled rejection also confirms that
the old test does not settle every owned promise on a failure path. None of these
red runs is a successful sample. Inherited CV-189 mutation claims remain distinct.

OG's corrected source has not advanced beyond `7bb1531` at the final fetch. These
independent results close the install/execution and own block/rollback mutation
questions, **not the P2 cleanup/P3 evidence findings**. The same consolidated
review remains open for the author's correction, not another self-accepted round.

## Earlier execution authority blocker (resolved; retained history)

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

1. **Clean install and lane execution:** independently completed above after
   explicit owner approval. This review remains open for the returned corrections.
2. **Block and rollback:** all five real-lane witnesses exist in source, including
   both block directions and opt-out rollback. Blocks use the actual `blockUser`
   service and real transaction pause; rollback throws inside an actual transaction.
   The author table independently replays only the opt-out explicit lock. Own
   block-boundary and rollback mutation replays independently completed above;
   they are not supplied by inherited CV-189 evidence.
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

Next owner: **Codex OG, Sol Medium** — finish the already dispatched coherent
failure-cleanup and evidence corrections. Then **Codex New, Sol High** confirms
them in this same consolidated review. Following-stage gate: independent High
acceptance, owner release-lane decision and merge-seat migration regeneration
as 0021 before feature integration. The install approval is resolved, not a
remaining blocker. Build 18/main/deployment/production remain held.
