# #277 consumer update

The lateness reveal consumer is implemented on `codex-og/lateness-penalty`; see
[LATENESS_IMPLEMENTATION.md](LATENESS_IMPLEMENTATION.md) for persistence, corrections,
projections and the focused validation handoff. The sections below retain #272's original
approved proposal and the historical part-1 validation status. Main integration and live
activation remain separate stages.

# #272: whole-squad ratings and lateness

Approved by the owner in the October 18 22:17 board comment, with the two amendments
below. Current main through `d8703cd6` is integrated, including #271. Whole-squad
rating access is implemented in server/mock and the app prompts. The shared penalty
calculation is tested but is NOT applied at reveal yet. Reviewer: Claude OG.

## Implementation status / prerequisite gap

The earlier #271 integration gap is resolved and its arrival recording is present.
#275 still has no implemented commitment/declared-ETA contract. Do not invent
parallel fields or infer a pre-kickoff commitment from mutable `rsvpAt`.

`packages/shared/src/rating/lateness.ts` provides the independent, pure calculation
and versioned result, with raw/adjusted scores and explicit commitment evidence input.
Its focused tests cover timing, dynamic caps, scale conversion, exemptions, floors,
fractional precision and feeding the existing current-rating engine.

Implemented independently of #275:

- Active account-backed members can rate without RSVP, check-in, or a match row.
  Current membership/profile/squad suspension is checked at reads and submissions;
  persisted match sides still protect opponent consent. MVP voting is not expanded.
- Non-player ratings have full weight and count toward the minimum of three.
  Early reveal checks all currently eligible members, not just attendees.
- Non-players see Home/match rate prompts. Pushes/reminders still require adjudicated
  present/late attendance AND active membership; existing preferences/claims remain.
- Stored self-ratings are excluded from aggregates, received counts/names, submission
  state and result/podium queries; self-MVP ballots are excluded from settlement,
  podium ballot counts and the viewer's submitted-vote state. Raw rows are untouched.
- Server/database and mock tests cover non-rostered members, full weight, Home list
  projections, removals, suspension, privacy thresholds, self rows, early reveal,
  no spectator push, and persisted-side consent. Phone/wide Home screen tests cover
  a non-playing member's prompt without claiming they received a personal rating.

This is NOT a completed lateness feature. Still required after #275: authoritative
commitment/ETA/excuse integration, the opening-audience snapshot, atomic versioned
reveal penalty persistence/corrections, adjusted personal/Home/history/podium/share
projections and their database/render verification. No publication/runtime gate is
claimed for this intermediate feature branch.

Wait for #275's authoritative arrival contract before
wiring these rules. In particular, #275's note says to count from the stated ETA
once its ten-minute allowance expires, whereas the later #272 approval explicitly
says to count from **ETA + ten minutes**. This implementation follows the later,
card-specific #272 instruction; align the provider before integration. The first
minute grace applies after that baseline, just as it does after kickoff.

## Validation of this intermediate implementation

- Final complete Vitest run: **434 files / 4,212 tests passed**, including the
  real-database and separate PostgreSQL concurrency projects. Collection parity: 434.
- All four workspace typechecks passed: web, mobile, shared and database.
- Phone/wide Home and Match screen regression tests passed. This is component-level
  rendering, not a claim of physical-device or screenshot verification.
- The first broad run caught four old-policy/copy regressions. Those were corrected
  and the entire suite rerun successfully; no failing test was skipped or disabled.
- Logs: task output `outputs/rating-rules-validation/full-suite-final.log`.
- No package/lockfile/native/config changes, production writes, deployment, main push,
  iOS export or fleet-runtime confirmation. This partial branch is not publish-ready:
  the approved lateness feature still needs #275 and the remaining integration above.

## Who can rate

- Every active, unsuspended member of the match's squad can rate the players who
  actually played, even if the member did not RSVP or attend. Full weight; each
  distinct non-self rater counts toward the existing minimum of three per player.
- For accepted squad-vs-squad matches, include both squads' active members, retaining
  the existing opponent opt-in and symmetric block boundaries. Do not give a neutral
  organiser or unrelated squad access. Guests without accounts cannot submit ratings.
- Self-ratings and self-MVP votes never count: reject new writes and filter stored
  rows from every average, threshold, result/share projection and MVP settlement.
  Opening performance ratings does not itself expand MVP voting eligibility.
- Keep the existing post-full-time window, anonymity rules and reveal deadline.
  The current early-reveal optimisation must use the whole eligible audience, not
  just attendees: don't close while non-playing members still have time to rate.
  Capture that audience when ratings open; later joins may rate while the window
  remains open, and removals/suspensions revoke future access, not accepted ratings.
- Home and match prompts include eligible non-players: **"Rate the players from
  {match}"**. Only people who actually showed up (present/late) receive rate pushes
  and reminders. Keep existing submission checks, notification preferences,
  deduplication and safe deep links; do not expand push recipients to spectators.

## Recommended lateness rule

