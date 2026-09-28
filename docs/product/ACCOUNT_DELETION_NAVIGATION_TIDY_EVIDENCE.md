Status: submitted

# Account-deletion navigation tidy

## Scope

After a successful account deletion, `returnToChoices()` now owns the transition back to the
neutral entry screen. The delete-account screen no longer dispatches `dismissAll()` or a local
`replace()` immediately before the experience reset unmounts the product tree. This matches the
accepted sign-out correction and prevents React Navigation's development-only unhandled
`POP_TO_TOP` warning.

The obsolete `postDeletionNavigation` view-model and its tests were removed. The screen still uses
the router for the ordinary pre-deletion Back action; only the completed-deletion transition
changed.

## Verification

- Focused regression pass, including account deletion and all C3 compatibility paths:
  8 files / 119 tests passed.
- Workspace typecheck: shared, database, web, and mobile passed.
- Release gate: exact collection parity at 312 files; 312 / 312 files and
  3,264 / 3,264 tests passed in 156.08 seconds.
- Diff audit: the completed-deletion path contains no `dismissAll()` or `replace()` call and invokes
  `returnToChoices()` once after the best-effort auth sign-out.

No production, deployment, `main`, or feature-base state was changed.
