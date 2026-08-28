# Calvin Ballers

*Know who's actually coming.*

A campus football app for organising ball — and, more to the point, for making people
**believe** the ball is actually happening.

Design work starts with [DESIGN_DIRECTION.md](docs/product/DESIGN_DIRECTION.md). It records the
locked Floodlit visual language separately from the screen-layout decisions that are
still open.

**All project documentation lives in [`docs/`](docs/README.md)** — release and App Store material,
the agent handoffs, product briefs, and runbooks, each with an index. The two exceptions are this
file and [`WORKPLAN.md`](./WORKPLAN.md), which stay at the root because every agent seat polls the
board at a fixed path.

---

## The problem this exists to solve

Organising football on campus does not fail for lack of a calendar. It fails like this:

Someone posts "ball at 4" in the group. Nobody knows whether anyone else is coming, so
nobody commits. A few people say "I'm in" and don't turn up. Others would have come, but
they've been burned before — turning up to an empty pitch is a waste of an afternoon — so
they stay in. The game dies, and it dies *even though enough people wanted to play*.

The fix that worked was manual: ring round, keep a list, post **"10 people confirmed"** in
the group. That single number changed everything. People who were never even called saw it
and came, because for the first time they had grounds to believe the game was real.

**This app is that phone round, automated.** Everything else here — ratings, teams, stats —
is decoration on top of that one job.

### Why it's a commitment problem, not a scheduling one

The core mechanic is an **assurance contract**. You can tap **"I'm in if we hit 10"**, and
that pledge counts toward the threshold but only becomes a real commitment once the
threshold is met. Nobody has to be the mug who commits first and shows up alone. When the
tenth person taps in, everyone's conditional pledge converts at once and the whole squad
gets the same push: **MATCH IS ON**.

### The rule everything else defers to

> **The count must be true.**

If the app says 10 and 5 turn up, twice, everyone goes back to the group chat and the app
is dead. Every design decision in this repo defers to that. It's why unverified guests are
counted separately instead of being folded into the headline number, why reliability is
computed from recorded events rather than voted on, and why the share card refuses to state
a figure it can't back.

---

## How it works

### The loop

```
call ball  →  push to squad  →  people tap in  →  threshold met  →  "MATCH IS ON"
                                      ↑                                    ↓
                              share card to Snap  ←──────────  check in at pitch
                                                                          ↓
                                                              reliability + ratings
```

### Match lifecycle

```
DRAFT ──publish──> FILLING ──threshold + required roles──> LOCKED ──kickoff──> LIVE
                      ↑                    │                                    │
                      └────drop below──────┘                                    ▼
                         (AT_RISK)                                          COMPLETED
                                                                                │
                                                                    rating window (24h)
                                                                                ▼
                                                                            SETTLED
```

A match cannot lock on player count alone — **every required role must be claimed too**.
No ball, no lock. The ball is a blocker, not a nice-to-have.

### Expected turnout

A raw confirmed count overstates reality, and this app can't afford to overstate. So it
shows both:

> **10 confirmed · ~8 likely · 2 guests pending**

The estimate is the sum of each player's historical show rate, smoothed toward a 0.8 prior
so newcomers aren't judged on one data point and one flake can't swing it. It says out loud
what everyone already privately suspects — which is exactly what earns trust.

### Late is not the same as no-show

| | Meaning | Consequence |
|---|---|---|
| **Present** | checked in by kickoff | — |
| **Late** | checked in after kickoff | a punctuality stat: *"usually ~12 min late"* |
| **No-show** | confirmed, never checked in | counts against show rate |

People **will** come late, and that's fine — check-in stays open for the whole match. What
damages trust is confirming and not appearing. Punctuality is shown as a plain median, not
a score: it's a trait people will happily own and rib each other about, where a score would
just feel like a telling-off.

### Trust, without a snitch button

Reliability is **derived from recorded events, never voted on** — peer voting on integrity
in a small campus group makes grudges, not data. Check-in is self-serve and geofenced, so
no organiser needs to be present.

Two symmetric corrections, both attributed, both limited to players confirmed for that
match:

- **Flag** — "said he'd come, didn't show"
- **Vouch** — "he was there, his phone died"

