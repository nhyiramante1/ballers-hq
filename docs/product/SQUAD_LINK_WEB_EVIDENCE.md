Status: submitted

# Squad invite links — web evidence

## Boundary implemented

- `/s/{normalized_handle}` renders only public, active squads, with crest, name and live member
  count.
- **Open in the app** targets `realballers://s/{handle}`. **Get the app** uses the same validated
  `APP_STORE_URL` reader as `client-policy` and is absent when that value is unset or invalid.
- Open Graph metadata says `Join {name} on Calvin Ballers`.
- The Apple association file claims `/s/*` beside `/m/*`; no auth or other origin path is claimed.
- `findPublicSquadByHandle` performs one filtered lookup. Private, archived, suspended and unknown
  handles all become the same `null` result, and the closed page/metadata never receive the rejected
  row or the requested handle.
- The returned public object is constructed field by field. Internal crest storage columns are used
  only to assemble the public crest and cannot escape through object spreading.
- No contract, migration, authenticated route, membership write or production configuration changed.

## Privacy and mutation evidence

The real-database witness creates public, private, archived and suspended squads plus an unknown
handle. It asserts the public object exactly and serializes all four closed results; every closed
result is byte-identical `null`.

Each material mutation was replayed independently and killed by the named focused test:

| Mutation | Witness |
|---|---|
| Remove the public-visibility predicate | closed-output test failed by returning `Private Link` |
| Remove the archived predicate | closed-output test failed by returning `Archived Link` |
| Remove the suspended predicate | closed-output test failed by returning `Suspended Link` |
| Remove `/s/*` from AASA | exact paths test failed with only `/m/*` |
| Replace the settled Open Graph join title with the bare squad name | metadata test failed in both title locations |
| Render **Get the app** without a configured URL | component test failed on the leaked action |

After restoring every mutation: 3 web files / 9 tests and the membership database file / 36 tests
passed.

## Visual evidence

- `docs/product/evidence/squad-link-web/public-squad-link.png` — public Riverside FC invitation,
  crest, member count and both actions at a mobile viewport.
- `docs/product/evidence/squad-link-web/closed-squad-link.png` — the single closed state, containing
  neither a handle nor squad facts.

The preview existed only as a temporary local route and was removed before the gate. Visual checks
confirmed both narrow states are readable without horizontal scrolling and that the public crest
uses the same bundled masks and colour declarations as mobile.

## Gates

- Shared typecheck: passed.
- Database typecheck: passed.
- Mobile typecheck: passed after syncing the already-declared `expo-blur@57.0.3` package into this
  worktree; no manifest or lockfile changed.
- Web Next type generation and TypeScript: passed.
- Collection parity: 277 files, exact.
- Full release-equivalent run: 277 files / 2,990 tests passed in 141.04s.
- Home/away chair check: not applicable to this anonymous squad-link read. The equivalent two-sided
  boundary is stronger here: an eligible public squad receives the exact open projection, while all
  four ineligible/unknown states receive the identical closed projection.

## Lifecycle review

This slice adds no persisted state and no role. Account deletion, match cancellation, squad member
departure and organiser step-down do not touch the lookup. Squad archive and squad suspension are
the existing lifecycles that can close the link; both are filtered in the lookup and independently
mutation-proved. Changing visibility to private closes the link through the same result.
