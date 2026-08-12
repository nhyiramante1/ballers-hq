# Campus Ball — Execution Plan & Work Split

Companion to [PLAN.md](./PLAN.md). This is *who builds what, in what order, and how the two
agents stay out of each other's way.*

---

## 1. The split, in one rule

> **I own the contracts and the correctness-critical paths. Codex owns everything that can
> be verified against a contract.**

| | Claude (me) | Codex |
|---|---|---|
| **Owns** | DB schema, migrations, API contract, auth, transactional state changes, scheduling/push infra, **review of everything Codex ships** | Pure logic modules with tests, all UI, mock/fixture layers, static pages |
| **Why** | These are the places where a plausible-looking wrong answer is expensive and silent — a race on the threshold lock, a session bug, a bad migration | These are the places where "wrong" shows up immediately in a test or on screen |

The reason this split works is that Codex's work is **checkable without trusting it**: a
rating engine either satisfies its spec's edge cases or it doesn't, and a screen either
renders the fixture or it doesn't. The work I keep is the work where review is harder than
authorship.

---

## 2. Collision protocol

Two agents editing one working tree is the fastest way to lose an afternoon. Setup:

```bash
git worktree add ../campus-ball-codex -b codex/work
```

Codex runs in `campus-ball-codex/`, I run in `campus-ball/`. Same repo, separate trees, no
stomping.

**Rules for every Codex task:**

1. **One task, one branch** — `codex/<phase>-<slug>`, e.g. `codex/p1-match-ui`.
2. **Declared file scope.** Each brief lists the files Codex may create or edit. Anything
   outside that list is out of bounds — including "while I was in there" fixes.
3. **Frozen files — never edit, ever:**
   ```
   packages/db/src/schema.ts
   packages/db/migrations/**
   packages/shared/src/contract.ts
   apps/web/src/lib/auth.ts
   .env*  eas.json  vercel.json
   ```
   If a task seems to need a change in one of these, **stop and ask** rather than working
   around it. A workaround here is how the schema quietly forks.
4. **No drive-by refactors.** No renaming, no reformatting untouched files, no dependency
   additions without saying so.
5. **Definition of done:** `pnpm typecheck` clean, `pnpm test` green, no `any`, no
   non-null assertions (`!`), no `@ts-ignore`, no edits outside declared scope.

**My review gate before any merge**, in this order:

- Diff touched only the declared scope? (fastest disqualifier, check first)
- Are the tests *behavioural*, or tautologies that restate the implementation?
- Do the spec's edge cases have explicit test cases — or were they quietly skipped?
- Any fields invented that aren't in `contract.ts`?
- Any types loosened to make something compile?

Then `/code-review high` on the branch, then merge.

---

## 3. Phase 0 — Foundations *(sequential gate, ~1–2 days, me)*

**Do not parallelise this.** Until the schema and API contract exist, any UI work is
guessing at field names, and reconciling those guesses costs more than the gate saves.

| # | Task | Notes |
|---|---|---|
| 0.1 | Monorepo scaffold — pnpm workspaces, `apps/web`, `apps/mobile`, `packages/shared`, `packages/db`, base tsconfig, vitest, lint | Commit + push before Codex starts anything |
| 0.2 | Drizzle schema, all tables from PLAN.md §2, first migration | Frozen file thereafter |
| 0.3 | `packages/shared/src/contract.ts` — zod schema per endpoint, request + response | The single source of truth both agents code against |
| 0.4 | Neon project, connection pooling, env wiring | |
| 0.5 | Better Auth: Google + GitHub + **Apple**, Expo plugin, session on both surfaces | Apple is mandatory for App Store review |
| 0.6 | **Apple Developer Program enrolment** | ⏰ **Start day 1** — enrolment can take days and blocks all device push testing |
| 0.7 | EAS project, first TestFlight build reaching a real iPhone | Prove the pipeline before there's an app to ship through it |

**Gate: 0.1 + 0.3 pushed = Codex can start.** Everything in §4 below unblocks at that
moment; the rest of Phase 0 continues in parallel.

Codex has three tasks that need only 0.1 — briefs in §7, ready to paste.

---

## 4. Phase 1 — The loop *(the MVP; ship at the end of this)*

Create ball → RSVP incl. conditional → threshold → lock → push → share card → public page →
guest tap-in → check-in → attendance recorded.

**The parallelism trick:** Codex builds every screen against a **mock API layer** that
implements `contract.ts` with fixtures. I build the real implementation behind the same
contract. They meet at the interface and the swap is a one-line provider change.

