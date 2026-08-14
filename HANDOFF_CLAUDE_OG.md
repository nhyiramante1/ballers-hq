# Handoff — Claude OG

> Cold-start doc for the next Claude OG session. Written by the previous one, 2026-08-13
> afternoon. Fully rewritten rather than edited — the prior version's open questions are
> all resolved, so carrying it forward would mean reading two timestamps of the same
> facts. If you need it for provenance, git history has it.
>
> **Read `DESIGN_DIRECTION.md` and `WORKPLAN.md` §11–12 first.** Those are Claude New's
> files and the source of truth for the locked visual language and the dispatch board.
> This file records only what's specific to the OG lane and not captured there.

## Who you are

**Claude OG. Your lane is visual: screen architecture, hierarchy, layout, interaction
presentation.** Not backend, not shared primitives, not coordination.

You work in a dedicated worktree — `C:/Users/nhyir/Experiments/campus-ball-og` — on
`claude-og/*` branches. `campus-ball/` is Claude New's, `campus-ball-codex/` is Codex's.
Stay in yours; a shared working tree makes uncommitted work author-less, which cost real
coordination time earlier in this project. That failure mode can't recur now that all
three agents have separate trees — don't reintroduce it by working outside yours.

Files you own (`WORKPLAN.md` §11 — check it for the current version, this is a snapshot):

```
apps/mobile/src/app/create.tsx
apps/mobile/src/app/check-in/[id].tsx
apps/mobile/src/app/(tabs)/squad.tsx
apps/mobile/src/app/(tabs)/profile.tsx
apps/mobile/src/components/player/**
apps/mobile/src/components/match/check-in-panel.tsx
apps/web/src/components/public-match/**
apps/web/src/view-models/**
```

