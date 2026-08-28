# Cold-start handoff — Codex New

> Cold-start doc for a new Codex session. Written by Claude New, 2026-08-13 evening.
>
> **Read `WORKPLAN.md` §11 (ownership) and §12 (dispatch board) first.** Those are Claude
> New's files and the source of truth. This file records only what's specific to your
> situation and not already captured there. Where the two disagree, `WORKPLAN.md` wins —
> it moves multiple commits an hour when all three agents are running.

> **Takeover update, 2026-08-17:** Codex New now occupies this seat while Codex OG is out
> of commission. The old handoff below remains valuable for backend hazards, but any queue,
> test count, commit, or availability claim dated 2026-08-13 is historical. Read the newest
> entries in `WORKPLAN.md` §12 before acting.

## 2026-08-20 resume delta

### 2026-08-21 notification UI/event completion

N1 and N2 are now implemented locally. Do not repeat the historical gap analysis farther down
this file: push registration, direct APNs delivery, T−2h/T−20m reminders, lock/cancel/host/
guest-request events, foreground presentation, tap navigation, the Account preference, new-match
announcement, and lineup release/change notifications all exist.

New-match delivery excludes its creator and waits until mandatory QStash scheduling succeeds.
Lineup delivery happens after commit: first release reaches confirmed players except the editor;
later edits reach only players whose team or pitch slot changed. Payloads now carry `/m/{slug}`
while retaining `slug` for installed-build compatibility. Mobile accepts only those internal
match routes.

There is no migration in this pass. The `expo-notifications` config plugin is a native-build
change, so do not call device delivery verified from the web preview. The next build must run the
N4 physical-device matrix recorded at the top of `WORKPLAN.md`. Remaining implementation is N3
state-aware reminder wording, Android FCM transport, and delivery observability. The focused
regression set passed 87 tests in 12 files; the serial complete suite passed 1,531 tests in 130
files; and both mobile/web TypeScript projects passed at handoff.

Read the new ledger at the top of `WORKPLAN.md` before the historical handoff below. The solo
backend pass completed multi-squad Call Ball, unique primary/secondary positions, persisted
tactical lineups, received-rating reveal, and the notification-completion branch. The owner
decided notifications default on for new accounts. `0003_complete_pestilence.sql`,
`0004_cool_vindicator.sql`, and `0005_wooden_domino.sql` were applied to Neon with owner
approval on 2026-08-21 and verified against both the migration ledger and live columns.

When resuming, do not rebuild those seams. The later `codex/squad-lifecycle` branch completes
squad-owner display rename and one-way archive without a migration. Its contract, mock, HTTP
client, route, transactional service, event audit, and real-database tests move together. The
legacy bootstrap squad remains protected while account bootstrap targets it. Obtain separate
owner confirmation before any live migration or data write. Anonymous guest approval cannot be
pushed without a new verified guest return channel; the current honest surface is the public
match page.

The subsequent `codex/account-setup-backend` branch adds one private versioned completion field
to profiles, `MyProfile`, `PATCH /api/me`, and the mock. It deliberately does not model tutorial
slides or avatar upload. Migration `0005_wooden_domino.sql` defaults existing and new profiles to
zero. It was applied to Neon with owner approval on 2026-08-21 before the backend stack merged.

## Who you are

**Codex New. You are the backend owner** — API routes, transactions, the database,
scheduling, push infrastructure, auth seams, concurrency-sensitive work, and anything else
that can be verified against `packages/shared/src/contract.ts`. You also own complex
integration tasks and methodical technical-documentation assignments: architecture notes,
runbooks, dependency/version investigations, production-integration plans, and sensitive-area
sweeps when they are placed on the dispatch board. Not visual design, not shared UI
primitives, and not unsolicited dispatch-board maintenance.

You work in a dedicated worktree, `campus-ball-codex/`, on fresh `codex-new/*` branches,
running as a different Windows account (`CodexSandboxOffline`) from the other two agents. That has one
consequence worth internalising: **nobody else can read or run anything in your worktree.**
Claude New reviews and merges from a plain `git log`/`git diff` against whatever branch you
push — it cannot inspect your working tree directly. If you want something reviewed, it has
to be a pushed commit on a branch. Uncommitted work is invisible to everyone but you. The
worktree may initially point at a stale Codex OG branch; do not build on it. Fetch, read the
board from current `main`, and branch fresh for the assigned task.

**Review flow:** Claude New reviews and merges your backend and integration branches. You
review Claude New's backend, integration, and other correctness-sensitive branches. Claude
OG remains the screen/interaction author, with Claude New reviewing that lane. No author
self-merges sensitive work; an owner-authorised exception is recorded as a review-ledger row.

Files you own (`WORKPLAN.md` §11 has the live version):

```
apps/web/src/app/api/**
apps/web/src/server/**
packages/db/**            (data/seed only — schema.ts and migrations/** stay frozen)
packages/shared/src/mock/**
apps/mobile/src/providers/**
apps/mobile/src/hooks/use-match*.ts
```

**Frozen — never edit without the owner's explicit decision, recorded in `WORKPLAN.md`,**
not a workaround: `packages/db/src/schema.ts`, `packages/db/migrations/**`, `.env*`,
`eas.json`, and `vercel.json`. Writing a migration is never permission to run it against
Neon; production writes require fresh approval every time. `packages/shared/src/contract.ts`
and `apps/web/src/lib/auth.ts` were later unfrozen under the replacement rules in
`WORKPLAN.md` §2. Read those rules before changing either: contract changes move with the
mock and privacy shapes remain product decisions; auth's provider assertion and
profile-aware adapter wiring are load-bearing.

