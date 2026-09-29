Status: accepted with fixes

# C3 social-platform picker — Codex New review

## Scope and verdict

- Author branch: `claude-og/social-picker` at `5ca23d82` (`6fe3497c` capability/form behavior plus `5ca23d82` one-row picker)
- Assigned base: `feature/matchday` at `a6baaaef`
- Review branch: `codex-new/review-social-picker`
- Server dependency: C3 server half is live on `main` at `9afe3b3`; migration `0032` is applied, per the board.
- Verdict: accepted with two reviewer-owned P2/P3 corrections. No P1, product disagreement, schema, migration, native, dependency, production, build, or deployment change.

The app sends `X-Client-Capabilities: social-platform` only beside a real native build header, so the already-submitted Build 20 bundle and web continue receiving the legacy Snapchat projection. The updated native bundle can choose Snapchat, Instagram, X, or Other; the Account form sends only a changed platform, and public player pages label the stored handle by platform.

## Reviewer fixes

1. The central picker behavior had no witness for its complete ordered option set. A missing or reordered segment could still pass every authored test. The review now fixes the contract at Snapchat / Instagram / X / Other and retains the existing label/default assertions.
2. After choosing Instagram, X, or Other, invalid input still said “A Snap handle…”. The review changes the validation copy to “A social handle…” and corrects the adjacent player-page source comment so the implementation no longer documents a Snapchat-only rule.

## 390 px and chair pass

- [Playing Account, dark](../assets/social-picker-review/playing-account-dark-390.png)
- [Playing Account, light](../assets/social-picker-review/playing-account-light-390.png)
- [Organising Account, dark](../assets/social-picker-review/organising-account-dark-390.png)
- [Organising Account, light](../assets/social-picker-review/organising-account-light-390.png)
- [Public player page, dark](../assets/social-picker-review/player-label-dark-390.png)
- [Public player page, light](../assets/social-picker-review/player-label-light-390.png)

At 390 × 844, all four equal segments remain on one row in both themes, with the generic icon, label, selected fill, and handle field legible. Selecting Instagram changed the input's accessible name to `Your Instagram handle`; saving retained the platform; switching from the playing chair to the organising chair kept the selected platform while correctly removing nickname, shirt-number, and position fields. The public player page rendered the legacy demo handle with its `Snapchat` platform label. The preview-only Metro real-path accommodation and browser scripts were removed before validation.

## Mutation evidence

Removing X from `SOCIAL_PLATFORM_OPTIONS` failed the new ordered-completeness witness with the exact missing segment: **1 failed, 26 passed**. The mutation was restored before clean validation.

## Validation

- Focused mobile/client-server compatibility tests: **8/8 files, 132/132 tests passed**.
- Mobile typecheck: passed.
- Collection parity: **316 files**, passed.
- Single reviewer release run: **316/316 files and 3,300/3,300 tests passed** in 160.06 seconds. It was not rerun.
- `git diff --check`: run before publication.

## Release boundary

This is JavaScript-only. Build 20's native fingerprint remains `0b4273df…`. Claude OG may integrate this accepted review branch after the first-visit-hints review. No author correction round is required; the reviewer fixes are part of the acceptance.
