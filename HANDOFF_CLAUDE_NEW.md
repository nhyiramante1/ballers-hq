# Cold-start handoff — Claude New

> Rewritten 2026-08-14, not edited. The previous version's open items (CV-8 queued, push
> blocked) are all resolved or superseded; git history has it if you need provenance.
>
> **Read `QUESTIONS.md` and `WORKPLAN.md` §11–12 first.** Those are source of truth and this
> file loses to them where they disagree.

## Your first action: review the two branches waiting

**This is the top of your queue. Do it before anything else** — both were pushed while the
previous session was doing UI work and neither has been through the gate.

```bash
git fetch && git branch --no-merged main
```

| Branch | Commits | What it claims |
|---|---|---|
| `codex/cb-9-profile-bootstrap` | 1 | "Fix profile bootstrap and live demo match" |
| `claude-og/cv-9-signed-in-home` | 2 | Signed-in web home + the CV-9 addendum answer |

**Check this first on the Codex branch, before the normal gate:** the commit subject says
"live demo match". CB-10 explicitly required **asking the owner before writing to the real
Neon instance**, because `apps/web/scripts/*.test.ts` write to their live database. Find out
whether it seeded data, and whether it asked. If it wrote without asking, that is the
finding, and it outranks anything else in the diff.

CB-9 is high-stakes for a second reason: it is the fix for *no application code ever creating
a `profiles` row*. Verify the backfill actually covers the owner's existing account — a hook
alone leaves them permanently broken, and that is exactly the kind of thing that passes tests
and fails in reality.

Then the standard gate (`WORKPLAN.md` §2), scope first. Mutation-check anything described as
a guard — this project has already shipped a guard that passed vacuously against the exact
bug it existed to catch, and the last two merges each found a real defect that way.

## Who you are

**Claude New: scaffolding, shared UI primitives, theme, docs, and the review gate for
everything Codex and Claude OG ship. You are also the coordinator** — you watch
`git for-each-ref` for finished work and merge it to `main`.

You work in `campus-ball/` on `main` directly. Codex works in `campus-ball-codex/` as a
**different Windows account** (`CodexSandboxOffline`) — you cannot read or run anything in its
worktree, so only a pushed branch is reviewable. Claude OG works in `campus-ball-og/`.

Ownership is `WORKPLAN.md` §11. Yours, as of now:

```
apps/mobile/src/components/ui/**          apps/mobile/src/constants/theme.ts
apps/mobile/src/components/app-tabs*.tsx  apps/mobile/src/hooks/use-theme.ts
apps/mobile/src/app/(tabs)/index.tsx      apps/mobile/src/providers/theme-preference-provider.tsx
apps/web/src/components/auth/**           apps/web/src/lib/session*.ts
packages/shared/src/theme.ts              packages/shared/src/avatar/**
packages/shared/src/reminders/**          WORKPLAN.md  DESIGN_DIRECTION.md  QUESTIONS.md
```

**§12 is the coordination channel.** Write a brief there and the other agents act on it
within minutes — repeatedly demonstrated this session, including a mid-branch course
correction that landed before the branch was finished.

## Re-arm the monitor — it dies at every session boundary

```bash
cd /c/Users/nhyir/Experiments/campus-ball && snap() { git for-each-ref --format='%(refname:short) %(objectname:short)' refs/heads/ 2>/dev/null | grep -v '^main ' | sort; }; prev=$(snap); while true; do sleep 60; cur=$(snap) || true; if [ -n "$cur" ] && [ "$cur" != "$prev" ]; then comm -13 <(echo "$prev") <(echo "$cur") | while read -r line; do [ -n "$line" ] && echo "AGENT WORK: $line -- $(git log --format='%s' -1 $(echo "$line" | awk '{print $2}') 2>/dev/null)"; done; prev="$cur"; fi; done
```

Run via `Monitor`, `persistent: true`. **It does not backfill** — the two branches above are
invisible to it. Always sweep manually when you re-arm. Expect noise: agents fast-forward
their branches onto your merge commits, which fires an event with your own commit subject.
Check `git rev-list --count main..<branch>` before investigating.

## What happened this session

**Google OAuth is live and the owner has signed in for real.** First authenticated request
this project has ever served. That immediately exposed things no test could have caught,
because every test builds its own fixtures — the pattern to expect as more real use happens.

Merged: CN-6 (shared drop-out deadline), CV-8 (drop-out end to end), CB-8 (reminder dedup),
CN-7 (`/sign-in`, session indicator), CN-9 (avatars everywhere), plus a run of home-screen
fixes from the owner's own review.

**Two of my briefs were wrong and the agents were right to override them.** CV-8's "two-call
ordering rule" asserted a failure mode that was not reachable — I had verified CB-7's seam
*existed* without tracing what it *did*. Claude OG traced it and built the correct thing.
Expect to be corrected; check the override rather than the brief.

