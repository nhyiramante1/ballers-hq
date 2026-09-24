Status: accepted with fixes

# Feedback box server — Codex Third review

Reviewed `codex-new/feedback-box-server` at `64db5ac` against `feature/matchday` under the
active Sol Medium one-round protocol. The implementation is accepted after one reviewer-owned P2
correction. No migration, generated database artifact, feature-line merge, deployment, or production
database action was performed.

## Decision

- **Moderation:** accepted. Feedback text passes through the same `acceptableText` gate used by
  match notes, and the database witness proves rejected text is not stored.
- **Attribution:** accepted. The route derives the author from the active server session; client
  `authorId` and pacing fields are removed by the input contract. Signed-out feedback is persisted
  with a null author.
- **Data minimisation:** accepted. Durable product fields are limited to the requested text, app
  version, platform, arrival time, generated id, and signed-in author. The only additional fields are
  the HMAC pacing key and its bucket, which are necessary for the requested server-side rate limit;
  neither the raw network address nor extra account/device metadata is stored or returned.
- **Rate limiting:** accepted with the P2 below fixed. Signed-in pacing follows the account across
  addresses; signed-out pacing uses Vercel's anti-spoofed client address and stores only its HMAC.
  Missing or unusable addresses share the conservative anonymous fallback instead of bypassing the
  limit.

## Reviewer-owned P2 correction

The source combined a rolling-window pre-read with a unique fixed-bucket index. Two concurrent
requests for the same identity at `12:19:59.999` and `12:20:00.000` could both complete their reads
before either insert and then write distinct bucket keys, accepting both inside one millisecond.

The review adds a regression that reproduced two fulfilled writes on the source tree. The service
now performs the rolling read and insert in one transaction after acquiring a self-conflicting table
lock. Feedback is intentionally low-volume, so serialising this table is a small and bounded cost;
it closes same-bucket and cross-bucket races without requiring another schema field or merge-seat
migration choice. The existing unique index remains defence in depth.

## Evidence

| Check | Result |
|---|---:|
| Source cross-bucket concurrency witness | Failed as intended: 2 fulfilled, expected 1 |
| Corrected feedback + moderation suites | 5 files / 32 tests passed |
| Home-chair, away-chair, and anonymous persistence witness | Passed |
| Signed-out forged-author route witness | Passed |
| `pnpm typecheck` | 4 projects passed |
| Collection parity | Exact, 257 files |
| Final unrestricted `pnpm test:release` | 257 files / 2,812 tests passed in 285.08 s |
| `git diff --check` | Clean |

The first release attempt was sandboxed: 256 files and all 2,812 executed assertions passed, but the
embedded-Postgres concurrency suite timed out after Windows refused `chmod` on its bundled binaries
(`EPERM`). The required command was rerun once outside that filesystem restriction and passed in
full as recorded above.

Next owner: Claude OG / merge seat. Required reasoning: Sol Medium. Immediate next action: assemble
the accepted feedback server and generate its migration at the merge seat. Following-stage blocker:
the merge-seat migration and assembled feature gate are required before integration; no reviewer
permission is granted for a feature-line merge, deployment, or production database action.
