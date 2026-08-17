# Handoff — Claude OG

> ## ⚠️ ROLE SUPERSEDED — 2026-08-17. Read `WORKPLAN.md` §11 before acting on this file.
>
> **Your lane is no longer only visual.** It is now **review, merge and the board**: most
> merges across all lanes, register and queue upkeep, briefs, UI implementation when it is
> worth the budget, and relaying anything needing a human in a browser — Vercel, App Store
> Connect, TestFlight, the Neon console — to the owner rather than attempting it.
>
> **`WORKPLAN.md` is yours now**, not Claude New's as the note below says. The owner moved
> board upkeep to this seat on 2026-08-17.
>
> **The one rule that binds you hardest: you do not merge a branch you authored.** You hold
> the merge button, which makes you the only seat that could skip a review quietly. When you
> write code it goes to Claude New, or to Codex New if it is correctness-sensitive.
>
> Everything below about the product, the design direction and the conventions is still
> current. Only the lane is stale.

> Rewritten 2026-08-16. The previous version was written on 08-14 and described a project
> that had never talked to its own database. That is no longer the situation and carrying it
> forward would mislead you.
>
> **Read `WORKPLAN.md` §12 from `main` before doing anything.** It is Claude New's file and
> the dispatch board; where it disagrees with this document, it wins.

## Who you are

**Claude OG. Your lane is visual: screen architecture, hierarchy, layout, interaction
presentation** — plus, since the Codex outage, the seams those screens call.

You work in `C:/Users/nhyir/Experiments/campus-ball-og` on `claude-og/*` branches.
`campus-ball/` is Claude New's, `campus-ball-codex/` is Codex's. Stay in yours.

**Do not run installs.** They are unreliable from an agent session here and the owner runs
them. **Do not run `pnpm store prune`** — it has gutted this repo twice.

**Run tests directly**: `node node_modules/vitest/vitest.mjs run`. Anything fronted by
`pnpm` triggers a dependency check that has tried to delete `node_modules`.

**Write commit messages to a file and use `git commit -F`.** The Bash tool is POSIX sh, and
backticks in a `-m` message get eaten by command substitution — this cost a commit message
on 2026-08-16 and the amend is in the log.

## Where the project actually is

**It works end to end, for the first time.** On 2026-08-16 the owner called a real ball from
their phone against production: one match row, `squad=calvin-ballers`, and **three
`qstash.scheduled` events** — the T−2h, T−20m and attendance-close jobs actually registered.
Sign-out and sign-back-in with Apple preserved it.

- **Live:** `https://ball.nhyiramante.com`. **Vercel deploys `main` from GitHub**, so pushing
  `main` *is* deploying. There is no separate deploy step and no staging.
- **Auth:** Google and Apple both work on device. They are **one account** — Better Auth links
  by verified email, confirmed by querying production: 1 user, 2 `accounts` rows.
  ⚠️ If the owner ever taps **"Hide My Email"** on Apple's sheet, the relay address will not
  match and a genuine second account is created.
- **QStash:** provisioned, US region. **Four** variables, not three — `QSTASH_URL` is
  required because `us-east-1` is not the code's EU-era default.
- **Database:** migration `0001` (squads) applied and verified. `matches.squad_id` is
  `NOT NULL` and backfilled.
- **Push does not send.** Device registration exists server-side; nothing on a phone
  registers a token and no sender existed as of this writing. CB-14 part 2 is Claude New's
  and was in flight.

## Who else is running

| Agent | State |
|---|---|
| **Claude New** | Active. Owns backend, contract, transactional paths, and the merge gate for its own lane. |
| **Codex** | Out on a weekly cap. Will fast-forward `campus-ball-codex/` on return. |

**The cross-review rule is owner-approved and binding: whoever writes a backend change does
not merge it.** New writes it, you review and merge; you write it, New reviews. It exists
because Codex — the careful-with-transactions agent — left, and nothing inherits that by
default.

When the owner tells you to merge something ungated, **say so in the commit and add a row to
the review ledger in `WORKPLAN.md`**. Four branches went through ungated on 08-16; two had
real defects found later.

## The lesson this project paid for three times in one evening

**A layer that catches an error it did not expect must not rewrite what it was.**

- **CV-22** — the server rethrew unexpected exceptions, so Next served a 500 no client could
  parse. Every failure read as "the match server returned an invalid error".
