Status: submitted

# Ping one player from the Members tab

Branch: `codex-og/ping-player`
Base: `feature/matchday` at `f2a6aff1`

## Shipped boundary

- The next match exposes `canPingSquadMember` from the same server-owned side authority and
  filling-window checks as **Remind the squad**. The client does not recreate organiser authority.
- The Members tab offers **Ping** only beside an unanswered member on the controlled side. The
  viewer, answered players, and locally blocked players have no control.
- The mutation rechecks everything under the match lock: controlled side, filling state, the
  20-minute close, whether the squad is still short, active membership, playing mode, notification
  preference, suspension, block relationships, and no prior RSVP.
- Successful pings claim `notification.player_ping.sent` before best-effort APNs delivery. All
  authorised organisers share a match-and-player 30-minute clock, while a different player keeps
  an independent opportunity.
- The notification names the organiser and squad, includes venue and local kickoff time, and opens
  the existing match slug.
- Mock, HTTP, route, contract, and real-server paths move together.

## Verification

- Focused fast suites: **5 files / 107 tests passed**.
- Real-database reach suite: **1 file / 15 tests passed**.
- Typechecks: shared, mobile, and web all clean; web route types generated successfully.
- `git diff --check`: clean.

The real-database boundary test found and closed a reused clock mismatch: reminder events formerly
used the database insertion clock while the API returned a cooldown based on the operation clock.
Both squad reminders and targeted pings now persist that same operation timestamp, so the exact
30-minute boundary returned to the client is also the boundary the server enforces.

## Review focus

1. Confirm that caller/owner/manager authority through `loadSquadMatchAuthority` is the intended
   meaning of organiser for this control; per-match fixture organisers deliberately do not inherit
   a squad side.
2. Probe home and away squads: the Squad tab now includes a selected squad when it is either side.
3. Confirm one target is blocked for 30 minutes without blocking a different unanswered member.
4. Confirm an answered, opted-out, suspended, blocked, self, or out-of-side target never claims an
   event and receives only the generic refusal.

No device or APNs production send was attempted. Delivery is covered through the injected sender
and token assertions; the merge/release seat retains integration and on-device gates.
