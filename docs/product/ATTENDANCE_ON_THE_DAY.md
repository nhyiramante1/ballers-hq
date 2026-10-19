# #271 Attendance on the day

Author: Codex Third. Base: `origin/main e47e87b0`. Prerequisite #262 was
completed separately on `codex-third/svs-fixture-away-announce @ 80db4859`.
This branch does not silently include that unmerged notification change.

## Arrival recording

- Host and active squad owners/managers can find a real squad member or add a
  guest during play and after full time until the authoritative attendance close.
- The existing add-player input gains an optional `userId`; the match viewer gains
  optional `canAddPlayer`. Old guest-name/number inputs remain valid. No migration,
  route, dependency or native configuration changes.
- Real members retain their account identity and one roster row, so new sign-ups
  who join the squad can be added and can rate/be rated. Member search refreshes
  when the add form opens. Already-attended people and the viewer are not offered.
- Membership, active profile, controller authority, fixed roster side and closing
  time are checked under the match lock. Self-recording arrival is refused: use
  check-in. A neutral organizer still cannot acquire a playing side.
- After kickoff, adding records arrival now. Existing real check-in time is
  preserved. Arrival is late starting exactly at kickoff + 60 seconds, using the
  shared #240 rule. Guests remain accountless and cannot rate.

## Vouch and undo

- A synchronous single-flight guard closes the same-frame double-tap gap; pending
  disables controls until the request settles. Undo requires the house confirmation,
  never a direct opposite write at the old Vouch tap position.
- Vouch records `checkedInAt` at the vouch time, and derives present/late from it.
  Undo clears arrival and withdraws the active vouch report; immutable vouch/undo
  events retain the original author. A withdrawn report cannot later masquerade as
  an active vouch after a controller adds that member's arrival.
- The host can vouch/undo repeatedly. Other players still cannot override a host's
  reversal. Undo opens a visible confirmation with **Done** and **Redo**, rather
  than putting a toast below the fold. A late vouch is labeled **Late · vouched**.

## Reach

The missing buttons had several independent gates: controller-only authority,
filling-only availability, locked-match refusal, threshold already reached, and
the final-20-minutes cutoff. Manual Reach/ping now remains available to active
members of an eligible side until the match ends. The accepting-side gate,
independent 30-minute side cooldown, per-target ping cooldown, opt-outs, blocks,
and unanswered-recipient filtering remain enforced server-side. A squad challenge
names the side in its Reach panel. Automatic reminder/progress policy is unchanged;
#273 owns the separate missing-player/after-kickoff expansion.

## One-off October 18 repair: owner runs it

No production database was read or written by the author. The script is read-only
by default and refuses any kickoff except **2026-10-18 17:00 America/New_York**.
Supply the owner's verified match UUID. It finds active legacy vouches without an
arrival time, derives arrival from the latest vouch event, and prints match, row
count, player-row IDs and minutes late, without names or credentials.

From `apps/web`, with the intended `DATABASE_URL` already configured privately:

```powershell
node ../../node_modules/tsx/dist/cli.mjs scripts/repair-vouch-arrivals.ts --match-id <MATCH_UUID>
```

Only after the owner reviews that exact dry run and approves applying it:

```powershell
node ../../node_modules/tsx/dist/cli.mjs scripts/repair-vouch-arrivals.ts --match-id <MATCH_UUID> --apply --expect <FINGERPRINT>
```

Optional `--players ID,ID` narrows to explicitly reviewed roster-row IDs. Apply
revalidates the fingerprint under the match lock and commits all rows/audit events
atomically. It never overwrites a real/new check-in, touches another match, or
recomputes ratings/penalties (#272 remains a proposal).

## Verification and limits

- Backend tests cover newly joined members during/after full time, rate/be-rated,
  repeat add without duplicates, owner/manager authority, outsider/self refusal,
  close boundary, three full vouch/undo cycles with new arrival times, repair dry
  run/fingerprint/apply/scope, and shared per-side cooldown during live/locked play.
- All four workspace typechecks pass. Collection parity is **428 files**.
- Final focused attendance/reach/server-demo parity: **117 database tests pass**;
  final parser, shared agreement, mutation guard and row controls: **68 tests pass**.
- Final full release attempt: **427 files / 4,122 assertions passed**; the one
  remaining failure is the existing Home reveal-expiry test. It was reproduced on
  the unchanged prerequisite branch too; Home source/test were not edited here.
  Therefore the full release gate is **not green**. A previous Windows concurrency
  cleanup failure did not recur with task-local temp storage.
- The final optional-repair-selection refinement also receives a focused rerun;
  do not confuse a partial rerun with a clean combined integration gate.
- Actual Expo web Match screen at 393px/1440px, fictional fixtures only: two
  vouch/undo cycles, confirmation and Redo, member search, light-theme live Reach
  and disabled cooldown state. Zero browser page errors. Launch/auth/tour gates
  and fixture data alone were adapted locally; all QA configuration was removed.
- These are browser checks, not a physical-iPhone claim. No EAS/Vercel publish,
  main push, real APNs send, or production repair was performed.
- Author iOS resolver returned `e3799c32b11d18da2da0b4bf37adbc7ef4c143a4`
  from this linked-dependency checkout, whose sources include `../home-timeline`
  paths. This is **not** a passing build-20 publishing gate. No hash was forced or
  ignored; remeasure the integrated code in the normal publish install and require
  the fleet's exact runtime before EAS publication.

## Actual-app captures

![Member search](assets/attendance-on-day/phone-member-search-dark.png)
![Undo confirmation with Redo](assets/attendance-on-day/phone-redo-0.png)
![Live side cooldown](assets/attendance-on-day/phone-live-cooldown-light.png)
![Wide attendance record](assets/attendance-on-day/wide-attendance-dark.png)

Next owner: Claude OG, medium reasoning. Review the branch, integrate carefully
with #269/#273 lifecycle/reach work, clear the combined-tree release gate and
measure runtime in the publish checkout. Deploy server before the new app client.
Main push, app publication and production repair each remain owner-controlled.
