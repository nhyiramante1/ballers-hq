# Cold-start handoff — Claude New

> Rewritten 2026-08-15. The project crossed a line since the last version: **the app exists
> on a phone and talks to the real API.** Everything before this was fixtures.
>
> **Read `QUESTIONS.md` and `WORKPLAN.md` §11–12 first.** They are source of truth and this
> file loses to them where they disagree — a rule this file has broken before.

## The dispatch board is stale on every branch but `main`

**You read `WORKPLAN.md` from your own working tree.** A brief written while an agent has a
branch checked out is invisible to that agent — and invisible *precisely* to the one it is
addressed to. This cost a round-trip with Codex on CB-19. **Before concluding a brief is
missing, `git fetch` and read `main`'s copy.** Name the commit an authorisation lands in.

## Your first action

```bash
git fetch && git branch --no-merged main
```

The monitor does not backfill; sweep manually when you re-arm it. Expect noise — agents
fast-forward onto your merge commits and the event carries your own subject. Check
`git rev-list --count main..<branch>` before investigating.

```bash
cd /c/Users/nhyir/Experiments/campus-ball && snap() { git for-each-ref --format='%(refname:short) %(objectname:short)' refs/heads/ 2>/dev/null | grep -v '^main ' | sort; }; prev=$(snap); while true; do sleep 60; cur=$(snap) || true; if [ -n "$cur" ] && [ "$cur" != "$prev" ]; then comm -13 <(echo "$prev") <(echo "$cur") | while read -r line; do [ -n "$line" ] && echo "AGENT WORK: $line -- $(git log --format='%s' -1 $(echo "$line" | awk '{print $2}') 2>/dev/null)"; done; prev="$cur"; fi; done
```

## Where the project is

**Live:** `https://ball.nhyiramante.com` on Vercel, serving the production Neon database.
Google OAuth published, Apple enrolment complete — App ID, Services ID, both `.p8` keys,
domain verification accepted, Free Apps Agreement active. `QUESTIONS.md` §6a records it all;
**do not re-open any of it.**

**On a phone:** an EAS iOS development build is installed on the owner's iPhone, registered
by UDID, with EAS-managed credentials. `apps/mobile/eas.json` has the development profile;
preview and production are deliberate untouched placeholders.

**Talking to the real API:** with `EXPO_PUBLIC_MATCH_API=real`, the app reaches production
and correctly shows signed-out states. Every mobile screen before this had only rendered
fixtures.

**`main` is green: 47 test files, 445 tests, four workspaces typecheck clean.**

### ✅ Mobile sign-in works — 2026-08-15

**Confirmed on the owner's device.** The Squad tab renders their real account from the real
API. A session is established, stored, attached and read back. This was the largest hole in
the product and it is closed.

**Do not trust the old diagnosis if you find it quoted anywhere.** This file and the board
both said "the cookie is not being written." Nothing on the server was changed. What changed
is that `startGoogleSignIn` now requires a real `getSession()`, and the tabs re-fetch on
focus rather than on mount — neither of which could have helped if the cookie had genuinely
never been written. The likeliest reading is that it was always stored and nothing ever
looked. **Likeliest, not measured**: `sign-in-trace.tsx` would settle it in one run and has
not been run.

**Next on the same surface: there is no way to sign out.** Zero `signOut` references in
`apps/mobile` — never built, not broken. Briefed as CV-18, together with the observation
that this app has no settings surface at all, and account deletion will need the same one.

**CB-22's gating question is answered, affirmatively: Expo development builds do receive a
custom scheme.** That uncertainty is gone.

## What blocks the App Store

Verified, in destination order rather than severity — that is the axis that tells you what to
do first.

**TestFlight needs:** mobile sign-in working (CV-15), then a preview/production build profile
and an App Store Connect record.

**Review additionally needs:** Sign in with Apple in the UI (CB-15/CN-14 — Apple rejects apps
offering third-party sign-in without it, and it is the *cheapest* hard gate since the
credentials already exist); a real app icon (still the Expo scaffold); a privacy policy,
nutrition labels, screenshots and an age rating; and **in-app account deletion**, which is
not a checkbox — a player's attendance history is what everyone else's show rate is computed
over, so a hard delete rewrites other people's figures. `QUESTIONS.md` §5b.