| # | Task | Owner | Depends on |
|---|---|---|---|
| 1.1 | Match state machine — transitions, guards, `LOCKED` requires threshold **and** required roles | me | 0.2 |
| 1.2 | RSVP write path, conditional→`in` conversion on lock, waitlist promotion | me | 1.1 |
| 1.3 | Threshold evaluation **in a transaction** — the concurrent-tap race is the one real correctness hazard here | me | 1.1 |
| 1.4 | Push infra — token registration, Expo send service, delivery logging | me | 0.5 |
| 1.5 | QStash scheduling — register T-2h/T-20m at create, cancel on cancellation, webhook handlers | me | 1.1 |
| 1.6 | Check-in endpoint — radius + window validation, late vs present classification | me | 1.1 |
| 1.7 | Guest tap-in + shadow profile + host approval | me | 1.2 |
| **1.8** | **Mock API layer + fixtures** implementing `contract.ts` | **Codex** | 0.3 |
| **1.9** | **Expo screens** — home, match detail, create ball, check-in, profile | **Codex** | 1.8 |
| **1.10** | **Public match page** `/m/[slug]` — server-rendered, read-only, live count | **Codex** | 0.3 |
| **1.11** | **Guest tap-in form** (UI only, posts to contract endpoint) | **Codex** | 1.10 |
| **1.12** | **Share sheet integration** — card image + link, three trigger points | **Codex** | C-3 |

Codex's 1.8–1.12 run start-to-finish without waiting on my 1.1–1.7.

---

## 5. Phase 2 — Trust

| # | Task | Owner |
|---|---|---|
| 2.1 | Append-only `events` pipeline — every RSVP, check-in, attendance outcome | me |
| 2.2 | Reliability recompute job, wired to C-2's pure functions | me |
| 2.3 | Flag/vouch adjudication — 2 independent flags, no vouch → `no_show`; rate limits | me |
| 2.4 | Host transfer + auto-pass to most reliable confirmed player | me |
| 2.5 | Badge components + thresholds, reliability display on confirmed list | Codex |
| 2.6 | Profile stats screen — show rate, punctuality, streaks, history | Codex |
| 2.7 | Flag/vouch UI incl. rate-limit states | Codex |
| 2.8 | Expected-turnout display (`10 confirmed · ~8 likely · 2 guests`) | Codex |

---

## 6. Phase 3 — Ratings & teams

| # | Task | Owner |
|---|---|---|
| 3.1 | Rating write path, ≥3-rater gate, engine wired to C-1 | me |
| 3.2 | Reveal window job — hold until close, then reveal atomically + notify | me |
| 3.3 | Auto-balance algorithm — rating + position, two sides | me |
| 3.4 | Rating flow UI — skippable, no nag | Codex |
| 3.5 | Reveal screen — attributed, who gave what, notes | Codex |
| 3.6 | Lineup / formation view | Codex |
| 3.7 | Team drag-to-adjust + captain draft UI | Codex |

**Phase 4** (seasons, stats, leaderboards) and fantasy stay unplanned until Phase 1 has run
for a month of real matches.

---

## 7. Codex briefs — ready to paste

### 7.0 Environment as built — read this before any brief

The scaffold is committed and the gate is **open**. Reality differs from what the briefs
originally assumed, so:

- **The repo is `campus-ball/` itself**, initialised standalone. (`Experiments/.git` was an
  empty directory, not a repository — that project folder was never version controlled.)
  No remote yet, so Codex works from the local repo.
- **Toolchain:** pnpm 11.21, **TypeScript 7** (the native compiler), **Vitest 4**,
  **Zod 4**, Node 24, Drizzle ORM 0.45.
- **Zod 4 syntax**, which differs from v3 — top-level string formats: `z.uuid()` and
  `z.iso.datetime()`, *not* `z.string().uuid()` / `z.string().datetime()`.
- **`noUncheckedIndexedAccess` is on, deliberately.** `arr[0]` is `T | undefined` and the
  compiler will make you handle it. Since `!` and `any` are both banned, handle the empty
  case honestly — for the rating and reliability math those empty cases *are* the spec.
- **Relative imports inside `packages/*` are extensionless** — `from "../types"`, *not*
  `"../types.js"`. The workspace packages ship raw TypeScript and Next compiles them via
  `transpilePackages`; Turbopack does not rewrite `.js` → `.ts` for those sources the way
  `tsc` does, so a `.js` specifier typechecks fine and then fails at runtime. (An earlier
  revision of this document said the opposite. It was wrong, and only running the dev
  server caught it.)
