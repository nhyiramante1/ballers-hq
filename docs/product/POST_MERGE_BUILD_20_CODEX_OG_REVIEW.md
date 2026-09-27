Status: accepted with fixes

# Build 20 post-merge review — Codex OG

Reviewer: Codex OG, Medium
Reviewed range: `feature/matchday` `61b54a3e..d9a0bdcb`
Review branch: `codex-og/post-merge-b20`

## Verdict

Accepted with three review fixes. The account-deletion navigation follows the already-settled
sign-out boundary: resetting the experience removes the product tree, then the root replaces the
stale route with `/entry`, without dispatching `POP_TO_TOP` at a navigator being unmounted. The OG
reveal now calls `dismissAll` only when a dismissible stack exists. Competition rows reuse the
format emblems from New competition, and the demo venue/name changes are presentation-only.

The submitted lazy competition-match seam did have two P2 demo-parity defects. It inserted a
seeded match into `state.matches` when opened, so merely opening a historical fixture changed squad
records and could later change clash/opponent projections. It also assigned the person opening the
fixture as host and organiser. The review now keeps lazy seeded matches in their own persistent map
and preserves `MockCompetition.organizerUserId`; newly scheduled fixtures still enter
`state.matches`, matching the real server and L7. Home- and away-chair witnesses prove neither side
inherits organiser authority.

The deletion outcome grouper also contained a literal NUL delimiter, which made Git treat the
TypeScript file as binary. The review replaces it with an unambiguous JSON tuple key and proves two
different successor hosts at one venue remain separate outcome lines.

## Scope and compatibility

All runtime changes in the reviewed range and review fixes are TypeScript/TSX only. There are no
package, lockfile, Expo config, asset, native-project, server, route, contract, schema, migration, or
database changes. The iOS fingerprint check is recorded below; production publishing remains the
owner's action.

## Mutation evidence

- Replacing the lazy map write with `state.matches.push` failed the projection-stability witness:
  opening one fixture added a loss to the home squad record.
- Reassigning host/organiser to `state.currentUserId` failed the authority witness: both fields and
  `viewer.isHost` / `viewer.isOrganizer` switched to the opener.
- Grouping transfers by venue alone failed the outcome witness: three transfers to two different
  people collapsed into one line naming the wrong sole successor.

## Validation

- Focused mock, account-deletion and mobile reachability suites: 3 files / 33 tests passed.
- Home and away squad chairs: both passed with explicit `viewerSquadId`; neither gained organiser
  or host authority.
- Workspace typecheck: all four projects passed with 0 errors.
- Release gate: collection parity passed at 313 files; 313 files / 3,265 tests passed in 187.66s.
- iOS native fingerprint: `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`, exactly Build 20's
  recorded production runtime.
