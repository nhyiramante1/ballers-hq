# Home polling windows — card #309

Base: `63b8cc21`. Branch: `codex-og/home-poll-window`.

Home retains its 30-second foreground local clock. Network refresh cycles run only from kickoff minus two hours through scheduled/recorded end plus one hour for unfinished matches, or from expected reveal minus ten minutes through plus one hour for finished matches without actual reveal evidence. Bounds are inclusive. Draft/cancelled matches never enable polling. Actual reveal evidence ends reveal polling immediately.

The hook evaluates the current clock time on every tick, allowing an idle Home to enter a window without a request first. Returning to the foreground refreshes once even outside these windows. Existing focus, pull-to-refresh and post-action reloads remain available. Overlap protection and error recovery remain in place.

Expected idle Home polling rate after its first load is **zero** when there is no eligible live or reveal window. Inside a window, the cadence is at most two Home refresh cycles per minute; a cycle can make multiple API requests. Foreground/focus/actions can cause additional refreshes. This reduces this polling source; it does not guarantee the database sleeps when other clients or services are active.

## Existing assertion inventory

Inventory extracted from the four test files on base `63b8cc21`. All existing cases are retained. Parameterized cases retain every original parameter. Home screen tests stub the clock hook and pin presentation/order rather than network frequency; the hook and predicate tests cover network timing.

### `apps/mobile/src/hooks/use-home-timeline-clock.test.tsx`

- **polls without navigation and removes timers/listeners on blur** — Assertions retained; mount helper now supplies a predicate instead of a boolean.
- **pauses while backgrounded, refreshes on resume and avoids overlapping polls** — Assertions retained; mount helper now supplies a predicate instead of a boolean.
- **does not poll when no active or awaiting-reveal match exists** — Assertions retained; mount helper now supplies a predicate instead of a boolean.

### `apps/mobile/src/view-models/home-match-timeline.test.ts`

- **has exactly the requested slots, no separate kickoff** — Retained unchanged.
- **follows unanswered, answered, locked and check-in-open without stale permissions** — Retained unchanged.
- **advances checked-in and live viewers, including late or absent records** — Retained unchanged.
- **closes check-in at actual end plus grace, not a stale canCheckIn flag** — Retained unchanged.
- **keeps ratings current through voting, submission and a late reveal** — Retained unchanged.
- **requires actual reveal evidence, never elapsed scheduled time or settled alone** — Retained unchanged.
- **does not complete stages that never happened for cancelled, draft or unplayed matches** — Retained unchanged.
- **does not complete full time merely because the scheduled clock elapsed** — Retained unchanged.
- **retains completed and revealed matches, bounded from actual reveal** — Retained unchanged.
- **polls lifecycle/reveal changes, not cancelled or archival matches** — Retained with one intentional expectation change: a completed match one hour after full time no longer polls during the 24-hour reveal wait; the expected reveal minus ten minutes is asserted true. This implements the requested bounded reveal edge.

### `apps/mobile/src/view-models/home-details.test.ts`

- **for the default fixtures** — Retained unchanged.
- **for the review fixtures, which carry finished and revealed matches** — Retained unchanged.
- **when attendance was recorded and nobody checked in** — Retained unchanged.
- **asks for the next match and the latest reveal, once when it is also the latest result** — Retained unchanged.
- **never asks for more than three, however long the history** — Retained unchanged.
- **asks for the result Home draws when a newer finished match had nobody present** — Retained unchanged.
- **asks for the result Home draws when kickoff order and full-time order differ** — Retained unchanged.
- **asks for nothing on an empty Home** — Retained unchanged.

### `apps/mobile/src/screen-tests/home-reveal.test.tsx`

- **keeps the brand, player name and working New match action together in the shared header** — Retained unchanged.
- **offers a non-playing squad member the rate prompt (wide %s)** — Retained unchanged.
- **keeps unseen reveal below the current match and before one result card (wide: %s)** — Retained unchanged.
- **gives non-players a podium action without a personal figure (wide: %s)** — Retained unchanged.
- **shows one result without an upcoming match for a player (wide: %s)** — Retained unchanged.
- **shows insufficient-raters copy and the MVP without exposing a personal score** — Retained unchanged.
- **hides the notice at expiry but keeps the result poster** — Retained unchanged.
- **retains the finished timeline while ratings are pending (upcoming: %s)** — Retained unchanged.
- **keeps current match actions before previous-match artwork/actions (wide: %s)** — Retained unchanged.
- **keeps the newer played game while an older rating reveal is visible (wide %s)** — Retained unchanged.
- **suppresses all result and rating prompts when nobody played (wide %s)** — Retained unchanged.
- **does not show an older rating prompt when latest played is closed (wide %s)** — Retained unchanged.
- **promotes the only unrated card above the current match (wide %s)** — Retained unchanged.
- **keeps seen reveals below latest played and directly above Recent (wide %s)** — Retained unchanged.
- **automatically lowers an unseen reveal once a newer match kicks off (wide %s)** — Retained unchanged.
- **does not flash a previously seen reveal while storage is loading** — Retained unchanged.
- **keeps rated and new-player rating cards below the current match (wide %s)** — Retained unchanged.
- **orders open check-in, unrated card, then current match without a duplicate (wide %s)** — Retained unchanged.

## Added validation

- Predicate tests cover far future, inclusive live/reveal edges and their immediate exterior, kickoff/live, recorded early end, mid-reveal wait, actual reveal, settled matches, excluded statuses and multiple matches.
- Hook tests cover entering/leaving windows from local time, unconditional foreground reload outside a window, quiet subsequent ticks, and overlap guard recovery after a failed request.
- Mounted Chromium checks use real React, the production hook/predicate and the installed React Native Web AppState implementation. Simulated document.visibilityState transitions and real visibilitychange events demonstrate hidden -> background -> no polling, then active -> immediate reload. Focus is stubbed; this is not a physical-device OS lifecycle test. Five idle minutes advance ten clock ticks without polls. Six checks pass with no page errors.

Checks run:

```text
node node_modules/vitest/vitest.mjs run apps/mobile/src/hooks/use-home-timeline-clock.test.tsx apps/mobile/src/view-models/home-match-timeline.test.ts apps/mobile/src/view-models/home-details.test.ts apps/mobile/src/screen-tests/home-reveal.test.tsx
77 tests passed across 4 files.

node node_modules/typescript/bin/tsc --noEmit -p apps/mobile/tsconfig.json
Passed.

node node_modules/vitest/vitest.mjs run --project=packages-fast --project=mobile-fast --project=web-fast
3854 tests passed across 428 files (the configured fast-suite projects).
```

No full release gate, production database change, deployment or EAS action performed. Claude OG owns the full merge gate.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review the pushed branch, then run the full merge gate if accepted. Blocker or approval: main merge and live activation require separate explicit owner confirmation.
