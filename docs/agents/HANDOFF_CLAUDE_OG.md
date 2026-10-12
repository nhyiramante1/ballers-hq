# Handoff — Claude OG

## 🔁 After compaction — Mon 2026-10-12 ~19:15 EDT — read this first

**Role.** Claude OG = lead, board and merge seat for calvin-ballers (Ballers HQ). Drive Codex OG, Codex New, Codex Third through
`WORKPLAN.md` (sections "Round 3 — Mon 2026-10-12" and the queued feature sections near the top) **and** the owner's local kanban
(`mcp__board__*`; Codex Third reads only its kanban queue, so every seat task needs a card with `who` set and column Today/This
week). **The owner alone:** gives the go for any `main` push, applies migrations, publishes EAS updates, runs production writes
(the permission system blocks Claude OG from running them; prepare a dry-run script, then give the owner the PowerShell line).
Seats stop after each task: a queued card is not work in progress; say "idle, waiting for your start".

**Where Claude OG works.** Board edits: `campus-ball-og-board` (`main`; `git fetch` + `git merge --ff-only origin/main`, plain
`git pull` sometimes refuses). Merges and gates: `campus-ball-how-i-built-this` (junctioned deps; works for fast/db/typecheck) or
`campus-ball-live` (real install; the only place the runtime fingerprint resolves correctly). Never switch branches in a folder while
a background gate runs there. Clear `apps/web/.next/dev/types` before typecheck after switching branches (stale route types).
Owner commands: Windows PowerShell only. Push monitor: `scratchpad/watch-origin.sh` via the Monitor tool (30-min re-arm); pause it
when every seat is idle.

### Lines and what is live
- **`main` @ `d2ac21a`** (+ board commits): web app at `ball.nhyiramante.com/app` with the whole wide layout (option B: top bar +
  context column at ≥1024 px): Home, match, Squad, Profile, organiser, player card, rating; home page #146 (aurora background, light/
  dark switch, deep-dive capture in both themes); squad member search; fresh web accounts can choose a role; link survives sign-in.
  **`main` resolves to runtime `78f18b0c…`** because the official `SUPPORT_EMAIL` changed on `main` only (Oct 1): expected; check
  the runtime on `feature/matchday`, never on a `main` candidate. The iPhone app still shows the old support email (build 21).
- **`feature/matchday` @ `9d25237`**, runtime `0b4273df…` (build 20). **EAS production `47c15883` built from `9d25237`** (owner,
  Mon 14:25; verified with `update:view <group> --json` → `gitCommitHash`). Publishes come from `campus-ball-merge-b20`; its
  `.gitignore` once had a duplicate `.vercel` line that silently blocked the checkout (the share fix shipped from the wrong commit):
  every publish block includes `git rev-parse --short HEAD` with the expected value.
- **Prod data fix (owner ran it, verified):** Jama Black Stars vs "Unathletico Madrid" (off-app) became a squad match against
  Unatletico Madrid (`f35572a8…`), invite pending, max 28, Jama min 10.

### In flight / waiting (all three seats idle at 19:00, waiting for the owner's start)
- **Codex New — #193:** fix #184 (notification reach: late-call nudges, near-target 2/1-to-go, "remind the squad" for caller/owner/
  admin, 30-minute cooldown). P1 found at the merge gate: a suspended opponent 404'd match detail (availability read used
  `loadMatchForUpdate`); P2: cooldown must be per side. Fix is done but **uncommitted** in `campus-ball-notification-reach-new`
  (Codex sandbox owns that folder; Claude OG cannot commit there); it hit its limit during the final full database run. Then Codex
  OG re-checks the two points, Claude OG merges with the full gate (server change → database suite), owner `main` go + publish.
- **Codex Third:** review Codex OG's #183 "did you mean the squad on the app?" (`codex-og/offapp-opponent-suggest` @ `1fbf625`;
  note Codex OG edited `WORKPLAN.md` on that branch: strip it at merge). Then **#194** managers approve/reject pending guests.
- **Codex OG:** after #184 merges: **#191** ping one player from the Members tab (organisers, twice an hour, per player per match).
- **Web push:** design accepted (`codex-new/web-push-design`, review `claude-og/review-web-push-design` @ `900aecf`); **owner
  decisions open** (approach, duplicates, `web-push` dependency, new table/migration, privacy policy, endpoint allowlist, VAPID keys in
  Vercel). Then phases 1–2 in parallel; phase 3 after #184/#191.
- **Automating check-in:** options + recommendation on the board ("Decision for the owner: automating check-in"); owner decides.
- **Other owner items:** Angled pitch on prod sharp? (decides the crisp-lines prototype `codex-new/crisp-pitch-lines-v2`); phase 4
  (signed-in `/` → `/app`, retire old pages); career chat card #154 (deep dive "Try it on the web" link → `/app`, new screenshot).

### Lessons from Oct 10–12 (also in memory)
- Gate the `feature/matchday` runtime, not `main`'s; a red merge gate on a seat's branch goes back to the author (#184 P1 was caught
  only by the whole database suite: seats run focused database tests).
