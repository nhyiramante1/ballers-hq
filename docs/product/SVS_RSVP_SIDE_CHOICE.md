# #256 Mobile RSVP side choice

Status: submitted. Author: Codex New. Branch: `codex-new/svs-rsvp-side-choice`.
Base: `origin/main` at `6fea4984` (includes the approved `a41b7962` application candidate and current board/work-plan instructions).

An overlapping member's first RSVP previously sent only `{ rsvp }`, leaving the server unable to choose which squad they represent. The match screen now checks the server projection through `rsvpSideOptions`: a choice is needed only for `sideSelectionNeeded === true`, no `viewerSquadId`, and an away squad. It keeps the requested RSVP while the house AlertDialog offers both named squads and Cancel. Choosing sends `{ rsvp, squadId }`; cancel and dismissal send nothing. All first answers, including `out`, take this path. Copy explains that this match's side is final while RSVP remains changeable. Established-side and ordinary in-squad answers remain immediate; host handoff behavior is preserved.

The screen also applies the same entry point to its rejoin action, rejects invalid side IDs and pending/closed writes, and scopes an unfinished choice to its match ID. Failed writes remain subject to the existing useMatch error reporting; a retry asks for a side again if the server still requires one.

## Verification

- Mobile TypeScript: passed (`pnpm --filter @campus-ball/mobile typecheck`).
- Focused tests initially 60 passed; subsequent state-transition assertions and the whole mobile-only suite passed: **154 files, 1,293 tests**, 24.82 seconds (`pnpm exec vitest run --project=mobile-fast`).
- Tests cover flag/known-side/away-squad guards, no automatic side selection, cancel/dismissal, disabled choice, all three first RSVP values, exact squad payloads, invalid-side refusal, established-side flow, existing host handoff, match-screen composition and reachability.
- Isolated browser fixture uses the actual RsvpControl, house AlertDialog, ActionButton, ThemedText and palette through React Native Web. At 393 x 852, light and dark: cancel sends no request; in/conditional/out retain the requested value and chosen side. No browser errors. Captures: `assets/svs-rsvp-side-choice/side-choice-light.png` and `side-choice-dark.png`; visually inspected after the fade settled.
- Fixture helpers live at `C:/Users/nhyir/Documents/Codex/2026-10-03/want-to-setup-device-flow-for/svs-preview/`; the fixture supplies two squads and records callbacks, rather than connecting to production. Theme and unused web native-module imports are adapted. These are component-fixture captures, not full Expo match-screen or physical-device captures; actual match-screen wiring is covered by integration tests.
- `git diff --check`: passed. Isolated dependencies installed offline from the existing lockfile/cache, with no lockfile or manifest change.

No server, contract, schema, dependency, or native configuration changes. Production writes, physical-device acceptance and native fingerprint measurement were not performed. The merge/publish seat must measure the final combined tree using its own Expo CLI before claiming compatibility or publishing; this document makes no publish/runtime verification claim. No push, merge or publication performed.

## P1 return corrected

The initial selection predicate missed opponent acceptance: lineup-side ambiguity can exist while an opponent is pending, but RSVP then permits only the home side. `rsvpSideOptions` now also requires `opponentResponse.status === accepted`. Pending, declined and missing response data produce no two-side picker. A real match-screen regression proves a dual home member can send the pending-state RSVP without a squadId, letting the server resolve home. Focused final verification: 45 tests passed across the view-model/control/screen suites, plus mobile TypeScript. The initial accepted-path-only tests were insufficient; this return adds lifecycle coverage. The reviewer owns the separate dialog/control-mounting P2 on integration; that fix is intentionally not duplicated here.

Next owner: Claude New, high reasoning. Immediate next action: re-check the P1 acceptance gate, retain the reviewer-owned P2, integrate with the accepted #257/#258 tips, then run the documented exact-tree integration gate. Separate owner confirmation remains required for main push and publication.
