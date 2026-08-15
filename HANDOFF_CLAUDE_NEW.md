# Cold-start handoff — Claude New

> Rewritten 2026-08-14 evening. The previous version opened with a review queue that is
> long since merged; git history has it.
>
> **Read `QUESTIONS.md` and `WORKPLAN.md` §11–12 first.** Those are source of truth and this
> file loses to them where they disagree — a rule this file has already broken once, by
> claiming CV-10 was unbriefed when the same session's own commit had briefed it.

## The dispatch board is stale on every branch but `main`

**You read `WORKPLAN.md` from your own working tree.** A brief written while an agent has a
branch checked out is invisible to that agent — and invisible *precisely* to the one it is
addressed to, because that is the agent sitting on a branch waiting for it.

This cost a round-trip with Codex on CB-19: it correctly stopped and asked for a frozen-file
exception, I authorised it and pushed, and it reported the authorisation still missing —
accurately, from where it stood, three commits behind. **Before concluding a brief is
missing, `git fetch` and read `main`'s copy.** When you write an authorisation, name the
commit it lands in.

## Your first action

```bash
git fetch && git branch --no-merged main
```

The monitor does not backfill, so sweep manually when you re-arm it. Expect noise: agents
fast-forward onto your merge commits and the event carries your own subject line. Check
`git rev-list --count main..<branch>` before investigating anything.

Re-arm the monitor (it dies at every session boundary):

```bash
cd /c/Users/nhyir/Experiments/campus-ball && snap() { git for-each-ref --format='%(refname:short) %(objectname:short)' refs/heads/ 2>/dev/null | grep -v '^main ' | sort; }; prev=$(snap); while true; do sleep 60; cur=$(snap) || true; if [ -n "$cur" ] && [ "$cur" != "$prev" ]; then comm -13 <(echo "$prev") <(echo "$cur") | while read -r line; do [ -n "$line" ] && echo "AGENT WORK: $line -- $(git log --format='%s' -1 $(echo "$line" | awk '{print $2}') 2>/dev/null)"; done; prev="$cur"; fi; done
```

## Where the project actually is

**The web app is live at `https://ball.nhyiramante.com`, serving the production database.**
Vercel, Cloudflare CNAME, Google OAuth published, Apple enrolment complete with App ID,
Services ID, both `.p8` keys and domain verification accepted. That is all done; do not
re-open it. `QUESTIONS.md` §6a records it so nobody asks again.

**Mobile can now authenticate and every tab has a real backend** — CB-19 (sessions), CV-13
(the screen), CB-20 (`/api/me`, `/api/players`, `/api/players/[id]`). Before today every
mobile screen had only ever rendered fixtures.

**`main` is green: 47 test files, 445 tests, four workspaces typecheck clean.**

### The one sentence that matters

**The MVP loop in §9 has never run once.** Mobile has never been compiled for a device,
never talked to the real API with a real session, and the product's central promise —
automated notifications so nobody posts in the group chat — does not exist in any form.

## What blocks the App Store

An assessment landed from another agent and it is accurate. Reproduced with two additions
and one reframe.

1. **No way to build an iOS binary.** No `eas.json` anywhere; nothing has ever been
   compiled. Also blocks testing mobile sign-in, since Expo Go generally cannot receive the
   `realballers://` OAuth return — the question CB-22 is answering now.
2. **Push does not exist.** Zero `expo-notifications`; `push_tokens` is in the schema with
   no readers or writers. §9 steps 3 and 4 cannot happen without it.
3. **Sign in with Apple is not in any UI.** CV-13 ships Google only, and Apple rejects apps
   offering third-party sign-in without it. Credentials exist; the button does not.
4. **The app icon is the Expo scaffold** — `expo-logo.png` and friends.
5. **No privacy policy**, and no nutrition labels, screenshots or age rating.
6. **No App Store Connect record**, which is where territory availability lives, so the EU
   trader question is still unresolved.

**Addition — account deletion, and it is not a checkbox.** Apple requires any app supporting
account creation to offer in-app account deletion. Nothing in this repo deletes an account.
It is worse than an endpoint: a player's attendance history is what *other people's* show
rates are computed over, so a hard delete silently corrupts everyone else's reliability
figures. Anonymise-in-place is almost certainly the right answer, and that is a product
decision the owner has not been asked. Raise it before someone builds a `DELETE` route.

**Addition — iOS permission purpose strings.** Not needed today because brief 1.9b defers
`expo-location`, but the moment check-in uses real device location the build needs
`NSLocationWhenInUseUsageDescription` or it crashes on first request. It is build config,
which is the same file item 1 creates — cheaper to get right then than to rediscover later.

