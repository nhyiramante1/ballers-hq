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

## Live measurements — taken, then deliberately not written down

Findings 4-7 were measured on the owner's signed-in production account and **are not recorded
here, at his instruction: nothing observed in a production session is persisted.** They were real
and they did change the ranking below, so the conclusions they produced are stated as conclusions
without the underlying figures:

- **Home's N+1 is real at production scale** and the list request that precedes it is, on its own,
  the slowest request of the load. The client then re-fetches every match the list already built.
- **Nothing is cached between tabs.** Returning to a screen moments later repeats the whole load,
  and the Squad tab pays the match N+1 a second time on top of Home's.
- **The Squad screen's own queries are cheap** — suspect (d) is ruled out. Squad is slow because it
  re-runs the match N+1, so fixing (a) and (c) fixes Squad without touching a squad query. Worth
  saying plainly so nobody optimises those endpoints for nothing.
- **`/api/me` and `/api/auth/get-session` are each requested several times per navigation**, where
  one per session would do, and `me` is among the slowest endpoints per call.
- **Payload is not the problem.** The detail responses are small in aggregate; the cost is
  per-request latency and server work. "Shrink the JSON" is ruled out as a fix.

**If the numbers are wanted in writing, they have to come from a non-production source** — a seeded
local account at the same match count — or from the owner pasting figures he is happy to keep.

## Ranked fixes

Ordered by saving per unit of risk. **None changes behaviour.** Each is independently shippable.

### 1. Home renders from summaries — delete the N+1

`use-matches.ts:32` re-fetches every match the list already built. The summary carries what Home
draws; full detail is needed for the current/next match and the one latest-played card, not for
every row of Recent.

**Saves: all but two of the detail requests, on every Home load and every refresh.** Largest single
win, and the change is small — but it is the one that needs care, because anything reading a
detail-only field off a Recent row has to be found first.

### 2. Stop rebuilding share-card payloads to produce a hash

Finding 3. `loadDetail` assembles the whole result/podium card through ~16 queries per finished
match and keeps only the SHA-256. Cheapest correct version: derive the stamp from the fields the
hash already depends on — `resultRevision`, `ratingsRevealedAt`, kickoff, venue — which are
already on the row, and stop calling the loaders.

**Saves: ~16 queries per finished match on every list *and* every detail**, i.e. twice per match
per Home load today. Pairs with fix 1; doing both removes the work and the duplication.

### 3. Fetch the session and the profile once per session

`get-session` and `/api/me` are each requested several times per navigation. One provider, one
fetch, shared. **Smallest change in this list and the easiest to verify** — and `me` is among the
slowest endpoints per call, so repeating it is the worst duplication to leave in place.

### 4. Keep what was already loaded between tabs

Nothing is cached, so a tab switch repeats the entire load, and Squad pays the match N+1 a second
time because it mounts its own `useMatches` beside Home's. One shared store, invalidated on write,
removes the repeat without changing what any screen shows.

### 5. Show the last-known Home instantly, refresh behind it

Today the first paint is a spinner and the answer arrives much later. Persisting the last Home and
rendering it immediately turns the wait into a refresh of something already on screen. **This does
not make anything faster — it changes what the wait looks like**, which is why it is below the four
that do.

### 6. Paginate Recent from the server

Only worth doing after 1 and 2; once Home stops fetching detail per row, the list itself is the
remaining per-match cost. Mentioned because the card raises it, not because the numbers put it
this high.

### Not worth doing

- **Shrinking the JSON.** Detail payloads are small; the cost is latency and server work.
- **Optimising the Squad queries.** Ruled out above — they are a small fraction of that screen.
- **Touching the bundle in this card.** 1.04 MB gzipped is the cold-start floor and dwarfs
  everything here, but it is a separate piece of work with separate risks.

## Next

**Step 2 is the owner's pick.** This branch stays measure-only. Fixes 1-3 are where the time is;
3 is the safest to take first if a quick proof is wanted.

## Fix 1, in progress — what the refactor found

**Most of Home was typed against `MatchDetail` without needing it.** Checked field by field:
`MatchRowCompact`, `HomeResultBanner`, `HomeHistoryList`, `HomeWideContext`, `HomeCheckInCall` and
`fixtures-home` read **nothing outside `matchSummarySchema`**. They took `MatchDetail` because
`useMatches` handed out details — which is what the N+1 existed to produce. The types were
describing the fetch, not a requirement.

**Two places genuinely need detail, and the card named both:**

1. `SquadNextMatch` — draws the pitch, so `players` and `lineup`.
2. The finished-match timeline — `ratingsActuallyRevealed` reads **`ratingReceived` and
   `mvpResult`**, neither on the summary. Feeding it summaries would not fail loudly; it would read
   `undefined` and quietly decide ratings were not revealed. **This is the trap the card warned
   about** and the reason fix 1 is the one needing care.

So Home needs **two** details — the next match and the latest played — exactly as step 2 described,
rather than the one I first implemented.

### State at the session boundary

- Fixes **2 and 3 are committed, pushed and green** (`3c9e7b98`): fast 403 files / 3,576 tests.
- Fix 1 is **in progress and the tree is red**, deliberately not committed.
- Done so far: `use-matches` fetches one detail and exposes `nextDetail`; the over-typed consumers
  above widened to `MatchSummary`; `home-match-timeline.ts` restored after a bad bulk edit.
- **Next step:** fetch a second detail for the latest finished match and give the timeline and
  result banner that, instead of reading them off summaries.
