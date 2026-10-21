# #321 Vouched arrival time

A post-game vouch now records when the player reached the pitch. The match recap opens the existing themed confirmation sheet with planned arrival (or kickoff) selected and an optional HH:MM entry in the squad timezone. The recap separates arrival from the later vouch timestamp. Controllers can use Edit time on a vouched arrival during the existing live/completed review window; self check-ins cannot be edited.

The additive POST body accepts optional arrivedAt. Missing input, including older clients, defaults to arrangedArrivalAt or kickoff, capped at now when a player arrived ahead of that schedule. PATCH on the same player/vouch route requires arrivedAt. Server and mock validate one hour before kickoff through the earlier of now and full time plus the existing lineup grace. Clock entry handles games crossing midnight. Corrections retain original voucher provenance, record previous/new times and correcting controller, and invoke lateness recomputation in the match transaction. Newly available rating notices use the vouch's recording time rather than the historical arrival time.

Validation:
- Focused: 12 files / 235 tests passed, including real PGlite attendance and rating-service databases, attendance rules, vouch agreement, route POST/PATCH, mock vouch/rating, arrival bounds/clock parsing, lateness audit, attendance row, picker render/actions, and HTTP adapter.
- Shared, mobile, web TypeScript checks; Next type generation.
- Fast suite: 437 files / 3,917 tests passed (packages-fast, mobile-fast, web-fast).
- Real Expo web app, fictional fixture, 393 x 900, light/dark: default picker, explicit clock entry, confirm, controller correction, save. Eight screenshots under assets/vouch-arrival-time and app-validation.json. No page errors or horizontal overflow. Preview-only provider/Metro changes removed.

No schema migration or production write. Native-device keyboard interaction was not exercised; actual Expo web interaction was.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review feature branch and run the merge gate. Blocker or approval: separate main merge/live rollout confirmation; do not change closed production attendance without an owner-approved correction.
