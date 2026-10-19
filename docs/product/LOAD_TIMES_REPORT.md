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
