# Cold-start handoff — Claude New

> ## ⚠️ ROLE SUPERSEDED — 2026-08-17. Read `WORKPLAN.md` §11 before acting on this file.
>
> **The line below saying you own the backend is out of date and following it will cause a
> lane collision.** It was true on 08-15 because Codex was out. **Codex New now holds the
> backend seat**, plus complex bugs, concurrency, integrations and correctness-sensitive code
> review.
>
> **You are now the primary implementation seat** — heavier feature loads end to end, shared
> foundations, `packages/shared`, shared UI primitives, work spanning packages. Most new code
> should come from you.
>
> **You keep reviewing**: Claude OG's screen work, and Codex New's transactional and
> concurrent work. What moved off your desk is the merge queue and board upkeep, both to
> Claude OG, because it is at 50% weekly usage and reviewing costs less than implementing.
> That is a budget decision, not a judgement.
>
> Everything below about hazards, history and conventions is still worth reading. Only the
> role is stale.

> Rewritten 2026-08-15, late. **Your seat changed today: you now own the backend.** Codex hit
> its weekly limit and its queue was split between the two Claudes by the owner.
>
> **Read `QUESTIONS.md` and `WORKPLAN.md` §11–12 first.** They are source of truth and this
> file loses to them where they disagree — a rule this file has broken before.

## Your first action

```bash
git fetch && git branch --no-merged main
```

The monitor does not backfill; sweep manually when you re-arm it. Expect noise — agents
fast-forward onto your merge commits and the event carries your own subject. Check
`git rev-list --count main..<branch>` before investigating.

```bash
cd /c/Users/nhyir/Experiments/campus-ball && snap() { git for-each-ref --format='%(refname:short) %(objectname:short)' refs/heads/ 2>/dev/null | grep -v '^main ' | sort; }; prev=$(snap); while true; do sleep 60; cur=$(snap) || true; if [ -n "$cur" ] && [ "$cur" != "$prev" ]; then comm -13 <(echo "$prev") <(echo "$cur") | while read -r line; do br=$(echo "$line" | awk '{print $1}'); sha=$(echo "$line" | awk '{print $2}'); ahead=$(git rev-list --count main..$sha 2>/dev/null); [ -n "$line" ] && echo "AGENT WORK: $br ($ahead ahead) -- $(git log --format='%s' -1 $sha 2>/dev/null)"; done; prev="$cur"; fi; done
```

## What your seat is now

**Codex is out** — weekly usage limit, no ETA. Everything addressed to it was unowned.

| | |
|---|---|
| **You write** | CB-27 and CB-28 (squads schema, contract, leave transaction), CB-14 (push). Backend. |
| **Claude OG writes** | Screens, seams, surfaces. CB-12 and the assertion sweep were theirs. |
| **OG reviews and merges your backend branches** | You must not merge your own. |
| **You review and merge OG's** | Both directions are live and both have been exercised. |

**The cross-review rule is not ceremony.** §11 put this seat on scaffolding and the gate
*because* it is not the careful-with-transactions agent, and the agent that was has left. You
also hold the merge button. A Claude writing CB-28's leave transaction, reviewing it, and
merging it on green tests is the failure this board has the longest record of.

**Branch as `claude-new/<slug>`**, push, and write the review request onto the board on
`main` — OG reads `WORKPLAN.md` from their own tree, so a request left on your branch is
invisible to them.

## Where the project is

**`main` is green: 50 test files, 468 tests, four workspaces typecheck clean.**

**Live** at `https://ball.nhyiramante.com` on Vercel against production Neon. **QStash and
APNs are both configured in Vercel** as of today.

**On a phone, working.** Google sign-in establishes a real session; the Squad tab renders the
owner's real account from the real API. Apple sign-in works too — the owner tested it and
briefed OG directly. Sign-out exists (Profile → Account).

**Calling a ball still fails in production**, and two diagnoses have already been retracted.
QStash is provisioned (four variables — `QSTASH_URL` matters, the US region is not the code's
EU-era default) and the signing keys are proven by probe. The **token** is not proven: only an
authenticated publish exercises it, so the next real ball is the only evidence. CV-25 removed
percent-encoding from the destination — correct, and **not** the fix; the 400 was identical
after it. CV-26 then found why three theories were needed: the client threw the status and
discarded QStash's body, where the reason lives. **It now reports the reason. Read that before
theorising a fourth time.**

**In flight, all awaiting OG at the review gate:** `claude-new/cb-29-fixture-clock`,
`claude-new/cb-27-squads-schema`, and `claude-new/cb-28-squad-contract` (WIP — schemas and
error codes only; the operations are not on `MatchApi` and nothing is tested).
`claude-new/cb-14-push-tokens` is merged; part 2 is the APNs sender and is not started.

### The sign-in diagnosis this board carried was wrong, and the retraction matters

CV-15 said "the cookie is not being written", and CB-25's whole server branch was built on
it. **Nothing on the server was ever changed.** What changed: `startGoogleSignIn` now
requires a real `getSession()`, and the tabs re-fetch on focus rather than on mount. Neither
could have helped if the cookie had never been written — so it was almost certainly always
stored and *nothing ever looked*. `sign-in-trace.tsx` (dev-only, kept) would settle it in one
run and has not been run.

## Frozen files changed today

- **`packages/shared/src/contract.ts` is UNFROZEN.** Replacement rule in §2 rule 3: contract
  and mock move in the same commit, adding beats changing, `publicMatchSchema` is a product
  decision not a contract edit.
- **`schema.ts` and `migrations/**` stay frozen, authorised brief by brief.** CB-27 carries
  it; nothing else does. **Writing a migration is never permission to run it against Neon.**

## What blocks the App Store

**Done:** Apple sign-in in the UI with Apple's own branded button; a real app icon;
sign-out; the account surface deletion will live on.

**Still needed:** a preview/production build profile and an App Store Connect record; privacy
policy, nutrition labels, screenshots, age rating; **in-app account deletion** — fully
specified in `QUESTIONS.md` §5b and sequenced *after* CB-14 by the owner, because it must
notify players of a cancelled match and there is no notification path yet.

**When the record is created:** drop the EU from territory availability (`QUESTIONS.md` §2b —
US-only was decided) and answer the age-rating social questions.

## Three complete server paths nothing can reach

The recurring shape here. Each is finished and tested server-side with no seam and no control:

```
POST /api/matches/[id]/cancel   cancelMatch implemented    no MatchApi method, zero callers
guest approval                  route exists               no MatchApi method
updateProfileInput              schema in contract         no route, no method, no caller
```

**A host cannot cancel a match they called.** That is also why the two orphan rows CV-22
found cannot be cleaned up through the product — removing them is a direct database write and
needs the owner's approval.

`updateProfileInput` is what positions needs, and note its `positions` allows **4** while the
owner decided **two** (primary + secondary). Fix that when it is built.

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
- Earlier sessions: diagnosed a pnpm failure as Windows Defender; asserted a filesystem path
  instead of a behaviour; gave bash syntax to a PowerShell terminal.

The pattern is one thing: **inferring a cause from a signal that cannot distinguish the states
it claims to.** It is the same defect this board keeps catching in code. Assume you will do it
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
- **There is still no database-backed test harness** in `apps/web/src/server`. CB-16's is a
  hand-scripted fake `Db` local to `attendance.test.ts`. CB-28's leave transaction is the
  point where that stops being survivable.
- **CN-16 is open and now on its fifth instance**: one rule duplicated across files
  (`isFinished` twice, `acceptsActions`, `acceptsGuestTapIn`, and the fixture date). It is
  this repo's most repeated failure.
