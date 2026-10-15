Status: submitted

# #235 — rating prompts, early reveal, and private progress

Author: Codex New · Sol medium. Branch: `codex-new/rating-pushes`.
Base: `feature/matchday` at `6590f09f` (no merges or changes to the shared branch).
Reviewer: Claude OG. No production access, deployments, installs, migrations, or schema changes.

## Scope and decisions

- Attendance adjudication starts the rate-now prompt after its durable close commits. A repeated
  close can recover unclaimed recipients, without a second claim for the same player. Skipped
  adjudications do not invoke rating side effects. Both scheduled and actual-full-time closes use
  this existing seam.
- One reminder is registered four hours before the existing `ratings_reveal_at`, only if future.
  Reveal scheduling happens first so a reminder publish failure cannot prevent the mandatory cap
  from being registered. Its independent event marker supports retry recovery. The signed callback
  refuses early delivery and no-ops after reveal, cancellation, or expiry. No QStash cancellation
  API is needed for early reveal.
- Both prompts use the existing **Results** category and the master notification switch through
  `eligibleNotificationUserIds`. They target active, account-backed present/late participants who
  have submitted no rating. Guests, no-shows, suspended profiles, and duplicate account providers
  do not enlarge the audience or quorum. Match copy uses the shared match-title function and the
  reminder time uses the home squad's timezone.
- Prompt delivery is personal participation, not account-mode discovery. It uses the existing
  preference-gated APNs app sender without creating pending mode notifications, so a later mode
  switch cannot deliver an expired reminder or discard its `/rate/{UUID}` destination. A fresh
  reveal/submission check happens before each send. Old clients retain the match-slug fallback;
  updated clients accept only the explicit UUID rating path and never swallow it as a match refresh.
- Claims are **at most once**, not guaranteed delivery: a crash after claim but before send can
  lose a push. This avoids duplicate prompts on provider/webhook retries. Outcomes record sender
  configuration and delivery counts. As with other pushes, an in-flight transport request cannot
  be recalled if a rating/reveal commits concurrently after the final pre-send read.
- “Everyone has rated” means each eligible played account submitted **at least one** rating, not
  every possible pair. This matches the card's no-rating reminder predicate and existing Home
  completion marker. Quorum is checked under the reveal transaction's match-row lock. It requires
  a nonempty audience and `attendance.close.adjudicated`, and cannot bypass completed status.
  Both a submission and the close itself try the check (covering everyone rating before close).
  Only the worker that newly reveals sends reveal notifications. The scheduled job remains an
  idempotent no-op afterward; the original 24-hour deadline is unchanged.
- `viewer.ratingsReceivedCount` is an additive nullable integer, derived from distinct accepted
  raters on server detail and summary reads. It is null outside the viewer's open rating window.
  No new rater IDs, names, or scores enter the contract. Both Home and match render it, including
  zero and the deficit below three. Mock ordinary and squad matches hide it after reveal. The
  visual walk caught and corrected an old ordinary-match mock `canRate` gate that ignored reveal.
- Played account holders below three raters, including zero, now receive “Not enough teammates
  rated you this time” instead of silence. An MVP-only reveal combines that explanation with the
  existing MVP announcement rather than sending a second personal notification. Results preference
  gating remains shared with the other reveal notifications.

## Browser delivery — separate blocker, owner confirmed

The assigned tree contains browser subscription storage and the browser UI, but **no web-push
delivery transport**. There is no existing match browser sender to reuse. The owner explicitly
answered in this chat: **“Keep browser delivery as a separate blocker.”** No browser delivery is
claimed, no new transport/dependency was introduced, and this card must not be represented as
completing web push. That separately assigned transport needs to wire these audiences as well as
the existing match/result audiences through the same Results/master preference gate.

## Validation

- Focused run: 7 files / 121 tests passed (rating service/database, reveal pushes/database,
  prompt policy, progress component, navigation, mock API, signed reminder route).
- Expanded attendance-trigger/mock run: 3 files / 124 tests passed.
- Final prompt/reachability focused run: 3 files / 44 tests passed.
- Quorum mutation: changing `every` to `some` caused the real-database incomplete-quorum witness
  to fail: `ratingsRevealedAt` became non-null with one played account still unrated. Restored.
- Home and away account reads are exercised by the real-database count/privacy test. Cross-squad
  consent, block, transaction and submission tests remain in the release gate.
- Final full workspace `pnpm typecheck`: passed. Final `pnpm test:release`: **382/382 files,
  3,822/3,822 tests passed**, collection parity 382, **105.41s**. `git diff --check`: passed.
- Gate attempts are retained honestly: first release run, 382 files / 3,821 tests, had three
  scripted attendance-test failures (381 files / 3,818 tests passed; 124.18s). Its positional scripts
  were reaching new post-commit transactions; those calls are now mocked at that unit boundary,
  with a separate real-database adjudication-to-prompt witness. The second run exposed one stale
  reachability assumption selecting an already-revealed demo match. That test now selects the
  actual open fixture and also asserts the revealed fixture cannot be rated. That second run
  passed 381 files / 3,821 tests, failed one, and took 97.42s. The clean final run above includes
  both corrections. No tests removed.

Commands (from the worktree root; dependency verification disabled only for linked local deps):

```powershell
$env:pnpm_config_verify_deps_before_run = 'false'
pnpm typecheck
pnpm test:release
git diff --check
```

Existing local dependencies were reused through worktree-local junctions. No package or browser
installation occurred. The sandbox refused child processes, so local checks ran with permission
to spawn them. Databases were disposable PGlite instances, not Neon.

## Real app renders

Local Expo web app, guest/demo data only, installed Chrome via Playwright. Two real app surfaces
at each viewport: **390×844 phone** and **1440×1000 laptop**. Each showed the count of two plus
“1 more needed for your rating to count”; the run asserted both strings and saw zero page errors.
All four screenshots were visually inspected. This is browser viewport evidence, not a claim of
physical iPhone/APNs delivery. Existing development warnings (Expo updates unavailable in dev,
web notification listeners, deprecated RN web styles/animation fallback) were visible in Metro.

- [Phone Home](assets/rating-prompts/phone-home.png)
- [Phone match](assets/rating-prompts/phone-match.png)
- [Laptop Home](assets/rating-prompts/laptop-home.png)
- [Laptop match](assets/rating-prompts/laptop-match.png)

Reproduction helper: `scripts/rating-prompt-render.cjs` against a mock-only Expo web server on 8097;
set `PLAYWRIGHT_LIBRARY` to an already-installed Playwright module. The local junction-backed
dependency store needed a temporary extra Metro watch path during capture; it was restored and
is not part of this diff. The local Expo server was stopped after capture.

Next owner: Claude OG · Sol medium. Review this branch as one batch; independent acceptance is
required before integration. Browser transport remains a separate owner-confirmed blocker.
Publishing/deployment stays with the owner; no production change is authorized here.
