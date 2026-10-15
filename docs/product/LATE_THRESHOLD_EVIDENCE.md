Status: submitted

# #240 — the kickoff minute is on time

Codex New · Sol medium · `codex-new/late-threshold`, exact assigned base `3ec795de`.
Reviewer: Claude OG. No production reads/writes or repairs, deployments, installs, merges,
schema-file changes, or new migrations. Repair apply tests use disposable PGlite only.

## Rule and reachability

`LATE_AFTER_MS = 60_000` and `checkInAttendance` live in shared match rules. Both the real server's
`decideCheckIn` and the mock's check-in write call that function:

- Before kickoff and at kickoff: present.
- Through kickoff +59.999 seconds: present.
- At kickoff +60.000 seconds and afterward: late.

Check-in opening/closing, actual full-time grace, geofence accuracy/radius, verification markers,
RSVP eligibility, founding-badge effects and audit timing are unchanged. The same backend path
serves both squad chairs; no side-specific threshold exists.

`attendance.ts` does not calculate lateness from kickoff. Its late references check that somebody
took part or inspect the original location-verified check-in event, so those checks stay intact.
Shared attendance-review copy (`Played` versus `Played · arrived late`) reads the stored category
and needs no second timing rule. New check-ins therefore show the correct label immediately;
historical categories remain as stored until the owner runs the reviewed repair.

The related profile Timing copy **did** independently call any positive median late, even saying
“Usually 0 min late.” It now uses the shared threshold: a median below one minute says “Usually
on time,” while one minute says “Usually 1 min late.” Negative/early and missing-history copy is
unchanged. No layout or native dependency changed.

## Historical repair prepared for the owner — NOT run on production

Entry point: `apps/web/scripts/repair-late-threshold.ts`.
Implementation: `apps/web/src/server/match/late-threshold-repair.ts`.

The default is **read-only dry-run**. It selects only rows with `attendance = late`, non-null
`checked_in_at`, and `checked_in_at < kickoff_at + LATE_AFTER_MS`. Exactly +60 seconds is excluded.
It prints a candidate count and fingerprint, then the match ID/slug, player-row ID, kickoff and
check-in time for each row. It does not print credentials, names, emails or connection strings.
It includes guest rows if they satisfy the same predicate; user-backed and guest rows both get
an audit event on approved apply. It does not guess which client created the old label.

Owner workflow, from the repository root with the intended `DATABASE_URL` already set privately
in the owner's environment (the script does not load or choose an environment file):

```powershell
# Help is safe without any connection; this is the only CLI path this author ran.
.\node_modules\.bin\tsx.cmd apps/web/scripts/repair-late-threshold.ts --help

# Owner's dry-run: SELECT only. Review every reported match and the count.
.\node_modules\.bin\tsx.cmd apps/web/scripts/repair-late-threshold.ts
```

**Stop after the dry-run. Independent code review and explicit owner approval of that output are
required before apply.** Deploy the reviewed server fix first so new rows do not keep acquiring
the old category. Only after approval, the owner may use the exact reported fingerprint:

```powershell
.\node_modules\.bin\tsx.cmd apps/web/scripts/repair-late-threshold.ts --apply --expect <reviewed-fingerprint>
```

`--apply` alone is refused, as are missing/invalid fingerprints and unknown flags. Apply aborts
if the candidate fingerprint differs from the reviewed dry-run. It locks matches first in stable
ID order, then player rows, and revalidates the exact approved rows after the locks. All corrections
and audit events commit together. A failed audit insert rolls back the attendance write. A fresh
empty dry-run followed by apply changes nothing; a stale old fingerprint cannot silently select
a different batch.

Each correction changes only attendance to `present` and the row's `updated_at`. It preserves
`checked_in_at`, RSVP, verification and all prior events. A new
`attendance.late_threshold_corrected` event records player ID, old/new attendance, both clocks,
threshold and batch fingerprint. The original `attendance.late` receipt stays available for the
existing location-verification check. The script closes its database connection on exit.

## Reliability and card effects

Present and late both count as having shown up. Therefore this relabel does **not** change show
rate, reliability tier, match count, expected turnout, rating eligibility, or played count on the
result card. Punctuality remains the median of actual check-in offsets: timestamps are deliberately
not rewritten to fabricate an earlier arrival. The profile wording now respects the new threshold.
A test compares the before/after show-rate, reliability and punctuality calculations.

No event is deleted and no derived-profile cache is written. The existing attendance record,
not a count of historical event kinds, drives attendance views and reliability.

## Validation

- Server unit + real-database + mock boundary tests: 3 files / 91 tests passed.
- Repair safety + shared rule tests: 3 files / 18 tests passed.
- Profile Timing copy: 21 tests passed.
- CLI `--help`: passed without opening a database.
- Full workspace `pnpm typecheck`: passed.
- First release attempt: 399 files / 3,933 tests passed; one existing rating-consent concurrency
  case failed in its 60-second database setup hook (417.37s total). The unchanged concurrency
  file then passed all eight tests in 26.26s. Its cluster is disposable embedded PostgreSQL on
  localhost, not Neon. No timeout, worker, harness or transaction setting was changed.
- Final `pnpm test:release`: **400/400 files, 3,934/3,934 tests passed**, collection parity 400,
  **177.62s**, including the final Timing copy and unchanged concurrency suite.
- Off-by-one mutation: changing the shared comparison from `>=` to `>` failed exactly the
  kickoff +60,000ms server witness (present instead of late). Restored the full-gate rule and
  reran the focused boundary checks cleanly. No mutation remains.
- `git diff --check`: passed.

Boundary witnesses include kickoff, +1ms, +59s, +59.999s, +60s and +60.001s. Real database checks
verify the persisted category, unchanged check-in clock and matching attendance event. Repair
tests prove dry-run leaves both rows and events unchanged, exact-minute/null-clock/present/no-show
controls remain untouched, fingerprints catch drift, events append once per repaired row, empty
reruns do nothing, and audit failure rolls the whole transaction back. No test was deleted.

Validation uses existing local dependency links, with pnpm's dependency reinstall preflight disabled
only for the commands. No dependencies were installed. Full commands:

```powershell
$env:pnpm_config_verify_deps_before_run = 'false'
pnpm typecheck
pnpm test:release
git diff --check
```

Next owner: Claude OG · Sol medium. Review the complete rule/copy/repair batch before integration.
The owner retains deployment and repair authority: first review the dry-run, then separately
approve any production `--apply`. This author has not run a production dry-run or apply.
