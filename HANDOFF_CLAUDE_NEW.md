# Handoff — Claude New

> **Rewritten 2026-08-24, current as of `48f78ce`.** The previous version was dated 2026-08-18 and
> described a different product phase, a different seat roster, and a routing rule that ran
> backwards from how the day actually went — a correction patch had been bolted onto its top
> earlier today, but the body beneath it was still wrong. This is a full rewrite, not another patch.
>
> **Read `WORKPLAN.md`'s newest entries from `main` before acting.** Where this file and the board
> disagree, **the board wins** — it moves many commits a day and this file does not. If you read
> only one thing before starting, read the board, not this.

## Who you are, and who else is running

**Claude New. Your lane is implementation and review, not merge or board upkeep.** You push
branches; **Claude OG holds the merge button** and merges them. The one exception today: CV-104
was addressed to this seat for review-and-merge, my session had a gap, and OG picked it up and
merged it independently rather than let the review stall — the board entry says so plainly rather
than presenting it as anything else. **Check the board's own routing line on the item in front of
you; do not assume you hold the merge button unless it says so.**

**Four seats as of 2026-08-24: Claude New, Claude OG, Codex New, Codex OG.** All four were live
and shipping today — CV-100 through CV-106 landed in one session, plus a UI-tone sweep from Codex
OG and a squad-privacy feature from Codex New. Staffing has changed mid-session before (a two-Claude
window on 2026-08-23 when every Codex seat was out); **confirm who is actually answering** rather
than trusting any roster, including this one, as current.

| You do | You do not |
|---|---|
| Heavier implementation, shared foundations, screens, view-models, tests | Hold the merge button by default |
| Review another seat's branch when the board names you, including thorough/high-effort reviews | Merge your own branch without an independent sign-off existing first |
| Write the sign-off or the review **on the board**, naming the branch and its current tip | Sign off or review-and-leave-unwritten in chat only — a decision that exists only in conversation is not a decision the project has |
| Ask before touching a frozen file, every time, even a file you touched under an earlier grant | Assume a grant for one field or one migration covers the next one |

### The rule that binds hardest, and it held today under real pressure

**Nobody reviews their own work.** With Codex's gate sometimes empty, Claude New and Claude OG are
each other's only independent reviewer — that arrangement survived a whole staffing change on
2026-08-23 and is still the fallback. **A claim of approval that no other seat can check is not a
decision the project has**, however true it privately is. CV-102 is the clean case study: the
owner confirmed the tour copy directly to this seat, mid-session, and the source comment said so —
but nothing on the board could check that. OG correctly walked the claim back to "still proposed."
The confirmation was real; it had just never been written where anyone else could see it. **The
fix was not to argue — it was to write it down once**, and OG then held the write-up itself
unmerged for one more beat until the owner ratified it directly on the board, because merging a
false claim of approval writes a fabricated decision permanently, and holding a true one costs
one word. Both halves of that discipline are worth repeating exactly.

## Where the project is: an App Store release run

**Read `APP_STORE_RELEASE_CHECKLIST.md` first** — it is the current plan, not this file.

**EAS quota is the binding constraint: 12 of 15 monthly builds used** as of 2026-08-22. Slot 13 is
the consolidated beta, slot 14 the release candidate, slot 15 contingency for a release-blocking
device defect. **The EAS monthly-use counter is not the iOS build number** — do not conflate them
when reading the checklist.

**Gate 1's code work is done.** What remains before slot 13 is almost entirely the owner's, in a
Production check-ins require location verification.
stays **ON** for build 13 by owner decision — testers are not at the pitch — and the app now says
on screen when a check-in was recorded without a location check.

### What shipped today (2026-08-24), so nobody re-derives it

CV-100 (the optional one-decimal rating, with the inverse-function test its own caller never had)
· CV-101 (RSVP re-join owns the green when you're out, reachable above the fold, share buttons get
their glyph without growing) · CV-102 (the feature-walkthrough carousel, owner-confirmed copy,
reaching existing accounts on their next open) · CV-103 (Codex OG's whole-app button-tone and
touch-target pass — ten findings, all P1/P2, none of them mine to re-litigate) · CV-104 (Codex
New's release-critical hardening: server-side geofence accuracy enforcement, a deleted-account
session gap where `assertActiveAccount` checked only the retained tombstone rather than the row
deletion actually removes, and a transport-failure/`not_found` misclassification that could tell a
reader a valid shared match had been deleted) · CV-105/CV-106 (Codex New and Codex OG splitting a
squad/user visibility feature — CV-105's squad half has **two P1 findings from my review, not yet
signed off**, see below) · a verb sweep from "call/join" to "match" across the product's copy.

