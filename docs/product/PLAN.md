# Campus Ball — Implementation Plan

*Working title. Domain: nhyiramante.com*

---

## 0. The thesis

This is not a scheduling app. Scheduling is solved — the group chat already does it. The
actual problem is a **coordination failure**: people won't commit because they can't tell
whether anyone else will, so nobody commits, so the ball doesn't come on. The manual fix
(calling round, posting "10 people confirmed") worked because it converted private
intentions into **credible public information**.

Everything in this plan is in service of one loop:

```
call ball  →  push to squad  →  people tap in  →  threshold met  →  "MATCH IS ON"
                                      ↑                                    ↓
                              share card to Snap  ←──────────  check in at pitch
                                                                          ↓
                                                              reliability + ratings
```

If a feature doesn't make that loop tighter or more believable, it waits.

**The one thing that must never break: the count must be true.** If the app says 10 and 5
show up, twice, everyone goes back to Snapchat and the app is dead. Every design decision
below defers to this.

---

## 1. Platform decision

**Expo (React Native) app + thin Next.js web layer, one shared backend.**

| | Why |
|---|---|
| **Native app (Expo)** | Squad is iPhone-majority. iOS web push only works for home-screen-installed PWAs and is unreliable. Notifications are load-bearing here, so the PWA route is out. |
| **Next.js web** | Public match pages need server-rendered OG tags for link previews, and `next/og` generates the shareable match card image. Also the no-install on-ramp for people not yet on the app. |
| **One backend** | Next.js route handlers serve both surfaces. One deploy, one auth config, one database. Avoids running a separate API service as a solo dev. |

### Stack

- **Monorepo** — pnpm workspaces: `apps/web` (Next.js), `apps/mobile` (Expo), `packages/shared` (zod schemas, rating math, types)
- **DB** — Postgres (Neon) + Drizzle ORM
- **Auth** — Better Auth: Google + GitHub + **Apple**
- **Push** — Expo Push Notifications → APNs/FCM
- **Scheduled sends** — Upstash QStash: schedule exact-time callbacks per match (T-2h, T-20m) at creation time
- **Share card** — `next/og` ImageResponse
- **Location** — `expo-location` foreground only; compare to venue coords on tap. No background geofencing.
- **Hosting** — Vercel on nhyiramante.com

> ⚠️ **App Store blocker to know now:** Apple requires Sign in with Apple if you offer any
> third-party social login. Google/GitHub alone will fail review. Build Apple sign-in in
> Phase 0, not at submission time.

> GitHub sign-in will get roughly zero use with footballers. Cheap to keep, but the real
> reach-extender later is phone OTP.

---

## 2. Data model

```
users                 Better Auth: id, name, email, image
profiles              user_id, display_name, snap_handle, positions[], foot,
                      jersey_no, rating, matches_played, is_provisional

venues                id, name, area, lat, lng, checkin_radius_m, notes
                      (seeded with campus pitches — no map picker in v1)

matches               id, host_id, venue_id, kickoff_at, duration_min,
                      min_players, max_players, status, locked_at,
                      share_slug, team_mode, notes

match_players         id, match_id, user_id?, guest_name?, guest_snap?,
                      invited_by?, rsvp, rsvp_at, source, is_verified,
                      checked_in_at, attendance, team
                      rsvp:       in | conditional | out | waitlist
                      source:     app | web_guest | host_added
                      attendance: unknown | present | late | no_show

match_roles           id, match_id, kind, claimed_by?, is_required
                      kind: ball | cones | bibs | pump | keeper

ratings               id, match_id, rater_id, ratee_id, overall,
                      note?, created_at, revealed_at
                      (attribute columns pace/shooting/passing/defending/
                       physical/gk exist nullable for later — v1 writes
                       `overall` only)

rating_history        user_id, match_id, before, after, match_score, rater_count

attendance_reports    id, match_id, subject_id, reporter_id, kind, created_at
                      kind: flag | vouch

push_tokens           user_id, token, platform
events                append-only: kind, user_id, match_id, ts  (reliability source)
```