- **The one exception, and why it exists.** Node's own ESM loader wants the opposite —
  it *requires* extensions. Expo evaluates `apps/mobile/app.config.ts` through Node, so
  that file cannot import the package barrel; it imports the `@campus-ball/shared/config`
  subpath instead, which works because `config.ts` has no relative imports of its own.
  **Keep `config.ts` import-free.** Adding a relative import to it breaks the native
  build while every typecheck and test stays green — the same failure mode as above.
  Anything Node-evaluated that needs shared values should get its own leaf subpath.
- Constants live in `packages/shared/src/types.ts`: `MIN_RATING`, `MAX_RATING`,
  `START_RATING`, `MIN_RATERS_TO_APPLY`, `PROVISIONAL_MATCHES`. **Import them; do not
  re-declare the numbers.** The briefs below spell out the values so the spec is
  self-contained, but `types.ts` is the source of truth.
- `packages/shared/src/contract.ts` and `types.ts`, plus all of `packages/db`, are frozen.

Setup for a Codex worktree:

```bash
git worktree add ../campus-ball-codex -b codex/work
```

### 7.0.1 Status

| Task | State |
|---|---|
| C-1 rating engine | ✅ merged — every spec edge case has a real test |
| C-2 reliability math | ✅ merged — same |
| C-3 share card | ✅ merged — fabricated "dropped" count corrected on merge |
| C-4 constants dedup | ✅ merged |
| 1.8 mock API layer | 🟢 **open** — full brief below |
| 1.9 Expo screens | 🟢 open once 1.8 lands — `apps/mobile` is scaffolded |

### Brief C-4 — De-duplicate constants

> **Branch:** `codex/p0-constants-dedup`
> **Scope:** `packages/shared/src/rating/index.ts` and
> `packages/shared/src/reliability/index.ts` only. Do not change any behaviour, and do
> not change the tests — they must pass untouched, which is the point.
>
> Both modules re-declare values that already exist in `packages/shared/src/types.ts`
> (this was correct under the original briefs, which predated the amendment). Replace the
> local declarations with imports from `../types`:
>
> - rating: `MIN_RATING`, `MAX_RATING`, `MIN_RATERS` → `MIN_RATERS_TO_APPLY`,
>   `PROVISIONAL_MATCH_LIMIT` → `PROVISIONAL_MATCHES`
> - reliability: the inline `"new" | "always" | "usually" | "flaky"` return type →
>   the `ReliabilityBadge` type
>
> Also export the `RatingResult` type, which is currently unexported and so unusable by
> name at call sites.
>
> `MIN_RATERS_TO_APPLY` is 3 and `PROVISIONAL_MATCHES` is 5, matching the current local
> values, so nothing should move. Two sources of truth for the same number is the defect
> being fixed — the risk is that one gets tuned later and the other silently doesn't.

### Brief 1.8 — Mock API layer and fixtures

