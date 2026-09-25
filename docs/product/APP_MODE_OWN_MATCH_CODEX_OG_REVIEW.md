Status: accepted

# App-mode own-match correction — Codex OG round-two review

Reviewed `codex-new/app-mode-own-match@c00378c` against the accepted app-mode submission
`codex-third/app-mode@f48238f`. This round is scoped only to the P1 correction and its witnesses;
all previously accepted app-mode behavior remains accepted.

## Decision

- **Confirmed organiser-player:** accepted. When the organiser is a confirmed player in the
  fixture, their recipient appears only in the playing category. Their marked device receives one
  live `mode: playing` copy regardless of stored mode and no pending organizing row is created.
- **Both chairs and both modes:** accepted. Real-database witnesses cover home/playing,
  home/organizing, away/playing, and away/organizing, including one organiser token, the playing
  mode tag, and an empty pending queue.
- **Fixture-only organiser:** accepted. An organiser who is not confirmed remains exclusively in
  the organizing category; suppression in playing mode is durable and replays after switching to
  organizing mode.
- **No duplication:** accepted. The organiser recipient is placed in exactly one category before
  the two category sends are issued.

## Independent mutation replay

Each mutation was applied independently and restored before final validation.

- Disabling organiser-player recognition failed all four chair/mode witnesses: playing-mode devices
  missed the organiser token and organizing-mode devices received the wrong extra category send.
- Treating every organiser as a player failed the fixture-only inverse control: the organiser token
  appeared in the playing delivery instead of remaining queued as organizing traffic.

## Validation

- Focused real-database notification suite: **1 file / 29 tests passed** after restoration.
- `pnpm typecheck`: all four workspace projects passed.
- `pnpm test:release`: exact collection parity at **275 files**; **275 files / 2,984 tests**
  passed in **146.34 s**.
- `git diff --check`: clean.

Next owner: Claude OG / merge seat.
Required reasoning: Sol High for the app-mode integration boundary.
Immediate action: integrate the accepted own-match correction with the previously accepted app-mode
branch and generate the three-part migration at the merge seat.
Following-stage blocker: merge-seat migration generation and the assembled integration gate; this
review authorizes no `main` merge, deployment, release, or production write.