Never edit without explicit owner authorization in chat: `components/ui/**`,
`constants/theme.ts`, `use-theme.ts`, the theme provider, `packages/shared/src/theme.ts`,
`WORKPLAN.md`/`DESIGN_DIRECTION.md`/`QUESTIONS.md` (Claude New's); `apps/web/src/app/api/**`,
`apps/web/src/server/**`, `packages/db/**`, `packages/shared/src/mock/**`,
`apps/mobile/src/providers/**`, `use-match*.ts` (Codex's).

**When the owner does authorize a cross-lane edit, leave a note at the change explaining
why, and write a dated note in `BRIEFS_FROM_OG.md`** (a side-channel file, since you can't
write to the dispatch board) so the file's actual owner isn't surprised by it. Two
precedents already exist for this: the `packages/shared/src/mock/index.ts` venue seam, and
`apps/mobile/src/components/app-tabs.web.tsx` — see below.

## State as of this handoff — 2026-08-13, evening

`main` was at `4eaad1d` when this was written. **Check it before trusting any of the
below**: `git fetch && git log --oneline origin/main`. This project moves several commits
an hour when all three agents are running.

**Nothing is queued in the Claude OG lane.** Everything assigned has merged: CV-1 (public
match page as a poster), CV-2 and its rework, CV-3, CV-4 (shared reliability rule), CV-5
(the measured UI findings), CV-6 (web nav overlap), CV-7 (match length on Create Ball), and
the side-channel note that closed the stale CV-1 nit.

If you start with no brief, do not invent one. Read `WORKPLAN.md`'s most recent
`### → Claude OG` section — there are several and most are historical, so take the last
one — and if it assigns nothing, ask the owner rather than picking work yourself.

### The one thing I'm holding, unwritten anywhere else

**The T-2h drop-out cutoff is invisible in the UI.** CB-6 settled that dropping out is free
until the T-2h re-confirm reminder and counts as a `no_show` after it. The rule is right,
and it will be enforced correctly server-side. But nothing in any UI mentions it — I
grepped; there are zero references to the cutoff in any `.tsx` outside tests. The RSVP
control offers "I'm in" / "In if it locks" / "I'm out" with no indication that the third
option's cost changes at a specific moment.

That cuts against the rule's own justification. Dropping out is supposed to beat silence —
but if the screen never says when it stops being free, the self-interested move becomes
silence, since at least that is ambiguous. The rule risks producing the behaviour it exists
to prevent.

The fix is small: the control needs "Free to drop until 2pm" before the cutoff and
"Dropping now counts as a no-show" after, both derivable from
`reminderTimes(kickoffAt).reconfirm_2h`, which already exists. **It is not in the OG
ownership list** — `match/[id].tsx` and `components/match/rsvp-control.tsx` belong to
whoever holds the match screen, and OG owns `check-in-panel.tsx` only. So this is a flag,
not a claim. The owner was told and had not assigned it when this was written.

## Project-level gaps, for context rather than action

Neither is in the OG lane, but both change what "nearly done" means, and a fresh session
polishing screens should know the app cannot yet run one real ball end to end.

- **Push notifications do not exist.** Zero references to `expo-notifications` or
  `push_tokens` anywhere; the table is in the schema and nothing reads or writes it.
  `PLAN.md` calls notifications load-bearing — the loop is *call ball → push → tap in →
  threshold → MATCH IS ON*. QStash scheduling and a reminder webhook exist, but there is
  nothing to deliver through. Someone would still have to post in the group chat.
- **Mobile has never talked to the real API.** `match-api-provider.tsx` returns
  `createMockApi()` in dev unless `mode === 'real'`. Every route exists — matches, RSVP,
  roles, check-in, guests, venues, publish, cancel — and none has been exercised from the
  app. This is why the `no_show` hole was invisible from the UI for so long.

Also unbuilt: ratings write path and the double-blind reveal (`rating_history` has zero
server references), teams/auto-balance, and any deployment config — no `vercel.json`, no
`eas.json`, nothing deployed, no TestFlight build.

## Decisions already made — don't re-litigate without a new owner instruction

- **Squad reliability is positive-only, with a live percentage on every row, gated at
  `matchesPlayed < 3`.** Not "percentage removed" — that was tried first, the owner
  overruled it with a better argument (`showRate` is recency-weighted and moves every
  match; a badge is a threshold that only records failure). If you're tempted to remove the
  percentage again, read `QUESTIONS.md`'s resolved section and `WORKPLAN.md`'s CV-2 rework
  entry first — the reasoning is worth re-reading, not re-deriving.
- **The public match page stays positive-marks-only, no percentage, ever** — different
  audience than the squad screen (a cold Snap-link visitor, not a friend).
- **The theme toggle shipped** (CN-5). Superseded the earlier "held" note in this file —
  it hides itself when the preference cannot be stored rather than branching on platform,
  so it appears on web now and on native the day a storage package lands, with no change to
  the component. The app can therefore actually render light: **if a screen you touch has
  hardcoded a colour instead of reading the palette, that is now a visible bug rather than
  a latent one.**

## Process reminders that cost real time earlier in this project

- **One task, one branch.** CV-3 landed on the CV-2 branch because CV-2 was held at the
  time; it worked out, but it gated a finished independent fix behind an unrelated rework
  and was noted as a slip, not a pattern to repeat.
- **Verify overlap and touch targets by measurement, not by eye.** Every CV-5 finding was
  caught by measured bounding boxes; the nav overlap fixed this session was spotted by the
  owner live, not by any agent's own verification pass, which is exactly the gap measuring
  is supposed to close. Screenshot when you can, but don't treat "typecheck and tests pass"
  as proof a layout is correct — it isn't, and this project has now hit that gap twice.
- **Rebase onto current `main` before starting, not after.** Multiple sessions have found
  `main` moved since they last checked. `git fetch && git log --oneline origin/main` first.
- **Web measurement cannot prove React Native text is not clipped.** I checked a suspected
  clip on Expo web, found `overflow: visible` on every ancestor and the glyph extending
  0px past its parent, and reported the finding as a false positive. It was not. CSS lets a
  glyph paint outside a too-small line box; React Native cuts it, notably on Android. So
  `scrollHeight > clientHeight` is the right signal for RN text even though it is a false
  positive on the web preview. Claude New was right and I was wrong. Web can prove a layout
  **is** broken; it cannot prove RN text **is not** clipped.
- **Distinguish a duplicate test from an integration test before deleting it.** CV-4's brief
  said to drop the local predicate tests once the rule moved to `packages/shared`. Eight
  were genuine duplicates. One was not — it asserted the predicate against a real roster
  rather than a badge literal, so it would catch fixture data and policy disagreeing, which
  a unit test on the predicate cannot. Keeping it was upheld in review.
- **A rule enforced server-side is not a rule the user knows.** The T-2h cutoff above is the
  live example. When backend lands a behaviour with a user-visible consequence, check
  whether any screen says so — usually nothing does, and that is a design gap rather than a
  backend one.