Two independent flags with no vouch mark a no-show. Vouches matter more than they look:
without them the system punishes a flat battery, and a trust system that gets people wrong
stops being trusted.

Reputation leans on carrots — streaks, badges — not punishment. Harsh penalties in a friend
group don't produce reliability; they produce people who stop RSVPing at all, which
destroys the very data the app runs on.

### Ratings

Everyone starts at **80**. No seeding. One overall number, 50–99.

```
rating += K × (match_score − rating)

provisional (first 5 matches):  K = 0.25, capped ±6
settled:                        K = 0.10, capped ±3
```

A match only moves your rating if **at least 3 people rated you**, so one friend or one
grudge can't swing it. Rating is always optional — skippable, never a gate on anything.
Fewer willing raters beat more coerced ones, and coerced ratings are noise anyway.

**Reveal is double-blind.** Nothing is visible until the window closes; then it all opens at
once, fully attributed — who rated you, what they gave, notes included. You get complete
transparency without the live retaliation loop that would otherwise compress everyone into
a polite 80–85 band and make the numbers meaningless.

### Teams

Three modes, none of them blocking: **auto-balance** (a suggestion, freely overridden),
**captain draft** (picked on the pitch, app just records it), or **skip**. With everyone
starting at 80, auto-balance is sorting identical numbers for the first several weeks —
captain draft carries the early games, and the balancer quietly gets good later.

### Reaching people who aren't on the app

For a long while the Snapchat group will be bigger than the app, so the design feeds it
rather than fighting it. Every match gets a **share card** — a generated image, not a bare
link, because Snapchat is image-first — posted at the three moments that matter: ball
called, match locked, match at risk.

Anyone can open the public page at `/m/[slug]` with no login and tap in as a guest, creating
a shadow profile they claim later when they install. Guests show separately in the count and
need host approval, so the headline number stays honest.

---

## Status

Phase 0 complete; Phase 1 in progress. See [WORKPLAN.md](./WORKPLAN.md) for the phase
breakdown and how work is split between two agents, and [PLAN.md](docs/product/PLAN.md) for the full
product and architecture reasoning.

**Shipped:** monorepo, schema (14 tables, live on Neon), API contract, Better Auth
(Google/GitHub/Apple), rating engine, reliability math, share card generator.

**Current:** the core match, RSVP, lineup, check-in, reliability, multi-squad, guest-demo,
onboarding, and direct-iOS-push loops are built. Notification N1/N2 now add foreground display,
match-opening taps, an Account preference, new-match announcements, and formation release/change
events. See the current ledger at the top of [WORKPLAN.md](./WORKPLAN.md).

**Before the next mobile release:** review and apply the pending database migrations as a
separate owner-directed operation, then make a new native build and run the APNs sandbox and
TestFlight production checks in `WORKPLAN.md`. Android FCM and state-aware filling/at-risk
reminder copy remain open.

**Not being built yet:** fantasy. It needs dense per-match stats that won't exist for a
long time. The schema leaves room; nothing else does.

---

## Stack

| | |
|---|---|
| **Mobile** | Expo (React Native), SDK 57 — native app, because iOS web push is unreliable and notifications are load-bearing here |
| **Web** | Next.js 16 on nhyiramante.com — public match pages, share-card generation, and the API |
| **Database** | Postgres (Neon) + Drizzle |
| **Auth** | Better Auth — Google, GitHub, Apple |
| **Shared** | `packages/shared` — contract, rating and reliability logic used by both front ends |

```
apps/
  web/        Next.js — public pages, OG cards, API routes, auth
  mobile/     Expo — the app itself
packages/
  shared/     contract, domain types, rating + reliability math
  db/         Drizzle schema and migrations
```

## Getting started

```bash
pnpm install
```

Copy `.env.example` to `apps/web/.env.local` and fill it in — the file documents every
value and where to get it. Use Neon's **pooled** connection string; the direct one runs out
of connections under serverless.

```bash
pnpm --filter @campus-ball/db migrate
pnpm --filter @campus-ball/web dev
pnpm typecheck && pnpm test
```

Renaming the app is one line: `APP_NAME` in `packages/shared/src/config.ts`. `BUNDLE_ID`
and `APP_SCHEME` in that same file deliberately do **not** follow it — changing those after
release means a new App Store listing and dead links.
