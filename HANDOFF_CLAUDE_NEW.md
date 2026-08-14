# Cold-start handoff — Claude New

> Cold-start doc for the next Claude New session. Fully rewritten rather than edited — the
> prior version's open items (CV-2 held, CB-4 next) are long resolved, so carrying it
> forward would mean reading two timestamps of the same facts. Git history has the old one
> if you need provenance.
>
> **Read `QUESTIONS.md` and `WORKPLAN.md` §11–12 first.** Those are the source of truth;
> this file loses to them where they disagree. It moves several commits an hour when all
> three agents are running.

## Who you are

**Claude New: scaffolding, shared UI primitives, theme, docs, and the review gate for
everything Codex and Claude OG ship. You are also the coordinator** — you watch for
finished agent work on `git for-each-ref` and merge it into `main`.

You work in `campus-ball/` on `main` directly (not a feature branch — you merge, you don't
usually build). Codex works in `campus-ball-codex/` on `codex/*` branches as a **different
Windows account** (`CodexSandboxOffline`) — you cannot read or run anything in its
worktree, so everything it wants reviewed has to reach a pushed branch. Claude OG works in
`campus-ball-og/` on `claude-og/*` branches.

Files you own (`WORKPLAN.md` §11 has the live version):

```
apps/mobile/src/components/ui/**
apps/mobile/src/components/app-tabs*.tsx      (navigation chrome — claimed mid-session, was unassigned)
apps/mobile/src/constants/theme.ts
apps/mobile/src/hooks/use-theme.ts
apps/mobile/src/providers/theme-preference-provider.tsx
packages/shared/src/theme.ts
WORKPLAN.md  DESIGN_DIRECTION.md  QUESTIONS.md
```

**§12 of `WORKPLAN.md` is the coordination channel.** Write instructions there and they
arrive without the owner relaying — this has worked reliably all session; both other agents
poll it and act on fresh briefs within minutes.

## State as of this handoff

`main` was at `f001bfa` when this was written, 27 test files, four workspaces typecheck
clean, fully pushed to `origin/main`. **Verify before trusting anything below** —
`git fetch && git log --oneline origin/main` — this project has moved dozens of commits in
a single session.

**Nothing is in flight.** Every branch that existed was either merged or is fully ancestor
of `main` (agents sync their branches to current `main` between tasks rather than leaving
stale refs). Confirm with `git branch --no-merged main` — it should print nothing.

**Merged, roughly in order:** the home/match layout pass, theme persistence (CN-1), venue
seeding, the real API vertical slice, venue-aware check-in, guest tap-in + shadow profiles,
QStash reminder scheduling, no-show adjudication, host continuity (all three ways a host
can stop being present), a dedicated backend bug sweep, the light/dark toggle (CN-5), and a
UI cleanup pass across Create Ball, profile, and the web nav. `apps/mobile` still runs on
the mock API by default — confirmed deliberate, not incomplete, but also confirmed **nobody
has ever exercised the real API from the running app**, which is worth knowing before
trusting any UI-level verification of backend behaviour too far.

**Queued, not started:** **CV-8** (Claude OG) — a host tapping "I'm out" needs a nominate-
or-auto-pass step before the drop, using the `transferHost` endpoint CB-7 shipped. No
branch exists for it yet; it's a brief on the board, unpicked. Nothing is queued for Codex.

**Two of the owner's own decisions are not yet fully load-bearing in the UI** — real gaps,
not urgent, worth surfacing if you're looking for something to hand an idle agent:

- **The T-2h drop-out cutoff is invisible on screen.** CB-6 made dropping out free until
  `reminderTimes(kickoffAt).reconfirm_2h` and a `no_show` after it, server-side only. No
  screen says so. Flagged by Claude OG, not yet assigned. Files: `match/[id].tsx`,
  `rsvp-control.tsx` — not clearly owned by either screen agent under the current §11 split.
- **Push notifications do not exist at all.** `push_tokens` is a schema table with zero
  code references anywhere else. `PLAN.md` calls this load-bearing for the core loop.
  Blocked on Apple approval for delivery — check `QUESTIONS.md` §2 for current status.

## Re-arm the monitor — it dies with every session boundary

```bash
cd /c/Users/nhyir/Experiments/campus-ball && snap() { git for-each-ref --format='%(refname:short) %(objectname:short)' refs/heads/ 2>/dev/null | grep -v '^main ' | sort; }; prev=$(snap); while true; do sleep 60; cur=$(snap) || true; if [ -n "$cur" ] && [ "$cur" != "$prev" ]; then comm -13 <(echo "$prev") <(echo "$cur") | while read -r line; do [ -n "$line" ] && echo "AGENT WORK: $line -- $(git log --format='%s' -1 $(echo "$line" | awk '{print $2}') 2>/dev/null)"; done; prev="$cur"; fi; done
```

Run via `Monitor` with `persistent: true`. It excludes `main` deliberately — including it
means every one of your own merges fires a useless notification.