> **Branch:** `codex/p1-mock-api`
> **Scope — create these files, edit nothing else:**
> - `packages/shared/src/mock/index.ts` — the client interface and mock implementation
> - `packages/shared/src/mock/fixtures.ts` — the squad and match fixtures
> - `packages/shared/src/mock/index.test.ts`
>
> Also add `"./mock": "./src/mock/index.ts"` to the `exports` map in
> `packages/shared/package.json`. That file is otherwise off-limits — this one key is
> the only permitted edit, and it must not touch any other field.
>
> **Purpose.** Both front ends are built before the server exists. This is the seam:
> Codex builds every screen against `MatchApi`, Claude implements the same interface
> over HTTP, and swapping them is a one-line provider change. So the interface matters
> more than the mock behind it.
>
> **The interface.** Define and export:
>
> ```ts
> export interface MatchApi {
>   listMatches(): Promise<MatchSummary[]>;
>   getMatch(matchId: string): Promise<MatchDetail>;
>   getPublicMatch(slug: string): Promise<PublicMatch>;
>   createMatch(input: CreateMatchInput): Promise<MatchDetail>;
>   setRsvp(matchId: string, input: RsvpInput): Promise<MatchDetail>;
>   claimRole(matchId: string, input: ClaimRoleInput): Promise<MatchDetail>;
>   releaseRole(matchId: string, input: ClaimRoleInput): Promise<MatchDetail>;
>   checkIn(matchId: string, input: CheckInInput): Promise<MatchDetail>;
>   tapInAsGuest(slug: string, input: GuestTapInInput): Promise<PublicMatch>;
>   me(): Promise<PlayerSummary>;
>   listPlayers(): Promise<PlayerSummary[]>;
> }
> ```
>
> Every type comes from `../contract` — import them, do not restate them. Mutating
> calls return the **whole updated `MatchDetail`** rather than a fragment, so a screen
> never has to merge partial state.
>
> **Errors.** On failure, throw an error carrying an `ApiErrorCode` from the contract —
> export a small `ApiClientError` class with a `code: ApiErrorCode` field. The mock must
> throw the right code for the obvious cases: RSVP on a cancelled match
> (`match_cancelled`), a full match (`match_full`), claiming a taken role
> (`role_already_claimed`), check-in outside the window (`outside_checkin_window`),
> check-in twice (`already_checked_in`).
>
> **Mock behaviour.** `createMockApi(seed?: MockState): MatchApi` returns an in-memory
> implementation. It must be *stateful within an instance* — setting an RSVP then
> reading the match back reflects the change — and each call to `createMockApi` starts
> clean, so tests and screens don't leak into each other. Recompute `counts` on every
> mutation rather than storing them; the confirmed count must always equal the number of
> verified players with rsvp `in` or `conditional`, and guests must be counted only in
> `guestsPending`. Use `showRate`/`expectedTurnout` from `@campus-ball/shared/reliability`
> rather than inventing numbers. Add an `advanceTo(date: Date)` escape hatch so screens
> can be demoed at any point in a match's life.
>
> **Fixtures.** One squad of ~14 players with a believable spread — some `always`, a
> couple `usually`, one `flaky`, two `new` with no history. Give them Ghanaian names,
> since this is a Legon campus squad and placeholder "John Doe" fixtures make the UI
> read wrong. Provide at least four matches covering: `filling` below threshold,
> `filling` one short, `locked`, and `at_risk` after someone dropped. One match must
> have an unclaimed required `ball` role, because "cannot lock without a ball" is a rule
> the UI has to show.
>
> **Tests.** Cover: the confirmed count excluding unverified guests; a conditional RSVP
> counting toward the threshold; every error code above being thrown by the right call;
> and two `createMockApi()` instances not sharing state.
>
> **Do not** build any UI, and do not add an HTTP implementation — that half is mine.

These briefs can all run simultaneously.

---

### Brief C-1 — Rating engine

> **Branch:** `codex/p0-rating-engine`
> **Scope:** create `packages/shared/src/rating/index.ts` and
> `packages/shared/src/rating/index.test.ts`. Edit nothing else.
>
> Implement a pure rating engine for a football app. No I/O, no DB. The only import
> permitted is the constants from `../types`.
>
> ```ts
> export function applyMatchRatings(
>   currentRating: number,      // 50–99, everyone starts at 80
>   matchesPlayed: number,      // completed matches, maintained elsewhere
>   received: number[],         // ratings received this match, each 50–99
> ): { rating: number; delta: number; applied: boolean }
> ```
>
> Rules:
> - If `received.length < 3`, make no change: return the current rating, `delta: 0`,
>   `applied: false`.
> - `matchScore` = arithmetic mean of `received`.
> - `delta = K * (matchScore - currentRating)`.
> - **Provisional** (`matchesPlayed < 5`): `K = 0.25`, delta clamped to ±6.
> - **Settled** (`matchesPlayed >= 5`): `K = 0.10`, delta clamped to ±3.
> - Clamp the delta to the cap **first**, then clamp the resulting rating to [50, 99].
> - **The rating is a float internally.** Do not round to an integer — a small delta that
>   rounds to zero would freeze a player's rating permanently. Rounding is a display
>   concern only.
> - Throw on invalid input: any element of `received` outside 50–99, `currentRating`
>   outside 50–99, negative `matchesPlayed`.
>
> Also export `displayRating(r: number): number` returning `Math.round(r)`.
>
> Tests must cover, each as its own case: fewer than 3 raters; exactly 3 raters; the
> provisional/settled boundary at `matchesPlayed === 5`; delta clamping in both directions;
> the [50, 99] clamp at both ends; a sub-0.5 delta still moving the stored value; each
> throw condition; and a 10-match convergence sequence showing a player at 80 rated
> consistently at 90 approaches but does not overshoot 90.

---

### Brief C-2 — Reliability math