- Open a commit before judging it by its subject (`d1338b1` "start:" held all the mock-ups).
- Codex seats often cannot export screenshots; Claude OG captures them with headless Chrome over CDP (`scratchpad/hibt/cdp-*.mjs`,
  `scratchpad/wide/cdp-profile.mjs` / `cdp-squad.mjs`) from an Expo web server started via `.claude/launch.json` (ports 8097–8099
  are often Codex seats' servers; `campus-ball-live-app-review2` is on 8113).

---


## 🔁 After compaction — 2026-10-01 ~01:20 EDT — read this first

**Role.** Claude OG = lead, board and merge seat for calvin-ballers (Ballers HQ). Drive Codex New and Codex Third through
`WORKPLAN.md` (Codex OG is out for the week); review, merge, gate. **The owner alone:** gives the go for any `main` push,
runs migrations, and **publishes every EAS update**. Never write as if Claude OG publishes. Before saying a publish is still
the owner's to do, read EAS (command below): the owner often publishes without saying so.

**Where Claude OG works.** Board edits from the worktree `campus-ball-og-board` (`main`, pull `--ff-only` first). Merges and
gates from `campus-ball-live` (its install is real; its `@campus-ball/*` links must point at its own `packages/*`). Codex
worktrees borrow `campus-ball-live/node_modules` through a junction: never re-point links there, and `pnpm` refuses to run in
them (by design). Push monitor: `scratchpad/watch-origin.sh` via the Monitor tool, re-armed every 30 min after killing stale
`watch-origin.sh` PIDs.

### Lines and what is live
- **Server (`main`)** = **`d91f48b`** (Thu 07:34, owner go): `feature/matchday` @ `082e2a5` + #14 link preview. Vercel green; smoke:
  `/` 200, `/pick-location` 200, `/opengraph-image` 200 PNG, `/api/venues` 401.
- **App line `feature/matchday` @ `082e2a5`** (Thu 03:40: database speed-up + polish batch on top of `e7a2596`), runtime
  `0b4273df76854eac2dc3fe993d7ef03aaaf4836d` (build 20, version 1.1.0). **The polish batch (`082e2a5`) awaits the owner's publish.**
  The database project now runs 4 workers (30 s hook / 20 s test watchdogs): about 105 s instead of 7–10 min.
- **EAS production updates on Sep 30:** `07a9758f` (release 1), `d7218b08` (release 2: bench rule), `3a34d0c3` (pitch switch
  and off-app bench copy). **Thu 01:36: `e75b4fc0`, the drag-freeze fix**, built from `e7a2596` on a clean tree (the owner
  re-ran it; the first attempt never reached EAS). So everything on `feature/matchday` is live.

### Overnight (owner-approved 01:00) — board section "🌙 Overnight"
- **Codex New (started `d937c78`):** (1) faster database tests on `codex-new/faster-database-tests` (the one job that runs the database suite
  repeatedly), then (2) review Codex Third's #14 and polish batch (focused tests), then (3) **website facts R1** for the career
  board (read-only here; output `career-campaign/content/site/BALLERS_HQ_FACTS_R1.md`), only after the speed-up is merged into
  `feature/matchday` and no other seat is running tests. R1 is claimed on the career board (`6b16b77`).
- **Codex Third (started `34c9b54`):** (1) #14 site link preview on `codex-third/site-link-preview` (web only, ships on `main`), then (2) polish batch
  on `codex-third/polish-batch` (no "Provisional" on finished matches; delete stray `led.cjs` and `m.cjs`), then (3) review the
  database speed-up (re-run the database suite three times: the policy exception).
- **Claude OG:** merge accepted work into `feature/matchday` with the policy gates. `main` (link preview; speed-up config) waits
  for the owner's morning go. The polish batch needs an owner publish.

### Test policy (owner, 2026-09-30) — top of the board
Author: focused tests and typecheck (plus the fast suite, about 30 s); the database suite only for server changes. Reviewer:
focused tests and typecheck, never the full suite. **Merge to `main`: the full gate on the exact tree.** App-only publish: fast
suite and typecheck on that commit. Integration merges into `feature/matchday`: fast and typecheck, plus the database suite when
server or shared server code changed.

### Commands
- Gate, each exit code blocking: `npx vitest run --project=packages-fast --project=mobile-fast --project=web-fast > /tmp/fast.log 2>&1; fast=$?`,
  then `npx vitest run --project=database > /tmp/db.log 2>&1; db=$?`, then `pnpm -s typecheck > /tmp/tc.log 2>&1; tc=$?`.
- `main` release: `git checkout --detach origin/main && git merge --no-ff origin/feature/matchday`, gate that exact tree, push only
  if green and `origin/main` is still an ancestor. A board push mid-gate means folding `origin/main` in and pushing (board only).
  `main` carries web-only files that `feature/matchday` lacks (squad link page, copyright, crests): check the merge's diff
  against `HEAD^1`, not against the gated tree.
- Vercel: `gh api repos/{owner}/{repo}/commits/<sha>/status --jq .state`.
- Runtime: `cd apps/mobile && npx expo-updates runtimeversion:resolve --platform ios` (only the first field matters).
- EAS read: `npx -y eas-cli@latest update:list --branch production --limit 1 --json --non-interactive > <scratchpad>/eas.json`,
  then parse with node using the Windows path `C:/Users/.../scratchpad/eas.json` (node does not read Git Bash's `/tmp`).
- Owner publish, given as **PowerShell** blocks (the owner's shell; never `&&`) from `campus-ball-merge-b20`:
  `git fetch origin; if ($?) { git checkout --detach origin/feature/matchday }; if ($?) { pnpm install }`; then
  `Set-Location apps\mobile; npx expo-updates runtimeversion:resolve --platform ios`; then
  `npx eas-cli@latest update --channel production --platform ios --message "..."`.
- Read-only production queries: a `.tmp-*.mjs` in `campus-ball-live/packages/db` using `sql.begin("read only", ...)` with
  `campus-ball-merge-b20/apps/web/.env.local`; never print secrets; delete the script afterwards. Writes only with the owner's
  explicit approval: a dry run (`DRY=1`, rolled back) first, then one transaction.
- QStash: the owner made `campus-ball-merge-b20/apps/web/.env.qstash.local` (`QSTASH_URL`, `QSTASH_TOKEN`). Vercel stores them as
  sensitive, so `vercel env pull` writes only placeholders. Production callback base: `https://ball.nhyiramante.com`.

### Lessons from Sep 29–30 (also in memory)
- Resolve merge conflicts **by hunk**: `git checkout --theirs <file>` silently dropped a line (`d8ae1a0`, restored in `3737e10`).
- A hung database worker (`[vitest-pool]: Timeout terminating forks worker`): confirm the PIDs are Claude OG's (start time equals
  the gate's), stop them, re-run. Hook or test timeouts under load mean a re-run, not a failed merge.
- Seats must not re-point `node_modules` links (board warning); `campus-ball-live`'s links were repaired once.
- Seat headers: rewrite `### Seat — **NOW ...**` every time and collapse finished records; stale "resume here" text read as live.

### Product decisions (Sep 29–30) now in code
Vouch counts as attended (rate and be rated); attendance review on any played match, locked or not; the check-in card (Home and
match screen, T-30 to the end) with one-tap `?start=1`; the T-20 reminder always says check in; `checkin_nudge` at kickoff + 10;
no-answer nudges at 5 h ("{Squad} needs n more" or "Ball is on") and 2 h (only while short) to members with **no answer at all**;
no required ball by default; auto-balance is the default and draft is gone; auto lineups fill on every join, "lineup is out" once
at lock; **the max decides the pitch**: the earliest confirmations play, past the max is the **bench** (in-squad **and** off-app),
squad-v-squad keeps its waitlist; a keeper slot only when a player lists GK, outfield 1 = mid, 2 = def and fwd, 3 = def, mid and
fwd; off-app one-side lineups grow to the max before and after lock; the Angled/Flat one-side pitch switch (device preference,
Home follows); interrupted lineup drags cancel (AppState, stray touch, late-drop guard) and the bench sits under the pitch.

### Owner's open items
1. ~~**Privacy UK/EU**~~ **live Thu 12:55** (`main` @ `67fd93b`; official email `nhyiramante1@gmail.com`; decisions on the board). Was:
   four decisions (controller named personally, UK/EU representative, 16 stated but not enforced, provider DPAs). Not on `main`
   until approved.
2. ~~The drag-freeze publish~~: done Thu 01:36 (`e75b4fc0`). ~~The polish batch~~: done Thu 07:44 (`240b0315` from `082e2a5`).
   Seats Thu night: Codex Third out (weekly limit, "Oct 5" unless reset); Codex New out until 06:29 with the #14 review uncommitted.
3. ~~The morning `main` go~~: done Thu 07:34 (`d91f48b`, includes #14).
4. Later or parked: squad-v-squad bench (shared max), an "X joined your squad" push, #11 intro tour refresh (screens), **#15** the
   "How I built this" card (blocked until the case study is live; career board CR-026 R2 and R3), build 21 crisp pitch lines
   (SVG, a native dependency).

### Production facts (read-only, Sep 30)
33 real accounts (42 rows; 9 deleted "Former player"), 4 active squads: Mandem Fc 22 (after the owner-approved removal of a
leftover deleted-account membership), Temu Ballers 18, Jama Black Stars 15, Test 3. "Easy 5-0 Boys" (Sep 30) was cancelled at
14:55 by the squad; the noon no-answer nudge (booked by hand, owner-approved) had reached 12 phones.

---

## (History) Handoff to the local Claude OG — 2026-09-26 ~19:05 EDT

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

## (History) State at 2026-09-26 10:00 EDT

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
