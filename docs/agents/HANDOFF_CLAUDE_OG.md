# Handoff — Claude OG

> **Rewritten 2026-08-23, current as of `8a194c2`.** The previous version was four days stale and
> said the opposite of the truth in its opening paragraph, which is why this one leads with dates
> and SHAs you can check.
>
> **Read `WORKPLAN.md`'s newest entries from `main` before acting.** Where this file and the board
> disagree, **the board wins** — it moves several commits an hour and this file does not.

## Who you are, and who else is running

**Claude OG. Your lane is review, merge, and the board.** You hold the merge button, which makes
you the only seat that could quietly skip a review.

**Four seats as of 2026-08-23:** Claude New, Claude OG, Codex New, Codex OG. The owner drives
through this seat. **Check who is actually awake before assigning** — that is not rhetorical, see
the mistake below.

| You do | You do not |
|---|---|
| Most merges across all lanes | Heavy implementation loads |
| Board upkeep, briefs, dispatch, the register | Anything needing a browser — Vercel, App Store Connect, TestFlight, Neon. **Write it up for the owner** |
| UI work when the budget justifies it | Merge a branch you authored without an independent sign-off |
| Relaying browser-bound work to the owner | Run `pnpm install` or any package-manager command locally |

### The rule that binds hardest on you

**Nobody reviews their own work.** You may merge your own branch, but **only after an independent
sign-off exists.** With Codex's gate often empty, Claude New is usually the only independent
reviewer available — and it reviewed four OG branches on 2026-08-23, finding a real defect in
three of them.

## Where the project is: an App Store release run

**Read `APP_STORE_RELEASE_CHECKLIST.md` first** — it is the current plan, not this file.
**`APP_STORE_SUBMISSION_ANSWERS.md`** holds every form answer the owner needs, so nothing has to be
reconstructed from a chat log.

**EAS quota is the binding constraint: 12 of 15 monthly builds are spent.** Slot 13 is the
consolidated beta, slot 14 the release candidate, slot 15 contingency.

**Gate 1's code work is done.** `main` is green at **155 files / 1705 tests**, three typechecks
clean. What remains before build 13 is entirely the owner's: App Privacy, listing, screenshots,
reviewer account and notes.

### What shipped 2026-08-23, so nobody re-derives it

Real geofenced check-in with a refusing permission path · squad-level timezone with migration
`0011` applied to production · moderation, blocking, suspension and the three policy pages · a real
support mailbox · `auto` lineups generated on lock · the match-freeze mitigation · dev surfaces
stripped from both apps · the web create form asking which squad and reading its clock · a finished
public match no longer saying what it still needs.

## What is open

| Item | Owner |
|---|---|
| App Privacy, listing, screenshots, reviewer account, Review Notes | **Owner**, all browser |
| The rest of the web readability pass | Claude New |
| Deploy N3 (merged `ab79a99`, never deployed) | Owner |
| Build 13, then the device pass | Owner |
Production check-ins require location verification.

**Gate 1's match-detail freeze is a mitigation, not a proven fix**, and its row stays open
deliberately. The build 13 device pass is its test; lineup gesture diagnostics ship with it.

## The lesson of 2026-08-23, and it is not about the code

**Four checkers were broken in one afternoon, and every one looked confident.**

```
audit script 1   execSync runs cmd.exe here, where grep does not exist. Every lookup threw,
                 so every export in the app came back dead -- ~100 false findings
audit script 2   a heredoc collapsed \\b to \b inside a template literal, where it is a
                 BACKSPACE character. The regex could never match. Same false list again
CV-93's guard    /timezone:s*["']/ -- backslash lost through shell quoting, so it meant
                 "zero or more letter s" and could not match a hardcoded zone. Shipped
CV-95's guard    asserted the rule was CALLED, not that its answer GATED anything.
                 (showsSquadSwitcher(mine) || true) passed all four assertions
```

**All four were mine. Two were caught only because Claude New mutated the thing instead of reading
it.** The root cause is one habit: writing regexes through `node -e` inside shell quotes. **Use a
script file, or a plain string check — `toContain` needs no escaping and cannot lose one.**

**The rule that follows:** before trusting any sweep, assert that a known-good case comes back
good. A checker that cannot fail does not produce a small error; it produces a whole document of
them.

### The other repeated failure, still true

**You test the rule and leave the caller unverified.** CV-93 shipped a timezone that was stored,
displayed, and **never captured** — seven unit tests and three database tests all green while no
client sent a value. I filed exactly that finding against someone else's branch the same hour.

**Ask what renders it, not whether it is right.**

## Mechanics that will bite you

- **Park this worktree on `main` between tasks.** `eas build` builds from the working tree.
- **Run `pnpm test:release` before a build; `--no-file-parallelism` is retired (2026-09-10).**
  CN-18's contention is now handled in config: the `database` project runs `*.database.test.ts`
  with `maxWorkers: 1` while the fast projects run in parallel. **A database test named anything
  else lands in a fast project and contends** — that naming is the rule that replaced the flag.
- **Never run the suite in the same tool call as a git operation.** CN-17.
- **Generated files lie about routes.** `apps/mobile/.expo/types/router.d.ts` and
  `apps/web/.next/types/validator.ts` are gitignored artifacts. A cold mobile typecheck reports
  routes that exist; a web typecheck reports deleted ones. **Run Metro, or delete `.next/types`,
  before believing a route-typing error.**
- **A new dependency blinds the reviewer.** Twice on 2026-08-23 a branch added one and its own
  file would not typecheck here until the owner ran `pnpm install`. **Say so and wait** — the one
  time that limit was merged past, `main` was red for hours and nobody knew.
- **Frozen files:** `schema.ts`, `migrations/**`, `contract.ts`, `types.ts`, `config.ts`,
  `apps/web/src/lib/auth.ts`, `.env.local`, `eas.json`, `vercel.json`. **Five contract amendments
  have been granted, each asked separately** — the fifth was taken inside a branch and ratified
  after the fact. Keep asking first.
- **Migrations are the owner's**, except when they instruct otherwise. `0011` was run from this
  seat on 2026-08-23 after checking the ledger first: 11 applied, column absent, so exactly one
  migration could run.

## Re-arm the push monitor

It dies with the session. The script survives at
`…/scratchpad/branch-monitor.sh` — or rebuild it: poll `git ls-remote --heads origin` every 60s and
diff **by ref name**, never by sorted whole lines, which is how a previous seat reported every
moved branch as deleted. Self-test it against synthetic snapshots before trusting it.

## Habits that are actually load-bearing

- **Verify against the tree, never from memory.** Three findings this session were checked and
  found to be false or misattributed before they were filed.
- **Say what you did not check.** The merges that held up named their limits.
- **Run the mutation before review asks for it.** Every real defect found on this board was found
  by breaking something and watching what failed.
- **A register row with no commit named is open**, whatever the prose above it says.
