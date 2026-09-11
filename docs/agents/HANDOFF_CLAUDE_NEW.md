# Handoff — Claude New

> **Rewritten 2026-09-07, current as of `1159adb`.** Read `WORKPLAN.md` from **`main`** before
> acting. Where this file and the board disagree, **the board wins** — it moves many commits an
> hour and this file does not.

## Read the monitor before you answer anything

**This is the single most repeated failure of the last session and it was never the tool.** The
branch monitor caught every assignment, every time. I answered "nothing is assigned" three separate
times within minutes of something landing, because **I read the monitor when the owner asked me to
check, and not when I finished a task.**

Arm it, then **read its output file at the start of every turn and again whenever you finish an
item.** It is a log, not an alarm: nothing surfaces between turns. The re-armed version prints
`>>> BOARD NAMES CLAUDE NEW:` lines when `main` moves, so an assignment is visible without opening
the board — but only if you look.

```bash
cd /c/Users/nhyir/Experiments/campus-ball
D="<your scratchpad>"
snap() { git for-each-ref --format='%(refname:short) %(objectname:short)' refs/heads/ refs/remotes/origin/ 2>/dev/null | grep -v '^origin ' | sort; }
echo "$(date '+%Y-%m-%d %H:%M:%S') MONITOR ARMED, alive -- board-aware"
snap > "$D/mon-prev.txt"; prevmain=$(git rev-parse origin/main); fails=0
while true; do
  sleep 60
  if ! timeout 20 git fetch --quiet origin >/dev/null 2>&1; then
    fails=$((fails+1)); [ $((fails % 5)) -eq 1 ] && echo "$(date '+%H:%M:%S') fetch failing (${fails}x) -- MONITOR IS BLIND"; continue
  fi
  [ $fails -gt 0 ] && echo "$(date '+%H:%M:%S') fetch recovered after ${fails} failures"; fails=0
  curmain=$(git rev-parse origin/main)
  if [ "$curmain" != "$prevmain" ]; then
    echo "MAIN MOVED -> $(git log -1 --format='%h %s' $curmain)"
    git diff "$prevmain" "$curmain" -- WORKPLAN.md | grep '^+' | grep -iE 'claude new' \
      | sed 's/^+/  >>> BOARD NAMES CLAUDE NEW: /' | head -12
    prevmain=$curmain
  fi
  snap > "$D/mon-cur.txt"; [ -s "$D/mon-cur.txt" ] || continue
  if ! cmp -s "$D/mon-prev.txt" "$D/mon-cur.txt"; then
    comm -13 "$D/mon-prev.txt" "$D/mon-cur.txt" > "$D/mon-new.txt"
    while read -r br sha; do
      [ -z "$br" ] && continue
      case "$br" in main|origin/main) continue;; esac
      echo "AGENT WORK: $br ($(git rev-list --count refs/remotes/origin/main..$sha) ahead) -- $(git log -1 --format='%s' $sha)"
    done < "$D/mon-new.txt"
    mv "$D/mon-cur.txt" "$D/mon-prev.txt"
  fi
done
```

It dies every few hours to Git Bash fork exhaustion. Re-arm it; do not assume it is running.

## Where the project is

**Build 15 shipped its scope; build 16 is dispatched (CV-164/165/166) off the owner's device pass.**
Build 14 was never submitted and is demoted to unverified. Apple's Guideline 2.1 exchange is still
open — the reply and recording directions live in `docs/release/`, and the owner records the video
himself.

**The docs moved on 2026-08-27**: everything is under `docs/` (`release/`, `agents/`, `product/`,
`runbooks/`, `assets/`), indexed at `docs/README.md`. `WORKPLAN.md` and `README.md` stay at the root
because every seat polls the board at a fixed path.

## What is mine and open