**The reframe.** Severity is the wrong axis; destination is the right one.
*TestFlight* needs 1 only. *Review* adds 3, 4, 5, 6 and account deletion. *The product being
worth shipping* needs 2 and the loop actually running. Item 3 is the cheapest hard gate on
the list — credentials exist, it is a provider config and a button — while item 2 is the
most expensive and is not needed for TestFlight at all. Sequence accordingly.

## Next best steps, in order

1. **An EAS development build.** Highest leverage by a distance: it unblocks testing mobile
   sign-in, is the prerequisite for TestFlight, and converts "every screen has only ever
   shown fixtures" into something checkable. **Needs owner decisions** — their Expo account,
   development vs preview profile, and the Apple IDs of whoever tests.
2. **CB-22's answer first if it is still open.** Whether Expo Go can receive the custom
   scheme decides whether step 1 is merely next or is *required* before anything else on
   mobile can be verified.
3. **CB-15 / CN-14, Sign in with Apple.** Small, and a hard review gate.
4. **CB-14, push.** Expensive, not needed for TestFlight, and the thing the product exists
   for. The APNs key and env fields are ready; the device half needs `expo-notifications`
   and a dev build, so it follows step 1 naturally.

## What remains for the other agents

- **Codex:** CB-22 (the CB-21 investigation, reopened because the code landed and the
  discovery did not), CB-12 (`avatarUrl` on the public schema, verified members only — never
  started), then CB-14.
- **Claude OG:** CV-11 (public-page photos) is blocked on CB-12 and that is their only
  queued work. They will go idle. CV-14 would naturally be the Sign in with Apple button,
  paired with CN-14.
- **Mine:** CN-15, the screen-test wall — `react-native-safe-area-context` fails the vitest
  setup, `Screen` imports it, every screen imports `Screen`, so **no screen module in this
  app has ever been unit-testable.** Briefed with a condition: decide whether screen-level
  rendering tests earn their place before building the harness, because the view-model
  extraction that wall forced is genuinely good.

## Gotchas that have cost real time

- **Stop Metro and Expo before any pnpm store prune or dependency rebuild.** A stale Expo
  server on 8081 held files in the hoisted `node_modules` for a full day and produced
  `styled-jsx_tmp_*` and `sharp_tmp_*` ENOENT errors that look nothing like their cause.
  **I misdiagnosed this as Windows Defender and recommended a broad exclusion for
  `C:\Users\nhyir\Experiments`** — wrong, and a security-negative suggestion. If that
  exclusion is still in place it should come out. The hoisted layout is deliberate for React
  Native.
- **Do not run `pnpm install; pnpm typecheck`.** The semicolon runs typecheck even when the
  install failed, which reads as a passing check over a broken tree.
- **A test that does not run reports as coverage.** `pnpm exec vitest list --filesOnly`
  always. CB-17 landed 65 lines of tests in `apps/web/scripts/`, which the web project does
  not collect, over the most security-sensitive code in the repo.
- **Mutation-check every guard.** Weaken the predicate, confirm a test fails. This has found
  real gaps repeatedly — and twice found *redundancy* that looked like a gap, so chase a
  surviving mutation down before reporting it.
- **Verify a dependency claim against the dependency.** CB-19's storage key was an
  assumption about a library's internals that would have failed silently; fetching the
  published package settled it in two minutes.
- **`git diff main <branch>` lies when the branch is behind.** Test-merge in a detached HEAD.
- **`apps/web/scripts/*.test.ts` write to the owner's live Neon.** Never run without asking.
  `generate-apple-client-secret.ts` is the exception — it touches no database.

## Verified facts worth not re-deriving

- The 1px "clipping" signal is **Segoe UI**, the Windows fallback, and tracks the
  line-height *ratio* rather than font size. Roboto and Arial clip zero across the entire
  type ramp. Measuring it in the web preview says nothing about Android.
- Zoned wall-time conversion lives in `@campus-ball/shared/time` and nowhere else. It was
  written three times in one day before that; do not write a fourth.
- Real API mode now silently defaults to production via `SITE_URL`. **That hazard is mine,
  not Codex's** — my CB-21 brief asked for it. An agent setting `EXPO_PUBLIC_MATCH_API=real`
  writes to the owner's real database without being asked. It wants a guard.
- `apps/web/src/lib/auth.ts` came *off* the frozen list on 2026-08-14. See §2 rule 3 for the
  rule that replaced it. `.env*` is still frozen.
- All three worktrees have `apps/web/.env.local`, including the APNs trio. Every agent can
  run the authenticated web app.
