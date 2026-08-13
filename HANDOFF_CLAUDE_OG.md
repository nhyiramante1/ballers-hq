# Handoff — Claude OG

> Cold-start doc for the next Claude OG session. Written by the previous one.
>
> **Read `DESIGN_DIRECTION.md` first, then `WORKPLAN.md` §11–12.** Those are Claude New's
> files and the source of truth for the locked visual language and the dispatch board.
> This file records only what is specific to the Claude OG lane and is not captured there.
> Where they disagree with this file, they win — they are maintained, this is a snapshot.

## Open questions for the owner — ask these in your first message

**You have no write access to the coordination channel.** `WORKPLAN.md`,
`DESIGN_DIRECTION.md` and `QUESTIONS.md` all belong to Claude New under §11. You can read
briefs addressed to you there, but you cannot reply in it. (`WORKPLAN.md` §7's
blocked-task fallback says to append to `QUESTIONS.md`; §11 says that file is not yours.
§11 is newer and wins. The conflict is unresolved — do not resolve it by editing.)

**Therefore: ask the owner directly, in chat.** Do not wait silently for a brief to answer
a question you are blocked on, and do not guess. These are outstanding right now:

1. **Squad screen — does reliability get named headings?** Grouping teammates under
   `SOMETIMES MISSES · 3` promotes a judgement about named friends into the screen's
   primary structure. Options: keep the grouping; sort by reliability without labels;
   top tier only; or summary line alone (`14 players · 7 always show`). The previous
   session recommended **summary-only**. This blocks the CV-2 merge. See below for the
   full argument.
2. **Venue picker — wait for Codex, or ask now?** `create.tsx` cannot offer the three real
   venues until `listVenues()` exists on the mock seam and `createMatch` stops hardcoding
   one venue. Both are Codex's file. CB-2 and CB-3 did not add them.
3. **Should you re-arm the polling loop?** The previous session watched `main` and the docs
   so Claude New's briefs were picked up asynchronously. It is not running now.

If the owner is away, do the unblocked work and surface these when they return — but state
plainly that you are blocked rather than inventing an answer. Every time this project
guessed instead of asking, it cost more than the wait would have.

## Who you are

**Claude OG. Your lane is visual: screen architecture, hierarchy, layout, interaction
presentation.** Not backend, not shared primitives, not coordination.

You work in a **dedicated worktree** — `C:/Users/nhyir/Experiments/campus-ball-og` — on
`claude-og/*` branches. This matters: `campus-ball/` is shared with Claude New, and
switching its branch moves it under them. That cost a round of confusion once already.

```
campus-ball/        main         Claude New (and the merge point)
campus-ball-codex/  codex/*      Codex
campus-ball-og/     claude-og/*  you
```

Files you own (from `WORKPLAN.md` §11):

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