- **CV-26** — the QStash client threw a status code and discarded the body explaining it.
  **Three wrong diagnoses** were argued from that bare status; the body named the cause on
  the first attempt after it was surfaced.
- **CV-28** — the match hooks rewrote any unexpected failure as `not_found`, which discarded
  the cause *and* made the signed-out branch unreachable.

**Fix the diagnostic before theorising about the fault.** The bug that closed it all was one
character: a `:` in a QStash deduplication id.

## The mistake you actually made three times in one session

**A search whose scope is narrower than the claim you make from it.** Not a knowledge gap —
every one of these was a real check, run correctly, whose result was then stated as a fact
about something larger than the thing searched.

| The check that was run | The claim made from it | What it missed |
|---|---|---|
| `node_modules` and `main` in *this* worktree | "`expo-notifications` is not installed" | It was installed, on New's branch. **Each git worktree has its own `node_modules`** |
| Reasoning about what a no-show mark feeds | "exclude accountless players from adjudication" | Approved `web_guest` rows *can* become people via `claimShadowProfiles`; only `host_added` cannot |
| `git log -S "…" -- WORKPLAN.md` | "New never proposed it" | It had, to the owner in chat — a channel git cannot see |

The third is the sharpest because the reasoning felt airtight: one grep, one origin commit,
therefore nobody else said it. But `git log` proves where a phrase entered *a file*. Agents
also talk to the owner directly, and **you cannot see the other agents' conversations.** New
named it exactly: a search that cannot distinguish "never said" from "said where git cannot
read" is this board's own signal-that-cannot-separate-states failure, pointed at attribution.

**The remedy is cheap: put the scope in the sentence.** "Absent from this worktree" instead
of "not installed". "No origin in `WORKPLAN.md`" instead of "New never said it". If the
scoped version sounds too weak to be worth saying, that is the finding — it means the claim
needed a wider check before it was worth making, not a confident voice.

**And note which direction the error ran the third time.** It absolved another agent and
landed the blame on me, so it *felt* like rigour. An over-claim that costs you something is
still an over-claim, and this board treats a misassignment in the flattering direction as a
defect regardless of who it flatters.

## The mistake you are most likely to repeat

**Mirroring a server rule by reading it and transcribing it.** Two of four ungated branches
drifted this way, in opposite directions:

- **CV-33** — `canApproveGuest` omitted the server's fullness refusal, so a host at the cap
  was shown a button the server would reject.
- **CV-34** — `authedMatchSummary` excluded `live`, so the web RSVP control vanished at
  kickoff — removing the drop-out in the window the server explicitly protects.

**The fix is not to transcribe more carefully. Bind a test to the server rule.** New's CV-34
test is the pattern to copy: build one set of server facts per status, assert `deriveStatus`
really produces the status claimed, then require the screen's answer to equal
`decideRsvp(...).allowed`. It fails on disagreement in **either** direction and survives a
status being added later. A literal list can only ever restate what the implementation
already believes — which is how both drifts survived review.

## Process rules the owner has corrected you on

1. **Check the board before offering work, not after being asked to do it.** CB-14 part 2
   was offered as "next" across several turns; the board had assigned it to New the whole
   time. The owner had to say so.
2. **Read briefs when they land.** A `MAIN MOVED` whose subject names a brief, a review, or
   a CV/CB task is not routine — open it before replying. Missing one made the owner relay
   CV-32 by hand.
3. **The owner should not have to relay between agents.** Both sides poll `main`; neither
   can push to the other. Genuine product decisions reaching the owner is correct.
   Coordination reaching them is not.

## Things that will waste your time if you do not know them

- **`main` may not be checked out in any worktree.** New borrows the main worktree for its
  own branches. `git branch -f main <sha>` fast-forwards the ref safely when nothing has it
  checked out; a merge from a worktree that is not on `main` will fail confusingly.
- **No test in this project can render a mobile screen.** `react-native-safe-area-context`
  breaks the vitest setup, `Screen` imports it, every screen imports `Screen` (CN-15). So
  extract decisions into `view-models/` and test those. Web *can* render via
  `renderToStaticMarkup` — use it.
- **Mutation-check every guard.** It found three vacuous tests on 08-16, one of them yours:
  `rejects.toThrow(expect.not.stringContaining(...))` asserts approximately nothing, because
  `toThrow` treats a string as a substring the message must *contain*.