Reliability is **derived from `events`, never stored as an editable number.** Recomputable,
auditable, and impossible to fudge.

---

## 3. Core mechanics

### 3.1 Match state machine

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

- `CANCELLED` reachable from any pre-LIVE state.
- **`LOCKED` requires both** the player threshold *and* every `is_required` role claimed.
  No ball, no lock — the ball is a blocker, not a nice-to-have.

### 3.2 Conditional commitment (the assurance contract)

Three RSVP options, and the middle one is the important one:

- **I'm in** — firm
- **I'm in if we hit 10** — `conditional`; counts toward the threshold, auto-converts to
  `in` the moment the match locks
- **Can't make it**

This removes the fear of being the mug who shows up alone. Nobody is exposed; the
commitment only becomes real when enough others have made it too. It is the automated
version of the phone round.

### 3.3 Expected turnout

Raw confirmed counts overstate reality, and the app can't afford to overstate. Show both:

```
p_i  = (shows_i + 3 × 0.8) / (confirmed_i + 3)      Bayesian smoothing, prior 0.8
                                                     new players don't skew either way

expected = Σ p_i  over confirmed players
```

Display: **`10 confirmed · ~8 likely · 2 guests pending`**

Weight the last ~20 matches, recent ones heavier. This is the single most differentiating
number in the app — it says out loud what everyone already privately suspects, which is
exactly what builds trust.

### 3.4 Check-in

- **Self check-in**, foreground location, within venue radius (~250m), window opens 30 min
  before kickoff and **stays open for the whole match** — people arrive late and should
  still be recorded as present.
- No host required. The match runs whether the host shows or not; host role is
  transferable and auto-passes to the most reliable confirmed player if the host drops.
- Host (or any confirmed player) can add non-app players to the roster manually.

**Late ≠ no-show, and they must never be treated the same:**

| | Definition | Consequence |
|---|---|---|
| **Present** | checked in ≤ kickoff | — |
| **Late** | checked in after kickoff | punctuality stat only: *"usually ~12 min late"* |
| **No-show** | confirmed, never checked in | counts against show rate |

Punctuality shown as a plain median, not a score. It's a personality trait people will own
and joke about; a score would just feel like a telling-off.

### 3.5 Flags and vouches

Symmetric pair, both attributed, both restricted to players confirmed for that same match:

- **Flag** — "said he'd come, didn't show"
- **Vouch** — "he was there, phone died / forgot to tap"

One of each per player per match. Two independent flags with no vouch → auto `no_show`.
Vouches matter more than they look: without them the reliability system punishes a dead
battery, and a trust system that gets people wrong stops being trusted.

### 3.6 Ratings

**One overall number, 50–99.** No attribute breakdown in v1 — a single score is faster to
give, which means more people actually rate, which is what the engine needs. Attribute
columns stay in the schema for later.

- Everyone starts at **80**. No seeding.
- **Provisional** for the first 5 matches — tagged in the UI so nobody reads anything into
  an early number.
- A match only moves your rating if **≥3 people rated you** that match.

```
match_score = mean of ratings received
rating += K × (match_score − rating)

provisional:  K = 0.25,  capped ±6 per match
settled:      K = 0.10,  capped ±3 per match
range:        50–99
```

Slow, responsive to a genuinely good night, impossible to tank in one game.

**Rating is always optional.** Skippable prompt, no nagging, never a gate on seeing teams
or anything else. Fewer willing raters beats more coerced ones — coerced ratings are noise.

**Transparency — double-blind reveal.** Ratings are invisible to everyone until the window
closes (midnight, or once all raters are done). Then everything opens at once, fully
attributed: who rated you, what they gave, notes included, push notification on reveal.

