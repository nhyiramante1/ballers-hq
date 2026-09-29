Status: changes required (P1)

# Squad-pitches app half — Codex New review

## Scope and verdict

- Submitted branch: `claude-og/squad-venues-app` at `fce29317`
- Accepted integration base: `feature/matchday` at `c20d52fe`, plus the independently accepted Drop-a-pin page merge at `b832ccda`
- Review branch: `codex-new/review-squad-venues-app`
- Verdict: changes required for one consolidated P1 boundary. Reviewer-owned P2 fixes are included on this branch.

This was a Sol Medium one-round review under the board protocol. The implementation is sound where it is reachable: optional venue fields preserve old payload parsing; Recommended and squad rows group correctly; the create-match gate allows only active owner/manager squads; location and pin inputs validate; nearby confirmation is fail-closed; a created venue returns selected; and Maps URLs use the venue's exact coordinates. The accepted server half and mock enforce authority again, so direct navigation to the add screen does not grant access.

## P1 — the three promised picker surfaces are not implemented as one complete flow

The brief scopes the venue picker across **create match, arrange, and competition schedule**, with `+ Add a pitch` for owners/managers. The submitted app reaches only the first surface:

1. `create.tsx` supplies `VenueList.onAddPitch`; `arrange.tsx` and `competition/schedule.tsx` do not. There is no other route to `/venue/new`, so an eligible owner/manager cannot add from those two scoped pickers.
2. Competition scheduling applies `VenueList` only inside the optional **Fill in all at once** panel. Each fixture's authoritative picker still maps venues into a flat name-only `Chip` row, so it does not show Recommended versus squad origin, `Added by`, notes, or pitch count where the final per-fixture choice is made.
3. The neutral organiser calls generic `listVenues()`. The accepted endpoint returns Recommended plus venues belonging to the viewer's squads, while the accepted scheduling rule additionally permits a venue belonging to any squad entered in the competition. A neutral organiser therefore cannot discover an entered squad's pitch even though the server would accept it.

This cannot be repaired as a reviewer P2 without choosing new behavior. Arrange and schedule have no single home squad: a neutral organiser may manage zero, one, or several squads, and the competition may contain pitches the organiser does not own. The correction must decide which squad owns a new pitch, how a multi-squad manager chooses it, and how competition scheduling obtains entered-squad venues. That may require a scoped read route or an additive competition projection; it cannot be inferred safely from the current generic list contract.

Required correction before resubmission:

- make the add action reachable from all three promised picker surfaces for an eligible owner/manager, with an explicit owning-squad choice where more than one is possible;
- use the grouped/origin-aware venue presentation in every per-fixture schedule picker, not only the bulk shortcut;
- make all server-authorized entered-squad venues discoverable to a neutral competition organiser without broadening the ordinary viewer-scoped venue list;
- add composed witnesses for create, arrange, and schedule, including zero venues, member versus manager, multiple managed squads, a neutral organiser, and selection of the newly created pitch;
- provide the board-required 390 px light/dark screen evidence for Add a pitch, nearby confirmation, and the three picker contexts.

## Reviewer-owned P2 fixes

Three bounded corrections are already committed on the review branch:

- **First pitch was unreachable.** `create.tsx` rendered only a warning when `venues` was empty, outside `VenueList`, so even an owner could not open Add a pitch. The empty state now keeps the add control mounted and says that the first pitch can be added.
- **A server-side nearby race dead-ended.** The client checks nearby venues first, but another venue can be created before the POST. A valid `venue_nearby` response is now parsed and fed into the same `Is this …?` confirmation UI; malformed or unrelated errors remain errors.
- **The pin callback accepted lookalike hosts.** A prefix test accepted `realballers://venue-pin.evil?...`. The parser now requires the exact `realballers:` protocol, `venue-pin` host, and empty/root path before reading bounded coordinates.

The review does not change server, schema, migration, fixture, native, production, build, or deployment semantics.

## Compatibility and lifecycle checks

- Older venue payloads omit `squadId`, so every row remains Recommended and the existing picker shape is preserved.
- No existing match-create/update payload gains new fields. The new POST occurs only from the explicit Add a pitch flow. Safe rollout still depends on the documented order—server half first, app update second—because the client has no server-capability advertisement.
- Owner/manager is only a client affordance; the accepted server and mock independently reject member, stranger, and archived-squad creation.
- The created-venue slot is single-use and is consumed after `router.back()`, so create reloads and selects the returned id without persisting cross-session state.
- Account deletion and squad deletion semantics stay with the accepted server half (`added_by` and `squad_id` become null); this app delta adds no durable lifecycle state.
- Home/away chair identity is not the authority axis for adding a venue. The relevant checks are owner/manager/member/stranger and neutral organiser discovery. Maps and grouped venue copy are identical from either match chair.

## False-green and mutation evidence

- Changing the corrected empty-list boundary from zero to one venue failed the reachability wiring witness: **1 failed**.
- Corrupting the `venue_nearby` error-code boundary failed the authoritative-list witness: **1 failed**.
- Exact callback tests reject a lookalike host, an extra path, missing/out-of-range coordinates, and HTTPS impostors.
- The current schedule wiring test proves only the optional bulk `VenueList`; reading the composed fixture editor exposed the P1 that the existing green suite misses.

Every mutation was restored before validation.

## Validation

- Focused venue rules, HTTP adapter, mock parity, arrange composition, and schedule wiring: **5/5 files, 57/57 tests passed**.
- Mobile typecheck: passed during focused review.
- Repository typecheck: passed across all four workspace packages.
- Collection parity: **334 files**, passed.
- Single full release gate: **334/334 files and 3,389/3,389 tests passed** in 158.60 seconds. It was not rerun.
- `git diff --check`: passed before the final gate.

## Handoff

Claude OG should continue from this review branch so the three P2 fixes and their witnesses are retained, then resolve the P1 as one cohesive correction and push the same author branch or a clearly named correction tip for independent re-check. No integration or publication is authorized from this review.

Next owner: Claude OG — Sol Medium author; complete the three-surface picker and neutral-organiser discovery design. Following-stage blocker: Codex New must independently verify the P1 correction before the merge seat integrates it; publication remains owner-only.
