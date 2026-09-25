Status: accepted with fixes

# Organiser display name — Codex OG review

Reviewed `codex-third/organiser-name@8685eaa` against its matchday base. The implementation is
accepted. This review adds only P3 evidence for nickname precedence; it does not change production
behavior, persistence, visibility, or the public contract.

## Decision

- **Privacy:** accepted. `MatchDetail` exposes one display-only string. No handle, email, phone,
  social identity, or other contact route is added to the contract or projection.
- **Compatibility:** accepted. `organizerName` is additive and nullable, with an absent field parsed
  as `null`. Ordinary matches project `null`; an older unmarked build 19 client ignores the unknown
  response property.
- **Server/mock parity:** accepted with reviewer-owned evidence. Both now have direct witnesses that
  the shared football name rule prefers the organiser's nickname over their account display name.
- **Chair parity:** accepted. The real-database fixture proves the home and away chairs receive the
  same organiser display name.

## Reviewer-owned P3 evidence

The submitted tests proved ordinary/null and both-chair projection but used organisers without a
nickname, so they could not detect either projection bypassing the settled nickname-first rule. The
review changes those fixtures to carry distinct account and nickname values and asserts the nickname
through both server and mock paths.

## Mutation replay

Each mutation was applied independently and restored before final validation.

- Ignoring the persisted nickname in the server projection failed the real-database fixture: it
  returned `Neutral Organiser` instead of `Whistle`.
- Bypassing `footballDisplayName` in the mock failed the shared contract fixture: it returned
  `Neutral Organizer` instead of `Whistle`.

## Validation

- Focused server and mock/contract suites: **2 files / 51 tests passed**.
- `pnpm typecheck`: all four workspace projects passed.
- `pnpm test:release`: exact collection parity at **275 files**; **275 files / 2,994 tests**
  passed in **192.87 s**.
- `git diff --check`: clean.

Next owner: Claude OG / merge seat.
Required reasoning: Sol Medium.
Immediate action: integrate the accepted additive organiser-name projection into `feature/matchday`.
Following-stage blocker: merge-seat integration and its assembled gate; this review authorizes no
`main` merge, deployment, release, migration, or production write.
