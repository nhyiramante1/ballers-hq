# #281: Home swipe recovery

Branch: `codex-third/home-swipe-stuck`, based on main `3fdd95ee`.

## Findings and evidence boundary

Home has no gesture-driven translate/transform to reset. Its custom pull hook only
changed the inline indicator and refreshed data. It did not own a ScrollView ref,
observe content/viewport changes, or cancel an interrupted pull. The existing Screen
documentation already describes iOS retaining an offset beyond shorter replacement
content; Squad avoided one version of that problem by remounting its keyed scroll view.
Home does not remount whenever results, prompts or history get shorter.

The deterministic regression witness is a native-event replay, not a claim to have
reproduced the owner's exact physical iPhone gesture:

1. Viewport height 800, content height 3200; an upward fling reaches offset 2000.
2. A refresh/layout change reduces content height to 400. The valid offset is now 0.
3. Keeping offset 2000 places the entire content above the visible viewport.
4. The new geometry handler issues nonanimated `scrollTo(0)`. A late old momentum
   event cannot restore the obsolete content height, and its offset is repaired too.

A second replay finishes refresh while another drag and content shrink are in flight.
Correction waits until the finger releases, then bounds the offset and returns to idle.
The same drag cannot accidentally trigger a second refresh. A genuinely new pull works.
Temporarily disabling recovery made both regression witnesses fail; restoring it passed.

There is no iOS simulator on this Windows host, no `adb`/`xcrun` command, and no Android
SDK emulator/platform-tools at the standard local SDK path. Consequently **physical
device/simulator confirmation is still required**; the event replay proves this recovery
mechanism, not that every possible UIKit/native-tab cause of the reported symptom is fixed.

## Changes

- Home and Squad pass the hook's native scroll ref through Screen, along with drag,
  momentum, cancellation, content-size and viewport-layout callbacks.
- A small, independently testable controller tracks the latest geometry and reported
  content insets. Out-of-range offsets are bounded without animation after a shrink,
  release, cancellation, momentum completion or refresh completion. A completely blank
  idle scroll is recovered even if momentum-end never arrives.
- Valid reading positions stay put. Geometry changes during a finger drag are deferred
  until release. Delayed scroll events cannot overwrite newer geometry callbacks.
- A refresh still needs a deliberate 130-point pull, an actual downward gesture and
  release. Automatic top insets, momentum bounce and an upward release do not arm it.
- Failure/rejection unlocks the next pull; an in-flight refresh stays single-flight.
  Focus/background interruption cancels gesture state. Completion after unmount does
  not update state or issue native scroll commands.
- A new keyed Squad ScrollView clears the old geometry and offset rather than being
  scrolled to the old squad's position. The indicator reserves no space at rest, as before.

## Validation / release boundary

- Full test run: 445 files / 4,301 assertions passed, including database/concurrency.
  After the keyed-remount safety addition, all 158 mobile files / 1,336 assertions
  passed again on the final implementation; the focused hook/Screen set passed 43.
- All four workspace typechecks passed; mobile was rechecked after that addition.
- iOS Hermes JavaScript export passed. Initial export could not see dependency junction
  targets; a validation-only external Metro config added the physical dependency folder
  to watchFolders. No tracked Metro/native/dependency configuration was changed.
- Logs and the local export are under task output `outputs/home-swipe-validation/`.
  This is not a published app build or confirmation of a production runtime fingerprint.
- No deployment, database operation, main push, runtime override or dependency change.

## Native smoke test for review

On an installed app, repeat: partial pull then fling up; armed pull then reverse upward;
release a refresh then fling while it resolves; collapse history/allow result expiry
while scrolled deep; change squad/tab mid-pull; background/foreground mid-refresh.
After each, verify Home can scroll both ways, no blank offset remains, only a deliberate
new pull refreshes, valid reading positions remain stable, and Squad switches start at top.
