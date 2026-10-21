# Private match revalidation (#329 / #327)

Branch: `codex-third/match-etag`, based on main `201dc17a`.
No migration, native dependency, production write or deployment is required to build it.

## Read path

Authenticated list, ID detail and slug detail GET routes issue weak ETags. A matching
`If-None-Match` gets a private, bodyless 304 before calling the list/detail service,
contract parser or share-card builders. Authentication and active-account checks still
run on every request. Errors are never cached. Shared CDN caching is explicitly disabled.

The cheap guard reads `pg_current_snapshot()` in one query, without allocating a transaction
ID or reading any match payload. Its full PostgreSQL visibility snapshot, not just `xmax`,
is sealed in an authenticated validator. This conservatively invalidates on committed changes anywhere in
the database, including rows outside the current match: profiles, attendance histories,
privacy, membership, moderation, account deletion, ratings, MVP, preferences and events.
Deletes and writes that forget `updatedAt` also invalidate. Unrelated commits or rollbacks
may cause an unnecessary 200; they cannot grant a stale 304. This intentionally trades a
lower hit rate during write traffic for safe coverage without triggers or schema changes.

PostgreSQL documents the snapshot's `xmin:xmax:xip_list` visibility semantics here:
[transaction/snapshot information](https://www.postgresql.org/docs/current/functions-info.html#FUNCTIONS-PG-SNAPSHOT).
The implementation supports both postgres-js production results and PGlite test results.
If snapshot/clock metadata cannot be read, the route falls back to a normal 200 without
an ETag; it does not guess at a version.

Tags also bind the authenticated viewer, exact URL (including selected side), all
`X-Client-*` / `X-App-*` headers, server namespace and deployment identity. They use the
existing `BETTER_AUTH_SECRET`, with a process-local development fallback. AES-256-GCM
keeps both the generation and exact expiry opaque, including boundaries derived from
otherwise-unseen participant/squad history. Request identity is authenticated as associated data. Validators
cannot be copied across viewers, capabilities or deployments, or have their expiry
extended by editing the header. The snapshot is hashed before sealing, keeping the
token bounded even with many active transactions. Neither it nor the exact expiry is exposed.

## Clock correctness

An issued tag carries an authenticated, encrypted expiry. Full responses collect clock metadata with one
additional query using match primary keys, roster/role match indexes, participant user
indexes and squad home/away indexes. No clock metadata query runs on a successful 304.

Expiry is the nearest future boundary from:

- Current payload dates, including reminder availability and full-time undo deadlines.
- Raw selected-match clocks, including kickoff, scheduled/recorded end, reveal and
  challenge deadlines, plus shared check-in/grace, full-time undo and history/report windows.
- A participant's next attended historical-match end, even if it is absent from this list.
- Related squads' next challenge-close or unreported-result boundary, which can change
  head-to-head statistics without changing this match.

Both the exact cutoff and one millisecond later are considered, covering inclusive
comparisons. Lifetime is capped at five minutes even with no imminent transition.
Adding a new time-dependent payload rule requires extending this boundary audit/tests;
the five-minute cap is not a substitute for identifying its cutoff.

The snapshot is sampled before building a full response. A concurrent committed write
during the build makes that issued generation obsolete, producing an extra 200 on the
next request rather than certifying stale data. Authenticated expiry is checked after the
conditional request's database read. A generation is only used at the top-level read
boundary, not inside a transaction that has uncommitted writes of its own.

## Clients and #326

The HTTP client shared by native and exported `/app` keeps at most 64 validated match
responses in memory. It sends their ETags and returns an independent copy of cached data
on 304, without parsing an empty body. It uses `cache: no-store` so browser HTTP cache
behavior does not compete with the explicit per-instance cache. Nothing is persisted.

Credentials/capabilities changing, authorization failure, and any mutation clear the
cache. Invalid responses are not cached. A cache-less or concurrently invalidated 304
retries once unconditionally, never indefinitely. Required-update headers are observed
before handling 304, preserving update enforcement. Older clients/servers still use 200s.

This does not modify `service.list` or import #326's builder. Its version covers database
changes regardless of how summaries are built. Clock metadata follows the actual IDs
returned and additionally covers participant/squad histories. The lean-list branch
`d91c1d79` was inspected: its membership/mode/history eligibility is not a time-based
inclusion window. Integrate the branches normally; rerun the benchmark after #326 merges
because its full-200 baseline will improve independently.

## Local measurements / PR notes

Measured with the real PGlite migrations and match service: one squad, two account players,
one locked match. Warm process with a pre-created database handle; auth mocked, no network or CDN. Twenty full reads and
200 conditional reads per endpoint, with the real full list/detail loader on the 200 path.

| Endpoint | Full CPU/read | 304 CPU/read | Full wall/read | 304 wall/read |
| --- | ---: | ---: | ---: | ---: |
| Detail | 43.80 ms | 1.09 ms | 26.10 ms | 0.69 ms |
| List | 35.90 ms | 0.86 ms | 27.94 ms | 0.63 ms |

These are local process CPU averages, including the in-process database, not Vercel
billing projections. Real authentication, Neon network latency, cold starts and competing
writes affect production results. The 304 path makes one validator query and invokes
zero payload builders; the tests assert that rather than imposing flaky timing limits.
The fixture and benchmark are in `read-validator.database.test.ts`.

## Review / rollout

Tests cover route-level list/detail 304 skips, viewer/capability isolation, authenticated expiry,
both database driver shapes, write invalidation across payload dependencies, unchanged
reads, time-only transitions, cross-match history/statistics, client reuse, mutation races,
authorization failures and bounded retry behavior.

Reviewer owns the full release gate and integration with #326. No main push or publish
is performed by this build seat. Deploy the API and updated exported `/app` / native JS
bundle through the normal owner-approved flow. After deployment, verify a private ETag
on a 200, a bodyless 304 on an unchanged authenticated conditional read, and a fresh 200
after RSVP/check-in or crossing a clock boundary. If no ETag is present, investigate the
database metadata path before claiming CPU savings. Observe the 304 hit rate during real
write traffic; a scoped generation could improve it later, but must retain the complete
cross-match dependency coverage.
