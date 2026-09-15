Status: submitted

# Squad versus squad — automatic lineup generates the requesting side only

**Author:** Codex Third · **branch:** `codex-third/svs-generate-own-side`
**Base:** `origin/feature/squad-vs-squad` at `f48d124` · **start commit:** `3981b2e`
**Required reasoning:** Sol Medium

## Implemented boundary

- Automatic lineup generation now resolves the caller's persisted squad-match side through the
  same lineup context used for viewer projection, then revalidates write authority for that side.
- Only players belonging to the resolved side enter generation, completeness validation, and
  first-release notification selection.
- Assignment storage receives the resolved side, preserving every opponent assignment and updating
  only the requesting side's generated/manual source marker and event payload.
- The mock follows the same resolution, filtering, validation, and side-scoped storage path.
- Both home and away chairs return to their persisted one-side lineup projection after generating;
  the other side remains redacted in that response.
- Ordinary matches continue through the existing unscoped two-team generation path.

No schema or migration changed. No shared or production database was contacted, and neither `main`
nor the feature integration branch was edited.

## Focused validation

| Check | Result |
|---|---:|
| server squad-settings database coverage, home and away chairs | pass |
| mock squad-settings coverage, home and away chairs | pass |
| ordinary server and mock lineup regression suites | pass |
| restored focused set | 4 files / 75 tests passed |
| workspace `pnpm typecheck` | pass |

The home and away cases assert exact opponent-row preservation, side-specific source markers,
side-qualified event payloads, generated assignments only on the caller's side, and a one-sided
post-generation projection. Existing ordinary-match suites run beside them to hold the legacy
two-team path.

## False-green probes

Each mutation was applied alone and restored before the clean focused run:

| Mutation | Observed failure |
|---|---|
| force every server caller onto the home squad | away-chair generation failed at the authority boundary |
| remove server side-scoped storage | both home and away opponent-preservation cases failed |
| remove mock side-scoped storage | both home and away opponent-preservation cases failed |

## Full gate

The single author-owned release run required by the active assignment protocol passed:

| Check | Result |
|---|---:|
| `pnpm typecheck` | pass, all 4 scoped workspaces |
| collection parity | 239 files, exact |
| `pnpm test:release` | 239 files / 2,633 tests passed |
| release duration | 138.59 seconds |

**Next owner:** Codex New, independent reviewer.
**Required reasoning:** Sol Medium under the active assignment protocol.
**Immediate action:** review server/mock side inference, scoped generation and storage, home/away
projection, and the ordinary-match regression boundary in one round.
**Following-stage blocker:** acceptance and feature-branch integration remain with the assigned
reviewer and merge seat; migration numbering, preview/deployment, and `main` integration are out of
scope.
