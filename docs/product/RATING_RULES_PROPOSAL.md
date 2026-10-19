# #272: whole-squad ratings and lateness — proposal only

Owner decision required before implementation. Based on main `a98d20cf` and the
owner's October 18 board decisions. No application behavior changes in this branch.
Reviewer: Claude OG. Implementation depends on integrating #271's arrival recording.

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
- Home, match prompts and opted-in pushes use the same eligibility and submission
  state, including non-players: **"Rate the players from {match}"**. Existing
  notification preferences, deduplication and safe deep links remain in force.

## Recommended lateness rule

Only an attended player who committed **before kickoff** is liable: an RSVP-in
commitment or a recorded "coming late" declaration with an ETA before kickoff.
The declaration does not by itself excuse lateness; a separately recorded excuse
does. Arrival is #271's check-in or accepted vouch timestamp, never the time ratings
are submitted. Use the actual scheduled kickoff, not the declared ETA, as the baseline.

Someone whose first commitment is at/after kickoff is a walk-in: **"Joined on the
day"**, no penalty. Do not infer commitment from the mutable roster `rsvpAt` alone:
use timestamped commitment events (or persist an immutable commitment snapshot).
Toggling out/in after kickoff cannot erase an earlier commitment. Missing reliable
historical commitment/arrival evidence means no automatic deduction, not a guess.

Proposed deduction, in the day card's visible 0–100 points:

```text
chargeableSeconds = max(0, arrival - kickoff - 60 seconds)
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

## After approval only

Build shared rules and server/mock parity first; then eligibility, audience/push/Home,
reveal/history/podium/share projections and accessible app explanations. Tests must
cover self exclusions everywhere, 2/3-rater privacy boundary, non-playing members,
opponent opt-in, removals, reveal races, exact grace/block boundaries, 3/6/12-rater
examples, scale conversion, floors, walk-ins versus precommitted late arrivals,
vouch corrections, excuses, retries and ten-match rollover. Run affected suites,
workspace typechecks and combined release/runtime checks before any publication.

**Decision requested:** approve this started-block timing and dynamic cap, or adjust
them. Stop after pushing this proposal; do not build, merge or publish yet.
