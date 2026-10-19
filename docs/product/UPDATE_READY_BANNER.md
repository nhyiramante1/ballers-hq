# Deferred update banner (#294)

JS-only follow-up to #284. The existing eight-second launch hold remains unchanged.
An update downloaded in time still reloads underneath that hold. If the hold expires,
the app opens and the native fetch continues; it is not cancelled or restarted.

## User experience

- A quiet `Downloading update…` banner appears above the shared screen content once
  the app is usable. It does not cover controls, prevent interaction, or create a dialog.
- On successful late completion it becomes `Update ready · Restart to get the latest`,
  with Restart and Dismiss. Nothing reloads just because the download finished.
- Dismiss hides the banner for the rest of this JS session, including a download that
  completes later. The cached update is retained for the next cold launch.
- Restart requires the app to be active, on Home, without a focused input or tracked
  pending mutation. Otherwise the banner asks the user to finish and return Home;
  it does not navigate away or discard a draft.
- After an accepted Restart, mounted content is briefly covered to prevent a new
  action racing the reload. Safety is rechecked before and after persistent storage.
  The target uses the existing reload-attempt marker, written before `reloadAsync`.
- A failed/hung restart gets an eight-second limit and a dismissible close/reopen
  fallback, without another Restart action or an automatic retry loop.
- As with the original gate, JS can prevent a late reload request but cannot cancel
  a native reload already dispatched. The deadline bounds the JS cover, not native
  execution time; the persistent marker prevents redispatching that target.
- Download failures remove the banner. A fresh cold launch can check again. Disabled
  native updates, development, web, offline handling and normal launch fallback retain
  the existing launch gate's behavior. This banner itself does not enable updates.

The banner lives inside `Screen`'s existing safe area, ahead of scrolling content.
Modal sheets suppress their duplicate. Screens outside that shared primitive do not
gain a new overlay or safe-area provider. The pending download/cache also prevents a
later foreground check from automatically reloading an update the user deferred.

## Integration with #295

This branch starts from main at `dc8f08c2`, before #295 (`aef702f3`) is merged. It does
not replace or duplicate that launch-check fix. When combining the branches, preserve
#295's native eligibility check, first-activation handling, removal of the network
preflight, independent `canCheck`/`canReload` guards, splash handling, and diagnostics.
Wrap #295's SDK client with this banner controller and pass **all** its run options
through to `checkAndApplyLaunchUpdate`. In particular, do not restore the old channel
veto or network preflight from this branch while resolving `update-runtime.tsx`.

Review owner: **Claude OG**, **medium** reasoning. Review the integrated gate plus
banner, not only either branch in isolation. No native/config/package changes or EAS
publication belong to this card; expected iOS runtime remains
`0b4273df76854eac2dc3fe993d7ef03aaaf4836d`.

## Validation scope

Pure-controller tests exercise in-time reload, late ready/manual restart, dismissal
during and after download, failure/retry, safety changes across asynchronous storage,
deadline expiry, persistent loop prevention and unmount cleanup. Runtime-wiring tests
use the real launch controller/helper with simulated native SDK, AppState and storage.
Surface tests render the actual banner and shared Screen in both themes, plus the
restart cover. Optional `UPDATE_BANNER_VISUAL_DIR` writes those Screen compositions
for browser inspection; they are not a simulated full Home page.
These browser compositions use the test safe-area stub (zero insets); they do not
validate an iPhone notch, native tab-bar geometry or device accessibility behavior.

Validated on 2026-10-19: all 475 files / 4,562 tests pass with normal local
permissions, including 90 focused update/screen tests. Mobile, web, shared and database
typechecks, collection parity, whitespace checks and the local iOS Hermes export
pass. The actual SDK runtime resolver returns the full `0b4273df…` value above.
Twelve browser compositions at 320/390px in both themes have no horizontal overflow
and retain visible 44px action targets. Artifacts remain local under
`outputs/update-ready-banner-validation/`. The first restricted full run was stopped
after localhost HTTP failure and database lock timeouts; its unrestricted rerun
passes completely. No tests or application code were changed to bypass those errors.

Windows validation cannot prove actual iOS OS-level update installation or VoiceOver
behavior. Before publication, smoke-test a compatible release build: finish a slow
download while using a form, dismiss once, return Home and explicitly restart, then
verify the new update ID without a repeat-reload loop. A true offline cold launch
should still open the installed bundle and retry on a later launch.
