Status: submitted

# CV-188 - Squad tab order and narrow view switch

## Implemented boundary

- Phone and narrow web put the Overview/Members switch in a new compact leading-control slot in
  `Screen`, beside the existing theme control. Other screens do not pass the slot and retain their
  existing chrome.
- Wide web keeps Overview/Members in the Squad main column because its top app bar already owns the
  theme control.
- Phone and narrow web now read Next match, squad record, Upcoming.
- Wide web keeps Next match in the context rail and now reads Upcoming, squad record, Squad members
  in the main column.
- The change is mobile source and tests only: no native dependency, server, contract, migration,
  production data, or release configuration changed.

## Owner comparison - both requested versions

Both versions were rendered from the real Expo app in the demo, at the same phone-width browser
viewport and dark theme.

| Version | What the actual screen showed |
| --- | --- |
| Current baseline, `efff8bf` | Theme control alone at the top; Overview/Members consumed a full-width row below Call a match; the record card preceded Next match. |
| Moved version, this branch | Overview/Members occupies the empty space left of the theme control; Call a match flows directly into Report and Next match; the record card follows the complete Next-match card. |

The branch carries the **moved version**. It uses one compact 190-point switch, preserves 44-point
tab targets, and leaves the theme button at the trailing edge. The direct comparison showed no
collision at phone width. This is the version recommended to ship because it removes an otherwise
single-purpose row without hiding either destination.

Wide web was also rendered from the real app. Its switch stayed full-width in the main column, Next
match stayed in the context rail, and the record moved below the Upcoming list as requested.

## Verification

- Actual-app browser walk: phone baseline and moved version rendered independently from exact base
  `efff8bf` and this branch; the moved screen was scrolled through the Next match formation to verify
  that `SQUAD RECORD` is immediately followed by `Upcoming`.
- Mobile fast suite: **128 files / 1,126 tests passed**.
- Mobile TypeScript: passed (`tsc --noEmit -p apps/mobile/tsconfig.json`).
- `git diff --check`: passed.
- The full release suite was deliberately not repeated for this mobile-only layout slice. The merge
  checkpoint can own that serialized gate under the repository's test-efficiency policy.

## Mutation replay

Each mutation ran alone and was restored before the final green suite:

| Mutation | Red witness |
| --- | --- |
| Remove the Squad screen's `leadingControl` handoff | The narrow screen test failed because its tablist disappeared instead of preceding the Squad body (1 of 10 failed). |
| Put the record back above Next match | The narrow ordering test failed at the exact Next-match-before-record assertion (1 of 10 failed). |

Next owner: Claude OG. Required reasoning: Sol Medium. Immediate action: compare the two documented
versions, accept the moved version or name the baseline preference, then merge the accepted branch
into `feature/matchday`. Following-stage blocker: owner layout choice and independent review; no
author-side release or production action is authorised.