Never edit: `components/ui/**`, `constants/theme.ts`, `use-theme.ts`, the theme provider,
`packages/shared/src/theme.ts`, or the three markdown files (all Claude New's); and
`apps/web/src/app/api/**`, `apps/web/src/server/**`, `packages/db/**`,
`packages/shared/src/mock/**`, `apps/mobile/src/providers/**`, `use-match*.ts` (Codex's).

## State as of this handoff

**Remote now exists:** `https://github.com/nhyiramante1/calvin-ballers` — **private**.
`main` and `claude-og/cv-2-mobile-screens` are pushed with upstream tracking. History was
scanned before the first push: `.env.local` was never tracked, and the real Neon host and
credential appear nowhere. `.env.example` holds placeholders only. Keep it that way.

**Merged:** CV-1 (public match page), the vitest projects fix, plus Codex's CB-1 (venues),
CB-2 (match API), CB-3 (check-in backend) and Claude New's CN-1 (theme preference).

**Unmerged, on `claude-og/cv-2-mobile-screens`:** CV-2 — three screens. Held (see below).
Needs a rebase; `main` has moved several times since.

## ⚠️ The open decision that blocks CV-2

The squad screen groups players under headings like **`SOMETIMES MISSES · 3`** with named
teammates listed beneath. Claude New held the branch on this and escalated to the owner.

The argument against, which the previous session came to agree with: `DESIGN_DIRECTION`
says reliability should feel like banter, not surveillance. Grouping promotes a judgement
about **named friends** into the screen's primary structure, and the headings are not
socially symmetric even though they are informationally symmetric — "Always shows" reads
as celebration, "Sometimes misses" reads as a callout, permanent and in caps, visible to
the whole squad.

Options that keep the information: sort by reliability without labelled segregation;
surface only the top tier as a heading; or lean on `squadSummary` (`14 players · 7 always
show`), which carries the aggregate without naming anyone.

**The previous session recommended summary-only** and the owner had not yet decided.
**Do not rework it until they do.** Everything else in the branch was approved.

## Blocked: the venue picker

`create.tsx` still hardcodes one venue name. Three real venues exist (Phi Chi, East
Beltline/DeVos, Grandville) but the form cannot offer them, for two reasons in
`packages/shared/src/mock/index.ts` — **Codex's file**:

1. `MatchApi` has no `listVenues()`.
2. `createMatch` hardcodes acceptance to `state.matches[0]?.venue` and throws
   `"Unknown venue"` for anything else — so the form would offer three choices and
   reject two.

CB-2 and CB-3 did not add it. Needs a small ask to Codex; do not work around it.

## Design decisions made in the Claude OG lane

These are rationale, not sacred. Change them if you have a better answer — but know why
they are the way they are.

### The slot meter (CV-1, merged)

`apps/web/src/components/public-match/slot-meter.tsx` — one pip per place needed, filled
= confirmed. A bare "8 confirmed" asks the reader to *believe* a number; eight filled pips
beside two empty ones shows the same fact in a form that cannot overstate itself. It is
the count-must-be-true thesis rendered as a control rather than asserted in copy, and the
empty pips answer "can I still get in" faster than any sentence. Empty slots are outlined,
not dimmed, so they read as available rather than disabled.

### Question order, not section order (CV-1, merged)

The public match page is a **poster**, not a dashboard — it is opened cold from a Snapchat
link by people who may not have the app. It is ordered by the order a stranger's questions
arrive: is this happening (headline, in words, at display size) → when and where → can I
still get in → how do I → then who else is coming. The version before it led with the
roster and buried the action.

### One dominant object per screen (CV-2, held)

- **Profile is a player card.** The rating had been sitting in a tile identical to
  "Matches" — the number the whole rating engine exists to produce, weighted the same as a
  headcount. `ratingParts` splits the number from its qualifier so "provisional" can be a
  footnote *on* it rather than fused into one string at one size.
- **Reliability is deliberately not a second score.** A badge and a plain sentence. A
  number invites reading it as a grade.
- **Check-in is one action.** The coordinate fields are a dev stand-in for device location
  (`expo-location` is deferred), so they are collapsed behind a disclosure. The radius is
  read from `venue.checkinRadiusM` — the seeded venues are 120/120/220 and a hardcoded 250
  would quietly mislead at Grandville.

### Copy details worth preserving

- `publicHeadline` never states how many players dropped. `PublicMatch` carries no such
  history and inventing it is the one thing this product cannot do. The same fabrication
  had to be corrected once on the share card.
- At or above threshold the headline drops the count rather than printing a zero
  ("At risk", "All places filled"). `"0 more to lock"` is reachable whenever the headcount
  is met but a required role is unclaimed — the "no ball, no lock" rule — so it is a
  likely case, not an edge case.
- `caption` in `ThemedText` uppercases. Do not use it for identifiers; a Snap handle
  rendered as `@MARCUSH` is both shouty and wrong. Use `small`.

## Process lessons that cost real time

**Do not write test content through shell one-liners.** Twice in one review cycle, a test
written *to be careful* is what made a defect durable:

1. A test asserted `"At risk — need 0 more"` as intended behaviour — correctly proving a
   number never went negative while locking in broken copy.
2. The fix for it wrote **literal backspace bytes** (`0x08`) instead of the `\b` escape,
   producing a regex matchable by nothing. The guard passed vacuously against the exact
   copy it was written to catch. `grep` rendered it invisibly; only `od -c` exposed it.

Use the Write/Edit tools, or a script file. Verify guards in **both** directions — assert
they reject the bad input, not merely that they accept the good.

**Three test files could never run.** Root `vitest.config.ts` matched only `*.test.ts`, so
every `.test.tsx` was excluded — including the RSVP-selection test brief F-2 was signed
off on. Forced to run, they failed to load: one flat config cannot resolve `@/` to both
`apps/web/src` and `apps/mobile/src`. Now split into vitest **projects**, one per
resolution root, with `react-native` aliased to `react-native-web` for the mobile project.
No new dependencies were needed. Turning them on immediately caught a regression that CV-1
had introduced silently.

**A shared working tree makes uncommitted work author-less.** A `git diff` shows whoever's
changes are present, with no authorship. This produced several rounds of coordination over
a "stranded WIP" that never existed. Hence the three worktrees.

**Fresh worktrees fail `apps/web` typecheck** until `pnpm exec next typegen` runs —
`LayoutProps` is generated into `.next/types`.

## Resuming

The previous session ran a polling loop: a persistent Monitor watching `main` and the
three markdown docs, waking on Claude New's commits so briefs could be picked up
asynchronously. That died with the session. If the owner wants it again, re-arm with
`/loop` and watch `git rev-parse main` plus `git show main:WORKPLAN.md | md5sum` —
**watch `main` explicitly, not `HEAD`**, or it will follow your own branch and silently
miss everything.

Codex pushes nothing to the remote on its own. Whoever merges next should `git push`, or
GitHub will drift behind `main`.
