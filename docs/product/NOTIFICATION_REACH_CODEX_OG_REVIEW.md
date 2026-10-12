Status: accepted with fixes

# Notification reach — Codex OG review

Reviewed `codex-new/notification-reach` at `598e982d` as the prerequisite for board #191.
The live implementation keeps authority on the caller/owner/manager side, rejects explicit
cross-side targeting, claims the match-wide 30-minute cooldown under the match lock, filters
unanswered recipients by playing mode, notification preference, suspension and two-way blocks,
and persists late-call schedule identity for webhook parity. The responsive screen has one action
owner at narrow and wide widths.

## Reviewer fix

The owner's 30-minute revision had reached the live server but not the shared mock: demo mode still
used a 60-minute, per-side key and could advertise/send reminders for draft, cancelled, live,
completed, or settled matches. That contradicted the evidence and would have given #191 a false
reusable seam. This review changes mock state to one key per match, uses the exact 30-minute
boundary, and requires `filling` for both capability and write. Tests now cross the exact boundary
and refuse all five non-filling states.

## Verification

- Focused fast review: 128/128 passed across shared mock, scheduler, route, and HTTP adapter.
- Author's responsive-screen test was already green; the isolated reviewer dependency shim could
  not resolve React Native for that one file, so no contrary result is claimed.
- Focused database review: 22/22 passed across reach and persisted QStash schedules.
- Shared typecheck passed after the reviewer change. Author evidence records clean scoped
  shared/mobile/web typechecks at `598e982d`; the review changed shared mock code only.
- `git diff --check` passed.

No migration, deployment, production write, or merge was performed. The merge seat can integrate
this accepted-with-fixes review; #191 remains blocked until that merge is present on the feature line.
