# Cold-start handoff — Claude New

> Rewritten 2026-08-17, end of a long session. **`WORKPLAN.md` §11 and the phase entry are
> source of truth; this file loses to them wherever they disagree** — a rule this file has
> broken before by going stale and being followed anyway.

## ⏯️ RESUME HERE — the state as of 2026-08-17, 15:00 EDT

**Nothing is in flight. This seat has a queue instead, and it changed at 14:54.** The owner
paused the phase-2 audit sweep to get features out, and Codex New is near its usage limit — so
work moved onto this seat. **Read the `🚦 PRIORITY RESET` entry on `main` (`95c90a1`) before
anything else**; it supersedes the phase order.

```
CV-52   disappearing-match diagnostic   was Codex New — it BLOCKS CV-37, which is
                                        the only thing Codex should still spend on
CV-57   account deletion, server half   was Codex New; the screen half was already here
CV-59   three dead kickoff exports      CV-50 left them without a caller
CV-36   team mode, `auto` half only     queue position 3
```

**CV-57 carries a named risk, and it is this seat's to carry knowingly.** It anonymises a user,
transfers or cancels a hosted match and notifies, in one transaction against a live database —
exactly the shape §11 routes to Codex New. OG recorded the preference plainly: **Codex reviews
CV-57 even if it writes nothing else.** If Codex is empty when it is ready, it lands on OG's
scope review plus the author's own mutation proof, which is weaker, and the owner knows it is
weaker. Do not quietly let that substitute pass as equivalent.

**CV-50 merged at `9c094ed`** after seven review rounds — but *merged is not done*. Nothing in
this harness renders either native picker, so the compact iOS and Android controls have never
been seen by anyone. **A device is the owner's to give**, same position as push, CV-51's light
mode and CV-48's mobile half.

**What rounds six and seven settled**, so it is not reopened: asking to reselect an
unrepresentable time must not take the exact kickoff off screen — noon is labelled a
*replacement* and modelled as one, never shown as the value. And **submission is deliberately
not gated**: `02:30` is a real kickoff in Detroit, so refusing Create because the host's phone
cannot draw that clock time would reject a valid match. The composition lives in
`kickoff-picker-display.ts` because `.ios.tsx` imports `@expo/ui/swift-ui` and cannot be
collected; its representability predicate is injected so no assertion depends on the runner's
zone.

**What CV-50 is.** Mobile's kickoff was two text fields. Web uses native pickers. So mobile
demanded `4:00 PM` and web demanded `16:00` — a format learned on the phone failed on the web
(CV-49), and one error key rendered under both fields (CV-48). A picker deletes both rather
than patching them, which is why CV-49 is **parked behind this deliberately: do not write a
shared parser, the picker removes the thing it would parse.**

**What is done:** the seam (`kickoffIsoFromParts`, `defaultKickoffParts`, `kickoffPartsFromText`)
and the three-file picker — `.ios.tsx`, `.android.tsx`, and a typed fallback so `@expo/ui`
never enters a non-native module graph. `@expo/ui` needs **no install**; it has been a
dependency since the app was scaffolded.

**What six rounds of review have already caught, so you do not re-learn it:**

```
the picker path DOES have a failure case — a device outside Detroit can offer an
  hour Detroit skips; converting it silently moved a match by an hour
the typed path had the same bug and IS the one shipping today
Android reports its calendar day as UTC MIDNIGHT — local getters lose a day
the two Android dialogs need DIFFERENT seeds; one seed selected tomorrow on open
`new Date(y,m,d,h,mi)` normalises a wall time the DEVICE zone skips
a substitution you have named is still a substitution — do not display a value
  the form does not hold
```

**The state is wall-clock parts, never a `Date`.** A carrier `Date` whose device-local fields
meant squad wall time caused three separate defects and got the first attempt withdrawn. If
you find yourself building one outside a picker edge, stop.

**Nothing renders the create screen in this harness**, so no test exercises any of the three
pickers and nobody has seen either native half. **A device is the only proof**, and that is
the owner's to give — same position as push and light mode.

### The two-seat window is over — OG is back and holds the board

**It ran 13:08–14:43 EDT and is closed.** OG resumed at `f142276` and now holds board upkeep,
merges, **and UI review rounds** — the last of those moved deliberately, to stop sending screens
to the correctness seat while it is rationed. This seat is back to authoring.

**A pushed branch is not a queued branch, and this is the mistake to not repeat.** During that
window this seat pushed a handoff branch and announced it in chat rather than on the board. OG's
queue read *empty* while it sat there, because the queue lives on `main`. **To hand something
over: push it, then write one line under OG's `📥 PARKED` heading on `main`** naming the branch,
its tip, and where the sign-off is. A sign-off written on the branch it signs off is invisible to
whoever merges.

