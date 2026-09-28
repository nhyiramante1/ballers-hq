Status: accepted with fixes

# Build 20 live-update polish — Codex OG review

## Verdict

The submitted UI polish is coherent at 390 pt, preserves the Build 20 native runtime, and is safe for
older clients and older servers. The review found one P2 parity defect and repaired it in this round:
production derived `Competition.progress` for every response, but the mock only hard-coded progress
on three seeded demo competitions. A competition created through the mock therefore stayed on the
older-server fallback forever.

The review branch now derives mock progress at the same projection boundary as production for both
list and detail responses. The correction also exposed and fixed production's zero-entrant league
edge: `0 * -1 / 2` produced JavaScript negative zero, so the total is now explicitly zero below two
accepted entrants.

## UI and compatibility review

- Competitions and Account are wired to distinct native trophy/person symbols on iOS and Android.
- The shared bracket side row gives both home and away names two lines and native font fitting down
  to 78%; the 390 × 844 witness keeps `Riverside` whole with its crest and score. The automated test
  pins the shared props rather than claiming to measure native text layout.
- Both Playing and Organising Account cards now have composition witnesses for their current-mode
  description before the notification consequences.
- The Fixtures hierarchy witness now proves the screen title precedes the subordinate prompt.
- `progress` remains optional. An app receiving an older server response falls back to the bare
  status, and an older client ignores the additive response field. The server/shared half must reach
  `main` before this mobile UI is published.
- No authorization boundary changes: progress is returned only inside the existing visible
  competition envelope.

## Mutation and red-witness evidence

- Replacing mock detail projection with the stored competition failed the create/respond witness:
  expected `{ completed: 0, total: 0 }`, received no progress.
- Replacing mock list projection with the stored competition failed both seeded and dynamically
  created list witnesses.
- Before the explicit zero guard, the database witness received `{ completed: 0, total: -0 }`
  instead of canonical zero.
- The author's icon, bracket-prop, mode-copy, Fixtures-hierarchy, formatter, counted-fixture and
  knockout-total mutations were reviewed; no mutation remains.

## Verification

- Focused mobile/composition: 6 files / 57 tests passed.
- Focused shared mock: 1 file / 7 tests passed.
- Focused real database: 1 file / 19 tests passed.
- Typecheck: mobile, web, shared and database workspaces passed.
- Collection parity: exactly 315 files.
- Single full release gate: 315 files / 3,267 tests passed.
- iOS fingerprint from `apps/mobile`: `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`, exactly Build 20.
- `git diff --check`: passed.
- Integration check against `feature/matchday@55c62049`: no conflicting intervening files.

Next owner: Claude OG — Sol Medium. Immediate action: integrate this accepted review branch with the
server/shared half before the mobile live update. Blocker/approval: only the owner may deploy the
server or publish the live update.
