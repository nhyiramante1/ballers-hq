Status: submitted

# Social handle platform — server and web evidence

## Scope

Branch: `codex-third/social-platform-server`.

Final base: `feature/matchday` at `2a0205cc`, after the accepted Build 20 C0/C2 and screen stack.

- Generated migration `0032_social_platform.sql` adds nullable `profiles.social_platform` with
  the authorised `snapchat`, `instagram`, `x`, and `other` check. There is no backfill and
  `snap_handle` is unchanged; null retains the legacy Snapchat meaning.
- `socialPlatform` is present on private, registered-player, and public-match player contracts.
  Missing or null values parse as `snapchat`, while profile updates accept only the four named
  platforms.
- One numeric Build 20 boundary serves app-mode and social-platform compatibility. Missing,
  invalid, fractional, and Build 19 headers cannot expose a non-Snapchat handle; Build 20 and
  later integer builds receive both the handle and platform.
- The mock persists the field, the public match page labels visible handles with their platform,
  and account deletion clears the platform alongside the handle.

## Verification

- Post-merge focused regression pass: 8 files / 119 tests passed.
- Workspace typecheck: shared, database, web, and mobile passed.
- Mutation replay:
  - replacing the numeric boundary with header presence failed 9 witnesses;
  - omitting platform cleanup from account deletion failed its database witness;
  - omitting legacy-client handle redaction failed its projection witness.
- First integrated release attempt collected all 307 files and found two stale call-arity
  assertions in the C3-touched match-detail route test. After updating those assertions, the
  focused route test passed 2 / 2 and all typechecks passed again.
- Post-merge release gate: exact collection parity at 312 files; 312 / 312 files and
  3,264 / 3,264 tests passed in 156.08 seconds.
- Home/away chair check: not applicable. The compatibility projection is identical for either
  chair and does not inspect match authority, side, roster control, or result ownership.

No migration was applied and no production, deployment, `main`, or feature-base state was
mutated by this branch.
