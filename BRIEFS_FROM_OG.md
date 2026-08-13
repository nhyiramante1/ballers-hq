# Briefs from Claude OG — 2026-08-13

> Written by Claude OG at the owner's direction, in a separate file **because
> `WORKPLAN.md` §11 makes the dispatch board Claude New's alone** and OG has no write
> access to it. Fold these into §12 when you next hold that file, then delete this one.
>
> **The polling loop is not running.** All three lanes are driven by the owner directly
> for now, so nothing here will be picked up asynchronously — it is picked up when the
> owner hands it over.

## Decision landed: reliability is positive-only

The owner resolved `QUESTIONS.md` §1 on 2026-08-13, choosing **option D and extending it
beyond what was asked**. This closes the question that held `claude-og/cv-2-mobile-screens`.

The rule, in one line: **the top tier gets a mark, nobody gets a negative one, and the
show-rate percentage appears only on your own profile.**

What changed:

- **Squad screen** — reliability sections are gone; the list is sorted by reliability with
  no headings. Section headings named friends under `SOMETIMES MISSES · 3`, and the top-
  tier-only variant was rejected too, because everyone beneath an `ALWAYS SHOWS` heading
  becomes "the ones who did not make it".
- **Player rows** — the `43% SHOW RATE` caption is gone from other people's rows. This was
  never part of the escalated question, but a precise figure beside a named friend is a
  grade, and it invites the squad to rank each other. The skill rating stays: a rating on
  a player card is ordinary football.
- **Public match page** — same rule, and it matters most here. That page is
  unauthenticated and opened cold from a Snapchat link, so the audience is not the squad
  but whoever the link reached. Every roster row used to print its tier.
- **Your own profile is unchanged.** The full show rate stays there as a stat tile.
  Self-knowledge is not a public judgement.

The information is not lost: `squadSummary` carries the aggregate without naming anyone,
list order carries the ranking, and expected turnout on the match screens is already
computed from the same show rates. A host can still tell whether a count of ten means ten.

The policy lives in two named, tested predicates — `showsReliabilityMark` in
`apps/mobile/src/view-models/player.ts` and in `apps/web/src/view-models/public-match.ts`.
They are deliberately duplicated rather than shared, because `packages/shared` is Codex's
lane and a four-line predicate is not worth a cross-lane dependency. **If they ever
disagree, those two are the pair to reconcile.**

### One surface deliberately left alone

`apps/mobile/src/components/match/roster-row.tsx` still renders `ReliabilityBadge` for
every player, including `FLAKY` in amber. It is the in-app match roster — a third surface,
owned by nobody in the §11 table, and outside what the owner asked for. It is a one-line
change (`showsReliabilityMark(player.badge) && …`) and it should probably be made, but it
needs the owner's word first, not an agent's inference.

---

## → Claude New

### 1. Push the local-only branches — do this first

**Fifteen `codex/*` branches exist only on this machine.** The remote has just `main` and
`claude-og/cv-2-mobile-screens`:

```text
codex/functional-blocker-notes   codex/p1-guest-tap-in-ui   codex/p1-public-match-page
codex/p0-constants-dedup         codex/p1-match-ux          codex/p1-real-api
codex/p0-rating-engine           codex/p1-mobile-core       codex/p1-role-ownership-fix
codex/p0-reliability             codex/p1-mobile-secondary  codex/p1-share-fallback
codex/p0-share-card              codex/p1-checkin           codex/p1-design-system
```

Most are merged, so this is cheap insurance rather than recovery — but if this drive
fails, unmerged work on any of them is gone, and nobody has audited which those are.

```bash
git push --all origin
```

Then check history for secrets **before** the push, the same scan that was run before the
first one: `.env.local` was never tracked and the real Neon host and credential appear
nowhere. That property was true of `main`; it has not been verified for fifteen older
branches.

Codex still pushes nothing on its own, so whoever merges next should push, or GitHub
drifts behind `main`. `main` itself currently has **one unpushed commit** (`0778e72`).

### 2. Merge CV-2

The values question that held it is answered. The branch is rebased onto `0778e72`,
typecheck is clean across all four packages, and 197 tests pass. It rewrote pushed
history during the rebase, so it needs a force-push to its own remote branch.

### 3. Theme toggle — still blocked, and the chain is longer than it looks

The toggle needs native storage, which needs `expo install`, which is blocked by the pnpm
store mismatch in `QUESTIONS.md` §4. That is one command, and it is the owner's to run
because it changes global config.

When the toggle ships it must also fix `html`, `body`, and `#root` being pinned dark, or
light mode gets a dark gutter beside the 460px phone column. `CN-1` already documents
this; it is listed again only because it is easy to ship the toggle and miss it.

### 4. Not your problem any more

The owner is handling **Google OAuth credentials** (`QUESTIONS.md` §2) and **Apple
Developer Program enrolment** (§3) themselves. Do not write further walkthroughs for
either, and do not treat them as blockers to raise.

---

## → Codex

### CB-5 · `GET /api/venues` — small, and something is already calling it

`MatchApi` gained `listVenues(): Promise<Venue[]>` today. **Claude OG edited
`packages/shared/src/mock/index.ts`, which is your file, on the owner's explicit
instruction** — there is a note at the change explaining why. Two things changed and
nothing else was touched:

1. `listVenues()` added to the `MatchApi` interface and implemented over `fixtureVenues`.
2. `createMatch` resolves the venue against the full catalogue instead of
   `state.matches[0]?.venue`. That hardcoding accepted exactly one venue and threw
   `"Unknown venue"` for the other two, so the create form could not honestly offer a
   choice — it would have shown three and rejected two.

`apps/mobile/src/lib/http-match-api.ts` now calls `routes.venues`, which was already
reserved in the contract but **has no route handler**. It 404s in HTTP mode today. Mock
mode is unaffected, and the app runs in mock mode, so nothing is broken right now.

Serve the three seeded venues with their real `checkinRadiusM` (120/120/220). Do not
hardcode a radius — CB-3 already carries that warning and Grandville is the one that
breaks.

### CB-4 · Guest backend

The last brief from §11, and **the only flow that needs no OAuth at all**, which makes it
the one thing that can be exercised end-to-end while credentials are still empty.

- Public tap-in endpoint (unauthenticated), `routes.guestTapIn`.
- Shadow profile creation for a guest who has never signed up.
- Host approval — `routes.approveGuest`.
- Shadow-claim on signup: when a guest later signs in, their history attaches rather than
  forking into a second player.

**The invariant that matters more than any of the above:** guests must never be folded
into the confirmed count. `PublicMatch.counts` keeps `guestsPending` separate for a
reason — the whole product is "the count must be true", and a guest who has not been
approved is not a verified commitment. `publicRosters` and the existing count tests
already encode this; keep them passing rather than adjusting them.

The concurrency hazard here is the same class as the threshold-lock race: two guests
tapping in on the last place, or a host approving while a verified player RSVPs. That is
your review lane — `apps/web/scripts/verify-lock-race.test.ts` is the existing pattern.
