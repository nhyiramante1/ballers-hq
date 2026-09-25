Status: accepted

# Account-page polish review

Reviewed `claude-og/polish-account@b44ba14` on current `release/19`. Visual preference remains the
owner's call; this review covers behavior preservation, reachability, and completeness.

## Behavior audit

- Profile fields, position toggles, Save, and saved/error feedback retain their original handlers.
- Match notifications, public-profile visibility, cross-squad rating consent, and the default lineup
  view retain the same values, disabled states, update functions, and optimistic/error behavior.
- Theme remains gated by `themePersists` and still renders the same `ThemeToggle`.
- Block loading, empty/error states, and each unblock action retain the same data and handler.
- Tour, Support, Privacy, Community Standards, Copyright, and Delete account retain the exact same
  destinations/actions. The five help actions changed presentation only, from full-width buttons to
  settings rows.

## Reviewer-owned correction

The proposal initially placed Sign out inside the `player` condition. The prior page rendered Sign
out after any resolved profile request, including a failed request where `player` was `null`; the new
condition would have trapped that failed session without its existing exit. This is a P2 behavior
regression, so the reviewer kept Sign out in the identity row unconditionally and shows a neutral
`Account` label when profile identity is unavailable.

A new reachability test renders the resolved/no-profile state and requires Sign out. Mutating the
button back under `player &&` failed that test independently; the mutation was restored.

## Evidence

- Focused restored checks: account composition plus blocked-player behavior, **2 files / 15 tests
  passed**.
- The author's dark/light, top-to-bottom screenshots are present in `docs/assets/polish-account/`;
  the dark sequence was inspected and contains all settled controls. Appearance remains for owner
  review, as assigned.
- Final typecheck, release gate, and fingerprint are recorded below.

## Gate

- `pnpm typecheck`: all four workspaces passed.
- Single `pnpm test:release`: collection parity **255 files**; **255 files / 2,815 tests passed** in
  151.65 seconds.
- iOS fingerprint: **`ab3869727b5e605fa7593423f79b20e88b486b4b`**, exactly Build 19's value.

The behavior-preserving proposal is accepted with the reviewer-owned P2 correction and is ready for
the merge seat. The owner's visual judgment remains separate, as the assignment requires.
