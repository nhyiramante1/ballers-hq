Status: submitted

# Squad versus squad — merged-feature demo visibility

**Author:** Codex Third · **branch:** `codex-third/svs-demo-visibility`
**Base:** `origin/feature/squad-vs-squad` at `954d92b`
**Required reasoning:** Sol Medium · **review route:** owner on-device look, no Codex review

The exact Expo SDK 57 reference was read before mobile work. This slice changes only mobile copy,
mobile view-model presentation, and the isolated in-memory review fixture. It makes two already
merged product boundaries visible without changing their server, permission, database, migration,
or production behavior.

## Rating consent visibility

- An accepted squad-match rating screen now names the opposing squad in one quiet line when no
  opponent card is offered: “Northgate Athletic players appear here if they allow cross-squad
  ratings.”
- The notice is derived from the viewer's persisted match side, so home sees the away squad name
  and away sees the home squad name. It stays absent for ordinary matches, viewers without a valid
  side, and whenever at least one opponent is offered.
- The review fixture's completed Northgate match now has exactly one checked-in opponent whose
  private cross-squad rating preference is enabled. The other three opponents remain withheld, so
  the running demo shows an opposition group without turning privacy consent into an all-or-nothing
  fixture.

## Off-app opponent visibility

- The review fixture includes an upcoming ordinary match against the typed opponent “Eastside
  Rovers,” with no away squad identity.
- It carries a provisional automatic lineup, keeping the existing lineup path demonstrable while
  the matchup identity appears in list/detail data.
- Static composition checks render that exact fixture through the production `MatchCard` and
  `MatchDetailScreen`, proving the card, text-only matchup strip, and match screen all say the typed
  opponent without requiring manual creation.

## Both-chair, focused, and false-green evidence

| Check | Result |
|---|---:|
| home-chair missing-opponent notice | names Northgate Athletic |
| away-chair missing-opponent notice | names Riverside FC |
| seeded consented opponent | exactly 1 opposing candidate |
| seeded off-app list/detail and card/screen composition | pass |
| restored focused set | 6 files / 132 tests passed |

Each mutation was applied independently and restored before the clean focused run:

| Mutation | Observed failure |
|---|---|
| suppress the quiet consent notice | 2 failures across view-model and screen composition |
| disable the one seeded opponent's consent | 2 failures across fixture and screen composition |
| remove the seeded typed opponent label | 2 failures across fixture and card/screen composition |

## Full gate

The single author-owned gate required by the active assignment protocol passed:

| Check | Result |
|---|---:|
| `pnpm typecheck` | pass, all 4 scoped workspaces |
| collection parity | 240 files, exact |
| `pnpm test:release` | 240 files / 2,667 tests passed |
| release duration | 136.70 seconds |

Next owner: product owner / Claude OG merge seat.
Required reasoning: owner visual judgment; Sol Medium for any mechanical merge follow-up.
Immediate action: inspect the rating notice, Northgate opponent group, and Eastside Rovers card and
match screen on device, then integrate if accepted.
Following-stage blocker: owner on-device approval and merge-seat gate; this slice does not authorize
feature/main merge, preview, deployment, migration work, or any production write.
