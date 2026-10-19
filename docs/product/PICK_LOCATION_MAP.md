# Pitch picker gestures and map views (#299)

Branch: `codex-third/pick-location-map`, from main `c841b58d`.
Reviewer: **Claude OG**, **medium** reasoning. Web-only: no mobile source, native
configuration, dependency, app build or OTA publication change.

## Behavior

- The configured picker occupies one fixed viewport, without a document scroll range.
  Its route-scoped CSS locks html/body overflow and overscroll only while this picker
  exists; other pages regain their normal behavior automatically on unmount.
- The map surface has `touch-action: none` and `overscroll-behavior: none`. Browser
  page pan/pull-to-refresh is not part of the picker interaction. MapKit still owns
  its map and draggable-marker gesture handling.
- Short/landscape viewports hide decorative branding and explanatory copy rather
  than pushing confirmation offscreen. `visualViewport` resize/scroll events keep
  the layout aligned with the visible area during keyboard/viewport changes; both
  listeners are removed on unmount.
- Search results scroll within their own bounded list, with contained overscroll.
  Search, marker coordinates and the existing validated `realballers://venue-pin`
  handoff remain unchanged. The missing-token fallback remains usable without a map.
- Standard / Satellite / Hybrid controls update the existing MapKit instance, without
  rebuilding it or moving the pin. Standard is the default. Only the selected map-view
  name is saved to sessionStorage; no coordinate, search query or location is saved.
  Missing, invalid, denied or full session storage cannot prevent using the map.
- The selected view is restored on a reload in the same browser tab/session. A fresh
  tab/session defaults to Standard; the preference is not a permanent account setting.

The loaded SDK is MapKit JS **v6**, so the implementation uses its current
[`mapkit.MapType` enumeration](https://developer.apple.com/documentation/mapkitjs/maptype)
with the map's [`mapType` setter](https://developer.apple.com/documentation/mapkitjs/map/maptype).
The card's `mapkit.Map.MapTypes` spelling is a
[deprecated alias](https://developer.apple.com/documentation/mapkitjs/map/maptypes),
not a separate set of map views. The built-in type control is disabled to avoid
duplicating the app's three accessible, pressed-state buttons.

## Evidence and limits

- Focused tests: session default/restore/invalid/blocked storage, no location storage,
  visible-viewport resize/scroll and cleanup, MapKit wiring, page gesture CSS,
  no-token fallback, coordinates and validated deep-link return.
- Actual Next page rendered in headless Chrome at **390×844**, **320×568** and
  **844×390**, in light and dark, plus a **390×380** compact viewport.
- Browser checks verify map-type assignment and session restoration after reload,
  no map recreation on type changes, marker final-coordinate adoption, search result
  selection and internal scrolling, denied storage, no horizontal document overflow,
  reachable confirmation, and zero document scroll after a dispatched touch pan.
- Removing the picker while leaving its stylesheet loaded restores normal document
  scrolling. The keyboard-size check is a viewport simulation, not an iOS keyboard test.

Validated 2026-10-19: **478 files / 4,603 tests pass**, including all **22 focused
picker tests**. Web route generation, all four project TypeScript checks, scoped
ESLint, collection parity and whitespace checks pass. No mobile build is required
or claimed for this web-only patch.

Browser evidence uses the **real page/components with an injected local MapKit SDK
test double**, clearly labelled in captures. It verifies the app's wiring/layout, not
live Apple imagery, service credentials, or Apple's own pan/pinch implementation.
Local screenshots/logs are under `outputs/pick-location-map-validation/`. The Next
development indicator visible in captures is not product UI.

**Device release gate:** physical iOS Safari and the app's in-app browser sheet were
not available on this Windows host; the installed Playwright WebKit binary is absent.
Before owner-authorized web deployment, open Drop a pin on an iPhone, pan down and
sideways, pinch the map, drag the pin, switch all three views, search with the keyboard
open, and confirm the app return. Check Safari separately, including rotation and
session restoration. **The sheet's own swipe-to-dismiss handle/gesture is controlled
by iOS, not this page.** This patch does not disable or customize that native handle.

No account/production data, production map token, native navigation, merge or
deployment was used for validation. Push, then stop for review.
