# Home result banner — design checkpoint

Branch: `codex-og/home-banner` from `feature/matchday@efbe4d6c`

Status: design only. No app or server behavior changes in this checkpoint.

## Recommendation

Use the existing `/api/og/match/<slug>` feed image as the visual source, with two different crops
rather than two new result components:

1. **Nothing upcoming — poster leads.** Replace the experienced-player empty-state highlight with a
   wide poster crop below the honest `No matches upcoming` heading. The whole image opens the match.
   Put `Share result` and, only for an eligible organiser, `Call the next one` immediately below.
2. **Upcoming match — “Last time” strip.** Keep Next match first. Add a shallower poster crop under it
   for 72 hours after the latest match reveals, labelled `LAST TIME`; the whole strip opens that
   settled match. Do not repeat the two actions here: Next match is still the screen's decision.

On wide web the poster stays in the main column. Existing contextual facts remain in the rail, so the
result does not turn Home into a poster gallery. On phone the poster spans the content width and the
empty-state actions form one two-column row.

The crop is intentional: it retains the score, squads, and headline from the exact share image while
removing footer/dead space. The endpoint remains the only visual source and tapping still opens the
match, so the banner cannot drift into a second result-card design.

## Visibility and ordering

- Choose the newest settled match by scheduled reveal order: match end (`kickoffAt + durationMin`)
  plus the shared rating window (16 hours since #324).
- Show the `Last time` strip while `now` is no more than 72 hours after that scheduled reveal.
- A disputed result continues to have no public score because the existing OG endpoint is the image
  authority; Home does not reconstruct result facts.
- Hidden ratings, bilateral blocks, profile visibility, and anonymity remain owned by the endpoint.
- With no upcoming match, show the latest poster before legacy last-match/record rotation. If no
  eligible poster exists, retain today's empty Home unchanged.
- With an upcoming match, place the strip after Next match and before `Also coming up`.

This can stay app/shared JavaScript only. `MatchSummary` already supplies `slug`, `status`,
`kickoffAt`, `durationMin`, result state, counts, threshold, and viewer permissions. A small shared
predicate can mirror the existing reveal schedule without a database or API expansion.

## Rendered mockups

These captures use the real result-card renderer evidence image rather than a redrawn placeholder.
Phone captures are exactly 390×844; wide captures are exactly 1440×900.

| Home state | Phone, light | Phone, dark | Wide, light | Wide, dark |
| --- | --- | --- | --- | --- |
| Nothing upcoming | [view](home-banner-mockups/phone-empty-light.png) | [view](home-banner-mockups/phone-empty-dark.png) | [view](home-banner-mockups/wide-empty-light.png) | [view](home-banner-mockups/wide-empty-dark.png) |
| Match upcoming | [view](home-banner-mockups/phone-upcoming-light.png) | [view](home-banner-mockups/phone-upcoming-dark.png) | [view](home-banner-mockups/wide-upcoming-light.png) | [view](home-banner-mockups/wide-upcoming-dark.png) |
| Match is on | [view](home-banner-mockups/phone-on-light.png) | [view](home-banner-mockups/phone-on-dark.png) | — | — |

The source artwork is `result-card-evidence/poster-light-feed.png` (and its dark counterpart), so
the score, squads, match facts, pending label, and report crop match the current endpoint output.

## Two later reasons to reopen Home

### Your run

Show `4 in a row` from the viewer's existing finished-match attendance, paired with the already
available lifetime show rate. This celebrates reliability without a leaderboard or comparison to
other people. It belongs in the empty-state wide rail or below the poster on phone, not over the
result image.

### Squad pulse

Show `14 are in · 2 more needed` from the next match's existing confirmed count and threshold. It is
more actionable than a generic activity feed and uses facts Home already loads. When the threshold is
met, switch to `Saturday is on` rather than rewarding ever-larger numbers.

## Owner choice before implementation

Approve or revise these three decisions:

1. Full-width poster crop for empty Home and compact `Last time` crop when a match is upcoming.
2. Empty-state actions only: `Share result`, plus organiser-only `Call the next one`.
3. If a follow-on reason is selected, prefer **Squad pulse** while a match is upcoming and **Your
   run** only when Home otherwise has no future action.

## Handoff

Next owner: product owner. Required reasoning: low. Immediate action: pick or revise the three design
decisions above. Following-stage blocker: do not implement until that visual choice is recorded.
