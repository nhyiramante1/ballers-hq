Status: accepted with fixes

# Organiser Account — Codex OG review

Reviewed `claude-og/organiser-account` at `0dd57a0c` on top of the player-default slice. Review
branch: `codex-og/review-organiser-account`.

## Verdict

The behavior is ready to integrate. In organising mode the third tab is labelled Account and
renders Account without a back arrow. Account and onboarding retain name and Snapchat while
hiding nickname, shirt number, positions, player privacy, cross-squad-rating consent, and the
lineup-view default. The existing notification flag remains unchanged but receives organiser-
appropriate copy. Switching back to playing restores the player fields and sections because the
mode only controls presentation; it never clears their stored values.

The reviewer added missing composition/reachability coverage (P2) and carried forward the already-
accepted organiser-tour wiring assertion correction. No production code was changed by the review.

## Evidence

- Clean rule and composition baseline: 3 files / 21 tests passed.
- `showsPlayerSettings(...) => true`: 3 focused failures across settings, tab label, and copy.
- `showsPlayerSettings(...) => false`: 4 focused failures, including legacy missing-mode behavior.
- Account `playerFields` forced on: the rendered organiser third-tab witness failed.
- Restored composition proves the actual `ProfileTab` renders Account without Back, hides all five
  player-only labels/groups, and that playing mode restores all five.
- Source reachability proves organiser onboarding uses the trimmed fields and both native and web
  tab bars consume the shared mode-aware label.
- Repository typecheck: all four workspace projects passed.
- Collection parity: exactly 300 files.
- Corrected full release gate: 300 files / 3,173 tests passed.

This slice creates no persisted state, contract, recipient, fixture action, migration, runner, or
collection behavior. It only hides existing player data while organising, so deletion,
cancellation, suspension, decline, step-down, squad-leaving, and home/away-chair behavior are
unchanged; switching modes is the retained-value recovery path and is covered directly.
