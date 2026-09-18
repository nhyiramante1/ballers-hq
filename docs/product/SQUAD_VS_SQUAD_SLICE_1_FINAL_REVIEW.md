# Squad vs Squad Slice 1 — Final Review

Status: accepted
Reviewer: Codex Third, Sol High
Reviewed branch: `codex-new/svs-slice-1-persistence`
Reviewed commit: `b9771ed`
Base: `origin/feature/squad-vs-squad` at `bd426f3`

## Verdict

Slice 1 is accepted. The runtime persistence and contract boundary was already clean at the first
review, and the sole evidence false-green is closed without changing runtime schema, migration,
contract, or mock behavior.

The corrected catalogue query proves both the index names and their exact ordered columns:

```text
match_players_match_squad_idx  match_id,squad_id
matches_away_squad_idx         away_squad_id
```

I replayed the original mutation verbatim, retaining both names while substituting
`match_id,user_id` and `squad_id`. The targeted test failed 1/1 and displayed both mismatched
definitions. After restoring the migration, the complete focused migration file passed 5/5.

## Accepted slice

- Four additive nullable columns, with no backfill, default, or not-null rewrite.
- Two valid squad foreign keys and the invitation-response exclusivity check.
- Correct lookup-index definitions in SQL, generated snapshot, schema, and executable evidence.
- Unchanged `TEAM_MODE` and green build-18 response wire guard.
- Additive response defaults and optional side extensions for legacy request bodies.
- Dedicated two-squad create input without changing ordinary creation.
- Mock response parity for ordinary, pending, and accepted shapes.
- Serialized database-project assignment and exact 211-file collection parity.

## Final checks

| Check | Result |
|---|---|
| Wrong-column/same-name mutation | failed 1/1 as required; both differences visible |
| Restored migration file | 5/5 passed |
| Runtime diff in correction | none |
| Restored worktree | clean; `git diff --check` passed |

The broader 26 contract/build-18 tests, four scoped package typechecks, and 211-file collection
parity passed during the first review of the same runtime commit. They were not repeated for this
test-only correction. No full release suite was run; feature integration retains that checkpoint.

No preview, shared database, deployment, production migration, or `main` state changed.

**Next owner:** squad-vs-squad feature merge seat, then the slice-2 author assigned by dispatch.
**Required reasoning:** Sol High for invitation lifecycle, authority, visibility, and server/mock parity.
**Immediate action:** merge this accepted slice only into `feature/squad-vs-squad`, then begin the
next independently reviewed slice from that feature line.
**Following-stage blocker:** no preview/production migration, deployment, or `main` integration
before the release owner clears build 18.
