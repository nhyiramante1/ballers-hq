# #361: ten-minute lateness steps for future reveals

Branch: `codex-third/lateness-10-min`, based on main `fdcf7cc9`.

New reveals record `2026-10-24-v2`: one day point per started ten minutes after
the existing first-minute grace. At 9/25/45/60 minutes, three raters deduct
1/3/5/6 points. The old `2026-10-18-v1` version deducts 2/5/9/10 points.
An 85 day score with a 25-minute delay now becomes 82.

Caps, floors, ETA plus ten minutes, commitment, walk-in, excuse and rater-quorum
rules remain in the shared calculation. New mock reveals call the same default.
Personal cards, Home, help/reveal projections and public images already show
the recorded numeric deduction through shared formatting; no static five-minute
product copy was found. The implementation guide's examples now describe v2.

Corrections pass each player's recorded version to `settledArrivalRating`.
This covers attendance repairs and the vouch arrival correction hook, preserves
the original raw aggregate and averaging rule, and never reopens a reveal.
Audits without a recorded lateness adjustment remain untouched. Unsupported
version strings fail explicitly instead of silently adopting the latest rule.
No new query on ordinary reveal/correction paths, dependency, schema, API or
native configuration was added.

## Owner-run exception for one match

After review, approved main/server rollout, and the app over-the-air rollout,
the owner can run from the repository root:

```powershell
pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/backfill-lateness-10-min.ts --match 06e27242-8d49-4c5a-9c10-8dc12d5d08a7
```

Loads `apps/web/.env.local`. Default is a SELECT-only preview, including match
and profile row locks. It prints every audited player's old/new rule, deduction,
day score and overall engine rating. Overall preview uses the same chronological
last-ten window as normal correction. No production connection was used in
implementation validation.

Review the JSON and add `--apply` to commit. The helper refuses every other
match ID and rejects unrevealed/cancelled matches or missing raw audits/history.
Apply calls `recomputeLatenessInTransaction`, with the exact audit reason
`owner applied 10-minute lateness rule`. It updates history/profile ratings and
the correction event atomically. Ranking, podium, result and TOTG version hashes
read the corrected data normally. The script has no request lifetime for
background warming; posters regenerate on their next versioned request.
Retry produces no new correction when unchanged. Future corrections on this
one match then use its explicitly updated v2 audit. Every other revealed match
retains its recorded rule.

## Validation

Focused shared/model/render and migrated disposable PostgreSQL checks cover both
versions at 9/25/45/60 minutes, precise grace boundaries, caps/exemptions/floors,
old-version corrections, new reveals, read-only preview, apply/rollback/retry,
another match's preservation, chronological overall preview, and all three share
card versions. Focused: 9 files / 112 tests pass. Real two-connection reveal race:
1 test passes. All four workspace typechecks pass. Full fast gate: 464 files /
4,160 tests pass using one fork worker outside the sandbox. Earlier two-worker
forks stalled and the thread retry hit a Windows native access violation; the
single-fork gate completed without source changes. CLI --help also passes.
No production backfill, main push, deployment or app publication was performed.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review
version preservation and the one-match script, then run the merge gate.
Blocker before publication or production apply: separate owner confirmation.