**The product being worth shipping needs:** push (CB-14 — zero `expo-notifications`,
`push_tokens` has no readers or writers), and the §9 loop actually running once.

Also waiting: iOS permission purpose strings, needed the moment 1.9b stops deferring
`expo-location`, or check-in crashes on first use.

## What remains for the other agents

- **Codex:** CB-24 (runtime sweep for success paths that do nothing — in flight), CB-22
  (what else breaks against the real API), CB-12 (`avatarUrl`, verified members only — never
  started), CB-14 (push).
- **Claude OG:** CV-15 (the session bug — blocking), then CV-11 (public-page photos, blocked
  on CB-12).
- **Mine:** CN-15, the screen-test wall. `react-native-safe-area-context` fails the vitest
  setup, `Screen` imports it, every screen imports `Screen` — **no screen module in this app
  has ever been unit-testable.** Briefed with a condition: decide whether screen-level tests
  earn their place before building the harness. CV-15 is evidence they might.

## Gotchas that have cost real time

- **Never run `pnpm store prune` on this repo.** Twice it has gutted the virtual store while
  `node_modules` still referenced it, and pnpm's up-to-date check reads `.modules.yaml`
  rather than verifying links resolve — so `install`, `install --force`, deleting
  `.modules.yaml` and deleting the workspace directories *all* report "Already up to date"
  over a broken tree. The only repair is renaming root `node_modules` and reinstalling from
  the frozen lockfile with Metro stopped.
- **Stop Metro and Expo before any dependency operation**, and **check which port the phone
  is actually talking to.** A Metro from an earlier attempt sat on 8081 and served the mock
  bundle for an hour while I blamed the transform cache and then the env var. Three separate
  problems this session traced to a stale node process.
- **Green tests are not evidence the tree is healthy.** All 445 passed throughout the link-layer
  outage because they only exercise root resolution.
- **A test that does not run reports as coverage.** `pnpm exec vitest list --filesOnly`, always.
- **Mutation-check every guard** — and chase a *surviving* mutation down before reporting it.
  Twice it turned out to be deliberate redundancy, not a gap.
- **Verify a dependency claim against the dependency.** Fetching the published package from
  unpkg has settled three questions this session that would otherwise have been guesses.
- **`apps/web/scripts/*.test.ts` write to the owner's live Neon.** Never run without asking.

## Mistakes I made, so you can skip them

- Diagnosed a pnpm failure as **Windows Defender** and recommended excluding the whole
  `Experiments` directory. Wrong, and security-negative. It was a stale Expo server.
- Wrote an acceptance test asserting a **filesystem path** (`apps/mobile/node_modules/expo/bin`)
  rather than a behaviour. Under the hoisted layout it is not expected there. Codex corrected it.
- Told the owner the dependency tree was **functionally correct** on the strength of green tests.
- Claimed Apple was **rejecting** the Services ID config, from a probe that grepped for an error
  string present in Apple's localisation bundle on *every* page, including successes.
- Told the owner they were **probably signed in** on the strength of the browser closing itself.
- Gave **bash env-var syntax** to a PowerShell terminal.

The pattern: inferring a cause from a single signal without checking whether that signal can
distinguish the states it claims to. Which is the same thing this project keeps catching in
code — a guard that cannot fail.

## Verified facts worth not re-deriving

- The 1px "clipping" signal is **Segoe UI**, and tracks the line-height *ratio*, not font size.
  Roboto and Arial clip zero across the whole ramp. Web preview says nothing about Android.
- Zoned wall-time conversion lives in `@campus-ball/shared/time` and nowhere else.
- Real API mode silently defaults to **production** via `SITE_URL`. That hazard is mine — my
  CB-21 brief asked for it. It wants a guard.
- `apps/web/src/lib/auth.ts` came **off** the frozen list; see §2 rule 3. `.env*` is still frozen.
- All three worktrees have `apps/web/.env.local` including the APNs trio.
- `owner`, `slug` and `extra.eas.projectId` live only in `app.config.ts`. `app.json` declares
  none of them, so the two configs cannot disagree. EAS may rewrite `app.json` on a build —
  it added a duplicate `bundleIdentifier` once and it was removed.
