# Match MVP voting implementation evidence

Status: submitted for review

Branch: `codex-og/match-mvp`

Base: `origin/feature/matchday@2c2a5617`

Design: `docs/product/MATCH_MVP_DESIGN.md`

## Shipped behavior

- An attended authenticated player can cast, replace, or clear one optional MVP ballot during the
  existing post-match ratings window. Self-votes, blocked pairs, absent or unverified players, and
  the wrong side of an accepted squad match are refused by the write service.
- Ordinary matches have one contest. Accepted squad matches have one contest per persisted side.
  Each contest needs three ballots; plurality ties produce joint MVPs. Accountless verified guests
  can win.
- Raw ballots and counts remain private. Settlement materializes only winner rows in the ratings
  reveal transaction, so rating and MVP results share one clock and one retry boundary.
- The rating screen contains the in-place single-select MVP ballot. Match detail shows pending,
  insufficient, unique-winner, and joint-winner states. Home stops prompting after either a rating
  or an MVP vote.
- Player profiles expose the global MVP-award count. Squad rows show only nonzero counts and retain
  their existing order, so this does not introduce a leaderboard.
- Reveal push copy distinguishes ratings-only, MVP-only, and combined recipients without putting a
  winner name, score, vote count, or voter identity on the lock screen.
- Shared contracts, HTTP transport, and the mock API are additive and backwards-compatible.

## Persistence and rollout

- Generated migration: `packages/db/migrations/0035_opposite_bug.sql`.
- The migration creates `match_mvp_votes` and `match_mvp_awards` with the unique voter and unique
  winner constraints used by the service.
- The migration was generated and exercised by the database test harness. It was not applied to a
  production or owner database; the owner applies it after review.
- Card #204 should read only revealed award rows. It must not infer MVP from ratings, read raw
  ballots, or expose internal `vote_count`.

## Verification

| Check | Result |
|---|---:|
| Focused policy, route, transport, view-model, screen, service, read-projection, and push tests | pass |
| Full fast suite | 320 files / 2,976 tests passed |
| Full database suite | 45 files / 681 tests passed |
| Workspace typecheck | all 4 packages passed |
| Production Expo web export and Next build | passed |
| `git diff --check` | passed |

The production build used nonfunctional build-only placeholders for required auth/database
configuration; no external database was contacted and no migration was applied.

Next owner: independent review seat.
Required reasoning: medium.
Immediate action: review ballot authorization, reveal atomicity, private read projection, and the
#204 revealed-award integration seam.
Following-stage blocker: review acceptance, owner-applied migration, and merge-seat integration.
This branch does not authorize a migration, feature/main merge, deployment, or production write.