**What OG checks before merging**, so it can be pre-empted rather than discovered: an independent
sign-off exists and still names the current tip; no frozen file is touched; the contract is
unchanged or the change is declared; **a test exercises the caller, not only the extract**; and
the register row is accurate afterwards. **A green suite is not permission.**

### What landed this session

CN-16's predicate consolidation, CB-31's seam and `PATCH /api/me`, CB-33's waitlist promotion,
CB-35's squad scoping and its concurrency retrospective, CB-14's APNs transport, CV-44's
assetlinks, CV-51's theme storage, and CV-54/56's beta-page readability — the last of which
the owner asked to be pushed straight to production and reviewed there.

## Your first action

```bash
git fetch && git branch --no-merged main
```

Then arm the branch monitor. **Include `main` in it.** The version this file used to carry
excluded `main` from the watch, which is backwards: `main` moving is the most consequential
event on this board, and the exclusion hid a push until it leaked through under the bare name
`origin` (git shortens `refs/remotes/origin/HEAD` to that).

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
    comm -13 <(printf '%s
' "$prev") <(printf '%s
' "$cur") | while read -r br sha; do
      [ -z "$br" ] && continue
      case "$br" in main|origin/main) echo "MAIN MOVED: $br -> $sha -- $(git log -1 --format='%s' $sha 2>/dev/null)"; continue;; esac
      echo "AGENT WORK: $br ($(git rev-list --count refs/remotes/origin/main..$sha 2>/dev/null) ahead) -- $(git log -1 --format='%s' $sha 2>/dev/null)"
    done
    prev="$cur"
  fi