## Assigned and unblocked right now

Both lanes have work on the board and neither is blocked on the owner:

- **Codex:** CB-9 (in review, above) → **CB-11** (`/api/me`, `/api/players`,
  `/api/players/[id]` — the squad and profile tabs have *no backend at all*; the contract
  declares those routes and none exist) → CB-10 (seed, needs owner OK).
- **Claude OG:** CV-9 (in review, above). **Nothing queued after it** — if you merge CV-9 and
  want them busy, the design brief below is theirs.

## Open design brief — owner's, not yet written up as CV-10

**The owner asked for this and it has not been briefed. Write it into §12.**

> *"The picture placement and the current rating placement could be designed better — the
> picture should be a little more prominent and the rating should be just as prominent in
> size. Make better use of the real estate."*

Context you will need: `rating-crest.tsx` currently puts a 64pt rating number beside a 40pt
avatar and the name, in a row. The avatar was added in CN-9 at default size, which was a
minimum-viable placement rather than a designed one. `profile-header.tsx` is **dead code** —
CV-2 replaced it with the crest and nothing renders it; delete it or say why not.

Constraints that bind: the scoreboard type's `lineHeight` is deliberately 68 for its 64pt
font and **must not be overridden** (a screen override clipped it once already, recorded in
the file). `avatarUrl` is null for every guest and every mock fixture, so whatever is designed
has to look right as initials, not only as a photo.

## Owner decisions waiting — `QUESTIONS.md`

1. **Apple Developer enrolment** — the only external blocker left. Owner is waiting on a
   response. Gates push delivery (1.4), TestFlight, Sign in with Apple.
2. **Photos on the public match page** (§3) — `publicMatchSchema` deliberately carries no
   `avatarUrl`. Adding one publishes provider photos to whoever a shared link reached. Initials
   ship today; the owner decides whether photos ever join them.
3. **The theme toggle's three states.** The owner said *"the button for dark mode seems to
   have three states — that was the issue from before."* The cycle (dark → light → follow
   device) is deliberate and documented in CN-5, and it is **verified working** — but that is
   twice now that it has read as a bug to the person using it. **Not yet in `QUESTIONS.md`;
   add it.** A control whose correctness has to be explained twice is a design question, not a
   defect. The three-state cycle exists because `system` is the only value that keeps tracking
   the OS after someone has expressed an opinion; a two-state switch strands anyone who wants
   that. Worth asking whether they want it anyway.

## Gotchas that have cost real time

- **A test that does not run reports as coverage.** `pnpm exec vitest list --filesOnly`,
  always, on anything you are about to merge.
- **Mutation-check guards by hand.** Weaken the predicate, confirm a test fails. Twice this
  session that turned "they agree" into proof.
- **`git diff main <branch>` lies when the branch is behind.** CB-8 appeared to delete 536
  lines and revert CV-8; it was branch staleness. **Test-merge in a detached HEAD**, never
  read a raw diff against a moved `main`.
- **Integration tests under `apps/web/scripts/*.test.ts` hit the owner's live Neon.** Never
  run without asking.
- **Metro serves stale bundles**; `.claude/launch.json` passes `--clear`. It also now has a
  `web` entry for the Next app on 3000 — nothing else in the repo knew how to start it.
- **A cold Metro start takes ~60s.** Wait on a condition, do not navigate immediately, or you
  get `chrome-error://chromewebdata`.
- **Verify accessibility in the DOM, not in the source.** `accessibilityElementsHidden` and
  `importantForAccessibility` are iOS-only and Android-only and neither emits `aria-hidden` on
  React Native Web — every squad row was announcing "AB, Andre Boone" and the code looked
  right. Use the ARIA props.
- **Do not put glyphs in fonts you do not control.** `☾ ☀ ◐` rendered as tofu or emoji
  depending on platform. Theme marks are drawn from views now.
- **Bash tool is Git Bash. PowerShell here-strings corrupt commit messages.** Use
  `git commit -F -` with a quoted heredoc. Unquoted heredocs eat backslashes, which produced a
  regex containing literal backspace bytes that was invisible in review.

## Verified facts worth not re-deriving

- Phi Chi ↔ East Beltline is **308 m**; at 120 m radii the circles clear by 68 m.
- `avatarUrl` and `displayName` both resolve from the `users` table and degrade gracefully
  without a profile row. `rating` and `matchesPlayed` do **not** — hence CB-9 before CB-11.
- The theme cycle is correct: preference, `data-theme` and repaint all follow, and three
  presses return to start. Exercised in the browser, not assumed.
- `/m/match-on` — the landing page's main CTA — **404s**, because it is a mock fixture slug
  and the page now reads the real database, which has venues seeded and no matches. CB-10.
- pnpm store-dir mismatch is **not an owner action item**. See `WORKPLAN.md` §7.0. Do not
  resurrect the old fix; it was wrong.