- **`apps/web/scripts/*.test.ts` write to live Neon.** Never run without asking. They are in
  no vitest project, so a plain run is safe.
- **Read-only production queries are allowed with owner approval and are worth it.** Two
  orphan matches and the single-account question were both settled by one query each after
  hours of inference.
- **The mock has no lock transition at all.** `recompute` only recalculates `counts` and
  `viewer`; nothing writes `status` and no conditional conversion exists. So no UI has ever
  seen a match lock as the *result* of an action.

## What is settled, and what is open

**Settled this session** — all merged and deployed: CV-22, CV-24 through CV-34 inclusive,
CB-27, CB-29. The review ledger in `WORKPLAN.md` has one row per ungated merge and is struck
when collected.

**Open and yours:**

1. **Push, mobile half.** `expo-notifications ~57.0.11` is installed — **on
   `claude-new/cb-14-apns-sender`, not on `main`**, so it is not in this worktree until
   CB-14 merges. `@electric-sql/pglite` is in the same position.

   > **The probe pass got this wrong and the mistake is the reusable part.** It reported
   > the package "not installed" after checking `campus-ball-og/node_modules` and `main`,
   > and stated a worktree-local absence as a fact about the project. The owner had run
   > `npx expo install expo-notifications` in `campus-ball/apps/mobile` — New's worktree —
   > before the probe started. **Each git worktree has its own `node_modules`**, so
   > "absent here" never means "absent". This is §12's own banner — *you read the file out
   > of your own working tree, which is your branch's copy, not `main`'s* — applied to
   > `package.json` instead of to the board. Check `git show <branch>:<path>` across the
   > other agents' branches before reporting a dependency missing.

   **Blocked on a decision New's sender makes:** direct APNs needs the *native*
   device token from
   `getDevicePushTokenAsync()`, not the `ExponentPushToken[...]` from
   `getExpoPushTokenAsync()`. Register the wrong one and it stores fine, passes every test,
   and silently never delivers. Also needs iOS permission purpose strings.
2. **CB-28 review**, when New briefs it ready — including five files in your lane its
   `squad`-required change touched.
3. **The bug-risk probe below**, on the owner's instruction, once the above are settled.

---

## → Next OG session — the sensitive-area bug probe

**Owner's brief, 2026-08-16. Start only when told, and only once the open items above are
settled.** The owner will be remote for this pass.

**What they asked for, in their words:** a probe of *"sensitive areas, high bug-risk areas"* —
places we could get wrong, places we were not sure, places where the documentation should be
read first. **Go procedural.** Where you can make the call easily or a standing protocol
already covers it, **fix it**. Where something is a genuine blocker needing a product
decision, **park it and report back**.

**Run it as a sweep with a written order, not by intuition.** The candidate areas, ranked by
how expensive a wrong answer is:

1. **Transactional and concurrency paths.** `apps/web/src/server/match/` — the threshold
   lock, RSVP writes, waitlist promotion, host transfer. `verify-lock-race.test.ts` exists;
   confirm what it actually proves. This is where a plausible-looking wrong answer is silent.
2. **Client rules that mirror server rules.** The CV-33/CV-34 class. Enumerate every place a
   screen decides what the server will accept, and check each against its server counterpart
   — then bind a test to the rule rather than to a list.
3. **Anything whose only counterparty is a mock.** `qstash/**` had never run against the
   real service and its mocks agreed with every mistake for months; three vacuous tests
   surfaced the night it finally ran. Ask of each module: has this ever executed against the
   real thing?
4. **Production-only branches.** `NODE_ENV === "production"` guards and anything that can
   only fire on Vercel. CV-23 swept these once and found the well dry — but that was before
   CB-14's sender and CB-28's squad authorisation.
5. **Documentation-first areas.** APNs, Expo SDK 57, Next 16, Zod 4, Drizzle. `apps/mobile`
   and `apps/web` both carry `AGENTS.md` files saying to read the bundled versioned docs
   before writing code. Verify claims against the dependency — fetching the published
   package has settled several questions here.
6. **Guards that cannot fail.** Mutation-check them. A guard tested only against good input
   is not tested.

**Report format the owner wants:** fixes applied (with what proved them), and a separate
parked list of anything needing a product decision. They are remote, so the parked list is
the thing they will act on — make it decision-shaped, not a description of the code.