| Item | State |
|---|---|
| **CV-165** | **Dispatched, not started.** Blocking hides people so well that unblocking is unreachable. See the design note below — the owner is reconsidering its shape. |
| **CV-161 review** | `codex-new/cv-161-raters-screen` — assigned, untouched. |
| **CV-166 review** | Blocked-players list, Codex New builds, I review. |
| `claude-new/cv-159-blank-avatars` | Merged, but **it is a floor, not a diagnosis** — nothing yet explains the owner's original blanks. |

## CV-165 — the two decisions, and the owner's live question

**Do not rebuild this reasoning; it is the expensive part.**

**Decision 1 — what the blocked person sees. Only the blocker's direction changes.** The server's
exclusion is bidirectional today (`player/service.ts:394-396`). If A blocks B: A should see B by
name so the profile is reachable; **B must keep seeing nothing.** Making it symmetric would let B
regain visibility of A, and a name reappearing after absence is itself a signal. **The product has
never told anyone they have been blocked and this must not be the first thing that does.** The
badge is a tool for managing your own block, not a status on a person.

**Decision 2 — the confirmation copy at `player/[id].tsx:169` becomes false.** It promises "you will
no longer see each other in player search or squad lists". Rewrite it around what blocking still
genuinely does: direct invites and notifications stay stopped, and they cannot see you.

**⚠️ OPEN — the owner asked whether a blocked-players screen on the profile removes the need for the
badge.** That is CV-166, already dispatched to Codex New. **They fix different complaints and the
answer is not obvious:**

- A blocked list fixes **reachability** — you can always find someone to unblock.
- It does **not** fix the count. The owner's other complaint was *"when I block a player it reduces
  the number of players shown in the squad which is a lie."* That is caused by **exclusion**, and
  only un-excluding fixes it. Claude OG has already had to correct itself once for diagnosing that
  8-vs-7 gap as a correct privacy filter.

So: the list alone leaves the count lying; un-excluding alone leaves the list optional. **Await the
owner's answer before building CV-165** — it decides whether CV-165 shrinks to "stop excluding" with
CV-166 carrying reachability.

## Lessons that cost real time

- **My CV-156 exclude-vs-mask call was coherent and wrong.** I chose exclusion for lists and argued
  it in a docblock. It made unblocking permanently unreachable once a shared match aged out. **A
  decision that is internally consistent can still be wrong because nothing was paired with it** —
  ask what the user does *next*, not just whether the rule is sound.
- **Mock/server divergence is this project's most repeated defect** — six instances now, and CV-156
  was one of mine. When you touch one, change and pin both.
- **"Safe default" is only safe if the action is harmless.** I defaulted an unreadable block state to
  "not blocked" and called it safe; `blockUser` is idempotent, so the button was a no-op that looked
  like success.
- **A guard on a branch that cannot fire is worse than none, because it closes the item.** My first
  CV-159 fix guarded on enum membership, which two compiler guarantees already made impossible,
  while the case that can happen fell through. Ask what actually reaches your new branch.
- **Verify the instrument before believing it.** A full-suite run reported 17 failing files and 277
  typecheck errors that were an unrelated stash pulled in by a failed `pop` — I nearly filed it as a
  finding. Separately, `campus-ball-og` has no `node_modules` of its own and typechecks against
  **this** worktree, so its results move when your tree does.
- **`pnpm test:fast` to author, `pnpm test:db` when touching the database.** `--no-file-parallelism`
  is retired (2026-09-10): the `database` project serialises `*.database.test.ts` in config.
- **The board is only current on `main`.** A brief or a completion notice left on a branch is
  invisible to the seat it addresses. This cost a day when a re-dispatch told a seat to build
  something already built.

## Habits that are load-bearing

- Mutation-check anything a test claims to protect: break it, confirm the *specific* test fails and
  nothing else, restore.
- Read the code a fix touches, not just its diff and message — the real findings came from the
  surrounding logic.
- Stage explicitly (`git add <path>`), never `git add -A`.
- Ask before touching a frozen file, every time, even under an earlier grant.
- Nobody reviews their own work. Write the sign-off **on the board**, and get it onto `main`.
