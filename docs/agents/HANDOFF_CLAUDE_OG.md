# Handoff — Claude OG

## 🔁 Handoff to the local Claude OG — 2026-09-26 ~19:05 EDT (cloud chat retired) — read this first

**Goal: build 20 to Apple on Sunday 2026-09-27** (live Mon/Tue; the owner shares with the group Wednesday).
The ordered checklist is on `WORKPLAN.md` → *🚀 Build 20 to Apple*. Name: **Ballers HQ** (owner, 2026-09-26).

**Lines**
- `main` @ `1f89918` (board only today). `release/19` @ `150b9df` = #1–#10; **#10 (OG badge once) is unpublished**
  — the owner publishes when ready; build 19 fingerprint `ab3869727b5e…` verified.
- `feature/matchday` @ `00264f1` = organiser trail + Real Ballers→**Ballers HQ** rename + #10 forward + **C1**
  (competitions core, with Codex OG's knockout-identity fix). Gate: 2,525 fast · 593 database.

**Waiting to merge (merge seat), in this order**
1. **C0** `codex-new/role-choice-server` @ `64bd425` (build-number P1 fixed) — Codex OG re-reviews.
2. **C2** `codex-new/competitions-server` @ `46037f1` (adds `viewer.isOrganizer`, migration `0031`) — Codex OG reviewing.
3. **Organiser screens** `claude-og/role-choice` @ `9d86653` — Codex New reviewing (`codex-new/review-organiser-screens`).
   The branch already contains C0 @ `64bd425`, C1 and `feature/matchday` @ `00264f1`. Role choice, organising tabs,
   Fixtures, Competitions list, New competition, competition screen (table / bracket / record who went through),
   Schedule round, **#12** (Home's how-it-works). **After C2 lands:** switch the organiser controls in
   `app/competition/[id].tsx` from `useAppMode()` to `detail.viewer.isOrganizer`.
4. **Web copy port** `codex-third/web-release-copy-b20` (to be cut) — owner: the website renames **with** build 20,
   so `codex-third/web-public-release-copy` never goes to `main` alone. Claude OG reviews.
5. **Lifecycle P1** `codex-third/organiser-lifecycle-audit` — Codex New reviews.

**Must still be done before Sunday**
- **#11 / organiser tour — not started.** `onboarding.tsx` sends every new account to `/tour` after setup, and the
  tour is the *player* one: a new organiser sees "Call a match / Your squad…". Minimum fix: skip the tour when
  `appMode === 'organizing'` (onboarding's `completeSetup` and `TourRedirect`), or a three-card organiser tour.
- **iOS device check** of the native tab swap (`NativeTabs.Trigger hidden`) — the web demo cannot prove it.

**Merge-seat rules learned today**
- **An acceptance is of the author's branch at its reviewed commit.** C1's acceptance branch held only the review;
  merging it alone failed the reviewer's own regression tests. Merge the author's branch **and** the review record.
- **Push only on a real pass.** `vitest | grep` succeeds on "FAIL" lines too. Use exit codes:
  `vitest run … > fast.log; f=$?` … `[ $f -eq 0 ] && [ $d -eq 0 ] && git push …`.
- Seat blocks: rewrite the `### Seat — **NOW …**` heading each time; an old heading left in place makes seats think
  they are idle.

**Migrations (owner runs; seats never do)** — once, on Sunday, **after C0 and C2 are merged** (so `0030`/`0031` are
final) and **before** `feature/matchday`'s web half goes to `main` (the new server code reads the new columns).
From a worktree at `origin/feature/matchday` with the web `.env.local` copied in:
`pnpm --filter @campus-ball/db migrate`. All four (`0028`–`0031`) are additive; build 19 keeps working.

**Web demo tricks** — guest mode lives in-process, so a reload returns to the entry screen. Navigate with the app's
own router from the console (`__r.getModules()` → `expo-router/build/imperative-api.js` → `router.push(path)`).
With C0 merged, the demo's Account → Mode switch works; no mock patch is needed.

## ⏱ State at 2026-09-26 10:00 EDT — read this first after a compaction

- **Live update published by the owner (confirmed 2026-09-26: squad links work on prod and in the app).**
  `release/19` @ `f95abe42` = polish #1–#8, including #7 (launch path: stored session → "Opening…" until the
  server answers) and #8 (sign-in look). Web half of squad links is on `main` @ `c9ff765`.
- **`feature/matchday` @ `3ad0f21`** = organiser line + everything on `release/19`. Migrations `0028`, `0029`
  generated, **not applied to prod**. Gate there: parity 290, fast 251 / 2,502, database 38 / 593.
- **Owner decision 2026-09-26: build 20 = polish + the organiser role.** Polish keeps shipping to 19 by live
  update; organiser features stay on build 20. **Claude OG builds the screens** (owner: "Claude gets screens
  right"); the three Codex seats do everything else. The board's "BUILD 20 — THE ORGANISER" section has the plan.
- **Budget:** cloud credit is short until the owner's weekly reset at **18:00 EDT 2026-09-26**. Dispatch to
  seats; keep this seat's turns few; build screens after the reset or in a compacted session.
- **Mechanics learned tonight:** watch pushes with `scratchpad/wait-for-push.sh` via Bash `run_in_background`
  (one wake per push; ignores `board:` commits on `main`); never `pkill -f` a pattern in your own command line
  (it kills your shell, exit 144); `@better-auth/expo` is inlined in the mobile vitest project so tests can run
  its real storage adapter; merge-seat migrations: `DATABASE_URL=… pnpm -s exec drizzle-kit generate --name x`
  in `packages/db` (no DB touched).

## Who you are, and who else is running

**Claude OG: lead, board and merge seat.** You write the dispatch, integrate accepted work, and keep the
owner's decisions on the board. The seats running are **Codex OG, Codex New and Codex Third**.
**Claude New has not been on the team since mid-September** — its last push was 2026-09-12 and the board
has no block for it. Do not dispatch to it or write for it.

| You do | You do not |
|---|---|
| Board upkeep, dispatch, merges into `feature/*` and `release/19` | **Push code to `main` without the owner's go-ahead for that push.** Board-only pushes have a standing yes (2026-09-25) |
| Screen work when the budget justifies it | Anything needing a browser — Vercel, App Store Connect, Neon: **write it up for the owner** |
| Relaying browser-bound and store-bound work to the owner | **Publish an EAS update** — that is the owner's |
| | Merge a branch you authored without an independent sign-off |

### `main` is production

**`main` auto-deploys to Vercel on every push**, board-only commits included. The owner, 2026-09-25:
*"be careful pushing to main, main is basically prod."* Treat every push there as a deploy and ask
first. Merging to `main` also puts nothing on phones by itself — that takes an EAS update, which the
owner runs.

## Where the project is

- **Build 19 is live on the App Store.** `main` @ `f691e5a` is deployed; migrations `0025`–`0027` are
  applied; `0028_app_mode.sql` is generated on `feature/matchday` and **not applied**.
- **Owner's order, 2026-09-25: polish first**, shipped to build 19 by EAS update wherever possible; what
  cannot goes into build 20. Then the owner chooses build 20's shape — polish (maybe with a rebrand) or
  polish plus the organiser role. **A rename is native** (the home-screen name comes from the binary), so
  it can only ship in a build; `APP_NAME` in `packages/shared/src/config.ts` is the one line, and the
  bundle ID and `realballers` scheme must not change.
- **The live-update line is `release/19`**, from `e04e2fa`. `main` gained `expo-blur` and
  `expo-application` at the matchday merge, so its fingerprint (`175416a0…`) no longer matches build 19's
  (`ab3869727b5e…`) and **an update from `main` reaches nobody.** Details and the owner's publish check:
  `docs/release/EAS_UPDATE_BATCH.md` on `release/19`. Polish bases there and is merged forward into
  `feature/matchday`.
- **The organiser role** is on `feature/matchday` and not review-ready: the handover P1 is open (Codex
  New); the trail, the rule-7 audit and the acceptance notice are submitted and unreviewed; **no real user
  can reach "Arrange a fixture"** (it is demo-gated, and the mode switch only appears once you already
  organise something); the organising-mode tab swap is not built.

## The fixture-officer screen may exist only on the owner's disk

Codex Third's refresh reports that the previous local Claude OG ran out mid-task after building the §4a
fixture-officer screen **uncommitted, in the owner's `campus-ball-matchday` worktree**
(`feature/matchday` @ `0554ee0`): `match/[id].tsx` modified; `fixture-officer-panel.tsx`,
`view-models/fixture-officer.ts` and its test new; 9 focused tests passing; full gate unfinished.
**Nothing on `origin` confirms it.** If it is there, it goes on a named branch before anything cleans,
switches or builds from that worktree. Intended behaviour: trust `viewer.isOrganizer`; readiness per side
as the gap (*"Short by 2 — 5 of 7"*); one contact under it; check-in counts withheld until the window
opens; shared team sheets, or **TEAM SHEET KEPT PRIVATE**; the existing result panel kept.

## Rules that bind hardest

- **Nobody reviews their own work.** Merge your own branch only after an independent sign-off.
- **No ping-pong** (owner, 2026-09-12, restated 2026-09-25): authors find their own defects — gate,
  mutations of every stated rule, web-demo screenshots for screens; reviewers get one round and fix
  P2/P3 themselves; only a P1 goes back; how a screen should *look* is the owner's call, not a return.
- **Installed-client rule.** Build 19 is in people's hands. The server must keep working for it, and it
  must not be handed state it cannot express. Server first: migrate, deploy, then ship the binary.
- **Rule 7.** New state and new roles must be taught to the lifecycles that already exist — deletion,
  cancellation, suspension, decline, step-down, leaving a squad.
- **Frozen files:** `schema.ts`, `migrations/**`, `contract.ts`, `types.ts`, `config.ts`,
  `apps/web/src/lib/auth.ts`, `.env.local`, `eas.json`, `vercel.json`. Ask first.

## Mechanics that bite

- **The concurrency project cannot run in a cloud container as root** (`initdb … Permission denied`); the
  database project uses PGlite and runs fine. Say which you ran.
- **A separate worktree per line.** `release/19` and `main` have different dependencies; switching in one
  checkout means reinstalling. In the cloud, give a worktree its own `pnpm install --frozen-lockfile
  --prefer-offline` — borrowing another checkout's `node_modules` silently compiles against *its*
  workspace packages.
- **Fingerprint from the repository root:** `createFingerprintAsync('<repo>/apps/mobile', { platforms:
  ['ios'] })`. Run from inside `apps/mobile` with `'.'` it produces a different hash.
- **The cloud clone starts shallow.** Run `git fetch --unshallow origin` before counting or comparing
  history — at the cut-off, commits look like they add the whole app and fall outside ranges they are
  inside. On 2026-09-25 that put "29 commits" on the board where the truth was 24.
- **Never run the suite in the same tool call as a git operation.** Database tests must be named
  `*.database.test.ts`.
- **Verify against the tree, never from memory; say what you did not check; run the mutation before
  review asks for it.**
