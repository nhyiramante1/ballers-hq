Status: submitted

# Card #279 fix 1 — Home renders from summaries instead of one detail per match

Branch: `claude-new/load-times`, rebased on `origin/main` @ `c841b58d`.
**Assigned by the owner directly, 2026-10-19** — Claude New has no board block. Two owner decisions
are cited below: taking fix 1, and adding attendance to the match summary (which touches the frozen
`contract.ts`, additively).
Reviewer: not Claude New — the merge seat's choice.

## Result

**Home now asks for `list` + `me` + at most two details, down from `list` + `me` + one detail per
match.** The cost no longer grows with a squad's history. The two details are the only things Home
draws from data a summary does not carry:

| Match | Chosen by | Why it needs the detail |
|---|---|---|
| the next match | `orderMatches` | `SquadNextMatch` draws the pitch from `players` and `lineup`; the wide web's squad card counts the side and bench from `players` |
| the latest reveal | `latestHomeReveal` | `HomeRevealNotice` names the MVP winners from `mvpResult` and counts raters from `ratingReceived` |

They are chosen by `homeDetailIds` with **the same functions the screen renders with**, so the match
that gets a detail is by construction the one Home shows it for. They can never coincide:
`orderMatches` drops finished matches and a reveal is always finished.

Everything else Home draws reads only summary fields, checked component by component. Six were
typed against `MatchDetail` without needing it — `MatchRowCompact`, `HomeHistoryList`,
`HomeResultBanner`, `HomeResultArtwork`, `HomeMatchTimeline`, `FixturesWideContext` — and are
widened. **One was widened by the earlier session and should not have been:** `HomeWideContext`
carried a comment saying it read nothing outside the summary, while `homeWideSquad` reads `players`.
Given a summary it would print "0 confirmed · 0 on the bench" with no error. It takes the next
match's detail again, which Home already holds, and its comment now says why.

## What the fix nearly broke, and why the new field exists

**`hasPlayedEvidence` decided "was this match played" from `players` when it had them.** A summary
has no `players`, and `counts.checkedIn` counts taps at the pitch only. So a match whose attendance
was recorded by the host, a vouch or attendance repair — with nobody tapping — read as unplayed on
a summary, for anyone not personally marked present. It gates four Home surfaces: the finished
timeline, the result banner (twice) and the reveal, and the timeline would then have featured an
older match instead.

Proved before fixing: the same match, as detail, reported played; as summary, not.

**Owner's decision: add the count to the summary.** `counts.attended` — players checked in, or
marked present or late — counted over the same rows the detail carries as `players`, with the same
rule as `hasPlayedEvidence` and as the server's existing `recordedAttendance`. Optional on the
wire, so older servers omit it and older builds ignore it (the summary schema is not strict).

**Two other places read optional detail fields and were checked, not assumed:**

- `ratingsActuallyRevealed` falls back to `ratingReceived` / `mvpResult` when `ratingsRevealedAt` is
  null. On a summary those are absent — but the server answers both `pending` in exactly that case
  (`receivedRatingResult` and the `mvpResult` projection both key on `ratingsRevealedAt`). So the
  answer is the same. Without this, `homeTimelineNeedsRefresh` could have kept Home polling for 48 h.
- `resultSideNames` reads `lineup.teamColours` to name a squad-only game "Black v White"; a summary
  would say "Team A v Team B". **Not on Home's path** — only the match screen's result panel, which
  loads its own detail.

## Surfaces and order

| Part | Files | Reaches |
|---|---|---|
| Contract | `packages/shared/src/contract.ts` — one optional field (**frozen file, owner-approved**) | both |
| Server | `apps/web/src/server/match/service.ts` — one count | Vercel, from `main` |
| Mock | `packages/shared/src/mock/index.ts` — the same count, same rule | demo and tests |
| App | `apps/mobile/src/**` only | live update |

**Publish the app update only after the Vercel deploy carrying the server change is live.** An app
update against an older server gets no `attended`, falls back to `checkedIn`, and the gap returns
silently. Server-first is the natural order — `main` deploys on merge, the EAS publish is a later
owner step — but it is the one ordering that matters here.

