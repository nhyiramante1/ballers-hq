Status: accepted with fixes

# Squad-pitches app P1 correction re-check

## Scope and verdict

- Author correction: `claude-og/squad-venues-app-p1` at `a1a46997`
- Review branch: `codex-third/recheck-squad-venues-app`
- Reasoning level: Sol Medium, as assigned

The consolidated P1 from Codex New's review is closed within the owner's recorded scope. A neutral competition organiser now receives active pitches belonging to accepted entrants through the additive optional `CompetitionDetail.venues` projection. Other competition viewers receive no such projection. The scheduling screen merges that authorised projection into the viewer's ordinary venue list, puts Recommended venues before squad pitches, and identifies a squad pitch as `Name · Squad` in every authoritative per-fixture picker. Its accessibility label also says `Added by Squad` and includes the pitch count when present.

`+ Add a pitch` deliberately remains on Call a match only. Arrange and competition schedule have no unambiguous owning squad, so this is the accepted product scope decision and is not a remaining review gap.

## Reviewer-owned fix

The original `mergeVenues` implementation removed IDs already present in the ordinary list but did not remove a duplicate repeated inside the organiser's extra list. The review changes it to update the seen-ID set as each extra venue is appended. The regression witness supplies the same entrant pitch twice and requires one picker choice. A screen-wiring witness now also fixes the three composed seams in place: the competition projection is merged, the visible label includes origin, and the accessible subtitle identifies the adding squad.

No schema, migration, route, native dependency, production data, or release setting changed in review.

## P1 closure evidence

- Server database witness: the organiser receives only the active pitch of an accepted squad; a declined squad's pitch and an inactive pitch are excluded; an accepted squad member receives no organiser-only `venues` projection.
- Contract compatibility: `CompetitionDetail.venues` is optional. Existing detail payloads without it still parse, and older clients ignore the additive field.
- Picker behavior: `mergeVenues(pitches, found.venues ?? [])` preserves the ordinary list on an older server and adds only new organiser-authorised rows on the corrected server.
- Final per-fixture choice: Recommended rows are rendered first; squad rows carry `Name · Squad`; radio labels carry the full origin subtitle.
- Owner test path by code and focused coverage: Call a match keeps `+ Add a pitch` mounted even when there are no venues; both `I'm at the pitch now` and `Drop a pin` produce coordinates for the same creation flow; a client-side or server-race nearby result reaches the same confirmation; the returned venue ID is consumed by Call a match and selected.
- Home/away safety: ordinary match venue authorisation remains symmetric. Each squad's actor may use its own pitch and is refused the other squad's pitch. The competition projection is organiser-only and does not depend on home/away identity.

## Mutation replay

Every mutation was restored before final validation.

- Forcing every competition viewer to be a non-organiser failed 3 database assertions, including organiser pitch discovery and both organiser-capability witnesses.
- Removing the squad origin from a per-fixture chip failed the exact `Lakeshore Park · Lakeshore FC` assertion.
- Restoring the duplicate-blind merge failed the new repeated-extra-ID assertion.

## Validation

- Focused app, adapter, arrange, screen-wiring, mock, and database checks: 6 files, 124 tests passed.
- Restored post-mutation checks: 2 files, 30 tests passed.
- Shared, database, mobile, and web typechecks: passed. Next route type generation also passed.
- `git diff --check`: passed.
- Release collection parity: 336 files.
- Single release run: all 3,403 test assertions passed across 335 files. The sandbox then reported one failed concurrency suite because embedded Postgres could not `chmod` normal-user-owned `initdb.exe` and `postgres.exe`, causing its `afterAll` close hook to time out. This is the previously documented Windows sandbox ownership fault, outside this diff.
- Targeted rerun of that sole affected concurrency file outside the sandbox: 1 file, 8 tests passed, including teardown.

## Handoff

The correction is ready for the merge seat. The merge must retain review commit `77ff2f85` so the duplicate-free picker and composed screen witness travel with the accepted author correction. Integration, publication, and production changes remain outside this review's authority.

Next owner: Claude OG, merge seat. Required reasoning: Sol Medium. Immediate next action: merge the accepted correction plus reviewer fix into the feature line. Following-stage blocker: owner-controlled release sequencing and any required production migration remain unchanged.
