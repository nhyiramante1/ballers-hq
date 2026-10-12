# Web wide remaining screens — Codex Third evidence

## Scope

- Board card: #157
- Base: `feature/matchday` at `5a5fae5`
- Branch: `codex-third/web-wide-rest`
- Boundary: web widths of 1024px and above only
- Native and narrow web keep the existing `Screen` composition.

The existing `Screen` default is a centred 460px reading column. A route opts into the wide main/context shell only when it has durable supporting information that belongs beside the task. This avoids turning short forms into full-width fields merely because more space exists.

## Screen decisions

| Screen | Wide decision | Ownership / reason | Screenshot status |
| --- | --- | --- | --- |
| Player card (`/player/[id]`) | Main + context | Jersey, rating and safety actions remain the task; reliability, attendance, timing, matches and social contact move to the rail. Crest metadata is hidden at wide widths so those facts have one owner. | Live light/dark inspection passed; repository export pending reviewer capture. |
| Rate (`/rate/[id]`) | Main + context | Player cards and all rating controls remain in the main column; match title, status, venue/date and turnout are read-only context. The same rail remains when the rating window is closed. | Live dark-theme inspection passed; repository export pending reviewer capture. |
| Ratings received (`/ratings-received/[id]`) | Centred reading column | A short disclosure and names list; there is no independent context to move. | Pending reviewer capture. |
| Create match (`/create`) | Centred form | One ordered form; splitting squad, opponent, venue or time from their controls would weaken the sequence. | Pending reviewer capture. |
| Add a pitch (`/venue/new`) | Centred form | Location choice, nearby warning and save are one flow. | Pending reviewer capture. |
| Check-in (`/check-in/[id]`) | Centred flow | One place, one location decision and one outcome. | Pending reviewer capture. |
| Lineup editor (`/lineup/[id]`) | Centred editor | The formation and its controls are one editing surface; no duplicated read-only rail. | Pending reviewer capture. |
| Squad manage (`/squad/manage`) | Centred form | Settings and member roles remain one ordered management flow. | Pending reviewer capture. |
| Squad invite (`/squad/invite`) | Centred flow | Invite link, share action and explanation belong together. | Pending reviewer capture. |
| Squad join (`/s/[handle]`) | Centred flow | Squad identity, eligibility and the join decision form one bounded task. | Pending reviewer capture. |
| Leave squad (`/squad/leave/[id]`) | Centred confirmation | Consequences and destructive confirmation stay in one reading column. | Pending reviewer capture. |
| Account page (`/account`) | Centred settings column | As a stack page it keeps its own theme control and avoids duplicating the Profile-tab context rail. | Pending reviewer capture. |
| Feedback (`/feedback`) | Centred form | Category, message and submission are one flow. | Pending reviewer capture. |
| Report (`/report`) | Centred modal form | Reason, detail and submit are one safety flow. | Pending reviewer capture. |
| Delete account (`/delete-account`) | Centred confirmation | Consequences, blocker state and destructive action must remain together. | Pending reviewer capture. |

## Automated evidence

- Wide boundary remains owned by `useWideWebLayout`: web at 1024px and above only.
- Composition tests prove the player facts move to one rail while narrow keeps the existing card.
- Composition tests prove rating controls stay in the main column and one match-summary rail appears only at wide widths.
- `RatingCrest` has a focused test for handing matches/contact to the rail without losing the identity line.

## Visual evidence limitation

The available browser-control session opened a 2327x1135 CSS viewport. At that width the player and rating screens remained inside the 1220px shell, their 330px rails aligned correctly, and no horizontal overflow or duplicated controls appeared. The channel displayed screenshots inline but did not expose a safe repository-file export or exact 1280/1440 viewport control. Per the brief, Claude OG should capture the requested 1280/1440 light/dark screenshots and the 1024/375 boundary pair during review. No screenshot claim is made for rows marked pending.