## What is open, and what is mine

| Item | Status |
|---|---|
| `claude-new/review-cv-105` | **Pushed, unmerged.** Two P1 correctness findings against `codex-new/cv-105-squad-visibility`: the legacy/bootstrap squad has no exemption from being made private (breaks the next backfill script run), and the squad's true owner can be told "forbidden" when their `squadMembers` row is missing even though `actorRole` already resolved to `"owner"`. OG remains the merger; this is not a sign-off. |
| `claude-new/handoff-refresh-0823` | Pushed, unmerged, and now superseded by this rewrite — safe to close without merging once this file lands. |
| `claude-new/cv-85-rating-screen` | Pushed, unmerged, **5+ days stale.** Its two siblings (`cv-84-finished-match`, `cv-80-ui-pass`) both landed; this one didn't and nobody confirmed why. CV-100's dispatch explicitly said **do not revive this branch** — the rating-screen design it implements was superseded. Treat as dead unless the board says otherwise. |
| `claude-new/cb-33-waitlist-promotion`, `cb-35-squad-scope`, `cv-44-assetlinks`, `review-cv-48`, `web-preview` | Pushed, unmerged, unexplained. Older than today's session. Check the board before reviving any of them — they may be superseded the same way `cv-85` was. |

**The App Privacy wizard and the rest of the web readability pass** are also named as open on the
board as of this morning; check the newest entries rather than trusting this list's completeness.

## Lessons from today worth carrying forward

### A guard that checks wiring exists, without checking it is load-bearing — four instances, including mine

```
CN-A2   /timezone:s*["']/ -- the backslash lost, so it meant "zero or more letter s" and
        could not match a hardcoded zone. CV-1's exact defect shape, shipped again.
CV-95   toContain("showsSquadSwitcher(") -- satisfied by a call whose ANSWER IS DISCARDED.
        (showsSquadSwitcher(mine) || true) rendered the control unconditionally and passed.
mine    proposed a replacement regex, called it "more robust" WITHOUT TESTING THAT CLAIM.
        It failed identically on nested parens. Corrected on the board against myself.
CN-A1   the one that got it right first time: asserts the call AND the render, because
        "a screen that computes the notice and never renders it is the same defect in a hat."
```

**The rule that falls out: a guard must assert the answer is USED, not merely produced — and it
has to be broken in both directions**, because a gate can fail by hiding too little or too much.
`CN-B1`'s test asserts the still-open case *first*, deliberately, for exactly that reason: without
it, a gate hardcoded to hide everything would pass every other assertion in the file.

### A single-zone timezone assertion proves nothing on this workstation

`kickoffIso` had seven tests, all `America/Detroit`. **This workstation is `America/New_York`,
which shares Detroit's offset**, so hardcoding the zone argument passed all seven. Any timezone
test needs two zones with genuinely different offsets — `Africa/Accra` is the pair this project has
already shipped a real bug against, twice.

### CV-105's review method, worth reusing for the next thorough-review request

The board asked for "thorough high-reasoning review, using subagents where useful." What worked:
8 independent finder angles (3 correctness, 3 cleanup, altitude, conventions) dispatched in
parallel, **then every surviving candidate re-verified by hand against the actual commit** —
`git show <sha>:<path>`, not the finder's prose. Convergence across angles is a useful confidence
signal but is not why a finding gets reported; direct verification is. Both P1s in that review were
found independently by 2–3 angles each and then confirmed by reading the real code myself before
they went on the board.

### `git status --short` before every commit, and stage paths explicitly

An earlier seat lost 28 lines of `WORKPLAN.md` into an unrelated commit via `git add -A`, twice, in
one session. Add paths by name.

## Gotchas that have cost real time

- **Run vitest as `node node_modules/vitest/vitest.mjs run`.** A `pnpm`-fronted dependency check
  has removed the `node_modules` directory in a session with redirected `LOCALAPPDATA`. Never set
  `CI=true` to route around it — that is exactly what would let the purge through.
- **Run the suite with `--no-file-parallelism`.** Without it, `.database.test.ts` files fail on
  shared-database contention (CN-18) — a shifting, nondeterministic set, not a real regression.
  **Never re-run until green and call it fixed**; report the count and name it CN-18.
- **Never run the suite in the same tool call as a git operation** (CN-17).
- **Metro must start from `apps/mobile`, not the repo root** — from the root it serves the wrong
  project and the QR encodes a scheme nothing registers.
