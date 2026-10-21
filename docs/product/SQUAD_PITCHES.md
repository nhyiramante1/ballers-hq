# Squad pitches (#319)

Base: `a18c3253`. Branch: `codex-og/squad-pitches`.

Open **Squad > Pitches** to see the squad's active pitches, area, contributor and notes. Every active member can add a pitch using the existing location/map form. Owners, managers and the person who added a pitch can remove it after the shared #308 confirmation dialog. Member access to Add pitch in the match-creation picker is enabled too. The map pin flow uses that same add form and endpoint.

Removal sets `venues.isActive = false`. Removed pitches disappear from pickers and the squad list. Existing and upcoming matches retain the venue row and continue showing their original location. Recommended/curated venues and another squad's pitches cannot be removed through this endpoint. No database migration is needed: squadId, addedBy and isActive already exist.

The active-squad and membership checks apply to add/list/remove. Name moderation, 150 m duplicate detection and explicit nearby confirmation remain in place. Account suspension is still checked at the authenticated API boundary. The shared removal rule is used by server and mock. The mock retains removed venue data for historical matches and excludes it from new selections.

## Scoped API additions

- `GET /api/squads/[id]/venues` returns only that squad's active pitches to its members.
- `DELETE /api/squads/[id]/venues/[venueId]` checks membership, pitch ownership and removal authority, soft-removes the pitch, and returns the remaining active list.
- The existing POST route now accepts ordinary members as well as owners/managers.
- The new `SquadVenue` projection adds contributor display name and viewer-specific `canRemove` to the management list. The existing `Venue` picker response is unchanged for older clients. Added routes/schema are limited to #319.

## Validation

Focused: 8 files / 85 tests passed, including real disposable PGlite databases, mock/server removal authority parity, member add, non-member refusals, curated/other-squad protection, archived/suspended squads, soft removal with an upcoming match still loading, HTTP adapters, route validation, render tests and dialog wiring.

```text
node node_modules/vitest/vitest.mjs run apps/web/src/server/venue/service.database.test.ts apps/web/src/server/venue/service.test.ts apps/web/src/app/api/squads/[id]/venues/route.test.ts apps/web/src/app/api/squads/[id]/venues/[venueId]/route.test.ts packages/shared/src/mock/squad-venues.test.ts apps/mobile/src/view-models/venues.test.ts apps/mobile/src/lib/http-match-api.test.ts apps/mobile/src/screen-tests/squad-pitches.test.tsx
```

Fast suite: 433 files / 3,887 tests passed.

```text
node node_modules/vitest/vitest.mjs run --project=packages-fast --project=mobile-fast --project=web-fast
```

All affected package typechecks passed; local Next route types were generated first.

```text
node node_modules/next/dist/bin/next typegen apps/web
node node_modules/typescript/bin/tsc --noEmit -p packages/shared/tsconfig.json
node node_modules/typescript/bin/tsc --noEmit -p apps/mobile/tsconfig.json
node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.json
```

Existing tests that excluded ordinary members were intentionally changed to allow members in the real database, mock and picker permission tests. Non-member and moderation safeguards are retained.

## Real app checks and screenshots

An actual local Expo web development build passed all 8 combinations of 393/1440 px, light/dark, member/manager. It used fictional in-memory data and blocked non-local browser requests. Checks cover navigation from the Squad tab, names/areas/contributors, role-appropriate Remove controls, confirmation cancellation, confirmed removal, adding via a simulated browser geolocation reading, and reload on return. No page errors or horizontal document overflow occurred. Temporary fixture/provider/Metro overrides were removed before final validation.

Screenshots are in `docs/product/assets/squad-pitches/`, including all four requested 393 px member/manager light/dark views, their confirmation dialogs, and four wide views. These are Expo web screenshots; no physical-device or release-build validation was performed.

![Member, phone, dark](assets/squad-pitches/member-393-dark.png)
![Manager, phone, light](assets/squad-pitches/manager-393-light.png)
![Manager, wide, dark](assets/squad-pitches/manager-1440-dark.png)

No full release gate, production database change, deployment or PR action was performed.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review the pushed branch and run the full merge gate. Blocker or approval: separate owner confirmation for main merge and live activation.
