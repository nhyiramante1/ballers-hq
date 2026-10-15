Status: submitted

# #237 — result-card delivery and cache correctness

Codex New · Sol medium · `codex-new/card-speed`, based on `feature/matchday@3ef76755`.
Reviewer: Claude OG. No merge, deployment, installation, schema change, or production write.

## Delivered

- `resultCardVersion` is an additive nullable field on detail and summary. For finished matches
  the server reads the same public card projection as the image route and hashes it with SHA-256.
  It covers status, score/pending flag, result revision, played count (including vouches), exact
  reveal timestamp, publicly eligible MVP/name/rating/vote state, squad names and crests/kit
  colours, off-app opponent, venue, kickoff, and timezone. Object keys are canonicalized; the
  attached version itself is excluded. No viewer-private ratings or identities enter the hash.
- The `rp1` renderer namespace must be bumped when the poster's static art, copy, fonts, or
  configuration changes. Format and theme already have separate URL query keys.
- **Exact current `v`:** browser and CDN `public, max-age=31536000, immutable`.
  **No `v`:** browser `public, max-age=60`, explicit CDN
  `public, max-age=60, stale-while-revalidate=86400`.
  **Mismatched/obsolete `v`:** current image with `no-store` at every cache layer, never a year-long
  cache entry for different content. Pre-match cards cannot opt into immutable caching.
  Both `CDN-Cache-Control` and `Vercel-CDN-Cache-Control` are explicit; successful current responses
  expose `X-Result-Card-Version` to make curl verification straightforward.
- Home and match previews, plus the actual downloaded/shared PNG, all use the server version.
  `expo-image` uses `memory-disk` only when that version exists. Old-server/mock responses without
  it deliberately keep `none`; the old partial status/revision key is no longer trusted.
  The fixed aspect-ratio box has a quiet background, and `recyclingKey` prevents an old image from
  being carried across a new URL while it loads.
- Match/Home data loading and successful match mutations prefetch versioned feed images. Prefetch
  is bounded to the three most recent finished matches, both themes, with a 64-URL dedupe bound;
  failed downloads can retry. No user setting or fixture/lifecycle semantics change.
- Warming is scheduled after durable full time, attendance close, vouch/undo, result
  report/correction/dispute/withdrawal, and reveal (including early reveal). Next `after` extends
  the invocation after the response; this is not an untracked `void fetch`. It GETs both feed
  themes at the fixed application origin with the current version, consumes the PNG stream,
  has an eight-second transport timeout, and contains failures. No incoming Host/cookies or
  user-supplied destination is forwarded. Tests never send live warm requests.

## Measurements and HTTP evidence

### Before: deployed Vercel, read-only curl, Thu Oct 15 12:49 EDT

Exact URL: `https://ball.nhyiramante.com/api/og/match/52b68c36ab71?format=feed&theme=light`.

| Request | X-Vercel-Cache | Total | TTFB | Served Cache-Control |
| --- | --- | --- | --- | --- |
| First | MISS | 4.435894s | 4.364255s | `public, max-age=60` |
| Immediate repeat | HIT | 0.158901s | 0.117822s | `public, max-age=60` |

Both were HTTP 200 PNGs. This reproduces the owner's cold/hit gap, not a claim that every cold
request takes the same time. No cache-busting query or production mutation was used.

### After: local changed route, disposable data

The database HTTP witness serves the **real `GET` and `ImageResponse` renderer** against PGlite,
then executes `curl.exe -D - -o NUL -w ...` for unversioned, exact-version, and obsolete-version
requests. It verifies HTTP 200, PNG, and the actual emitted CDN headers for all three policies.
No mocked `ImageResponse` is used in this witness. This proves local response construction,
not Vercel CDN behaviour or a production latency improvement. Local render timings must not be
compared directly with deployed MISS/HIT numbers; there is no CDN in that local HTTP server.

Recorded local curl run (13:00 EDT, `--disableConsoleIntercept`): unversioned 1.860138s total /
1.830249s TTFB; exact version 1.503415s / 1.503230s; obsolete version 1.486486s / 1.486321s.
All three were HTTP 200 PNGs and emitted the policies above. The versioned local request still
renders, as expected without a CDN; the improvement being implemented is reuse at CDN/device
layers, not a claim that rasterization became faster.

The branch is **not deployed**. Consequently there is no post-change Vercel HIT/header measurement
yet. The owner/merge seat must perform that verification after an independently reviewed deployment;
this author run does not claim it happened. Vercel documents its header precedence and removal of
`s-maxage`/SWR from browser headers in [Cache-Control headers](https://vercel.com/docs/caching/cache-control-headers)
and [CDN cache](https://vercel.com/docs/caching/cdn-cache).

Owner's post-deployment check (read-only): get the unversioned image and its
`X-Result-Card-Version`, GET the same format/theme with `&v=<that value>` twice, and inspect
`CDN-Cache-Control`, `Cache-Control`, `Age`, and `X-Vercel-Cache`. Recheck after a permitted
attendance/result change that detail/summary expose a new URL; no live mutation is authorized here.

## Validation

- Focused initial run: 5 files / 69 tests passed.
- Warm/version/route/prefetch run: 4 files / 12 tests passed.
- Real-database version and actual-render curl suite: 4 tests passed.
- Actual poster cache/placeholder component: 2 tests passed.
- Full workspace `pnpm typecheck`: passed. Full `pnpm test:release`: **396/396 files,
  3,891/3,891 tests passed**, collection parity 396, **177.41s**.
- Attendance-key mutation: temporarily omitting `playedCount` from the fingerprint made the real
  vouch witness fail (the count changed from one to two but the key did not). Restored the exact
  full-gate implementation; the focused witness passed again. No mutation remains.
- `git diff --check`: passed.

Real-database evidence covers an actual vouch and undo (count and version change/back), repeat
stability, detail/summary parity, actual score report/correction, rename, reveal, full-time and
attendance-close warm triggers. Pure tests cover metadata and MVP/crest changes, canonical order,
and exact/missing/obsolete version cache policies. Route tests pin actual ImageResponse options;
the separate curl witness pins actual streamed response headers. Client tests pin the URL used
for sharing and previews, conditional memory-disk caching, placeholder geometry, prefetch
deduplication, and retry after failure. Existing home/away and privacy suites remain in the gate.

Commands from the worktree root:

```powershell
$env:pnpm_config_verify_deps_before_run = 'false' # installed dependency junction reuse, not an install
pnpm typecheck
pnpm test:release
git diff --check
```

## Remaining boundaries

- Immutable public snapshots cannot be recalled from an already-populated CDN/device cache.
  Later privacy/moderation/name changes yield a new current version but do not purge old URLs.
  This is the inherent long-cache tradeoff, not a claim of instant retroactive revocation.
- The pending-to-final deadline can change the version without a write; the next data read gets
  that new version, but there is no extra scheduled warmer at the deadline in this batch.
- Version computation adds the public result-card projection read to finished detail/list reads.
  This favours exact public-render parity over a cheaper, incomplete viewer-side fingerprint.
- Warming/prefetch are optimizations, not delivery guarantees. A failed warm leaves an ordinary
  first-view MISS; results and attendance remain committed. No cross-region HIT guarantee is made.
- Physical-device disk-cache timing and post-deployment Vercel measurements remain unverified.

Next owner: Claude OG · Sol medium. Review the complete batch before integration. The owner retains
deployment authority; after deployment, verify the Vercel-served headers and versioned MISS/HIT.
