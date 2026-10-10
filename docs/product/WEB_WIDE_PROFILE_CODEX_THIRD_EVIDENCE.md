# Web wide Profile — Codex Third evidence

## Scope

- Board card: #153
- Base: `feature/matchday` at `d582ec4`
- Branch: `codex-third/web-wide-profile`
- Surface: Profile tab at web widths of 1024px and above
- Runtime, native, and narrow-web behavior remain on the existing path.

## Ownership by mode and width

| Surface | Main column | Context rail |
| --- | --- | --- |
| Player, wide web | Shirt, rating, and player history | Account, feedback, tour, mode switch, and reliability |
| Player, native/narrow | Existing Profile composition, including Account and reliability | Not rendered |
| Organiser, wide web | Existing Account/settings surface | Feedback and mode switch |
| Organiser, native/narrow | Existing Account/settings composition | Not rendered |

The organiser rail intentionally omits the player reliability and tour controls. An organiser is not necessarily a player, and the Account surface already owns the organiser's account settings. At wide widths the top tab bar owns the theme control, so the Account surface suppresses its duplicate theme row only in that exact layout.

## Automated verification

```text
vitest: 4 files passed, 42 tests passed
mobile typecheck: passed
git diff --check: passed
```

The focused tests cover the 1023/1024 wide-layout boundary, player narrow ownership, player wide rail ownership, organiser wide rail ownership, and single ownership of the mode control.

## Visual verification

The running Expo web app was inspected at a reported 1280x900 viewport in both light and dark themes and in both player and organiser modes. The player layout showed the player card/history in the main column and Account, feedback, tour, mode, and reliability in the context rail. The organiser layout showed Account/settings in the main column and feedback plus mode in the context rail. The measured context rail was 330px wide, ended at x=1234 in a 1280px viewport, and the document reported no horizontal overflow.

The available browser channel allowed live inspection but did not provide a safe repository-file export for screenshots, and it did not apply subsequent exact 1440, 1024, or 375 viewport requests. Those requested screenshot artifacts are therefore not committed. Exact breakpoint behavior is covered by the focused view-model and composition tests, but the remaining viewport screenshots should be captured before final visual sign-off.
