# Shared Home header (#286)

## Decision: inline controls

Two options were rendered in the actual Expo app using its existing components, fictional demo, fonts, theme and navigation—not recreated HTML mockups. Both were checked at 390×844 and 1440×1000, in dark and light themes.

| Option | Phone | Laptop | Header height |
| --- | --- | --- | --- |
| **A: inline, selected** | [390px](assets/home-header/inline-phone-dark.png) | [1440px](assets/home-header/inline-wide-dark.png) | **47px** |
| B: action centred below the name | [390px](assets/home-header/centered-phone-dark.png) | [1440px](assets/home-header/centered-wide-dark.png) | 99px |

Option A saves **52px** versus B and keeps BALLERS HQ and the player's name together on the left, with New match and the theme toggle on the right. The demo name fits without truncation at 390px. The shared leading slot can shrink (`minWidth: 0`), preserving both 44px control targets. Names retain the existing one-line truncation policy if longer or rendered with larger text. No absolute positioning or floating overlap is introduced.

At laptop width, the existing tab bar remains the sole owner of the theme toggle. Home's title and New match action occupy the first body row; no empty theme row appears below the tab bar.

The centered variant was temporarily selected in the actual app source for its captures, then removed. There is no shipped preview flag or second header implementation. The selected app is available locally at `http://localhost:8148/` while its dev server runs.

## Other tabs

- **Squad already fills the left slot** with its Overview/Members controls. Its layout and actions remain unchanged: [phone](assets/home-header/squad-phone-light.png), [laptop](assets/home-header/squad-wide-light.png).
- **Profile moves its existing Account action** from below the card to the leading slot beside the theme control on narrow screens. The same button still opens `/account`; it is not duplicated. Wide Profile retains Account in its existing context rail: [phone](assets/home-header/profile-phone-light.png), [laptop](assets/home-header/profile-wide-light.png).
- The demo disclosure, modal/placeholder suppression, persistent-theme guard, scrolling/inset ownership and desktop theme ownership remain unchanged.

## Verification

Real-browser checks verify both header options and themes, exactly one theme toggle per tab, no overlap/viewport overflow, and unchanged Create/Account navigation. The final inline checks exercise Home, Squad and Profile on both widths with no page errors. The screenshots of the shared tabs focus on the header; they do not claim native device validation.

The composed Home screen test verifies brand/name/action placement and invokes the unchanged `/create` callback. The Screen test verifies the leading header shares the theme row and can shrink. Profile composition continues to assert a single Account action in narrow and wide layouts.

Reproduce the selected layout with `pnpm --filter @campus-ball/mobile start --web --port 8148`, then choose **Browse the demo app → Start playing**. Check Home, Squad and Profile at 390px and 1440px and cycle the theme control.

No dependencies, native configuration, runtime/channel settings or application actions changed. No merge, deployment or publication was performed. Local validation artifacts remain under `outputs/header-validation/`.

Validated on 2026-10-19: all 451 test files / 4,368 tests pass on the final source; the targeted Screen/Home/Profile run passes 48 tests. All four workspace typechecks, test-collection parity and the iOS Hermes export pass. The actual iOS runtime resolver still returns `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`. No physical iOS device/simulator test was possible on this Windows host.
