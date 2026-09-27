Status: accepted with fixes

# Cancelled competition state — Codex OG review

Reviewed `claude-og/competition-cancelled` at `7c4724b8` after acceptance of C2. Review branch:
`codex-og/review-competition-cancelled`.

## Verdict

The submitted behavior is ready to integrate. Cancelled competitions receive an explicit label and
explanation; `competitionIsOpen` closes both cancelled and finished competitions; Schedule is
unreachable through `nextRoundToSchedule`; and a cancelled knockout cannot expose Record-winner.
Already-played results remain visible, matching C2's terminal-state contract.

The reviewer added missing detail-screen reachability coverage (P2) and carried forward the
accepted organiser-tour wiring assertion correction required by this dependent branch. No
production code was changed by the review.

## Evidence

- Clean view-model baseline: 1 file / 12 tests passed.
- `competitionIsOpen(...) => true`: the cancelled-state case failed.
- Removing the detail screen's open-state gate from Record-winner: the reviewer wiring witness
  failed.
- Restored focused gate: 2 files / 14 tests passed.
- Repository typecheck: all four workspace projects passed.
- Collection parity: exactly 303 files.
- Full release execution: all 303 files collected and all 3,198 test bodies passed; Windows then
  returned `EBUSY` while removing the embedded-Postgres temporary directory.
- Authorized cleanup replacement: concurrency lane 1 file / 8 tests passed and exited cleanly.

This is a presentation/action-reachability slice over C2's server-stated terminal status. It adds
no persisted state, contract, migration, recipient, runner, fixture, or lifecycle mutation. Home
and away fixture history remains server-projected and unchanged; cancelled work receives no new
client action.
