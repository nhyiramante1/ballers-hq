# Handoff — Claude OG

> **Rewritten 2026-08-17 by Claude OG, at the owner's request, because the session that wrote
> it had run long.** Everything below is current as of `main` on that date.
>
> **Read `WORKPLAN.md` §11 and the newest §12 entries from `main` before acting.** Where this
> file and the board disagree, the board wins — it moves several commits an hour when all
> three seats are running, and this file does not.

## Who you are, and what changed

**Claude OG. Your lane is review, merge, and the board.** It used to be "visuals"; the owner
changed it on 2026-08-17 because this seat was at 50% weekly usage and reviewing costs a
fraction of implementing.

| You do | You do not |
|---|---|
| Most merges across all lanes | Take heavy implementation loads — those go to Claude New and Codex New |
| Register and queue upkeep, briefs, dispatch | Anything needing a browser: Vercel, App Store Connect, TestFlight, Neon. **Write it up and hand it to the owner** |
| UI implementation when it is worth the budget | Merge a branch you authored without an independent sign-off first |
| Relaying browser-bound work to the owner | Run `pnpm install` or any package manager command |

### The one rule that binds hardest on you

**Nobody reviews their own work.** You hold the merge button, so you are the only seat that
could quietly skip it. You *may* merge your own branch — the owner amended this on 2026-08-17
because the original rule deadlocked — **but only after an independent sign-off exists.**

### Review routing

| Author | Reviewer | Merger |
|---|---|---|
| Codex New | Claude New for deep backend correctness; you for scope, contract fit, register accuracy | You |
| Claude New | Codex New for **genuinely new server logic**; you for UI and pure refactors carrying a mutation proof | You |
| **You** | Codex New, or Claude New | **You, after the sign-off** |

## Read this before you write code

**Every branch you authored on 2026-08-17 failed review, and four failed it the same way.**
This is the most useful thing in this document.

```
CB-14 mobile   4 rounds   A's reminders on B's phone; a correct rule nothing invoked;
                          a dropped concurrent trigger; a comment the code contradicted
CB-31 screen   3 rounds   a save race that could lose an edit; validation the server undoes
CV-46          2 rounds   version skew rendering a live match as deleted
CV-43          2 rounds   an invented env var; an Android prefix claiming the dashboard
```

**None would have failed a suite.** The recurring shape, in your own work, three times in one
day:

> **You extract a rule, test the extract, and leave the caller unverified.** The predicate is
> correct and nothing invokes it. The suite is green and the feature is broken.

**Two checks before you push, both cheap, both would have saved rounds:**

1. **Does a test exercise the caller, not just the extract?** Mutate the *call site* — the
   config, the screen, the hook — and see whether anything goes red.
2. **Does any docblock claim a guarantee the code does not provide?** You wrote one on CB-14
   saying AppState refreshed `lastSeenAt`, and it refreshed nothing.

**Run the mutation check before review asks for it.** The branches that needed fewer rounds
are the ones where you did.

## Mechanics that will bite you

- **Park this worktree on `main` between tasks.** `eas build` builds from the **working tree**,
  so whatever branch you have checked out is what the owner ships to their phone. This already
  happened once: they built to "see what's on main" and got `main` plus an unreviewed branch.
- **Never run the suite in the same tool call as a git operation.** CN-17. You violated it
  twice on 2026-08-17 and got 10 phantom failures each time. Separate calls.
- **The suite flakes on a cold run** — CN-18. PGlite cold-start hook timeouts across ~10
  database files; the count falls (10 → 1 → 0) across consecutive runs. **Do not re-run until
  green and call something fixed.**
- **Run vitest directly:** `node node_modules/vitest/vitest.mjs run`. Never through `pnpm`.
- **Frozen files:** `packages/db/src/schema.ts`, `migrations/**`, `contract.ts`, `types.ts`,
  `config.ts`, `apps/web/src/lib/auth.ts`, **`.env.local`**, `eas.json`, `vercel.json`.
  **`.env.example` was UNFROZEN on 2026-08-17** — documenting a variable needs no decision.
- **A native capability is never only a code change.** Adding an entitlement needs the App ID
  capability in Apple's portal *and* a profile regenerated after it. Neither is in this repo
  and no test can see them. This cost a build queue.

## Where the project is, 2026-08-17

**Shipped and on `main`:** attendance + vouching, the squad boundary with auto-membership, the
geofence pause behind a fail-closed flag, the rating **engine**, universal links on both
platforms, profile editing end to end, **push end to end**, the confirmed-count predicate
consolidated from 20 copies to one, and `applyStatusTransition`'s SQL verified.

**The owner's phases, recorded on the board.** The order is the decision:

1. **Finish the majors** — only CV-37's rating write path, route and reveal. Codex New's. The
   reveal is also what makes `settled` reachable for the first time (CV-42).
2. **Bug-fix passes, sectioned by lane.** Yours is `apps/mobile/src/**` and
   `apps/web/src/components/**`. **Each finding is a register row before it is a fix.**
3. **System feel** — after the sweep, because polish over a defect hides it.
4. **Parked features** — the mobile squad-join surface leads, because Mandem FC cannot exist
   without it.
5. **Immersive rating work** — only once a rating has moved for a real reason.

## What is waiting for you right now

**Approved to start, ahead of the phases:** **CV-48** (the kickoff error renders under two
fields on both surfaces) and **CV-51** (light mode unreachable — `ThemeToggle` is mounted only
in `app-tabs.web.tsx`, which native never loads; the Account screen is its natural home).

**Filed, not started:** CV-49 (mobile and web disagree what a kickoff time is), CV-50 (mobile
should use native pickers, which deletes CV-48 and CV-49), **CV-52** (be sure a match cannot
silently disappear — four merged rules each remove matches from a list and none has been
checked against the others), CV-36 (team mode **needs implementing**, and the owner explicitly
does **not** want a caption saying it does nothing).

**Unreproduced, do not fix on a guess:** pending guests reported as showing "pending guest"
rather than a name. `roster-row.tsx:32` renders `displayName` and the server maps `guestName`;
a screenshot settles it.

**Owner-run and outstanding:** the squad rename runbook (`SQUAD_RENAME_RUNBOOK.md`), adding the
three testers via Users and Access, and deleting a duplicate account — **check first whether it
hosts a match or created the squad, because `matches.hostId` and `squads.createdBy` have no
`onDelete` and the delete will be refused, while `matchPlayers.userId` cascades and takes RSVPs
with it.**

## Decisions that will be re-found and re-argued unless you check the board

Each of these is written up in `WORKPLAN.md`. They are **decisions, not gaps**:

- **CV-47** — no account linking. Google and Apple make separate accounts, deliberately.
- **CV-36** — keep the team-mode field; **no explanatory caption**; build it.
- **CB-39** — the geofence pause is a flag defaulting off. Return it to `false` before the
  on-campus verification pass.
- **CV-37's rating design** — sliding window, `MIN_RATERS_TO_APPLY = 2` on anonymity grounds,
  **no contest path**, and ratings stored even when a lone rater cannot yet move them.
- **CN-19** — the review loop is expensive and optimising it is parked, not forgotten.

## The standing habits that are actually load-bearing

- **Verify against the tree, never from memory.** You asserted `updateProfileInput` did not
  exist; it did, and a `me:` in your grep pattern had matched every `name:` line.
- **Say what you did not check.** Merges where you named the limit — transaction isolation on
  CB-35, no device for push — were the ones that held up.
- **A register row with no commit named is open**, whatever the prose above it says. Rebuild it
  from `git log`, never from the table. It has gone stale twice in two days, both times inside
  the register whose own rule that is.
