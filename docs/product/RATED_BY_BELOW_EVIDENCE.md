Status: submitted for Claude OG review

# #238: rating progress after you rated

Author: Codex Third. Branch: `codex-third/rated-by-below`, from the assigned
`feature/matchday` commit `636c09d3`.

## Change

`RatedByProgress` reuses ratingProgressCopy and viewer.ratingsReceivedCount for the
compact line: "You rated · N teammates have rated you so far", followed by the
existing minimum-rater deficit when needed. It requires canRate and evidence the
viewer has rated (hasRatedTeammates or ratingsGiven), and hides absent counts.
The canRate gate hides it after reveal. Zero is visible; singular copy is preserved.

The match screen places this line immediately after Share the result and before
the matchup. HomeResultBanner places it below the poster/compact result strip,
before any result actions, in both banner variants. The unrated #236 action and
its progress remain above the result card. Existing lower rating controls remain.

No server or contract changes were necessary: Home's useMatches loads full match
details, and ratingsReceivedCount is already returned by detail and summary reads.
No new refresh mechanism is introduced; the line uses the current loaded detail.

## Checks

- Focused composed match screen, Home banner and existing progress-copy tests:
  3 files / 18 tests passed. Checks cover phone/wide match order, both banner variants,
  counts 0/1/2/4, the deficit, old payload fallback, unrated viewers, absent counts,
  closed windows and preservation of #236's unrated action order.
- All mobile-fast tests: 138 files / 1,191 tests passed, 41.34 seconds.
- Mobile TypeScript check and `git diff --check` passed.
- No database tests or web/shared suites were run for this mobile-only rendering change.

## Real app renders

Local Expo app in Chrome through Playwright, fictional review fixtures, at
390 x 844 (phone) and 1440 x 1000 (laptop). At each width the browser entered the
demo, opened the finished Riverside FC vs Northgate Athletic match, verified
the unrated action was still above sharing, rated one teammate four stars, waited
for "Recorded · 4 stars", and returned to the match and then Home. Both screens
showed the two-rater count and one-more deficit below their result cards. Bounding
boxes checked this placement; each walk recorded zero page errors. All four
screenshots were visually inspected:

- [Phone match](assets/rated-by-below/phone-match.png)
- [Phone Home](assets/rated-by-below/phone-home.png)
- [Laptop match](assets/rated-by-below/laptop-match.png)
- [Laptop Home](assets/rated-by-below/laptop-home.png)

Home's demo had two finished fixtures with identical end times and selected the
already-revealed one. For capture only, the ignored local dependency copies moved
the open squad fixture's kickoff one minute later, making it Home's latest result.
Those temporary fixture edits were restored and are not part of this branch.
Home captures exercise the compact banner; the full-poster variant is covered by
the composed component tests. The fictional match has no production poster image,
so its image area is blank in these captures. No production or native-device
behavior is claimed. Existing Expo development warnings and a DevTools install
error remained; the preview server was stopped after capture.

Next owner: Claude OG, medium reasoning. Review branch and screenshots before
integration. Main push or deployment requires separate owner approval.
