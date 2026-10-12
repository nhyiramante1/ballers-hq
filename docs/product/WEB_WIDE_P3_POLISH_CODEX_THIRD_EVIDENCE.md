Status: submitted

# Web wide P3 polish — Codex Third evidence

## Scope

- Board card: #187
- Base: `origin/feature/matchday` at `0bb3af11`
- Branch: `codex-third/wide-polish`
- Findings: the Home check-in card truncated a long venue, and the own-squad marker sat in the seam between the crest and squad name.

## Result

1. The check-in prompt now carries its venue name separately from the complete accessible action. The visible card gives the venue both title lines; the eyebrow and button already communicate the action, while assistive technology still reads “Check in at {venue}” plus the timing line.
2. The yellow own-squad marker moved from the crest's name-side edge to its outer edge. It retains the same meaning, colour, geometry, and accessibility label without interrupting the identity row.
3. Both changes use the shared components, so wide Home, wide match detail, and narrow web remain on one implementation rather than acquiring breakpoint-only copies.

## Visual evidence

- Before: `codex-new/web-inventory-3:docs/assets/web-inventory-3/player-1440-home-light.png` shows “Check in at / Riverside Trainin…” in the rail; `player-1440-match-before-lock-light.png` shows the yellow marker between the crest and name.
- After: the running Expo web app was inspected at 1440 × 900 in light and dark themes, at the 1024 × 900 wide boundary, and at 375 × 812. The Home card rendered the venue as the title with no prefixed line competing for its two-line allowance. The marker stayed on the crest's outer edge on Home and match detail, with no overlap into either squad name. The 375 px Home and match views had no horizontal overflow or clipped control.
- The browser-control channel displayed the after captures inline but did not expose a repository-file export. The exact viewport observations above are therefore recorded here; the existing before captures remain on the inventory branch.

## Automated verification

```text
focused: 4 files / 14 tests passed
mobile typecheck: passed
git diff --check: passed
```

Focused coverage pins the long venue separately from the accessible action, the marker's outer-edge placement, the two-chair matchup behavior, and the existing wide Home context routing.

Mutation replay restored the old visible `prompt.title` and old name-side `right: -4` marker placement together. The two focused assertions failed at their intended seams (2 failed / 6 passed); after restoration, both files passed 8/8.
