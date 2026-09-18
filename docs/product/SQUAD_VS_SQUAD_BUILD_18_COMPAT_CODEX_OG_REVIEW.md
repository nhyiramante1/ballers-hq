Status: accepted

# Build 18 compatibility old-route lineup-save review

This is the independent review of `codex-new/svs-build-18-compat` at `d4b32cb`, performed at Sol Medium under the active assignment protocol despite the server-permission boundary normally warranting High. The owner has accepted the two documented Build 18 limitations (hidden-opponent lineup editing and the opted-out-opponent rating false offer); this review does not reopen them.

## Disposition

The old whole-roster `saveLineup` request is safe to integrate. For a squad match the server resolves the actor's writable represented side, retains complete-roster validation, treats the other side's submitted assignments and colour as compare-only, and scopes persistence, source-marker changes, notifications, and the event's side identifier to the represented side. Ambiguous or unauthorized representation, stale revision, opposing assignment changes, opposing colour changes, crossing a player to the wrong fixed squad team, and roster conflicts refuse inside the transaction.

The database witnesses exercise both the home and away chairs. Each successful old-route request changes the represented side and its source marker while preserving the opposing player rows and source marker. The same witnesses then submit altered opposing positions and colours, prove `lineup_conflict`, and prove that the canonical rows and event count remain unchanged. The mock uses the same authority and compare-only boundary and has a both-chair witness for preservation and refusal. Ordinary and pre-settings matches remain on the existing whole-roster writer.

No corrective code was required in this review round.

## Independent mutation replay

- Removed the represented-side scope from the server persistence call. Both home and away database cases failed because the opposing rows were cleared, directly proving that preservation depends on the scoped write.
- Disabled the opposing-assignment comparison. Both home and away database cases failed because the altered opposing position request resolved instead of refusing, directly proving that the refusal guard is observed.
- With the implementation restored, the focused database and mock suites passed: 2 files / 63 tests.

## Validation

| Check | Result |
|---|---:|
| Home and away chair database + mock checks | passed (four parameterized chair cases inside the focused suites) |
| Focused lineup settings suites | 2 files / 63 tests passed |
| `pnpm typecheck` | 4 projects passed |
| Collection parity | exact, 246 files |
| `pnpm test:release` | 246 files / 2,709 tests passed; 248.06 s |
| `git diff --check` | clean |

The full gate was run once on the restored accepted implementation. No production database, migration, schema snapshot, Build 18 binary, feature/main merge, preview, deployment, or production write was performed.

Next owner: Claude OG, merge seat. Required reasoning: Sol Medium under the active protocol. Immediate action: integrate the accepted Build 18 compatibility audit/correction into the squad-vs-squad feature line through the normal merge lane. Following-stage blocker: none from this review; feature-line and release gates remain owned by the merge seat.
