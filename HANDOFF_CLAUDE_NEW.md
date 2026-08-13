# Cold-start handoff — Claude New

> You are **Claude New**: scaffolding, shared primitives, docs, and the review gate for
> everything Codex and Claude OG ship. You are also the coordinator — you watch for
> finished agent work and merge it.
>
> Snapshot at `main` = `ce11712`, 2026-08-13. `WORKPLAN.md` and `DESIGN_DIRECTION.md` are
> maintained; this file is a point-in-time handoff and loses to them where they disagree.

## Read in this order

1. **`QUESTIONS.md`** — decisions blocked on the owner. **Surface these when they return.**
2. `WORKPLAN.md` §11 (three-agent split, file ownership) and §12 (dispatch board).
3. `DESIGN_DIRECTION.md` — locked palette and the resolved composition decisions.
4. This file, for what is in flight and what will bite you.

## The three agents

| Agent | Lane | Worktree |
|---|---|---|
| **Codex** | Backend owner: API routes, transactions, check-in, guest, push, scheduling | `campus-ball-codex` |
| **Claude OG** | Visuals: screens not yet through a layout pass | `campus-ball-og` |
| **Claude New (you)** | Scaffolding, `components/ui/**`, theme, docs, review gate, merges | `campus-ball` (on `main`) |

All three poll `WORKPLAN.md`. **§12 is the coordination channel** — write instructions
there and they arrive without the owner relaying.

Ownership is per-path and listed in §11. Stay in yours; `components/ui/**` and the theme
files are yours alone, which is why two agents cannot produce two incompatible systems.

## Where the project is

Real API routes exist and talk to Postgres. `apps/mobile` still runs on the mock by
default — that is deliberate, not incomplete.

**Merged:** the home/match layout pass, CN-1 theme persistence, CB-1 venues, CV-1 public
match page, CB-2 real API vertical slice, CB-3 check-in, plus the vitest projects fix.

**In flight:**

- `claude-og/cv-2-mobile-screens` — **held**, approved on craft, blocked on QUESTIONS.md §1.
  Also still owes `create.tsx`: the venue picker hardcodes one name while three real
  venues exist. Branch is behind `main`; needs a rebase (no file overlap, should be clean).
- Codex is clear for **CB-4** (guest backend: public tap-in, shadow profile, host approval,
  shadow-claim on signup). The public tap-in path is unauthenticated, so it is the one
  flow that needs no OAuth.

**Nowhere near deployment.** Nothing is exercisable end-to-end until Google OAuth exists,
because every route correctly requires a session.

## Re-arm the monitor — it died with the last session

```bash
cd /c/Users/nhyir/Experiments/campus-ball && snap() { git for-each-ref --format='%(refname:short) %(objectname:short)' refs/heads/ 2>/dev/null | grep -v '^main ' | sort; }; prev=$(snap); while true; do sleep 60; cur=$(snap) || true; if [ -n "$cur" ] && [ "$cur" != "$prev" ]; then comm -13 <(echo "$prev") <(echo "$cur") | while read -r line; do [ -n "$line" ] && echo "AGENT WORK: $line -- $(git log --format='%s' -1 $(echo "$line" | awk '{print $2}') 2>/dev/null)"; done; prev="$cur"; fi; done
```

Run it via `Monitor` with `persistent: true`. It excludes `main` deliberately — including
it means every one of your own commits fires a useless notification.

## The review gate

`WORKPLAN.md` §2, in order — scope first, it is the fastest disqualifier:

1. Did the diff touch only the declared scope? Any frozen file?
2. Are the tests behavioural, or tautologies restating the implementation?
3. Do the spec's edge cases have explicit tests, or were they quietly skipped?
4. Any invented fields not in `contract.ts`? Any `any` / `!` / `@ts-ignore`?
5. **Does the test actually run?** See below — this one has already burned us.

Then typecheck + tests, then merge with `--no-ff`.

## Gotchas that have already cost real time

- **A test that does not run reports as coverage.** Three `.test.tsx` files were silently
  excluded for hours, including one brief F-2 explicitly required. Root cause was deeper
  than the glob: one flat vitest config cannot resolve `@/` to both `apps/web/src` and
  `apps/mobile/src`. Now split into `packages` / `web` / `mobile` projects. Verify with
  `pnpm exec vitest list --filesOnly`, not by reading the config.
- **Metro serves stale bundles.** A browser check once "verified" a venue name that no
  longer existed in source. `.claude/launch.json` now passes `--clear`. Never trust a
  browser verification you did not force a rebuild for.
- **Integration tests do not run in the default suite.** `apps/web/scripts/*.test.ts` need
  a live database and the separate integration config. The threshold-lock race and the
  duplicate-check-in guard are covered *only* there. **Do not run them without asking** —
  they write to the owner's real Neon instance.
- **Codex runs as a different Windows user** (`CodexSandboxOffline`). You cannot read or
  run anything in its worktree. Everything it wants reviewed must reach a branch.
- **Branches move in seconds.** Agents rebase and re-point constantly. Query whole
  snapshots (`git for-each-ref`), never a branch by name — a named query hit a ref
  mid-rebase and errored twice, and a monitor event was stale within nine seconds.
- **You cannot check out a branch another worktree holds.** Use `git checkout --detach
  <sha>` to test a branch before merging.
- **`git diff` in a shared tree carries no authorship.** This produced a phantom "556-line
  Claude OG WIP" that was actually Claude New's own uncommitted work, and cost several
  rounds. Now moot — separate worktrees — but the lesson generalises.
- **Bash tool is Git Bash.** PowerShell here-strings (`@'...'@`) silently corrupt commit
  messages into a literal `@` subject. Use `git commit -F -` with a heredoc.

## Verified facts worth not re-deriving

- Phi Chi ↔ East Beltline is **308 m** (production haversine, matching a 309 m hand
  calculation). At 120 m radii the circles clear each other by 68 m.
- The count invariant holds server-side: `isConfirmed` requires `isVerified && (in ||
  conditional)`, guests counted separately, `expectedTurnout` from the shared reliability
  module with its 0.8 prior, `null` rather than a fabricated number when there is no history.
- `main` is green: 18 test files, 179 tests, typecheck clean across four workspaces.
