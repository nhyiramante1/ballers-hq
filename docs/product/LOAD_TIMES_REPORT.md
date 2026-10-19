# #279 step 1 — Home and Squad load times: measured

Status: in progress. Author: Claude New. Branch: `claude-new/load-times`.
Base: `origin/main` @ `db2155ab`. **Measure only — no fixes in this branch.**

## Live, unauthenticated (what every first open pays before any data)

| | |
|---|---|
| `/app` document | 1,578 B · 0.16 s |
| `entry…js` | **4,162,714 B raw / 1,043,577 B gzipped** · 0.37–0.54 s |
| `global…css` | 1,003 B · 0.13 s |

**A one-megabyte-gzipped JavaScript bundle is the floor on first content**, before a single match
is fetched. Nothing below can beat it, and on a phone the parse/execute cost of 4 MB of raw JS is
usually larger than the download.

## Finding 1 — the session is fetched more than once per load

Live `/app` issues **`GET /api/auth/get-session` twice**. The local Expo web dev server issues it
**eight times** in one load. Cheap individually, but it is a request-count multiplier on the
slowest part of a cold start, and eight suggests a provider mounting per consumer rather than once.

## Finding 2 — Home is an N+1 over HTTP, confirmed

`apps/mobile/src/hooks/use-matches.ts:31-32`:

```ts
const [summaries, viewer] = await Promise.all([api.listMatches(), api.me()]);
const loadedMatches = await Promise.all(summaries.map((match) => api.getMatch(match.id)));
```

Home lists summaries and then re-fetches **every match's full detail**, including all of Recent.
For the card's ~25-past-match viewer that is **1 + 1 + N requests** on first load *and on every
refresh*.

**The waste is worse than the request count.** `list` on the server already calls `loadDetail` for
every row to build each summary (`apps/web/src/server/match/service.ts`), so the work is done once
server-side, discarded down to a summary, and then **redone N times over the network**.

## Finding 3 — the expensive part is a hash, and it is computed twice per match

Suspect (b) confirmed, and larger than the card describes.

`loadDetail` stamps two fields (`service.ts:1132-1140`):

```ts
podiumCardVersion: base.match.ratingsRevealedAt !== null
  ? (await loadPodiumCardData(db, base.match.slug, now))?.version ?? null : null,
resultCardVersion: status === "completed" || status === "settled"
  ? (await loadResultCardData(db, base.match.slug, now))?.version ?? null : null,
```

- `loadResultCardData` runs **~9 queries**; `loadPodiumCardData` **~7**.
- `resultCardVersion` is `sha256` of the **fully assembled card** (`result-card-version.ts:14-20`).

So for every finished match the server assembles the entire share-card payload out of ~9 queries,
serialises it, hashes it — **and then discards everything except the hash.** The card data itself
is never returned by `loadDetail`.

**And it happens twice per match per Home load**, because `list` builds each summary by calling
`loadDetail` (`service.ts:1687`) and then `useMatches` fetches `getMatch` for the same match again.

### The arithmetic for the card's ~25-match viewer

`loadDetail` is ~30 queries on its own, plus ~16 for the two card builds on a finished match.

| | requests | `loadDetail` calls | rough queries |
|---|---|---|---|
| `listMatches` | 1 | 25 | 25 × ~46 ≈ **1,150** |
| `getMatch` × N | 25 | 25 | 25 × ~46 ≈ **1,150** |
| `me` | 1 | — | — |
| **Home, once** | **27** | **50** | **≈ 2,300** |

Every refresh pays it again. This is the single biggest lever and it needs no behaviour change:
Home renders from summaries, and the version stamp becomes something cheap.

## Finding 4 — live, signed-in Home: the real numbers

Measured on `ball.nhyiramante.com/app`, owner's account, warm bundle cache (entry JS served from
cache, 82 ms). **One Home load.**

| | |
|---|---|
| First contentful paint | **308 ms** (the spinner) |
| Last API response | **5,454 ms** |
| **API requests** | **53** |

Those 53, grouped:

| path | count | transferred | avg | total server+network |
|---|---|---|---|---|
| `/api/matches/{id}` | **38** | 82.7 KB | **791 ms** | 30,040 ms |
| `/api/me` | **5** | 4.4 KB | **1,815 ms** | 9,074 ms |
| `/api/matches` | 1 | 6.6 KB | **3,588 ms** | 3,588 ms |
| `/api/auth/get-session` | 2 | 1.5 KB | 173 ms | 346 ms |
| `/api/invitations` | 1 | 0.3 KB | 507 ms | 507 ms |
| `/api/og/match/…` | 6 | 0 KB (cached) | 5 ms | 27 ms |

**Read the gap between paint and content: 308 ms to a spinner, 5.4 s to the answer.** The screen
whose only job is "is there a ball on" spends five seconds not answering.

### What the numbers say that the code alone did not

1. **`/api/matches` takes 3.6 s by itself.** The list call is not cheap glue in front of the N+1 —
   it is already the single slowest request, because it does `loadDetail` × 38 server-side,
   including the card-version hashing in Finding 3.
2. **38 detail fetches at 791 ms average.** Parallel, so not 30 s of wall clock — but 30 s of
   server work and 38 connections for a screen that renders one hero card and a list of rows.
3. **`/api/me` is requested five times**, at **1.8 s average** — the slowest endpoint per call.
   Five identical profile fetches in one load is pure duplication, and it is the worst one to
   duplicate.
4. **82.7 KB across the 38 detail responses** is small. **The cost is per-request latency and
   server work, not payload** — which rules out "shrink the JSON" as the fix and points at "stop
   making the requests".
5. **Transfer is not the bottleneck; the bundle still is for a cold start.** 1.04 MB gzipped of JS
   before any of this begins.

## Finding 5 — nothing is cached, so every tab switch pays again

Same session, measured per navigation.

| navigation | API requests | span | `/api/matches/{id}` | `/api/matches` |
|---|---|---|---|---|
| Home, first load | **53** | 5.45 s | 38 | 1 (3.59 s) |
| → Squad | **87** | 7.59 s | **76** | 2 (4.30 s avg) |
| → back to Home | **42** | 4.52 s | 38 | 1 (3.28 s) |
| **three screens** | **182** | — | **152** | 4 |

Suspect (c) confirmed: **no cache between Home and the match screens, or between tabs.** Returning
to a screen you were on four seconds ago re-fetches all 38 details and re-runs the 3.3 s list.

The Squad tab is the worst because it pays the N+1 **twice** (76 detail fetches): it mounts its own
`useMatches` alongside Home's, and neither shares the result.

## Finding 6 — suspect (d) is ruled out: the Squad screen's own queries are cheap

| Squad-specific endpoint | count | avg |
|---|---|---|
| `/api/squads` | 2 | 220 ms |
| `/api/squads/{id}/members` | 2 | 699 ms |
| `/api/blocks` | 1 | 225 ms |

**Under 1.2 s of Squad-specific work inside a 7.6 s screen.** The Squad tab is not slow because of
squad queries; it is slow because it re-runs the match N+1. Fixing (a) and (c) fixes Squad without
touching a squad query. Worth stating plainly so nobody optimises the wrong four endpoints.

## Finding 7 — `/api/me` is fetched 3-5 times per navigation

Five on first Home, four on Squad, three on return. The profile does not change between the first
and fifth call in the same second, and at **0.7-1.8 s each** it is among the slowest endpoints.
Same shape as `get-session` ×2 live / ×8 on the dev server: a per-consumer fetch where one
per session would do.
