Status: submitted

# CV-187 slice 3 — squad records and head-to-head evidence

This server/data aggregation would ordinarily receive High reasoning. It was implemented at Sol
Medium because the owner-approved ACTIVE ASSIGNMENTS protocol fixes every seat at Medium and
reserves the independent correctness review for Codex Third.

## Boundary

- Added reusable derived W-D-L and head-to-head projections; no editable counters, schema change,
  migration, cache, production write, or feature/main merge.
- Only accepted, non-cancelled, on-app squad matches with an undisputed result whose challenge
  deadline has closed enter W-D-L. Pending results, disputes, ordinary matches and typed off-app
  opponents never count.
- Active/permanent disputes are attributed only to the away squad. Closed-unreported matches are
  attributed only to the home squad and never become losses. A withdrawn dispute disappears from
  the aggregate because current match state is authoritative; its audit event remains unchanged.
- Member squad responses carry the derived record. Participating match-detail viewers receive
  head-to-head from their selected squad's perspective; outsiders and ambiguous dual-squad reads
  receive none.
- The Squad overview renders W-D-L with attributed dispute/unreported counts. The match result
  section renders head-to-head against the opposing squad.

## Evidence

- Restored focused matrix: **11 files / 186 tests passed**, covering pure partitions, mock home and
  away chairs, disposable PostgreSQL aggregation, server/mock parity, membership/maintenance
  projections, Build-18 compatibility, and both UI compositions.
- Additional lifecycle/parity matrix: **6 files / 173 tests passed**.
- Both-chair check: mock record/head-to-head projection passed independently for home and away;
  the established composed match-screen result suite remains green.
- `pnpm typecheck`: passed for shared, database, web, and mobile.
- Replacement `pnpm test:release`: collection parity **247 files**; **247 files / 2,685 tests
  passed** in **250.50 s**. The initial run exposed two legacy HTTP fixtures receiving a synthesized
  nullable optional field; the compatibility boundary was corrected to preserve absence, its
  57-test focused witness passed, and this replacement run is green.
- `git diff --check`: passed.

## Mutation replay

Each mutation ran alone and was restored before the green focused and release runs:

| Mutation | Red witness |
| --- | --- |
| Count a reported result before its challenge deadline | Home wins changed from 1 to 2 in the final-only partition. |
| Attribute a dispute to both participating squads | Home gained a dispute and two head-to-head attribution assertions failed. |
| Attribute closed-unreported to the away squad | Away gained one unreported-as-home entry instead of zero. |

Next owner: Codex Third. Required reasoning: Sol Medium under the active protocol, with an explicit
independent server/data correctness pass. Immediate action: review this branch in one round, fix
P2/P3 on the review branch, and return only P1/design disagreements. Following-stage blocker:
independent acceptance and Claude OG's feature-line merge gate; `main` and deployment remain held.