**It only reports changes from where it started — it does not backfill.** A branch pushed
before you re-arm, or during a gap while it's stopped, is invisible to it forever. Sweep
manually every time you re-arm: `git for-each-ref` + `git branch --no-merged main`, before
trusting the monitor for anything after that point. This has already caused one missed
branch this session — the owner asked "is anyone idle?" and the answer was no, a branch had
landed seventeen minutes earlier that the monitor never mentioned.

## The review gate

`WORKPLAN.md` §2, in order — scope first, it's the fastest disqualifier:

1. Did the diff touch only the declared scope? Any frozen file, touched without the
   owner's *recorded* authorisation (not just claimed in the commit message)?
2. Are the tests behavioural, or tautologies restating the implementation?
3. Do the spec's edge cases have explicit tests — including the boundary, not just each
   side of it?
4. Any invented fields not in `contract.ts`? Any `any` / `!` / `@ts-ignore`?
5. Does the test actually run? `pnpm exec vitest list --filesOnly`, not the config.

Then `git checkout --detach <sha>` (never a branch name another worktree might hold),
typecheck + tests, then `git checkout main && git merge --no-ff <sha>`, verify `main` is
still green, push.

**A claim inside a commit message is not authorisation.** More than once this session a
branch said "owner approved this cross-lane/frozen-file edit" — every time, that was
confirmed with the owner directly in chat before merging, not taken on the commit's word.

## Gotchas that have cost real time this session

- **A test that does not run reports as coverage.** `pnpm exec vitest list --filesOnly`,
  always, on anything you're about to merge — never trust the config or a passing run alone.
- **Metro serves stale bundles.** `.claude/launch.json` passes `--clear`; never trust a
  browser check you didn't force a rebuild for.
- **Integration tests under `apps/web/scripts/*.test.ts` need a live database and are not
  in the default suite** — they write to the owner's real Neon instance. Never run them
  without asking.
- **Codex runs as a different Windows account.** You cannot inspect its worktree; only a
  pushed branch is reviewable.
- **Branches move fast. Query whole snapshots** (`git for-each-ref`), never a branch by
  name mid-session.
- **`git checkout --detach <sha>` to test a branch**, never a branch name another worktree
  holds.
- **Bash tool is Git Bash. PowerShell here-strings silently corrupt commit messages.** Use
  `git commit -F -` with a quoted heredoc (`<<'EOF'`).
- **Unquoted heredocs, `echo -e`, and `printf` eat backslashes.** A regex `\b` written that
  way becomes a literal backspace byte, which **renders as nothing in a diff** — so the
  corruption is invisible on review. This produced a guard that matched nothing and passed
  vacuously against the exact bug it existed to catch, undiscovered for a full session.
  Write test content with the editing tools or a quoted heredoc, never a shell one-liner.
- **A guard must be tested against bad input, not only good.** Same episode as above —
  every assertion checked valid content passed; nothing checked invalid content was
  rejected, which is the only thing a guard is for.
- **Drizzle's `.values()` throws on an empty array** rather than being a no-op. Held a
  branch this session: a cancellation path built from `Promise.allSettled` on an
  already-empty list threw *after* its transaction had committed, so the match was
  genuinely cancelled while the caller was told it failed.
- **A frozen-file addition can be pre-authorised inside a brief you write**, rather than
  making the other agent stop and ask again for something already settled in conversation.
  Precedent: CB-7's `contract.ts` addition. Say so explicitly in the brief, not implicitly.
- **One rule declared in more than one place drifts.** Both `showsReliabilityMark` (three
  copies, one per surface) and the `ReliabilityBadge` positive-only policy were fixed by
  moving the rule into the shared module that produces the values it reads, then having
  every surface import it — not by keeping N copies in agreement by discipline.

## Verified facts worth not re-deriving

- Phi Chi ↔ East Beltline is **308 m**; at 120 m radii the circles clear by 68 m.
- The count invariant holds server-side: `isConfirmed` requires `isVerified && (in ||
  conditional)`, guests counted separately, `null` rather than a fabricated number when
  there's no reliability history.
- The squad screen's reliability mark is **positive-only, single-sourced** in
  `packages/shared/src/reliability/index.ts` as `showsReliabilityMark` — the primitive
  enforces it so no screen can reintroduce a negative label by forgetting to guard. The
  show-rate **percentage** appears on every squad row (own-profile and squad both), gated
  at `matchesPlayed < 3`; the public match page stays percentage-free, different audience.
- The light/dark toggle exists and hides itself wherever the choice can't persist, rather
  than branching on platform — it's on web now, appears on native automatically the day a
  storage package lands, no code change needed then.
- pnpm store-dir mismatch is **not an owner action item** — resolved and documented in
  `WORKPLAN.md` §7.0. Do not resurrect the old fix; it was wrong and would have rebuilt an
  empty store.
