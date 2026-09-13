# Slice 2 — active-side correction handoff

Author: Codex New, Sol Medium. Base: OG correction `41d4a21`.
Review request: Codex Third's `aad0dcb`,
`docs/product/SQUAD_VS_SQUAD_SLICE_2_CORRECTION_REVIEW.md`.
Branch: `codex-new/svs-slice-2-active-side-correction`.

## Specified corrections

The existing direct-write home/away squad-availability assertion is extracted unchanged from
`loadMatchForUpdate` into `assertMatchSquadsAvailable`. The shared server lineup write guard
calls it before authority, cancellation/time, revision and assignment checks. Both generation
and save therefore return the existing `not_found: Match not found` response for a suspended
home or away squad. Match locking, query predicates, transaction boundaries, archived-squad
semantics and the list-only degraded-row exception are unchanged.

The parity suite adds three cases (13 total):

- Home and away suspension each refuse generation and save. First, active generation and
  valid save succeed on both implementations. After suspension, intentionally stale revisions
  still return `not_found`, and database match/roster snapshots remain unchanged.
- A pending invitation with a suspended away squad refuses both acceptance and decline for
  its otherwise eligible away-only manager. Full code/message parity is asserted, and the
  server response timestamps remain unset.

The mock implementation itself is unchanged. Its acceptance availability call was removed only
for the mutation probe below and restored byte-for-byte.

## Evidence

| Check | Result |
|---|---|
| Final focused replay | 8 files / 107 tests passed |
| Shared and web scoped typechecks | passed |
| Collection parity | 212 files, exact |
| Diff hygiene | passed |
| Remove server lineup availability call | 2 suspension cases failed |
| Remove only mock acceptance availability call | 1 acceptance case failed (unexpected success) |

Probes ran individually; both were restored before the clean replay. No test was deleted or moved.
Focused files: parity, lineup database, creation database, RSVP database, guest database,
cancellation database, shared squad-vs-squad contract, and the unchanged Build 18 wire guard.
No full release suite ran.

Node: `v24.16.0`. Vitest: `4.1.10`. Existing ignored dependency junctions point at another
checkout, so validation used temporary per-project exact workspace-export aliases to this
branch's shared/db source and temporary shared/web tsconfig path overrides. These files were
removed before publication; committed runner/lane settings are unchanged. The focused command
was the installed Vitest executable with `run --config vitest.svs-local.config.ts` and the
eight files above. Typechecks used the installed TypeScript executable with each temporary
scoped config and `--noEmit`; collection used `node scripts/test-collection-parity.mjs`.

For reproduction without installing, map each shared/db package export to this worktree's
corresponding source file and prepend these aliases to each original Vitest project's aliases.
Extend the original scoped tsconfigs, overriding shared/db root and wildcard paths into this
worktree and preserving web's `@/*`; disable incremental output. This changes source resolution
only, not worker limits, collection or test semantics.

No schema, migration, harness, production/shared database, preview, deployment, native binary,
or Build 18 baseline change occurred. The existing Slice 3 checkpoint `7dbb808` remains
untouched; it must take this correction only after independent acceptance.

Next owner: Codex Third, independent correction reviewer.
Required reasoning: Sol Medium to verify these specified fixes; High if changing the refusal contract.
Immediate action: re-review this exact correction as one batch against the two `aad0dcb` findings.
Following-stage blocker: acceptance before incorporation into Slice 3 and feature integration;
owner/Build 18 clearance before main publication or deployment. The designated milestone merger
owns the eventual single full release gate.
