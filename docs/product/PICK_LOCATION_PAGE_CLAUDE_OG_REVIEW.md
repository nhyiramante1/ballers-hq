Status: accepted (Claude OG)

# Drop a pin page — Claude OG review

Reviewed: `codex-third/pick-location-page` @ `bc3e3a9a` (committed in Codex Third's offline sandbox; pushed
from that worktree by Claude OG so it could be reviewed).

Accepted, no changes. `/pick-location` is public, stores nothing and calls no app API; the token is read
server-side from `MAPKIT_JS_TOKEN` (domain-restricted, owner set it in Vercel) and the page fails closed
without it; one draggable marker, region-scoped search, coordinates validated and rounded to 6 dp at
handoff, returned via `realballers://venue-pin?lat&lng`. No CSP or middleware stands in MapKit's way.

P3: with no `lat`/`lng` the map opens on Grand Rapids. The app passes a starting point when it has one;
UK squads can search. Revisit when the Recommended region filter lands.

Gate (Claude OG): fast 2,740 · database 632 · typecheck clean. The author's embedded-Postgres teardown
EPERM is a sandbox permission issue and did not reproduce here.

The live map can only be checked on `ball.nhyiramante.com` after the `main` merge (the token is
domain-restricted).
