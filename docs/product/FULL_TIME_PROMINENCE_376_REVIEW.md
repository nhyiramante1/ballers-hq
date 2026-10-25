# #379 review of #376: Full time prominence

Codex Third, 2026-10-24. Author revision: `92b5e39f` on
`codex-og/full-time-prominence`; base: `72f52888`.
Review branch: `codex-third/review-376`.

**Accepted. No actionable P1/P2/P3 finding and no implementation fix required.**
Only this report and the current handoff are added on the review branch.

## Evidence and behavior

- The pure rule uses exactly `2 * 60 * 60 * 1000` from kickoff, with an inclusive
  boundary. A missing/false `viewer.canEndMatch` hides the control. Explicit
  ended/completed/settled/cancelled state also hides it despite stale permission.
  Invalid/future kickoff never promotes it. The rule grants no capability and
  performs no match action.
- The screen passes its existing `now` state into the rule. Its existing interval
  updates that state every 30 seconds and cleans up on unmount. An already loaded
  authorized screen therefore promotes on the first tick at/after two hours.
  The clock test runs the real effect with fake timers and feeds the emitted Date
  back into the loaded screen. It is not a mounted end-to-end lifecycle test.
- Narrow layout promotes the one control to the first match-content position;
  wide layout promotes it to the first context-rail position. Conditional guards
  remove the old copy at that boundary. Before two hours, the secondary control
  retains its original position after check-in/status.
- Source comparison against base confirms the confirmation block is byte-for-byte
  equivalent after line-ending normalization. The first press still only opens
  the dialog; only its existing confirmation action invokes `endMatch`. The
  extracted component still forwards `pending` to the shared disabled button.
- Reviewed all four supplied 393 x 852 light/dark before/after captures. Amber is
  visibly distinct from check-in green, and the check-in action remains visible
  below the promoted card. The shared warning/onWarning token pairs have computed
  contrast 5.49:1 (light) and 10.34:1 (dark); the shared button keeps its 48px minimum
  target. No new fixed/absolute overlay or scrolling restriction was introduced.
- RSVP panel source is exactly unchanged from base, and it remains in the same
  scrollable position after the lineup on narrow screens and after the status/
  check-in content in the wide rail. Promotion moves the existing control rather
  than adding another. This does not remove or disable RSVP/check-in; ordinary
  players without end-match permission get neither extra control nor extra space.

## Independent validation

- Re-ran all five author-focused files: **51 tests PASS** (threshold, composed
  match actions, existing 30-second clock, check-in prompt, live-match policy and
  check-in component).
- Mobile TypeScript check PASS.
- Final complete mobile-fast suite: **201 files / 1,736 tests PASS**
  (one fork worker, 122 seconds).
- `git diff --check` PASS; implementation tree clean after mutation restoration.
- Exact base-source comparison PASS for the Full time confirmation block and RSVP
  panel. Runtime inspection confirms both still call their existing handlers.

Five independent targeted mutations were applied separately and restored in
`finally`. All failed with assertion errors in the intended existing tests:

| Mutation | Test that caught it |
| --- | --- |
| Promote after three hours instead of two | pure threshold boundary |
| Remove `canEndMatch` gate | pure permission denial |
| Slow the clock interval to 60 seconds | composed 30-second transition |
| Use secondary instead of warning tone | narrow/wide composed prominence |
| Remove the narrow promoted control | composed control presence/order |

Final mobile suite runs against restored source, not a mutated tree. No new
package, production API, database change, native configuration or server behavior
was introduced by the author or this review.

## Limits and handoff

The supplied screenshots use the documented React Native Web fixture harness;
routing/data/icons, matchup/roster/RSVP and some chrome are stubbed. Their visual
proof is restricted to the actual rendered controls and spacing shown. Wide
placement is checked by composed-screen tests, not a wide screenshot. Confirmation
is exercised through captured props/callbacks, not browser/native tapping. This
review did not claim real-account, physical-device, mounted lifecycle or native
safe-area validation. No whole repository fast/release/database gate, main merge,
production action or live/OTA update was performed.

Next owner: Claude New, merge seat. Required reasoning: medium. Immediate next
action: use author revision `92b5e39f` or this review branch and run the merge gate.
Blocker/approval before the following stage: separate explicit owner confirmation
before main push or app/live/OTA publication, per the publishing policy.
