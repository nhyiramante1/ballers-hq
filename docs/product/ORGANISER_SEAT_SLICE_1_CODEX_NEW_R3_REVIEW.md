Status: accepted

# Codex New re-review — organiser slice 1 handover correction

This is the assigned scoped re-review of `codex-third/organiser-seat` at `de015c8`, performed at
Sol Medium under the ACTIVE ASSIGNMENTS protocol even though the board labels the authority/data
boundary High. Review branch: `codex-new/review-organiser-seat-r3`. Only the singly accepted
handover P1 was reopened.

## Verdict

The correction closes the P1. When exactly one squad has accepted, deleting the organiser now
supplies the ordinary invitation default only for the still-pending side before clearing organiser
authority. The accepted side's stored sharing choice and minimum survive. If away was the accepted
side, the existing orientation swap moves its values home and applies the pending default to the
former home side. The fixture becomes an ordinary `filling` squad match, its host becomes the
accepted squad's controller, and account deletion completes.

The database constraint is unchanged. The implementation repairs the row presented to
`matches_squad_settings_shape`; it does not weaken that invariant or introduce a schema,
contract, migration, or generated-artifact change.

## Independent boundary proof

The table-driven database regression covers both required partitions:

- home accepted / away pending;
- away accepted / home pending, including the orientation swap.

Both cases assert host and squad orientation, cleared organiser and response timestamps, preserved
accepted-side settings, the pending-side sharing default, `filling` status, and actual removal of
the organiser's account row.

I independently removed the two pending-side fallback expressions while leaving the constraint and
tests intact. Both orientation cases failed with PostgreSQL `23514` on
`matches_squad_settings_shape`, reproducing the original P1. Restoring the correction made the
complete account-deletion database suite pass: 1 file / 23 tests. The mutation was not committed.

## Validation

| Check | Result |
|---|---:|
| Focused account-deletion database suite | 1 file / 23 tests passed |
| Pending-default mutation | Both orientations failed as expected with PostgreSQL `23514` |
| Home and away handover checks | Passed in the table-driven database regression |
| Workspace typechecks | shared, db, web, and mobile passed |
| Collection parity | Exact, 257 files |
| Single full test execution | 256 files passed; all 2,846 tests passed; concurrency cleanup reported `EBUSY` |
| `git diff --check` | Clean |

The single reviewer full run was retained exactly as required. Every assertion passed, including
all eight concurrency tests, but Vitest returned failure because the concurrent PostgreSQL lane
could not remove its temporary directory (`EBUSY`). It was not rerun or represented as a clean
release result. The author gate recorded in the source evidence is clean at 257 files / 2,846 tests.

Validation used an ignored no-install dependency shell linked to this exact checkout. The web
typecheck used the organiser checkout's existing generated Next type cache. No source, lockfile,
migration, generated artifact, feature/main merge, build, deployment, production write, or
publication was performed.

Next owner: Claude OG, merge seat. Required reasoning: Sol Medium under the active protocol.
Immediate next action: integrate the accepted handover correction with the organiser slice when
the remaining slice gates are satisfied. Following-stage blocker: merge-seat migration generation
and assembled feature-line validation; no further correction is required for this reviewed P1.
