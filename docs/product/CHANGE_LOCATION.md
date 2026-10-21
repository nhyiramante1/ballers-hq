# Change a match location

Board #318. Branch `codex-third/change-location`, based on main `c795d6ec`.

## Behavior

- A match controller can open Change location before full time, including mid-match. Authority is the existing match-management authority: host and active squad owners/managers, including the accepted away side. Neutral organiser fixtures retain their existing organiser-owned management boundary.
- Draft, cancelled and finished matches are refused. The write locks the match row, samples the clock after acquiring that lock and checks the authoritative lifecycle. A recorded final whistle closes the window; otherwise the scheduled end does. A no-op does not record an event or send a notification.
- The dedicated `PATCH /api/matches/[id]/venue` route accepts only `{ venueId }`. It authenticates the account, checks authority and applies `assertVenueAvailableToActor`; inactive or inaccessible private pitches cannot be selected. Older servers refuse this route rather than silently ignoring a venue field on the legacy details endpoint.
- The picker reuses creation's `VenueList` and the existing Add a pitch screen, including its map-pin workflow. Adding a new squad pitch retains the existing owner/manager permission; other hosts can choose accessible saved venues. Returned pitches are selected after the list reloads. A late save response cannot navigate a different screen backwards after the picker loses focus.

## Event, notices and delivery

The same transaction changes `matches.venueId` and appends `match.venue_changed`, recording actor id, football-facing actor name, old/new venue ids and names, and change time. No database migration is needed. Multiple changes under an equal clock tick receive monotonic event timestamps while holding the row lock, preserving their order.

`latestVenueChange` is additive summary data. Full details also carry `venueHistory`. Histories are batch-loaded once for the match list rather than adding one event query per listed match. Match and Home next-match cards show "Location changed to ..." and the change time until full time. The match's location history survives full time and cancellation.

After commit, the existing push pipeline receives every account row that answered In, Maybe/conditional, coming late (an In commitment) or waitlist on either side. Out, accountless guests and the actor are excluded; ids are deduplicated. Existing master and match-call notification preferences and device/mode transport gates remain authoritative. The payload names the new pitch, squad and squad-local kickoff time and deep-links to the match slug.

Delivery is best effort, like the existing match notifications. A push transport failure does not roll back the move or event. No production push was sent during development. Physical iOS/Android delivery was not exercised; platform support remains the existing push pipeline's support.

## Venue and cache consistency

Home, match details, map links and public match reads use the updated venue relation. New image-share URLs gain a location-change cache key. Before-full-time OG images now use explicit browser/CDN `no-store`, so a cached poster cannot direct a new share to the old pitch. Finished result posters retain exact-version immutable caching: their existing `resultCardVersion` includes venue name in the hashed public metadata, covered by its existing regression test.

The mock follows the same window, authority, event/history, summary/public-venue and recipient behavior, including notification preference filtering. Its mock-only notification outbox makes no-op and audience assertions observable.

## Actual exported app at 393px

These are the real locally exported Expo web bundle, not recreated previews. Each browser context used the app's fictional demo, 393 x 852 viewport, reduced motion and the indicated persisted theme. The local static host answers the session probe as signed out; after choosing Browse the demo app, all match changes are through the app's actual mock implementation. No real account or production match was changed.

| Screen | Dark | Light |
| --- | --- | --- |
| Match action | ![Dark action](assets/change-location/dark-action.png) | ![Light action](assets/change-location/light-action.png) |
| Existing creation venue picker | ![Dark picker](assets/change-location/dark-picker.png) | ![Light picker](assets/change-location/light-picker.png) |
| Existing Add a pitch/map entry | ![Dark map entry](assets/change-location/dark-add-pitch.png) | ![Light map entry](assets/change-location/light-add-pitch.png) |
| Successful notice and recorded history | ![Dark notice](assets/change-location/dark-notice.png) | ![Light notice](assets/change-location/light-notice.png) |

The map entry reuses #299 unchanged. The external map provider canvas and a physical device's location permission were not revalidated in this run.

## Verification

Focused tests cover the dedicated HTTP route and older-server failure, controller-only action, mock parity and no-op behavior, notice rendering on both Home layouts and expiration at full time, image-share cache keys, OG no-store and result version invalidation.

Local PGlite tests cover host/home and away owner/manager authority, member/outsider refusal, mid-match success, exact and elapsed scheduled/recorded full time, draft/cancellation, inaccessible private/inactive venues, atomic event records, ordered repeated moves, both-side recipient sets, master/category preferences and transport failure after commit. They do not connect to Neon.

Validation passed: 88 focused tests across 6 files; all 3,880 fast tests across 433 files; all 17 targeted real-database tests. Mobile, web, shared and database workspace typechecks passed. The actual Expo static web export succeeded, all eight 393px captures completed, collection parity passed across 492 files and `git diff --check` passed.

No native configuration, dependencies or migration changed. The reviewer owns the full merge gate and production observation after an approved deployment. No merge, EAS publish or deployment was performed here.
