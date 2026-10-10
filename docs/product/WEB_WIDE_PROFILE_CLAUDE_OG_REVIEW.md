Status: accepted

# Wide Profile tab (phase 3, slice 4) — Claude OG review

**Reviewer:** Claude OG · **author:** Codex Third · **reviewed tip:** `codex-third/web-wide-profile@3f6a92c` (on `feature/matchday@d582ec4`,
merged cleanly with `849381c`; integrated as `feature/matchday@5414797`).

Accepted, no findings. At ≥ 1024 px on the web the player Profile keeps the shirt, rating and history in the main column and moves
Account, feedback, the tour, the Player/Organiser switch and the reliability badge into the context column; native and narrow web
keep the existing composition. Organising mode (Account shown as the third tab) gets feedback and the mode switch in the column and
hides its own theme row only as a tab at wide widths, where the tab bar draws it; Account as a stack page keeps its theme row, so
slice 1's rule holds. The mode switch on Profile reuses `updateProfile({ appMode })` and the existing refusal copy.

**Screenshots** (the author disclosed it could not export them; captured by the reviewer from the demo at this tip):
`docs/release/evidence/web-wide-profile/` player at 1280, 1440 and 375. The organiser capture was not taken; the composition tests
cover the organiser column.

Focused (author): 4 files / 42 tests; mobile typecheck. Integration gate: fast 2,888 · typecheck.