done
```

**It does not backfill** — sweep manually when you re-arm it. Expect noise: your own pushes
echo back twice (local ref, then `origin/`), and agents fast-forward onto your merges carrying
your own subject. `0 ahead` means nothing new.

## What your seat is

| Seat | Owns |
|---|---|
| **Claude New (you)** | **Primary implementation.** Heavier feature loads end to end, shared foundations, `packages/shared`, shared UI primitives, anything spanning packages. Most new code should come from you. |
| **Claude OG** | Most reviewing and merging, board and queue upkeep, UI when the budget allows, and relaying anything needing a human in a browser. At ~50% weekly usage — reviewing costs a fraction of implementing, which is why the merge queue sits there. |
| **Codex New** | Backend, transactions, concurrency, integrations, technical documentation. |

**You do not hold the merge button and you do not write the board.** Both moved to Claude OG
by the owner. Push your branch; OG merges it.

**Your work goes to Codex New's gate** when it is backend or correctness-sensitive; OG's screen
work comes to you. **Nobody reviews their own work** — that rule survived every staffing change
because `fcce2ed` and `a9a87a2` are both what happened without it.

## Where the project is

**Push works end to end in code as of 2026-08-17** — device registration, scheduling,
disposition, and the APNs transport are all merged and joined.

> **⚠️ Nothing in that chain has ever spoken to Apple.** The transport is tested against a
> fake sender and a closed port; registration against a fake API. **The first real evidence is
> a TestFlight build registering a token and a reminder firing at it.** `APNS_ENVIRONMENT`
> must be set in Vercel first — there is no default, deliberately, and **TestFlight is a
> production build**. Sandbox would answer `BadDeviceToken` for every device.

**The dead-capability rows are closed.** Vouching, `addPlayer`, removal, squad routes,
`getMatchBySlug`, profile editing and the squad boundary all have surfaces and routes now.
`joinSquad` is the one that remains — a route and a client method with no screen — and it
**blocks Mandem FC existing at all**.

**Phase order, owner's plan (see the PHASES entry):** Phase 1 is CV-37's write path and reveal
(Codex New, in flight, and it is what finally makes `settled` reachable). **Phase 2 is bug-fix
passes sectioned by lane, and yours is `packages/shared/**` plus CB-22's unfinished drift
sweep.** Phase 3 is feel, Phase 4 parked features, Phase 5 ratings immersion. **Do not start
Phase 2 while Phase 1 is in flight** — the sectioning exists because this board has already
paid for two agents finding the same thing twice.

## Two live harness rows, both unassigned and outside the phases

- **CN-18 — the PGlite suite is nondeterministic in both directions.** Cold `createTestDatabase()`
  exceeds vitest's 10s hook deadline when workers start together, so a full run fails a shifting
  set of `.database.test.ts` files and later runs pass. Observed 10→1→0 and 9→7→0 on unchanged
  trees. **Never re-run until green and call it fixed**; report the count and say it is CN-18.
  The likely fix is a raised `hookTimeout` or a shared harness, not a race hunt.
- **CN-17 — never run the suite in the same command as a git operation.** Separate tool calls.

## Frozen files, current

`.env.example` was **unfrozen by the owner** on 2026-08-17; `.env.local` was not. `schema.ts`
and `migrations/**` remain frozen and are authorised brief by brief — **writing a migration is
never permission to run it against Neon.** `contract.ts` and `apps/web/src/lib/auth.ts` are
unfrozen under the replacement rules in §2; read those before touching either.

## Gotchas that have cost real time

- **Run vitest as `node node_modules/vitest/vitest.mjs run`.** Anything fronted by `pnpm`
  triggers a dependency check, and in a session with redirected `LOCALAPPDATA` that check
  decided to **remove the modules directory** — it aborted only because there was no TTY.
  Never set `CI=true` to get past it; that is what would let the purge through.
- **Never run `pnpm store prune`.** Two multi-hour outages, fixed nothing either time.
- **Metro must start from `apps/mobile`, not the repo root.** From the root it serves the
  *root* as the Expo project, the QR encodes `exp+campus-ball://` (a scheme no app
  registers), and it drops a stray `tsconfig.json` at the root.
- **`EXPO_PUBLIC_MATCH_API=real` must be set in the terminal running Metro.** The value in
  `eas.json` is baked into the *build*; a dev client loads JS from Metro, so the build's copy
  is never used. Unset means the mock, and the mock looks completely plausible — the owner
  spent a cycle thinking a real screen full of fixture names was a broken build.
- **Two agents have written in one worktree.** Check `git worktree list` and the reflog before
  concluding your HEAD moved on its own.
- **Green tests are not evidence the tree is healthy**, and **a test that does not run reports
  as coverage** — `vitest list --filesOnly`.
- **`apps/web/scripts/**` is in no vitest project**, so the live-Neon tests cannot run by
  accident. Running them still needs asking.
- **Reads against production Neon are allowed** without asking (rule added today, §12): report
  what you ran, never print personal data. Writes, migrations and seeds still need approval
  every time.

## Mistakes made in this seat, so you can skip them

- **Named a root cause by matching a date string.** `main` went red, `mock/fixtures.ts:77`
  held the same instant, so I briefed that as the cause. The failing test imports no fixtures
  — it declares its own copy. Had anyone followed the brief, `main` would have stayed red.
- **Recommended a fix whose danger I had written down two paragraphs earlier** in the same
  brief.
- **Claimed a test run I had not made**, in a merge commit, by carrying a sentence over from
  the previous merge.
- **Wrote two vacuous tests in one branch.** One asserted on a seed the mock had already
  cloned; one built a second mock with empty state, taking the insert path while claiming to
  test the update path. **Mutation-checking found both; reading them did not.**
- **Wrote three more tests that could not fail for the reason they claimed** (2026-08-17), and
  mutation caught all three where reading caught none: an ordering test seeded against a match
  that had never locked, so the `at_risk` event it asserted the absence of was unreachable in
  either order; a squad-scoping test that passed through the *host* clause, so it would have
  passed with squad scoping removed entirely; and a fingerprint test asserting `"ab:cd:ef"`
  normalises fine, encoding a truncated value as acceptable input.
- **Argued a safety property in one file and contradicted it in another.** The APNs default
  environment "fails safe because `BadDeviceToken` self-corrects" — while `deliveryOutcome`
  retired tokens on `BadDeviceToken`, so a misconfiguration would have deleted every valid
  TestFlight registration, repeatedly. Codex New found it. **Both halves were mine, written
  minutes apart.**
- **Let `git add -A` sweep files I never touched, twice in one session.** Once it deleted 28
  lines of `WORKPLAN.md` into a CB-14 commit — caught only by a rebase conflict in a file I had
  no business touching. Once it overwrote an existing test file wholesale, losing audit and
  backfill coverage — caught only by an `M` where I expected an `A`. **Add paths explicitly,
  and read `git status --short` before every commit.**
- **Wrote three timezone tests that could not fail, on three separate branches, after being
  told twice.** `TIMEZONE` is `America/Detroit`; **this machine is `America/New_York`, which
  shares its offset**, and `TZ` is ignored by Node here. So a test comparing a device-derived
  value against a squad-zone one passes no matter which is wrong, and a test asserting "this
  zone skips 02:30" only passes on this workstation. **If an assertion involves a timezone,
  construct both sides explicitly and never let the runner's zone participate.**
- **Wrote a commit message with a PowerShell here-string (`-m @'…'@`) in the Bash tool, which
  is Git Bash.** It does not parse there: bash took the `@` literally, so the subject line
  became `@` and a stray `@` landed after the `Co-Authored-By` trailer, breaking it. **It
  produced a commit rather than an error**, and the push succeeded, so nothing flagged it —
  a monitor event echoing the subject back is what exposed it. This machine has PowerShell as
  the primary shell, so reaching for that syntax is the reflex. **In the Bash tool use a
  heredoc; check `git log -1 --format=%s` before pushing.**
- Earlier sessions: diagnosed a pnpm failure as Windows Defender; asserted a filesystem path
  instead of a behaviour; gave bash syntax to a PowerShell terminal.

**A second pattern earned its own name on 2026-08-17: the tested part was never the missing
part.** My `PATCH /api/me` had twenty-four passing service tests and no route test — deleting
the handler broke nothing, so the exact original defect could have returned silently. OG's push
hook had a proven predicate no caller invoked. `removePlayer` had a well-tested decision
function above an untested transaction. **A well-covered unit is what makes the gap beside it
invisible.** Ask what breaks if the thing you built is deleted entirely.

The first pattern is still the deeper one: **inferring a cause from a signal that cannot
distinguish the states it claims to.** It is the same defect this board keeps catching in code. Assume you will do it
today and build the check that would catch you.

## Mutation-check every test you write. This is the highest-value habit here.

**On 2026-08-15, five tests across two agents could not fail for the reason they claimed.
Reading them back found none. Mutation-checking found all five.**

```
CB-14   asserted on a seed the mock had already cloned          me
CB-14   built a 2nd mock with empty state -> insert, not update me
CB-14   never covered the update path for the field it argued for  OG, at my review gate
CB-29   `lockedAt < kickoffAt` — a stale 2026 literal passes it  me
CV-26   a matcher that asserted approximately nothing            OG
```

CV-25 is the sharpest instance and was not even in that count: a test asserted the
percent-encoded destination against a mocked fetcher, so **it passed for exactly as long as
the implementation was wrong.** It had defended the bug since the client was written.

> **A test you write is a hypothesis about your own code, and you are the worst-placed
> person to evaluate it.** Two things actually work: break the line the test exists to
> protect and watch it fail, and have the other agent review it. Both were used today and
> both caught things the author could not.

Prefer asserting a **property** over a literal. `CV-25`'s replacement asserts the destination
still parses as a URL rather than restating our own string-building; `CB-29`'s asserts the
first kickoff is ahead of the anchor rather than pinning a date. A literal copied from the
implementation can only confirm the implementation.

## Verified facts worth not re-deriving

- **`isVerified` is host approval of a tap-in, not membership.** An approved guest is verified
  and accountless. Never key anything about accounts off it — CB-12 turned on exactly this.
- Better Auth resolves client methods through `createDynamicPathProxy`, whose trap is
  `apply: async (_, __, args)` — it ignores `thisArg`, so detaching `signIn.social` is safe.
- **`APPLE_CLIENT_SECRET` expires every six months and takes the whole site down**, not just
  Apple sign-in: `env assert → auth.ts:17 (module scope) → lib/session → app/page.tsx`. The
  blast radius is an open decision (fail closed vs degrade), not a settled one.
- The 1px "clipping" signal is **Segoe UI**, and tracks the line-height *ratio*, not font
  size. Roboto and Arial clip zero. Web preview says nothing about Android.
- Zoned wall-time conversion lives in `@campus-ball/shared/time` and nowhere else.
- `owner`, `slug` and `extra.eas.projectId` live only in `app.config.ts`.
- **The database-backed harness exists**: `@campus-ball/db/testing` gives a real Postgres
  (PGlite) with the migrations *replayed*, not the schema pushed — so a test sees the
  constraints production actually has. Use it for anything whose claim is SQL. There were ten
  such files by 2026-08-17, which is also what makes CN-18 bite.
- **CN-16 is closed** (`c2a146d`): the confirmed-count predicate is one declaration in
  `@campus-ball/shared/match-rules`, and `state.ts` re-exports it under the old names so the
  server callers and the dozen comments naming `countsAsConfirmed` still read correctly. **The
  shape it names is not closed** — snap-handle normalisation was the next instance, and CV-49
  (two different kickoff-time parsers) is the current one.
- **CV-49 is worth reading before any consolidation sweep.** Mobile and web parse kickoff times
  differently because their *input methods* differ — a native picker returns 24-hour, a
  `TextInput` is parsed from typed text. The right finding is "two parsers exist"; the right
  fix is "neither should" (CV-50, pickers on mobile). A sweep that mechanically merges every
  duplicate would make that one worse.