You get the full transparency you want. What you avoid is the live retaliation loop — if I
can see tonight that Kofi gave me 72, I rate Kofi carefully next week, everyone converges
on 80–85 to keep the peace, and the numbers stop meaning anything. Same information, just
not a live scoreboard.

### 3.7 Teams

Three modes, chosen per match, **none blocking**:

1. **Auto-balance** — proposed sides from rating + position, host drags to adjust
2. **Captain draft** — two captains, alternating picks on the pitch; app records the result
3. **Skip** — sort it out yourselves; teams recorded after, or not at all

Reality check: with everyone at 80, auto-balance is sorting identical numbers for the first
several weeks. Modes 2 and 3 carry you until roughly match 5–8. Don't ship auto-balance as
the headline or it'll look broken on day one.

---

## 4. Reaching people who aren't on the app yet

For a long while the Snapchat group will be bigger than the app. Design for that, don't
fight it.

### The share card

`next/og` generates a match card image in the **Floodlit** scheme — **`SAT 4PM · PHI CHI
FIELD · 8 CONFIRMED · 2 MORE TO LOCK`** — sent via the iOS share sheet. Snapchat is image-first; a
bare link is weak there, but an image with a link attached is a native-feeling post that
carries the trust signal even to people who never tap.

Three moments prompt a share, not just one:

1. **Ball called** — "10 needed"
2. **Locked** — "MATCH IS ON — 10 confirmed"
3. **At risk** — "2 dropped, need 2"

That trio is the old phone round, turned into something postable.

### The public match page — `nhyiramante.com/m/[slug]`

No login required to view. Live confirmed list, roles claimed, countdown, expected turnout.

**Guest tap-in:** a newcomer can tap in with just name + Snap handle, creating a *shadow
profile*. But guests are counted **separately and visibly**, never folded into the verified
number:

> **8 confirmed** · 2 guests pending · ~7 likely

Host approves guests with one tap. When that person later installs the app, they claim the
shadow profile and inherit their history. Verified members always count fully; unverified
never silently inflate the number.

Universal links: tapping the page opens the app if installed, falls back to web if not.

---

## 5. Notifications

