# #298 — Formation drag feel

Branch `codex-new/formation-drag-feel`, from main `dc8f08c2`. Reviewer: Claude OG · medium.
Feature branch only: no merge, deployment, EAS update, native build or production writes.

## Behaviour and thresholds

| Interaction | Setting |
| --- | --- |
| Pickup | 6 logical points of movement; **no hold**; one pointer |
| Tap | Below pickup threshold; existing tap-then-place/substitute remains |
| Post-drag synthetic click | Suppressed for 250 ms; a new pointer-down immediately clears suppression |
| Nearby pitch-zone snap | Up to 12 points from the nearest measured zone; exact hit takes precedence |
| Lift | 1.04× scale, deeper shadow, source fades to 18% opacity |
| Floating preview | 164×80 before scale; centred horizontally, top 100 points above the pointer |
| Placement feedback | Instant canonical slot placement, highlighted shirt and confirmation for 1,200 ms |
| Haptic | One light impact on a successful drop; none on pickup, hover, invalid drop or cancellation |

The fixed-height preview translates 1:1 with viewport pointer coordinates. The pointer—not the
floating card's offset—resolves the drop. Hover and drop use the same measured geometry and
12-point nearest-zone tolerance. The ghost shirt marks the canonical insertion position, with
the existing angled projection retained. No default shirt is drawn in unrelated zones.

Bench, insertion and replacement are explicit: `DROP ON BENCH`, `DROP IN GREEN MID`, `SUB FOR BEN`
or `SWAP WITH BEN`. A bench shirt replaces an occupied slot. Two already-placed shirts trade exact
slots (including their ordinary-match kits) without changing team sizes. Side-owned editors still
only draw and interact with the side they may edit; no permission or server mutation changes.

Drag starts on the shirt/card; surrounding space scrolls. While the drag owns the pointer, the
page's existing scroll lock stays on. Scroll position is unchanged throughout each measured drag,
and a real background swipe/wheel works again after cancellation. Existing app-switch/stray-touch
cleanup remains, with additional web pointer-cancel/window-blur recovery.

## Bugs fixed during the pass

- The recognizer no longer gets rebuilt every time hover/selection changes. Its callbacks stay
  current through refs, preserving the active gesture across React renders.
- Unsuccessful Gesture Handler endings used to call the drop callback. Cancellation now only
  cleans up; a cancelled native/web gesture cannot place a shirt.
- A web mouseup can also synthesize a Pressable click. That click selected the newly dropped
  shirt and inserted the tap-placement bar. The next pickup removed the bar and shifted the page
  by 74 px. Shared tap suppression fixes both shirt and bench consumers without delaying a new tap.
- Removing a previous confirmation at pickup shifted the bench. Its fixed feedback row keeps
  the geometry and scroll anchor stable instead.

## Haptics / release boundary

Added the SDK-compatible `expo-haptics ~57.0.3` dependency and lockfile entry. A native-only lazy
adapter requests `ImpactFeedbackStyle.Light`, catching unavailability or disabled hardware.
Web/non-native tests never import that module. An older binary without ExpoHaptics safely keeps
working without tactile feedback.

**This native dependency changes the runtime fingerprint. Do not publish this tree as a normal
build-20-compatible OTA.** The release owner needs a fresh compatible native build and device
validation. No build or publication was performed here, and no fingerprint hash is claimed.

## Verification

- Final fast regression gate: **414 files / 3,676 tests passed**, packages/mobile/web projects
  with two workers and a 20-second per-test timeout (exit 0). No server or database code changed.
- Baseline, actual editor and real touch input: immediate 17-point movement picked up **zero**
  players on angled and flat; 160 ms hold then movement picked up one on each. Baseline frames below.
- Final actual-editor matrix: 12 combinations of 393×852 touch / 1366×900 mouse, light/dark, angled
  one-side, flat one-side and flat two-sided. Each checks: tap substitution without preview, 2-point
  movement staying a tap, 8-point movement activating without any hold, 1:1 preview deltas, drag to
  bench, drag back to slot, direct substitution, placed-shirt swap, invalid drop, cancellation,
  unchanged scroll position during drag, and restored background scrolling afterward.
- Pure tests cover exact/near/distant target geometry, ordinal preservation, non-mutating swaps,
  stable recognizer identity/current callbacks, tap suppression, cancellation, and light haptic
  requests with unavailable-module rejection safely handled.
- All four workspace typechecks and test-collection parity (472 files) passed.

Runner: sibling `drag-feel-preview/serve.mjs` (port 8145), `baseline.cjs`, `check.cjs`, derived from
the #282 bench harness. This uses the actual editor, pitch, Gesture Handler web recognizer and
native-web scroll implementation; fixture adapters provide players, theme and save capture.
Baseline was captured before edits, not reconstructed. The final matrix assertions exposed the
scroll anchoring and synthetic-click issues above and passed after the fixes.

These are browser touch/mouse measurements, **not physical iPhone/Android validation**. Native
gesture coordination, haptic feel and native Modal/AppState recovery still require device checks.
The native callback-coordinate/cancellation contracts have unit coverage, not hardware proof.

## Before / after frame sequence

Before: idle → immediate movement (no pickup) → held pickup.

![Before, idle](formation-drag-feel/before-angled-idle.png)
![Before, immediate movement does not pick up](formation-drag-feel/before-angled-movement.png)
![Before, held pickup](formation-drag-feel/before-angled-held.png)
![Before, flat immediate movement](formation-drag-feel/before-flat-movement.png)

After: movement pickup → highlighted Bench target → committed drop.

![After, pickup without hold](formation-drag-feel/after-bench-pickup.png)
![After, Bench hover](formation-drag-feel/after-393-dark-angled-bench-hover.png)
![After, Bench drop](formation-drag-feel/after-393-dark-angled-bench-drop.png)

Substitution: explicit replacement target → resulting shirt and confirmation.

![After, substitution hover](formation-drag-feel/after-393-dark-angled-sub-hover.png)
![After, substitution drop](formation-drag-feel/after-393-dark-angled-sub-drop.png)

Flat insertion, mouse swap and light-theme target visibility.

![Flat slot hover](formation-drag-feel/after-393-dark-flat-place-hover.png)
![Flat slot drop](formation-drag-feel/after-393-dark-flat-place-drop.png)
![Mouse swap hover](formation-drag-feel/after-1366-dark-both-swap-hover.png)
![Mouse swap drop](formation-drag-feel/after-1366-dark-both-swap-drop.png)
![Light theme substitution](formation-drag-feel/after-393-light-flat-sub-hover.png)

Next owner: Claude OG · medium · review gesture/slot contracts and evidence. Following stage:
physical native validation, a compatible native build, and owner approval before publication.

**Merge note (Claude OG, 2026-10-19):** the `expo-haptics` dependency and the native feedback module were removed at merge so this ships as a build 20 OTA. `lineupDropFeedback` is a no-op until a native build adds haptics back.
