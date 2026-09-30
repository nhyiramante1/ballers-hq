Status: submitted

# Codex Third review — interrupted lineup drag freeze

Reviewed `claude-og/lineup-drag-freeze` at `840ee2c` on
`codex-third/review-lineup-drag-freeze`. Accepted with one reviewer correction; no P1 or design
disagreement remains.

## Accepted behavior

- Leaving active app state cancels an active drag synchronously, removes the native modal preview,
  clears measured targets, and invalidates any target measurement still resolving.
- A new touch on a stale native preview or Android back invokes the same cleanup. The finger that
  began a real drag remains owned by the underlying Gesture Handler; the modal appears only after
  that gesture starts, so its `onTouchStart` is recovery for a subsequent touch rather than the
  active finger.
- The web preview remains a `pointer-events: none` portal. It accepts the common recovery prop only
  for type parity and does not change web input behavior.
- The bench and its notice now sit immediately below the pitch and before the on-pitch team lists.
  Its existing selection, swap, drag/drop, and section behavior is unchanged.

## Reviewer correction

The submitted AppState cleanup removed the preview, but Gesture Handler could still deliver the
interrupted gesture's late `onEnd`. `dropPlayer` accepted that callback without checking whether the
drag was still active, so returning from the app switcher could move the player after the drag had
already been cancelled.

`dropPlayer` now requires `draggingPlayerIdRef.current` to match the callback's player. AppState and
stray-touch cleanup clear that ref synchronously, making any later `onEnd` a no-op. Normal drops are
unchanged because Gesture Handler calls `onEnd` before `onFinalize` performs cleanup.

## Evidence

- Mutation: removing the active-drag identity guard failed the late-`onEnd` regression assertion.
- Board-specified focused set: **5 files / 87 tests passed**:
  - native drag preview layer;
  - lineup editor consumers;
  - screen wiring/source-order contract;
  - lineup editor view-model;
  - lineup visibility view-model.
- TypeScript: shared, database, mobile, and web projects passed via direct compiler invocation.
- No full suite was run, following the owner's test policy that reserves it for the main merge.
- No server, database, migration, or production state is changed. This is app-only and live-update
  eligible after integration.

Next owner: merge seat / Claude OG
Required reasoning: Sol Medium
Immediate next action: merge this accepted review branch into the Build 20 matchday line.
Following-stage blocker: owner-controlled live update publication after integration.