iOS runtime: **`0b4273df76854eac2dc3fe993d7ef03aaaf4836d` — unchanged from build 20**, measured with
`npx expo-updates runtimeversion:resolve --platform ios`. The app half ships as a live update.

## Lifecycles (protocol rule 7)

`attended` is **derived at read time** from the roster rows, not stored, so nothing has to clear or
migrate it. Checked against the paths that change those rows: account deletion (anonymised rows keep
their attendance, and are counted by both the old `players` scan and the new count alike);
cancellation and not-played (excluded by status before evidence is read); suspension, decline,
step-down and leaving a squad (change visibility or roles, not attendance rows). No new role.

## Verification

- Typecheck: all four workspaces clean.
- `test:release` (collection parity + every suite, database included): **478 files / 4,602 tests
  passed**, on this tree.
- Affected database files before that: 5 files / 190 tests, including the new parity-probe case.
- **One thing the gate caught that the suites could not:** my own staged fixture set the viewer's
  attendance to `null`, which the type does not allow; vitest does not typecheck. Corrected to
  `'unknown'`, the real "not marked" value, and the key mutation re-run to confirm it still bites.

**Mutation matrix** — one per claim, each required to turn a specific test red; server and contract
claims also run against a real database through the parity probe:

| Claim | Mutation | Result |
|---|---|---|
| The played check reads the summary's `attended` | drop it from `hasPlayedEvidence` | red: equivalence, history |
| The mock computes `attended` | `attended: 0` | red: equivalence, parity probe |
| The mock counts present and late, not only taps | check-ins only | red: equivalence, parity probe |
| The server counts present and late, not only taps | check-ins only | red: **parity probe, real database** |
| The server sends `attended` | field renamed away | red: **parity probe, real database** |
| `attended` survives the wire schema | removed from `contract.ts` | red: equivalence, parity probe |
| Home fetches detail for the latest reveal | drop it from `homeDetailIds` | red: 14 Home screen cases |
| Home fetches detail for the next match | drop it from `homeDetailIds` | red: Home screen cases |
| Reveal state comes from the timestamp | drop that branch | red: equivalence (not vacuous) |
| The wide rail keeps the check-in call out of its card (#268) | drop `showCheckIn={false}` | red: wiring guard |
| **META:** summaries not stripped in the test | app mutation + `summary: detail` | **green, as required** |

**11 of 11 behaved as required.**

**Why the suite can see anything at all.** The mock's `listMatches` returns detail-shaped objects,
so using it as "the summaries" would make every comparison pass. The equivalence tests derive each
summary by parsing the detail through `matchSummarySchema`. The META row above weakens exactly that
and shows the app mutation going undetected — which is the proof the derivation is load-bearing.
The Home screen test was changed for the same reason: it handed the screen full details as
`matches`, and now hands it the real shape — summaries, plus details for `homeDetailIds` only.

**Two test fixtures were edited, assertions unchanged.** Both built "nobody played" from a real mock
match by zeroing `checkedIn` and setting the roster to `no_show`, but spread the base `counts` and so
inherited its `attended`: a match with one attendee in the counts and none on the roster, which
real data cannot produce. They now zero `attended` too. One counterpart assertion was added so
`attended` alone is pinned on a summary.

## Not covered, stated rather than left to be found

- **The hook's orchestration** — awaiting the two details, `ensureDetails` for a selection that moves
  between loads, and the RSVP write updating both maps — is not mounted in a test. The decision it
  runs, `homeDetailIds`, is pure and tested, and the screen test renders from the shape it produces.
- **No production re-measurement.** The owner asked for Home to be re-measured before fix 4 starts.
  That needs a real signed-in session, so it waits for the deploy. Expected: 2 + at most 2 requests on
  every load, against 2 + N before.
- **Fix 4's premise has moved.** The report says the Squad tab pays the N+1 a second time by mounting
  its own `useMatches`. On current `main` it does not — only Home and the organiser's Fixtures use it.
  Worth re-reading before fix 4 is sized.
