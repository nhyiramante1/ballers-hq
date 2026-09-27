Status: submitted

# Knockout “what’s next” and tie navigation — evidence

## Scope and provenance

- Branch: `codex-new/knockout-next-step`
- Claim commit: `a77d8d53` (`start: knockout what's next`)
- Implementation commit: `afd2bd68`
- Bracket settlement: `56c3dd4c`, merging the accepted bracket work at `feature/matchday@15dbc3e6`
- Submission settlement: `308cd68b`, merging the then-current accepted feature line at `feature/matchday@e50615d6`
- Product surface: the existing knockout competition detail and tie cards. No production, native, schema, migration, dependency, build, or deployment change.

## Implemented behavior

- An organiser now sees one league-style next-step card above an active knockout bracket.
  - A scheduled round still in progress says exactly `Waiting on semi-final results` and has no action button.
  - Once every semi-final winner is known, it says exactly `Schedule the final` and uses the existing round-scheduling route.
  - A finished or cancelled competition has no next-step card.
- The card remains behind the existing `canManageCompetition` capability boundary. Viewers who cannot manage the competition do not receive an organiser action.
- Every tie backed by a fixture is a labelled button and opens the existing match detail route, where its kickoff and venue can be changed through the already accepted scheduling flow. A future tie with no fixture is not actionable.
- Existing tiebreak notes, record-winner capability checks, compact bracket geometry, connectors, and two-line names remain intact.

## 390 px web-demo evidence

- [Waiting on semi-final results](../assets/knockout-next-step/waiting-390.png) — captured from the settled submission head after choosing the organiser demo. The next-step card is visible above QF, SF, and Final; all six existing ties show `Open match →`; the unresolved Final remains disabled.
- The browser witness counted six actionable ties and opened the first one from `/competition/30000000-0000-4000-8000-000000000902` to `/match/40000000-0000-4000-8000-000000000920`.
- The temporary local Metro real-path allowance and headless-browser profile used only for this capture were removed before validation and are absent from the diff.

## Mutation evidence

Each probe was applied individually, observed failing, and restored before clean validation.

| Rule | Mutation | Witness |
| --- | --- | --- |
| A complete previous round exposes the next scheduling action | Forced the schedulable branch to return `null` | The exact `Schedule the final` view-model test failed |
| An in-progress semi-final round uses the owner-approved singular copy | Removed the `-finals` to `-final` name normalization | The exact `Waiting on semi-final results` test failed |
| A scheduled tie opens its own match | Removed the `onOpenMatch` callback from the tie press handler | The component behavior test failed |

The same component test proves a fixture-backed tie invokes its own match id and an unresolved future tie is disabled.

## Validation

- Focused Vitest after the final feature-line merge: **4/4 files, 37/37 tests passed** (bracket layout, tie behavior, competition view-model, and shared mock competition).
- Typechecks: shared, database, mobile, and web (`next typegen` plus `tsc --noEmit`) all passed with the workspace-local binaries.
- Collection parity: **311 files**, passed.
- Single full release run: **311/311 files and 3,251/3,251 tests passed** in 160.11 seconds. It was not rerun.
- `git diff --check`: run before submission.

## Review request

Claude OG: review the organiser-only next-step boundary, exact waiting/scheduling transitions, fixture-backed tie navigation, the 390 px capture, and preservation of the accepted bracket behavior. Integration remains blocked on independent acceptance.
