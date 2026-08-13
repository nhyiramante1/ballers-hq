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

## State as of this handoff

`main` is at `f682e81`. Remote is current — nothing local-only in this worktree except
what's listed below. CV-1 through CV-3, the CV-2 rework, CN-4, the venues API, and CB-4/
CB-5 are all merged. `codex/backend-bug-sweep` exists but is unpushed, on the Codex
worktree, not yours to review — see `BRIEFS_FROM_OG.md` if it's still there when you start.

**Open, on `claude-og/cv-6-nav-overlap`, pushed but not merged:** a fix to
`apps/mobile/src/components/app-tabs.web.tsx` — Claude New's file, edited on the owner's
explicit authorization while Claude New was past its usage limit. The web nav was
overlaying page content (`position: absolute` with no flow-space reservation); fixed by
reordering the JSX so the nav is a normal-flow sibling above `TabSlot` instead. Full
reasoning in the commit (`e1e192f`) and in `BRIEFS_FROM_OG.md`. Don't rework this branch
unless Claude New's review asks for it — check whether it merged before assuming it's
still open.

## Queued work, not yet started

### CV-5 — screen-side findings from a live measured pass, 2026-08-13

Claude New ran a pass at 375×812 measuring actual bounding boxes rather than eyeballing —
intersecting rects, elements exceeding the viewport, targets under 44pt. Fixed the shared
tab bar (31pt → 44pt) and added `MinTouchTarget` (44) to the theme. **Use that token rather
than hand-tuning padding**, and prefer `minHeight` over padding so a control stays legal
when its label is short. Five findings left in your files:

1. **`create.tsx` — venue options paint over the kickoff fields.** `styles.field` is
   `{ flex: 1, gap }` doing two jobs: inside `twoColumns` the `flex: 1` correctly splits
   width, but for stacked fields it makes them share height, squeezing whichever has the
   most content. The venue picker (added earlier today) has more content than one line, so
   it overflows into the kickoff inputs below. **Separate the two uses — do not put a fixed
   height on the venue list**, or it breaks again the next time a fourth venue is added.
2. **`rating-crest.tsx` — the rating number is clipped.** `number: { lineHeight: 64 }`
   overrides a `scoreboard` type whose primitive deliberately sets `lineHeight: 68` for a
   64pt font. Drop the override rather than tuning it — the primitive is already right.
   Worth naming: this is the same shape of bug as the reliability leak CN-4 fixed — a
   screen-level override quietly defeating a deliberate decision in a shared primitive.
3. **`create.tsx` — option chips (`styles.choice`) are 32pt tall.** `NONE`/`DRAFT`/`AUTO`/
   `BALL`/`CONES`/`BIBS`. Use `MinTouchTarget`.
4. **Check-in — the dev coordinate disclosure is 23pt tall.** Lowest priority, it's a dev-
   only control, but it's the smallest target in the app. Use `MinTouchTarget`.
5. **`create.tsx` — the paired `THRESHOLD`/`MAXIMUM (OPTIONAL)` inputs are 18pt out of
   alignment** because one label wraps to two lines and the other doesn't. Align
   structurally; don't shorten the copy just to force single-line labels — "optional" is
   doing real work there.

Verify the same way rather than by eye: intersecting bounding rects, `scrollWidth`/
`scrollHeight` against `clientWidth`/`clientHeight`, every interactive rect against 44pt.

### CV-4 — point both view-models at the shared reliability rule

`showsReliabilityMark` used to be duplicated in `apps/mobile/src/view-models/player.ts`
and `apps/web/src/view-models/public-match.ts`, reasoned as "packages/shared is another
agent's lane, not worth a cross-lane dependency for four lines." The owner overruled that
premise on 2026-08-13 and had Claude New move the canonical version into
`packages/shared/src/reliability/index.ts`, beside `reliabilityBadge`, with a sweep test
asserting exactly one tier earns a mark so a future tier can't quietly default to labelled.
`apps/mobile/src/components/ui/reliability-badge.tsx` already imports it.

What's left, in your two files:

- `apps/mobile/src/view-models/player.ts` — delete the local `showsReliabilityMark`, import
  from `@campus-ball/shared/reliability`. Keep your doc comment; it carries the fuller
  product rationale and the shared module's is deliberately shorter.
- `apps/web/src/view-models/public-match.ts` — same, and replace the "deliberately
  duplicated" paragraph with the part only this file knows: it's unauthenticated and opened
  cold from a shared link, so its audience is whoever the link reached, not the squad.

Drop any local tests for the predicate — the coverage moved with the implementation.

## Decisions already made — don't re-litigate without a new owner instruction

- **Squad reliability is positive-only, with a live percentage on every row, gated at
  `matchesPlayed < 3`.** Not "percentage removed" — that was tried first, the owner
  overruled it with a better argument (`showRate` is recency-weighted and moves every
  match; a badge is a threshold that only records failure). If you're tempted to remove the
  percentage again, read `QUESTIONS.md`'s resolved section and `WORKPLAN.md`'s CV-2 rework
  entry first — the reasoning is worth re-reading, not re-deriving.
- **The public match page stays positive-marks-only, no percentage, ever** — different
  audience than the squad screen (a cold Snap-link visitor, not a friend).
- **The theme toggle is held, on the owner's explicit instruction, not a design
  constraint.** The original blocking reason (native has no persistent storage) still holds
  for native. It does **not** hold for web — `createDefaultThemeStore` already persists to
  `localStorage` there — but the owner said hold rather than ship web-only, so don't build
  it without them saying otherwise. Don't rediscover this and treat it as new information;
  it's already been surfaced once.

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