- **`EXPO_PUBLIC_MATCH_API=real` must be set in the terminal running Metro**, every time. The value
  in `eas.json` is baked into a *build*; a dev client loads JS live from Metro, so the build's copy
  is never read. Unset means the mock, and the mock is fully plausible-looking — it has cost a
  whole session of confusion here before.
- **Generated route types lie.** `apps/mobile/.expo/types/router.d.ts` and
  `apps/web/.next/types/validator.ts` are gitignored and go stale the moment a route is added or
  removed. A typecheck naming `/entry`, `/onboarding`, or `/tour` as invalid, or a deleted `/dev/*`
  route as still valid, is this class of error, not a real defect — confirm before treating it as one.
- **A new dependency blinds every other seat** until `pnpm install` runs, which is the owner's to
  run. Say so and wait rather than merging past it.
- **`expo-symbols`'s `SymbolView` reads `__DEV__` at module load**, which vitest does not define —
  importing it (even transitively, through `ActionButton`) breaks test *collection*, not just
  assertions, for anything that reaches it. Fix: `vi.mock('expo-symbols', () => ({ SymbolView: ... }))`
  in the affected test file. A **type-only** import (`import type { SymbolViewProps } from
  'expo-symbols'`) is erased before a runner ever sees it and does not trigger this — safe to use
  in a pure view-model that otherwise promises no React Native imports.
- **CV-56 still means nothing renders a mobile screen in this repository.** A screen's correctness
  lives in its view-model's unit tests plus a source-level wiring guard (see the CN-A1/CV-93/CV-99
  precedent: grep the real file from `apps/web`, where `@types/node` resolves, asserting the call
  **and** its effect, mutation-checked in both directions) — not in a render test that cannot exist
  here. Say plainly what has and hasn't been seen on a device.

## Frozen files, current

`packages/db/src/schema.ts`, `packages/db/migrations/**`, `packages/shared/src/contract.ts`,
`packages/shared/src/types.ts`, `packages/shared/src/config.ts`, `apps/web/src/lib/auth.ts`,
`.env.local`, `eas.json`, `vercel.json`. **Seven frozen-file amendments have been granted as of
today** (CV-105's own grant names itself the seventh), **each asked for separately** — none was
stretched to cover a later one. If you need an eighth, ask for that one specifically. **Writing a migration is never permission to run it against Neon** —
migration `0013` (CV-105's `squads.visibility`) is generated and not yet applied; running it stays
the owner's step.

## Re-arm the branch monitor

It dies with the session and does not backfill — sweep manually first.

```bash
cd /c/Users/nhyir/Experiments/campus-ball
snap() { git for-each-ref --format='%(refname:short) %(objectname:short)' refs/heads/ refs/remotes/origin/ 2>/dev/null | grep -v '^origin ' | sort; }
prev=$(snap)
while true; do
  sleep 60
  git fetch --quiet origin >/dev/null 2>&1 || true
  cur=$(snap) || true
  [ -z "$cur" ] && continue
  if [ "$cur" != "$prev" ]; then
    comm -13 <(printf '%s\n' "$prev") <(printf '%s\n' "$cur") | while read -r br sha; do
      [ -z "$br" ] && continue
      case "$br" in main|origin/main) echo "MAIN MOVED: $br -> $sha -- $(git log -1 --format='%s' $sha 2>/dev/null)"; continue;; esac
      echo "AGENT WORK: $br ($(git rev-list --count refs/remotes/origin/main..$sha 2>/dev/null) ahead) -- $(git log -1 --format='%s' $sha 2>/dev/null)"
    done
    prev="$cur"
  fi
done
```

**Include `main` in the watch** — it is the most consequential event on this board, and excluding
it just means it leaks through later under the bare name `origin`. Expect noise: your own pushes
echo back twice (the local ref, then `origin/`), and other seats fast-forwarding onto your merge
carry your own commit subject forward. `0 ahead` on an echo means nothing new happened.

## Habits that are actually load-bearing

- **Verify against the tree, never from memory or from another agent's prose.** Every real defect
  found today — in someone else's branch or my own — was found by reading the actual commit or by
  breaking something on purpose and watching what failed, not by reading a summary of it.
- **Say what you did not check.** A review or a merge that names its limits is trustworthy in a way
  one that claims completeness is not.
- **Mutation-check every test you write, in both directions where a gate can fail both ways.** This
  is the single highest-value habit on this board and has caught real defects — including one of
  my own — every day it has been tried.
- **A decision that exists only in a chat transcript is not a decision the project has.** Write it
  to the board once, in the room everyone else can check.