Only an attended player who committed **before kickoff** is liable: an RSVP-in
commitment or a recorded "coming late" declaration with an ETA before kickoff.
The declaration does not by itself excuse lateness; a separately recorded excuse
does. Arrival is #271's check-in or accepted vouch timestamp, never the time ratings
are submitted. The baseline is scheduled kickoff, except that an approved pre-kickoff
"Coming late" declaration uses the stated ETA **plus ten minutes** instead.

Someone whose first commitment is at/after kickoff is a walk-in: **"Joined on the
day"**, no penalty. Do not infer commitment from the mutable roster `rsvpAt` alone:
use timestamped commitment events (or persist an immutable commitment snapshot).
Toggling out/in after kickoff cannot erase an earlier commitment. Missing reliable
historical commitment/arrival evidence means no automatic deduction, not a guess.

Proposed deduction, in the day card's visible 0–100 points:

```text
baseline = declared ETA + 10 minutes, or kickoff if not arranged
chargeableSeconds = max(0, arrival - baseline - 60 seconds)
basePenalty = ceil(chargeableSeconds / 300 seconds)
n = distinct valid non-self raters for THIS player
w(n) = n / (n + 2)                 # existing engine match weight
cap(n) = 10 * w(3) / w(n) = 6 + 12/n
penalty = min(basePenalty, cap(n)) # only once n >= 3
adjustedDay = rawDay - penalty    # bounded by the existing rating floor
```

The first minute is free; each started five-minute block thereafter costs one point.
Exactly 1:00 late costs zero; 1:01 through 6:00 costs one. This makes 45 minutes
late cost nine before the cap. At 5/20/60 minutes, the base deduction is 1/4/12.

| Valid raters | Match weight | Dynamic day cap | 15 min late | 60 min late |
|---|---:|---:|---:|---:|
| 3 | 0.6000 | 10 | -3 | -10 |
| 6 | 0.7500 | 8 | -3 | -8 |
| 12 | 0.8571 | 7 | -3 | -7 |

Why a smaller cap with more raters: more raters already give this match more influence
on current rating. At the cap, `w * penalty` is always six day-scale points, so a
larger audience cannot amplify the maximum weighted punishment. Below the cap,
the ordinary confidence weighting still applies. This balances maximum impact;
it does not make every player's displayed current-rating drop identical.

**Scale safety:** today's engine uses 50–99, while the day card maps stars to
20–100 (both displayed as whole numbers without `/100`). Do not subtract a day
point directly from engine score. Subtract `penalty * 49/80` from the existing raw
engine aggregate, clamp at 50, and use the corresponding actual deduction on the
day card. Keep the existing raw averages; do not round-trip through displayed
integers. Preserve precision until presentation, including fractional dynamic caps.

Current rating keeps the existing starting prior (80, weight 1), last ten qualifying
matches and recomputation. The penalty is applied once to this match's score,
not once per rater or directly to the profile. Its isolated current-rating cost is
`w * actualPenalty * 49/80 / (1 + sum(window weights))`, before display flooring.
For a first qualifying match at the cap, this is approximately 2.30/2.10/1.98
current points for 3/6/12 raters; with history it is smaller. A day penalty of ten
does NOT mean a ten-point current-rating drop. No attendance-only deduction below
three valid raters, for on-time/excused players, walk-ins, or no-shows.

## Where it shows and what is preserved

The personal reveal and its rendered share image show the adjusted **On the day**
number, with **"Late 45 min · -9"** when that is the actual deduction. A details row
shows **"Before lateness 80 · Late deduction 9 · On the day 71"**. Fractional actual
deductions use up to two decimals in the explanation so a fractional cap isn't
misrepresented as an integer. Walk-ins show "Joined on the day" instead.
Current rating remains separately labelled. All personal, Home, history, podium
and share projections use one shared adjusted result; rating-based podium ranking
uses that result too. Explicit MVP ballots stay separate and are not auto-deducted.

Keep raw ballots immutable and private. At reveal, persist the rules version, raw
aggregate, valid rater count, commitment/arrival evidence, excuse state, deduction
and adjusted score atomically. A retry cannot double-charge. Later attendance
corrections require an audited recomputation of history/profile/share versions,
not another subtraction. No silent retroactive penalties or production backfill.

## Remaining implementation after prerequisites

Build shared rules and server/mock parity first; then eligibility, audience/push/Home,
reveal/history/podium/share projections and accessible app explanations. Tests must
cover self exclusions everywhere, 2/3-rater privacy boundary, non-playing members,
opponent opt-in, removals, reveal races, exact grace/block boundaries, 3/6/12-rater
examples, scale conversion, floors, walk-ins versus precommitted late arrivals,
vouch corrections, excuses, retries and ten-match rollover. Run affected suites,
workspace typechecks and combined release/runtime checks before any publication.

**Next:** reviewer/provider integration for #271 and #275, then complete the feature
on this branch and push for Claude OG review. No main push or publication authorized.
