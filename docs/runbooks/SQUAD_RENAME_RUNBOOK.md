# Legacy squad rename runbook

## Purpose

Rename the existing legacy squad's **display name** from `Calvin Ballers` to
`Temu Ballers` without changing its identity, history, or memberships.

This is a production data operation. Reading the audit queries is allowed under the
repository's production-read rule. Running `UPDATE`, `BEGIN`, or any other write requires
fresh owner approval for that specific run. An approval to run this once does not authorize
a retry.

## Invariants

- Keep `normalized_handle = 'calvin-ballers'`. The server resolves the legacy squad by this
  value in `legacySquadId`; changing it independently makes every legacy match read fail.
- Do not edit migration `0001_nostalgic_abomination.sql`. It is frozen and already applied.
- Do not edit `LEGACY_SQUAD_NAME` or derive a new handle as part of this operation. Today the
  constants are pinned to the applied migration by `legacy-squad.test.ts`.
- Change exactly one `squads` row and no membership or match rows.
- Do not create `Mandem FC` in this run. It waits for the mobile squad-join surface.
- Do not combine this with the pending CB-35 membership backfill. Each production write gets
  its own approval, audit, and result.

## 1. Read-only preflight

Run these queries against production and retain only counts, the squad id, name, handle, and
archive state. Do not copy user rows or personal fields into a task, commit, or log.

```sql
SELECT id, name, normalized_handle, archived_at
FROM squads
WHERE normalized_handle = 'calvin-ballers';

SELECT
  (SELECT count(*) FROM squads WHERE normalized_handle = 'calvin-ballers') AS legacy_rows,
  (SELECT count(*) FROM squads
    WHERE lower(name) = lower('Temu Ballers')
      AND normalized_handle <> 'calvin-ballers') AS conflicting_display_rows,
  (SELECT count(*) FROM squad_members sm
    JOIN squads s ON s.id = sm.squad_id
    WHERE s.normalized_handle = 'calvin-ballers') AS member_rows,
  (SELECT count(*) FROM matches m
    JOIN squads s ON s.id = m.squad_id
    WHERE s.normalized_handle = 'calvin-ballers') AS match_rows;
```

Stop unless all of the following are true:

- `legacy_rows = 1`;
- `conflicting_display_rows = 0`;
- the legacy row is not archived;
- its current name is either `Calvin Ballers` or `Temu Ballers`.

Record `member_rows` and `match_rows`; the postflight must return the same values.

## 2. Obtain fresh write approval

Ask the owner to approve exactly this operation:

> Rename the single production squad whose stable handle is `calvin-ballers` to the display
> name `Temu Ballers`, without changing its handle, memberships, or matches.

Approval for a migration, seed, CB-35 backfill, another environment, or an earlier attempt
does not cover this run.

## 3. Rename in one guarded transaction

Run the whole block in one production database session. The table lock prevents a concurrent
squad creation from passing the precondition between the check and update. The block is safe
to inspect repeatedly, but every execution is still a production write and needs approval.

```sql
BEGIN;

LOCK TABLE squads IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  legacy_count integer;
  conflict_count integer;
  current_name text;
  is_archived boolean;
BEGIN
  SELECT count(*), min(name), bool_or(archived_at IS NOT NULL)
  INTO legacy_count, current_name, is_archived
  FROM squads
  WHERE normalized_handle = 'calvin-ballers';

  SELECT count(*)
  INTO conflict_count
  FROM squads
  WHERE lower(name) = lower('Temu Ballers')
    AND normalized_handle <> 'calvin-ballers';

  IF legacy_count <> 1 THEN
    RAISE EXCEPTION 'Expected one legacy squad, found %', legacy_count;
  END IF;
  IF conflict_count <> 0 THEN
    RAISE EXCEPTION 'Another squad already uses the Temu Ballers display name';
  END IF;
  IF is_archived THEN
    RAISE EXCEPTION 'Legacy squad is archived';
  END IF;
  IF current_name NOT IN ('Calvin Ballers', 'Temu Ballers') THEN
    RAISE EXCEPTION 'Unexpected current display name: %', current_name;
  END IF;
END $$;

UPDATE squads
SET name = 'Temu Ballers'
WHERE normalized_handle = 'calvin-ballers';

COMMIT;
```

Expected result: one updated row. Any exception rolls the transaction back; investigate and
request approval again before retrying.

## 4. Read-only postflight

Run the preflight queries again and verify:

- exactly one row has `name = 'Temu Ballers'` and `normalized_handle = 'calvin-ballers'`;
- the squad id is unchanged;
- `member_rows` and `match_rows` exactly match the preflight counts;
- no row has `normalized_handle = 'temu-ballers'` as a side effect.

Then exercise the read-only product seams with an existing authenticated account: match list,
match detail, and shared-slug lookup must still resolve. Do not create a match or membership as
verification.

## 5. Rollback

Rollback is needed only if the display name itself causes an unexpected presentation issue.
It is another production write and needs fresh approval.

```sql
BEGIN;
LOCK TABLE squads IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE legacy_count integer;
BEGIN
  SELECT count(*) INTO legacy_count
  FROM squads
  WHERE normalized_handle = 'calvin-ballers'
    AND name = 'Temu Ballers';
  IF legacy_count <> 1 THEN
    RAISE EXCEPTION 'Expected one renamed legacy squad, found %', legacy_count;
  END IF;
END $$;

UPDATE squads
SET name = 'Calvin Ballers'
WHERE normalized_handle = 'calvin-ballers'
  AND name = 'Temu Ballers';

COMMIT;
```

Repeat the postflight and confirm the identity and counts remain unchanged.

## Future handle rename — separate operation

A handle rename is not part of CV-45's display rename. If it is ever required, use a
zero-downtime compatibility sequence because production deploys and database writes cannot be
atomic together:

1. Add a resolver that accepts both old and proposed handles, with the old handle still
   canonical. Test list, id, slug, first-sign-in membership, and backfill against each value.
2. Deploy that compatibility release through the normal review gate.
3. With fresh production-write approval, run a guarded migration that changes exactly the
   legacy row's handle. Verify match and membership counts before committing.
4. Change the canonical code constant to the new literal while retaining the old fallback,
   then deploy and verify again.
5. Remove the fallback only in a later reviewed release after production observation.

Never derive the persistent handle from a mutable display name. A future cleanup should model
those as separate constants so changing copy cannot silently change database identity.
