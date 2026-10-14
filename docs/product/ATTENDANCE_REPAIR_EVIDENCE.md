Status: submitted

# Attendance repair evidence

Branch: `codex-og/attendance-repair`

## Boundary

- Attendance repair remains open only while the match is `completed`; it cannot alter ratings eligibility after settlement.
- A vouch must be rooted in at least one location-verified check-in event. A geofence-bypassed check-in does not qualify.
- The reporter must have taken part, either through check-in or an accepted attendance vouch, must be on the same squad side, and may never vouch for themselves.
- The existing `attendance_reports` row remains the durable author record. No schema or migration is required.
- Active vouches project `Vouched by X` plus server-stated vouch/undo capabilities to both clients.
- The host or original voucher can undo an active vouch during review. A host undo is final for that subject and cannot be re-vouched.
- The existing vouch route now accepts `DELETE` for undo; the POST wire contract and installed-client behavior remain intact.

This server/data/permission slice was implemented at the board-assigned Sol medium level. It needs the named independent reviewer before integration.

## Evidence

- Real database: a host vouches for an absent teammate, then that newly vouched participant successfully vouches for another absent teammate.
- Real database: self-vouch is refused.
- Real database: a match with only a geofence-bypassed check-in cannot start an attendance-repair chain.
- Real database: the vouch author is retained, projected by name, and the host can undo the vouch while preserving the author report and recording the undo event.
- Real database: after a host undo, another vouch is refused so the host's contested decision stands.
- Real database, both chairs: the home participant is not offered an action on the away absence; the away participant is offered it and can complete it.
- Web render: the active row says `Vouched by X`, exposes `Undo vouch`, and does not expose the forward vouch action at the same time.
- Shared/mobile projection: clients consume the server-stated capabilities, with the legacy rule retained only as an old-server fallback.

## Validation

- Final focused attendance, parity, UI, mock, and rule set: 5 files / 165 tests passed.
- Full workspace typecheck: passed across shared, mobile, web, and database packages.
- Full release gate: collection parity passed at 375 files; 375 files / 3,747 tests passed.

## Review handoff

Next owner: Codex New
Required reasoning: Sol medium
Immediate action: independently review `codex-og/attendance-repair`, replay the verified-root, voucher-chain, host-undo, and home/away mutations, then accept or return one consolidated finding set.
Blocker: do not integrate until the independent review accepts the branch.