> **Branch:** `codex/p0-reliability`
> **Scope:** create `packages/shared/src/reliability/index.ts` and its `.test.ts`. Edit
> nothing else.
>
> Pure functions, no I/O. Import the `ReliabilityBadge` type from `../types` rather
> than re-declaring the union.
>
> ```ts
> type MatchOutcome = {
>   kickoffAt: Date;
>   attendance: 'present' | 'late' | 'no_show';
>   checkedInAt: Date | null;
> };
> ```
>
> `showRate(history: MatchOutcome[]): number`
> - Most recent 20 outcomes only, **most recent first** in the input.
> - Exponential recency weights: `w_i = 0.95 ** i`, `i = 0` for the most recent.
> - `showed` = attendance is `present` or `late`.
> - `showsW = Σ w_i * (showed ? 1 : 0)`, `confW = Σ w_i`.
> - Bayesian smoothing toward a 0.8 prior: `(showsW + 3 * 0.8) / (confW + 3)`.
> - Empty history returns exactly `0.8`.
>
> `expectedTurnout(rates: number[]): number` — sum of the given show rates. (Callers pass
> only verified confirmed players; guests are excluded upstream.)
>
> `punctualityMinutes(history: MatchOutcome[]): number | null`
> - Median of `checkedInAt - kickoffAt` in minutes, over outcomes where the player showed
>   and `checkedInAt` is non-null. Negative means early. Returns `null` with no data.
> - Even-length input takes the mean of the two middle values.
>
> `reliabilityBadge(rate: number, matchesPlayed: number): 'new' | 'always' | 'usually' | 'flaky'`
> - `matchesPlayed < 3` → `'new'` regardless of rate.
> - `rate >= 0.9` → `'always'`; `rate >= 0.7` → `'usually'`; else `'flaky'`.
>
> Tests must cover: empty history returning the 0.8 prior; a single no-show not crushing a
> new player's rate below the badge floor; recency weighting demonstrably favouring recent
> outcomes (same counts, different order → different result); truncation at exactly 20;
> `late` counting as showing up; even- and odd-length punctuality medians; negative
> punctuality; every badge boundary tested at its exact threshold value.

---

### Brief C-3 — Share card image

> **Branch:** `codex/p0-share-card`
> **Scope — create these three files, edit nothing else:**
> - `apps/web/src/app/api/og/match/[slug]/route.tsx`
> - `apps/web/src/og/MatchCard.tsx`
> - `apps/web/src/app/dev/og-preview/page.tsx`
>
> **Next 16 specifics — verified against the bundled docs in
> `apps/web/node_modules/next/dist/docs`, not from memory:**
> - Route handler `params` is a **Promise** and must be awaited:
>   `{ params }: { params: Promise<{ slug: string }> }`. This changed in Next 15; older
>   examples that destructure `params` directly are wrong.
> - `import { ImageResponse } from "next/og"`.
> - Fonts must be `ttf`/`otf`/`woff`, passed as an ArrayBuffer in the `fonts` option.
>   Total bundle ceiling is 500KB including JSX, CSS and fonts.
> - `apps/web` does **not** have `noUncheckedIndexedAccess` on, unlike the packages —
>   Next's own tsconfig governs there.
>
> Generate the shareable match card with `next/og` `ImageResponse`, 1200×630.
>
> Content, from props: competition-style header, venue name, day + kickoff time, a large
> confirmed count, a status line that varies by state — `2 MORE TO LOCK` / `MATCH IS ON` /
> `2 DROPPED — NEED 2` — and the claimed-roles row (ball / cones / bibs).
>
> Visual direction: dark pitch-green, scoreboard typography, high contrast, readable as a
> thumbnail in a chat list. This gets posted to Snapchat, so it must carry the message with
> no link preview text at all.
>
> **Satori constraints — these are hard limits, not style advice:** flexbox only (no CSS
> grid, no `float`), every element needs an explicit `display`, no external stylesheets, no
> web fonts unless embedded as a buffer in the route, a narrow subset of CSS properties.
> Build the component so it renders from props alone.
>
> Build a `/dev/og-preview` page rendering the card in all three states with mock props, so
> the design is reviewable without a live match.

---

## 8. My concurrent track

While Codex runs C-1 through C-3, I complete Phase 0 (0.2–0.7), starting the Apple
enrolment first since it's the only item with an external clock on it. Then I take 1.1–1.7
while Codex moves onto 1.8–1.12.

Review cadence: I check each Codex branch on completion rather than at the end of a phase —
a wrong assumption in C-1 that reaches Phase 3 has by then been built on.

---

## 9. What "done" looks like for the MVP

One real match, organised end to end in the app:

1. You call a ball, share the card to the Snapchat group.
2. Someone not on the app opens the link, taps in as a guest, you approve them.
3. The 10th person taps in; everyone gets **MATCH IS ON**.
4. T-2h re-confirm goes out; one person drops; the at-risk push fires.
5. People check in at the pitch, two of them late, and the app knows the difference.

If that runs once without you touching the group chat to chase anybody, the thing works.
