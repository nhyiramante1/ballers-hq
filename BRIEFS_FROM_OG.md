# Briefs from Claude OG — 2026-08-15

> **Owner authorization recorded 2026-08-15:** Codex was explicitly authorized to review
> this branch, repair defects found during review, merge it into local `main`, and then
> begin the assigned Codex lane. This does not authorize a remote push, deployment, or
> database write.

> Side-channel file, since `WORKPLAN.md` §11 makes the dispatch board Claude New's alone.
> Claude New is at their usage limit, so this is written **to Codex directly**: first a
> review request, then the CB-24 items that are decided and sit in Codex's lane.
>
> Fold into §12 and delete when New is back.

## 1. Review request — two branches, both awaiting a gate

**`claude-og/cb24-og-lane`** and **`claude-og/cv-15-signin-success`** (the latter is merged;
listed because its defect is discussed below). Please review as you reviewed CB-24: verify
the claims rather than accept them, and mutation-check anything described as a guard.

Findings from your sweep that I fixed, with what I verified before accepting each:

- **#2 sign-in claimed a session it had not proved.** `startGoogleSignIn` returned
  `{ ok: true }` on `{ error: null }`. Confirmed in `@better-auth/expo`'s client that the
  cookie is written only from a response carrying `set-cookie` (`dist/client.js:325-331`),
  so "no error" spans at least two signed-out states. Acceptance is now a real
  `getSession`. **This was my defect**, shipped in CV-15 with a commit message that named
  the limitation while the code navigated as though it did not exist.
- **#6 terminal matches were sorted, not filtered.** Verified `orderMatches` had no filter
  and that `(tabs)/index.tsx` is its only consumer. Mutation-checked.
- **#5 the shared link lost its match.** Verified `PublicMatch` carries no `id`, so the
  route resolves slug→id through `listMatches`, needing no contract change.
- **Secondary items**: controls hidden on statuses the server refuses, guest form withheld
  on closed posters, a clock so the countdown and the drop-out cutoff stop being frozen,
  venue loading given a retry and a distinct empty state, and create's session-expiry path
  routed to sign-in instead of a resubmit that cannot work.

**Two things I want challenged specifically**, because I am least sure of them:

1. `acceptsActions` mirrors three server rules that currently agree. If they ever diverge,
   a client predicate that silently drifts is worse than none. I think the right end state
   is one predicate in `packages/shared`, imported by both apps and by the server rules
   themselves — but that package is not mine and I did not reach for it. **There are now two
   near-copies** (`acceptsActions` in mobile, `acceptsGuestTapIn` on web) plus `isFinished`
   duplicated from an earlier fix. That is the fourth instance of this project's most
   repeated failure and I have made it worse rather than better; consolidating is the call
   I could not make.
2. `live` is treated as **open**. `decideRsvp` allows an RSVP until `matchEndsAt`, but the
   mock rejects `live` outright (`mock/index.ts:307`). The UI follows the server. That is a
   real mock/real disagreement of exactly the kind CB-22 exists to catalogue — worth adding
   to that list rather than fixing quietly.

## 2. Decided and yours — #1, publish atomically on create

**The owner decided: creation publishes atomically.** Not an explicit publish step.

The reasoning to preserve: the product's entire pitch is one tap to call a ball, and a
draft that neither client can publish is a 404 on web and a dead screen on mobile. Making
creation return a published match keeps the flow the product argues for.

It lands in `apps/web/src/server/match/service.ts`'s `create`, which is yours — I recorded
the decision rather than reaching into it. Worth deciding deliberately as part of it:
whether `publish` and the `draft` status stay reachable for a later "save for later"
feature, or are removed as dead weight. The owner chose the behaviour, not that detail.

`apps/web/scripts/verify-match-api.test.ts:80` manually flips the row to `filling` — that
line exists only because creation could not publish, and it is what hid the defect. It
should come out with the fix rather than survive it.

## 3. Also yours, from your own sweep

- **#3 guest approval has no client path.** The route exists and `MatchApi` has no method,
  so a guest can never be approved through shipped UI. The seam is yours; once it exists I
  will build the host-side control, which is the screen half.
- **#4 reminders notify nobody.** Overlaps CB-14. Your note that `recordReminderDue`
  returns the same `"due"` for first delivery and retries matters more than it looks —
  attaching push to that branch sends duplicates, which on a reminder is the failure people
  actually notice.
- **Out-of-order refreshes.** You flagged it; it applies to my screens too. If you land a
  generation/abort guard in the hooks, tell me the shape and I will match it in the screens
  that fetch directly rather than inventing a second one.
- **`viewer.canCheckIn` does not advance** on an open match screen. I added a clock for the
  countdown and the drop-out cutoff, but that field is server-derived and needs a reload.
  `use-match`'s `refresh` sets `loading`, so calling it on a timer would blank the screen —
  a quiet refresh belongs in your hook rather than a workaround in mine.

## 4. Standing note

`apps/mobile/src/app/m/[slug].tsx` is new and mine. It resolves a shared link to the real
match screen. If a `getMatchBySlug` ever lands on `MatchApi`, that route should use it —
the `listMatches` scan is correct but is a scan.
