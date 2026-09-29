Status: submitted

# Recommended venues by region

## Result

`GET /api/venues` now treats a curated venue as Recommended when its timezone is unset or matches at least one squad the viewer belongs to. A viewer with no squads keeps the existing discovery behaviour and sees every active Recommended venue. Squad-owned pitches still use squad membership visibility and do not pass through the regional filter.

Migration `0034_recommended_venue_region` was generated from the schema. It adds nullable `venues.timezone`; the required data statement marks existing curated rows (`squad_id is null`) as `America/Detroit` without touching squad-owned pitches.

The mock assigns the three seeded Grand Rapids recommendations to `America/Detroit` internally and applies the same membership-timezone rule. The filtering field is deliberately not added to the public `Venue` response because clients do not need it.

## Witnesses

- Detroit squad chair: Detroit and legacy-global recommendations are present; London is absent; its squad pitch remains present.
- London squad chair: London and legacy-global recommendations are present; Detroit is absent; its squad pitch remains present.
- No-squad chair: Detroit, London, and legacy-global recommendations are all present, preserving discovery.
- Mock: a London-only member does not see the three Detroit recommendations but does see a newly created London squad pitch; Detroit and no-squad fixtures retain their expected catalogues.
- Projection: the private regional field does not leak into the additive public `Venue` contract.

## Lifecycle audit

This adds no role or user-owned state. Account deletion does not reference the field. Leaving a squad removes that squad's timezone and pitch visibility through the existing membership boundary; a viewer with no remaining squads returns to the intentionally unchanged all-Recommended discovery state. Archival, suspension, match cancellation, invitation decline, and manager step-down do not change the existing membership or squad-pitch visibility rules. Squad-owned pitches bypass the Recommended timezone predicate.

## Focused verification

- Restored run: **4 files / 57 tests passed**.
- Shared, database, web, and mobile TypeScript checks passed; Next route types generated successfully.
- No screen was changed, so screenshot evidence does not apply.

Mutation replay:

1. Removing the regional timezone match from the server query failed the Detroit chair witness: **1 of 7 failed**.
2. Returning every mock recommendation to a London-only member failed the mock parity witness: **1 failed**.
3. Removing the migration's `squad_id is null` boundary failed the migration witness: **1 failed**.

## Release gate

- Exact collection parity: **334 files**.
- The single full run completed **333 files and all 3,383 assertions passing**. The unchanged rating-consent concurrency file also passed its eight assertions, but its embedded-Postgres teardown timed out after Windows returned `EPERM` when the sandbox-owned worktree tried to change permissions on `campus-ball-live`'s normal-user-owned `postgres.exe` and `initdb.exe`.
- This is the same shared-native-binary environment limitation recorded on the preceding Drop a pin branch. It is not hidden or counted as a green release command; no product or migration assertion failed.