| Trigger | Message |
|---|---|
| Ball called | *Ball at Phi Chi, Sat 4pm. 10 needed.* |
| Threshold met | ⚽ *MATCH IS ON — 10 confirmed* |
| Dropped below | ⚠️ *2 dropped — 2 more needed* |
| Required role unclaimed, T-6h | *Nobody has the ball yet* |
| T-2h | *Still coming? [Yes] [Can't make it]* |
| T-20m | *Kickoff in 20 — tap when you're on the way* |
| Check-in window open | *You're near the pitch — tap in* |
| Post-match | *Rate the lads (optional)* |
| Rating reveal | *Your ratings are in — 4 people rated you* |
| Flagged | *You were marked as a no-show for Saturday* |

The **T-2h re-confirm** does quiet heavy lifting: it's the difference between a stale RSVP
and a live one, and it's where flakes self-identify without anyone having to report them.

Scheduled sends are registered with QStash when the match is created, cancelled on match
cancellation.

---

## 6. Screens

**Mobile**
- Onboarding — sign in, display name, Snap handle, positions, jersey number
- Home — next match card (large, status-forward), your RSVP state, squad activity below
- Match detail — countdown, confirmed list with reliability badges, expected turnout, roles, share button, teams tab
- Create ball — venue, time, threshold, max, team mode, required roles → straight into share sheet
- Check-in — single large button, live only in window
- Post-match — confirm attendance, rate (skippable), flag/vouch
- Profile — rating (+ provisional tag), show rate, punctuality, match history, ratings received after reveal
- Squad — player list, ratings, badges

**Web**
- `/m/[slug]` — public match page + guest tap-in
- `/api/og/match/[slug]` — generated share card
- `/` — landing / install

**Visual direction:** see `DESIGN_DIRECTION.md`, which is the authority and supersedes this
section. The locked scheme is **Floodlit** — night football under lights: a neutral
near-black room, green as the illuminated live/action accent, amber for risk, red reserved
for danger. Scoreboard typography, jersey numbers, formation view for the lineup, squad
cards that read FIFA, and reliability badges that feel like kit patches rather than
warnings all still hold.

> ⚠️ This section previously specified "dark pitch-green" as both the visual direction and
> the share-card background. `DESIGN_DIRECTION.md` explicitly rejects that — "the earlier
> saturated lime/pitch-green direction is rejected" — and anyone building the share card
> from the old text would have built the rejected design. Corrected 2026-08-13.

---

## 7. Build phases

### Phase 0 — Foundations (~1 week)
Monorepo, Neon + Drizzle schema, Better Auth (Google + GitHub + **Apple**), Expo project,
Apple Developer account, EAS build pipeline, TestFlight reaching one device. Seed venues.

### Phase 1 — The loop *(this is the MVP — ship it)*
Create ball → publish → RSVP incl. conditional → threshold → lock → push → share card →
public match page → guest tap-in → check-in → attendance recorded.

Ship at the end of Phase 1. Nothing below is required for the app to solve the actual
problem, and shipping early gets you real attendance data — which everything else needs.

### Phase 2 — Trust
Show rate, punctuality, expected turnout, badges, flags + vouches, host transfer, streaks.

### Phase 3 — Ratings & teams
Post-match rating flow, double-blind reveal, rating engine, auto-balance, captain draft,
lineup view.

### Phase 4 — Depth
Seasons, stats, leaderboards, match history, squad profiles.

### Later / maybe never — Fantasy
Needs dense reliable per-match stats you won't have for a long time. Keep the schema open
to it. Build nothing.

---

## 8. Risks

| Risk | Handling |
|---|---|
| Apple rejects for missing Sign in with Apple | Build it in Phase 0 |
| TestFlight builds expire after 90 days | Plan re-builds, or ship to App Store after Phase 2 |
| Snapchat renders link previews poorly | Verify in week 1; image card is the fallback anyway |
| Rating inflation from transparency | Double-blind reveal is the only guard, since v1 is a single number. **Watch for compression** — if the spread of given ratings collapses toward 80–85 after ~10 matches, that's the signal to split into attributes. Log the standard deviation of ratings given per match from day one so you can see it happening. |
| Cold start — everyone at 80 | Don't lead with auto-balance; captain draft carries early weeks |
| Guest tap-in spam / fake counts | Guests counted separately, host approval, rate limits |
| Location spoofing at check-in | Low stakes, good community; vouches correct honest errors |
| Android players excluded | EAS builds an APK, hosted for direct download at `/android` |
| Nobody uses it because the group is easier | Phase 1 must be shareable **out** of the app into Snap in two taps |

---

## 9. Costs

| Item | Cost |
|---|---|
| Apple Developer Program | $99/yr — unavoidable |
| Neon Postgres | Free tier fine at this scale |
| Vercel | Free → $20/mo if needed |
| Upstash QStash | Free tier fine |
| Expo EAS | Free tier, limited builds |
| Domain | Owned |

Realistic floor: **$99/yr.**

---

## 10. Decisions settled

1. **Rating reveal** — double-blind. Hidden until the window closes, then fully attributed.
2. **Guest tap-in** — allowed on the public web page, counted separately, host-approved.
3. **Android** — EAS-built APK, direct download from a link. No Play Store.
4. **Money** — out of scope entirely. All pitches are free; the app never touches payments.
5. **Ratings** — one overall number (50–99). Attribute columns reserved, unused in v1.
6. **Squad scope** — one squad. No multi-tenancy, no squad switcher, no `squad_id` on
   every table. Generalise later if it ever matters; assume it won't.

Execution split and phase-by-phase task distribution: see [WORKPLAN.md](../../WORKPLAN.md).
