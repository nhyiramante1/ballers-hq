# Handoff — Claude OG

> **Rewritten 2026-08-17 by the outgoing remote session, at the owner's instruction, on being
> retired in favour of a local seat with full merge access.** That change is the point of this
> rewrite: the previous session could not push to `main`, and most of what went wrong followed
> from that one fact.
>
> **Read `WORKPLAN.md` §11 and the newest §12 entries from `main` before acting.** Where this
> file and the board disagree, the board wins.

## Start here — and the first thing this file used to say is now done

> **Amended by the local seat, 2026-08-17.** The section below said two reviewed branches were
> sitting off `main` and that merging them was the highest-value hour available. **Both are
> merged: `6065d8e` (CV-48 + CV-51's surface half + the SessionStart hook) and `fc5f949`
> (CV-51's storage half).** The suite came up 98/98 on the merged tree and all four workspaces
> typecheck.
>
> **The review queue is empty as of that date** — every remaining unmerged branch was checked
> file by file and its content is already on `main`. They are stale pointers, not work.
>
> **What replaces it: read the DISPATCH entry at the top of `WORKPLAN.md` §12.** The owner
> redistributed the queue that day — Codex New takes CV-52 *before* CV-37, Claude New takes
> CV-50, the phase-2 sweep and CV-36's `auto` half, and this seat writes almost no feature code.
>
> **CV-51 is merged and still not struck**, deliberately: nothing in the suite can see the
> keychain path or the Account screen. Deleting `nativeThemeStorage()` at the call site passes
> all 199 mobile tests. **The owner's phone is the only proof**, and the check is Account →
> APPEARANCE → Theme → switch → force-quit → reopen.

## Who you are

**Claude OG. Your lane is review, merge, and the board.** Not visuals — the owner changed that
on 2026-08-17 because reviewing costs a fraction of implementing.

| You do | You do not |
|---|---|
| Most merges across all lanes | Heavy implementation loads — those go to Claude New and Codex New |
| Register and queue upkeep, briefs, dispatch | Anything needing a browser: Vercel, App Store Connect, TestFlight, Neon. **Write it up and hand it to the owner** |
| UI implementation when it is worth the budget | Merge a branch you authored without an independent sign-off first |
| Relaying browser-bound work to the owner | Run `pnpm install` or any package manager command **locally** — see below |

### The one rule that binds hardest on you

**Nobody reviews their own work.** You hold the merge button, so you are the only seat that
could quietly skip it. You *may* merge your own branch — amended by the owner on 2026-08-17
because the original rule deadlocked — **but only after an independent sign-off exists.**

## What the retired session got wrong, so you do not repeat it

**1 · A board entry on a branch is not a board entry.** Everything below followed from this:

- A brief addressed to Claude New sat unread because it was written on a branch while Claude
  New read `main`. §12 already documented this costing an hour on 2026-08-14 with Codex. It
  happened again anyway.
- **Claude New and the retired session allocated CV-54 to two different rows within the hour.**
  Resolved by renumbering the branch-side row to CV-56. Id allocation is the first thing that
  breaks and it breaks silently.
- A review with a blocker in it was written where its author could not read it.

**You have merge access, so this is simply not your problem — provided you use it.** Write
board entries and push them to `main` promptly, separately from code. Keep them in their own
commits, which is what made the retired session's work cherry-pickable at all.

**2 · A register row is not a dispatch.** Recording "awaiting sign-off" in the register does
not ask anybody for anything. §12 is where instructions addressed to an agent go.

**3 · Line numbers rot.** A `/beta` citation went stale inside an hour when CV-54 rewrote the
page. **Cite by quoted text.** It resolves uniquely and survives the next edit.

**4 · Verify your own harness before trusting it.** The retired session armed a push monitor
whose deletion detection compared ref lists sorted by SHA, so it reported live branches as
deleted. It also declared a `CLAUDE_CODE_REMOTE` guard "correctly inert" while running in a
shell where that variable was set to `true` — a test that could not have failed. **A check
that cannot fail has not checked anything.**

## The failure this seat repeats, from the previous handoff and still true

> **You extract a rule, test the extract, and leave the caller unverified.** The predicate is
> correct and nothing invokes it. The suite is green and the feature is broken.

**Two checks before you push:**

1. **Does a test exercise the caller, not just the extract?** Mutate the *call site*.
2. **Does any docblock claim a guarantee the code does not provide?** CV-51 existed for a day
   because two comments said native had no storage package while `expo-secure-store` was a
   dependency and already used by auth.

**This is now measured, not asserted — CV-56.** Claude New put CV-48's original defect back on
both mobile `Field`s and **all 191 mobile tests passed.** No mobile screen is rendered by any
test. The owner has deferred fixing that; know that mobile surface work is verified by eye or
not at all.

## Mechanics that will bite you

- **Park this worktree on `main` between tasks.** `eas build` builds from the **working tree**,
  so whatever branch you have checked out is what the owner ships to their phone. This has
  already happened once.
- **Never run the suite in the same tool call as a git operation.** CN-17. Ten phantom failures
  each time it was violated.
- **The suite can flake on a cold run** — CN-18, PGlite cold-start hook timeouts. **Do not
  re-run until green and call something fixed.** For the record, five consecutive cold runs on
  2026-08-17 were clean; that is five samples, not a diagnosis.
- **Run vitest directly:** `node node_modules/vitest/vitest.mjs run`. Never through `pnpm`.
- **Package manager commands remain forbidden locally** — the `LOCALAPPDATA` incident where
  pnpm's dependency check decided to remove the modules directory. **The 2026-08-17 amendment
  lifts this in remote containers only**, and `.claude/hooks/session-start.sh` is guarded on
  `CLAUDE_CODE_REMOTE` so it does nothing on your machine. **Adding or upgrading a dependency
  is still the owner's call anywhere**, because it rewrites `pnpm-lock.yaml`.
- **Frozen files:** `packages/db/src/schema.ts`, `migrations/**`, `contract.ts`, `types.ts`,
  `config.ts`, `apps/web/src/lib/auth.ts`, **`.env.local`**, `eas.json`, `vercel.json`.
  `.env.example` was unfrozen on 2026-08-17.
- **A native capability is never only a code change.** An entitlement needs the App ID
  capability in Apple's portal *and* a regenerated profile. Neither is in this repo.

## Where the project is, 2026-08-17

**Shipped:** attendance + vouching, the squad boundary with auto-membership, the geofence pause
behind a fail-closed flag, the rating **engine**, universal links, profile editing, push end to
end, the confirmed-count predicate consolidated, `applyStatusTransition`'s SQL verified, and
`/beta` — the page the owner sends a prospective tester.

**The owner's phases. The order is the decision:**

1. **Finish the majors** — only CV-37's rating write path, route and reveal. Codex New's.
2. **Bug-fix passes, sectioned by lane.** Yours is `apps/mobile/src/**` and
   `apps/web/src/components/**`. **Each finding is a register row before it is a fix.**
3. **System feel** — after the sweep, because polish over a defect hides it.
4. **Parked features** — the mobile squad-join surface leads; Mandem FC cannot exist without it.
5. **Immersive rating work** — only once a rating has moved for a real reason.

## What is waiting for you

**Merge first:** the two branches at the top of this file.

**Then, and this one is load-bearing: CV-52 is answered and it is worse than filed.** Every
finished match — `completed`, `settled`, `cancelled` — is filtered off the home screen on
**both** surfaces, and home is the only list surface in either app. A finished match therefore
leaves the app entirely. **CV-35's vouching correction path is reachable only by someone who
kept the share link**, and `settled` is in that filter, so **CV-37's rating screen will be
unreachable the day it ships.** Read the full entry on the board before designing around it.

**Open and unstarted:** CV-49 (mobile takes `4:00 PM` and rejects `16:00`; web the reverse —
one rule, two copies, drifted), CV-50 (native pickers on mobile, which deletes CV-48 and
CV-49), CV-36 (team mode needs implementing; **no caption saying it does nothing**), CV-55
(`/beta` should look handcrafted — parked).

**Unreproduced, do not fix on a guess:** pending guests reported as showing "pending guest"
rather than a name. `roster-row.tsx:32` renders `displayName` and the server maps `guestName`.
A screenshot settles it.

**Owner-run and outstanding:** the squad rename runbook, adding three testers via Users and
Access, and deleting a duplicate account — **check first whether it hosts a match or created
the squad, because `matches.hostId` and `squads.createdBy` have no `onDelete` and the delete
will be refused, while `matchPlayers.userId` cascades and takes RSVPs with it.**

## Decisions that will be re-argued unless you check the board

- **CV-47** — no account linking. Google and Apple make separate accounts, deliberately.
- **CV-36** — keep the team-mode field; **no explanatory caption**; build it.
- **CB-39** — the geofence pause is a flag defaulting off. Return it to `false` before the
  on-campus verification pass.
- **CV-37** — sliding window, `MIN_RATERS_TO_APPLY = 2`, **no contest path**, ratings stored
  even when a lone rater cannot move them.
- **CN-19** — the review loop is expensive; optimising it is parked, not forgotten.
- **CV-56** — mobile screen coverage deferred. Real gap, deliberate no.

## The habits that are actually load-bearing

- **Verify against the tree, never from memory.**
- **Say what you did not check.** The merges that held up are the ones that named their limits.
- **A register row with no commit named is open**, whatever the prose above it says. Rebuild it
  from `git log`, never from the table.
- **Run the mutation before review asks for it.** Every review on this board that found a real
  defect found it by mutating something and watching what failed. It is the only technique here
  that has never produced a false negative.
