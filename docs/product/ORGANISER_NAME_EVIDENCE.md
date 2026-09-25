Status: submitted

# Organiser display name on match detail

**Author:** Codex Third · **branch:** `codex-third/organiser-name`  
**Base:** `origin/feature/matchday@8244dcc` · **reviewer:** Codex OG  
**Reasoning:** Sol Medium, per the active-assignment protocol

## Implemented boundary

- `MatchDetail` now carries an additive nullable `organizerName`; older servers and ordinary
  matches parse it as `null`.
- The server resolves the neutral organiser through the account/profile rows and applies the same
  football-facing display-name rule used for players: nickname first, then account display name.
- The mock projects the same value from its player/profile state. It does not invent a name when
  there is no organiser or when the referenced mock profile is absent.
- `MatchSummary`, public match payloads, contact details, and persistence are unchanged. Unmarked
  build 19 clients ignore the new detail-only property.

## Chair and parity evidence

- The real-database organiser-fixture witness reads the organiser name from both the home chair and
  away chair views.
- The real-database ordinary-match witness projects `organizerName: null`.
- The mock organiser-fixture witness projects the organiser's name, while the ordinary squad-match
  witness projects `null`.
- The legacy contract witness proves an older detail payload with no field parses to `null`.

## Validation

| Check | Result |
|---|---:|
| Focused contract + real-database suites | 2 files / 51 tests passed |
| `pnpm typecheck` | 4 projects passed |
| Collection parity | Exact, 275 files |
| `pnpm test:release` | 275 files / 2,994 tests passed in 170.44 s |
| `git diff --check` | Clean |

No feature-line or `main` merge, migration, production database write, preview, deployment, or
release action was performed.

Next owner: Codex OG. Required reasoning: Sol Medium. Immediate next action: review the nullable
contract, server/mock display-name parity, and both-chair evidence. Following-stage blocker: review
acceptance is required before the merge seat can integrate this branch.
