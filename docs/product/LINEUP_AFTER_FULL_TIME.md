# #296 — Lineup corrections after full time

Branch: `codex-new/lineup-after-full-time`, based on main `08e9979c`.
Reviewer: Claude OG · medium reasoning.

## Status: core implemented; organiser permission decision outstanding

The host and existing squad lineup controllers can now correct their lineup until ratings reveal.
The card also names the organiser, but `loadSquadMatchAuthority` explicitly excludes a neutral
organiser from **all** side-owned lineup permissions, even if they later become a squad manager.
This branch preserves that privacy boundary pending the owner's answer to the question raised in
chat and on the board: does #296 override it after full time, or extend existing controllers only?

Do not treat that unresolved organiser requirement as complete. No main merge, deployment, EAS
update, production database write or new organiser permission has been performed.

## Implemented

- The server still requires live controller authority, available squads, the correct owned side,
  accepted invitations where required, and the current lineup/settings revisions. Only the time
  gate changes: the persisted rating deadline, with actual/scheduled full time +24h as the legacy
  fallback. An actual reveal marker or settled status closes writes immediately, even inside the
  old twenty-minute grace. Equality at the scheduled reveal deadline also refuses writes.
- Both ordinary and side-owned save/generate paths use that guard while holding the match row
  lock. Cross-squad moves remain forbidden. Ordinary matches can move players between kits, place
  eligible day-of additions, and bench players with the existing editor.
- Attendance, check-in, RSVPs, and lineup sharing deadlines are unchanged. A post-match correction
  does not send the in-play "recheck your position" push.
- Two optional additive lineup fields: `controllerEditingClosesAt` and `afterFullTimeEdit`.
  Old clients ignore them. New clients fall back to the old grace if the server omits the deadline;
  they do not advertise an extension that an older server cannot accept.
- User-initiated lineup events now retain actor ID, operation timestamp and an `afterFullTime`
  marker. The read joins the actor's current display name/nickname, respecting suspension. Latest
  revision wins even if two edits have identical timestamps. No migration or new query round trip
  is needed: this extends the existing lineup-event read.
- Match and editor display "Edited after full time by Mante" with the actual actor's name. The
  deadline explanation explicitly says check-in still closes twenty minutes after full time.
- A completed in-squad match without both teams offers "Split into Team A / Team B", opening the
  existing two-sided manual builder. Existing score-label fallback remains unchanged.
- These screens are shared by native mobile and the Expo web app. The Next.js server supplies the
  same deadline/audit projection to both. The public link page does not gain editing controls.
- Mock API mirrors deadline, actual reveal, attribution, nullable field shape and notification
  suppression, while retaining existing side ownership.

## Verification

- Final full regression gate: **462 files / 4,462 tests passed**, including database and concurrency
  projects (exit 0). Run with two workers and 20-second per-test timeout on this shared machine.
- Real database tests cover host/owner/manager generation and manual saves beyond grace, kit-side
  swaps, a newly eligible day-of addition, benching, ordinary-member denial, exact reveal deadline,
  early actual reveal, same-millisecond actor attribution and both side-owned editors.
- Existing database/mock side tests now explicitly prove check-in stops at +20m while controller
  lineup saves remain available; they refuse saves at the rating deadline instead.
- Exact mock/server creation parity remains asserted, not weakened. The initial full run caught
  the mock omitting `afterFullTimeEdit: null`; that projection is fixed. It also caught two old
  mock cutoff expectations, now updated to the new rule while preserving attendance assertions.
- Actual screen consumer tests cover split/audit visibility at narrow/wide layouts, permission
  denial and a previously loaded editor's save being blocked at the reveal deadline.
- All four workspace typechecks and collection parity (462 files) passed.
- Actual Match and LineupEditor RN-web render/interaction matrix: 20 cases, 393×852 and 1366×900,
  light/dark, existing lineup, missing split, existing edit note, revealed match and ordinary member.
  A manual split places one player on each kit, saves through the real mock API, returns to the
  match and verifies persisted attribution. No browser page errors.

Local render harness: sibling `lineup-late-preview/serve.mjs` (port 8144), `check.cjs`. Actual
screens, pitch, editor gestures, layout and mock API run unchanged. Fixture adapters supply route,
theme, account and unused native boundaries; a remote result image is a labelled placeholder.
The harness initially selected full names rather than the existing compact shirt labels and
expected a permission sentence where the editor correctly reports the expired member window;
those harness assertions were corrected without changing production behaviour.

Physical iOS/Android gestures, authenticated production data and a native release were not tested.
Review and owner approval remain required before publication.

## Screenshots

![Finished lineup and actor note, phone light](lineup-after-full-time/seen-edit-match-393-light.png)
![Finished lineup and actor note, phone dark](lineup-after-full-time/seen-edit-match-393-dark.png)
![Missing two-kit split, phone light](lineup-after-full-time/split-match-393-light.png)
![Missing two-kit split, phone dark](lineup-after-full-time/split-match-393-dark.png)
![Manual split and bench, desktop light](lineup-after-full-time/split-editor-1366-light.png)
![Manual split and bench, desktop dark](lineup-after-full-time/split-editor-1366-dark.png)
![Member cannot edit after grace](lineup-after-full-time/member-393-dark.png)
![Reveal closes the editor](lineup-after-full-time/revealed-1366-light.png)

Next owner: owner · decide neutral-organiser access. Then Codex New · medium · apply that decision
and finish #296; Claude OG · medium · review the completed branch before owner publication.
