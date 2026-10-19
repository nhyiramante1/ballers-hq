# Modern confirmation dialogs

Board #308. Branch: `codex-third/modern-dialog`. Base: `1baa4c2f`.
Review owner: Claude OG, medium reasoning. Push only; no merge or publication.

## Design

- Phones use a full-width bottom sheet with 24px top corners. Wide web uses a centred 480px card at the existing 1024px wide-layout breakpoint.
- Both use the current theme's panel, border, secondary text, section title and existing `ActionButton`. The dim backdrop is deliberate on iOS, Android and web; no platform-specific blur dependency is needed.
- Main choices appear first, filled. Destructive choices use `danger`; keep/cancel choices remain `secondary`. No business callbacks or copy changed.
- Buttons keep the existing minimum 48px height. The longest requested label, "Remove from history", fits on one line at 393px with normal text size. Larger accessibility text can wrap naturally rather than clip.
- Content scrolls within the available window height. Bottom padding respects the safe-area inset; the surface stays clear of the top inset on short screens.

## Real-screen comparison

These are the actual Expo web app, using the actual match route and its fictional demo data, not recreated HTML or isolated mockups. Chrome viewport: 393 x 852 for phones and 1440 x 1000 for wide web. Light and dark are the app's theme preferences. Reduced motion was enabled for stable captures.

| Real match screen | Before | After |
| --- | --- | --- |
| Not played, dark | ![Before dark not played](assets/modern-dialog/before-phone-dark-not-played.png) | ![After dark not played](assets/modern-dialog/after-phone-dark-not-played.png) |
| Not played, light | ![Before light not played](assets/modern-dialog/before-phone-light-not-played.png) | ![After light not played](assets/modern-dialog/after-phone-light-not-played.png) |
| Remove history, dark | ![Before dark remove history](assets/modern-dialog/before-phone-dark-remove-history.png) | ![After dark remove history](assets/modern-dialog/after-phone-dark-remove-history.png) |
| Remove history, light | ![Before light remove history](assets/modern-dialog/before-phone-light-remove-history.png) | ![After light remove history](assets/modern-dialog/after-phone-light-remove-history.png) |
| Restore, dark | ![Before dark restore](assets/modern-dialog/before-phone-dark-restore.png) | ![After dark restore](assets/modern-dialog/after-phone-dark-restore.png) |
| Restore, light | ![Before light restore](assets/modern-dialog/before-phone-light-restore.png) | ![After light restore](assets/modern-dialog/after-phone-light-restore.png) |
| Not played, wide web | ![Before wide not played](assets/modern-dialog/before-wide-dark-not-played.png) | ![After wide not played](assets/modern-dialog/after-wide-dark-not-played.png) |

Reproduce from the demo entrance: Browse the demo app, Start playing, open Riverside FC vs Northgate Athletic, then This match didn't happen. Confirming that fictional action exposes Undo not played and its restore confirmation. For removal, leave it not played and advance only the browser's fictional clock by 73 hours, past the restoration window, then open Remove from history. No real account, match or production data was changed.

## Complete caller audit

| Caller | Main action | Secondary action | Tone |
| --- | --- | --- | --- |
| Match cancelled-state restore | Confirm | Keep as is | Primary |
| Match arrival ETA | Each minute choice | Cancel | Primary choices |
| Match not coming | I'm out | Never mind | Danger |
| Match resume | Undo Full time | Keep ended | Primary |
| Match end now | Full time | Not yet | Primary |
| Match not played / restore | Confirm | Keep as is | Danger / primary according to state |
| Match undo attendance vouch | Undo vouch | Keep vouch | Danger |
| Match vouch undone notice | Redo | Done | Primary |
| RemoveHistoryControl | Remove from history | Keep in history | Danger |
| RsvpControl side choice | Each squad | Cancel | Primary choices |
| PendingInvitationNotice | View | Later | Primary |
| ClientUpdateGateScreen | Update app | Not now, nudge only | Primary |
| Account demo update previews | Same ClientUpdateGateScreen | Same gate rules | No separate dialog implementation |

Callers declare emphasis explicitly. The shared surface makes a stable main-first partition without mutating caller arrays. Existing emphasis was retained wherever already correct. Blocked update gates remain non-dismissible, including the no-store-link state with no actions.

## Accessibility and motion

- The modal is named by its title. Its accessible header receives focus after the modal is shown and the surface is ready. Native uses `AccessibilityInfo.sendAccessibilityEvent`; web focuses the header directly.
- React Native Web's modal provides the focus trap and restores the opener. Browser checks on real match screens at both 393px and 1440px verify title focus, tab containment, focus return, Escape cancellation, outside cancellation, inside taps staying open, and stacked targets at least 48px high.
- Android back and accessibility escape use the same guarded cancellation callback as the backdrop. `dismissible: false` disables all these exits; dismissal never guesses or triggers a destructive action.
- Entrance is a 180ms opacity fade, not a second native modal animation. Reduce Motion makes it immediate. Query failure or a query stalled for 150ms also reveals statically. Enabling Reduce Motion during entrance stops the fade. Unmount cancels timers, animation and listeners.
- Until the preference is known, the dim barrier is present but the sheet's controls are disabled and hidden from accessibility. Late preference responses cannot start a new fade after the static fallback.

## Verification and limits

Focused tests cover theme tokens, corners, safe-area composition, ordering, tones, callbacks, guarded exits, zero-action gates, disabled entrance controls, motion lifecycle and web focus scheduling. A dedicated presentation seam keeps these assertions separate from the runtime hooks.

Validation on the final source:

- Focused dialog and caller checks: 7 files, 65 tests passed.
- Fast suite: 426 files, 3,804 tests passed using `vitest run --project=packages-fast --project=web-fast --project=mobile-fast --maxWorkers 2`.
- Mobile `tsc --noEmit` passed. Test collection parity passed across 484 files. `git diff --check` passed.
- Real-screen Chrome checks passed at 393px and 1440px. The account demo's blocked update and missing-store-link dialogs also resisted Escape and backdrop cancellation; the missing-link variant rendered no invented button.

No native config, dependency manifest or lockfile changed. Local iOS runtime resolution remains `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`.

Chrome screenshots and keyboard checks are not device certification. Physical iOS/Android, VoiceOver/TalkBack, actual hardware back, measured native safe areas and enlarged system text still need reviewer/device QA. No EAS build, deployment or publish was run.