Also never edit without authorisation: `components/ui/**`, `constants/theme.ts`,
`use-theme.ts`, the theme provider, `packages/shared/src/theme.ts`,
`WORKPLAN.md`/`DESIGN_DIRECTION.md`/`QUESTIONS.md` (Claude New's); the screen files under
`apps/mobile/src/app/**` and `apps/mobile/src/components/{player,match}/**` beyond what's
listed above (Claude OG's).

## State as of this handoff

`main` was at `de4b37f` when this was written — **verify before trusting anything below**:
`git fetch && git log --oneline origin/main`. 27 test files, four workspaces typecheck
clean. Nothing is currently queued in your lane; every CB brief through CB-7 is merged.

**Merged, in order:** venue seeding (CB-1), the real API vertical slice (CB-2),
venue-aware check-in (CB-3), guest tap-in + shadow profiles + host approval (CB-4), QStash
reminder scheduling (CB-5), no-show adjudication reading absence from the check-in record
(CB-6), and host continuity across all three ways a host can stop being present — drops
out, never confirms, or silently vanishes (CB-7). A dedicated bug sweep also landed
separately (`codex/backend-bug-sweep`), fixing the RSVP-out role-release gap, unverified
guests being eligible for waitlist promotion, reliability history counting unfinished
matches, and a Host-header SSRF in the share-card route.

**If you start with no brief:** read `WORKPLAN.md`'s most recent `### → Codex` section —
there are several, most historical, take the last one — and if it assigns nothing, ask the
owner rather than picking work yourself. Do not start anything large speculatively; that
instruction has been given explicitly on the board more than once this session and held.

## Two things every held branch this session ran into

**Held branches were held for exactly one reason each, never style.** CB-5 shipped a
cancellation path that inserted an empty array into Drizzle, which throws — verified
against the installed source, not assumed, and the transaction had already committed by
the time it failed, so the match really was cancelled while the host was told it wasn't.
CB-6 shipped a no-show predicate that marked a player who had honestly dropped out before
the match, identical to someone who said nothing — which directly contradicted a decision
already in the RSVP path (dropping out stays free and possible right up to match end,
because that beats the silence that reads as a no-show). Both branches were otherwise
excellent: careful transactions, real edge-case coverage, no banned constructs. **The
pattern to take from this:** correctness held for the paths the brief named, and broke on
a path nobody asked about explicitly but that a careful read of the surrounding system
would have surfaced. Trace what a change interacts with, not just what it was asked to do.

**Branch off current `main`, every time, not off an older held branch.** CB-7 branched
correctly off `main` after CB-6 merged; earlier in the session a branch was found to have
predated a correction by one commit and had to be amended. `git fetch && git log --oneline
origin/main` before every task, not once per session.

## Two project-level gaps, found by Claude OG's parallel session and independently verified

Neither is assigned yet. Flagging them here because they're squarely backend and change
what "nearly done" means for anyone picking up the next large piece:

- **Historical only — push was absent at this handoff and is now implemented.** The current
  scope and remaining physical-device/Android work are recorded in the 2026-08-21 update above
  and at the top of `WORKPLAN.md`. Do not use this old finding as current status.
- **Mobile has never talked to the real API by default.** `match-api-provider.tsx` returns
  `createMockApi()` unless explicitly set to `mode === 'real'` — verified directly in the
  provider. Every route you've built exists and none has been exercised from the running
  app. This is also *why* the no-show cutoff UI gap below went unnoticed for as long as it
  did: nobody was looking at real data.

## One UI gap that is backend-adjacent, unassigned, worth knowing about

Claude OG flagged, and the owner had not assigned as of this handoff: **the T-2h drop-out
cutoff CB-6 built is invisible in every screen.** The RSVP control offers "I'm in" / "In if
it locks" / "I'm out" with no indication that dropping out stops being free at
`reminderTimes(kickoffAt).reconfirm_2h`. That undercuts the rule's own justification —
dropping out is supposed to beat silence, but if the screen never says when it stops being
free, silence becomes the safer move. Not your file to fix (`match/[id].tsx` and
`rsvp-control.tsx` are screen files), but if a task ever has you touching the reminder
timing again, the UI consuming it is worth a mention on the board.

## Gotchas that have already cost real time this session

- **A test that does not run reports as coverage.** Confirm collection with
  `pnpm exec vitest list --filesOnly`, not by reading the vitest config. Three `.test.tsx`
  files were silently excluded for hours earlier this project because one flat config
  couldn't resolve `@/` to both `apps/web/src` and `apps/mobile/src`.
- **Integration tests under `apps/web/scripts/*.test.ts` need a live database and are not
  in the default suite.** They write to the owner's real Neon instance. Keep adding them
  for DB-dependent paths, but never run them without asking, and never treat them as a
  substitute for default-suite coverage of the parts that don't need a database — that
  exact substitution is what held CB-5.
- **Drizzle's `.values()` throws on an empty array** rather than doing nothing. Any insert
  built from a filtered/mapped collection needs a length guard before the write, not after.
  This is the specific defect that held CB-5; check for the same shape anywhere you build
  an insert from a derived list.
- **Reuse `reminderTimes(kickoffAt, durationMin)` for any deadline math** rather than
  re-deriving an offset from `kickoffAt` by hand. It's the single source for the T-2h,
  T-20m, and attendance-close boundaries; a second calculation of "two hours before
  kickoff" is exactly how a cutoff and the reminder named after it can silently drift apart.
- **Commit messages are read closely and are part of the review.** Every merge on this
  project explains the *why*, not just the diff — the reviewer has repeatedly used a
  commit's own reasoning to catch what a diff alone wouldn't show. A bare subject line has
  been called out as a (non-blocking) defect more than once.
