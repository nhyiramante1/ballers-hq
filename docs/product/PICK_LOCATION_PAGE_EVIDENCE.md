Status: submitted

# Pick-location web page evidence

## Scope

- Adds the public `/pick-location` route for the app's Drop a pin flow.
- Reads `MAPKIT_JS_TOKEN` only on the server and passes it into the client page.
- Loads Apple MapKit JS v6 with only the map, annotation, and search libraries.
- Starts from a valid `lat` and `lng`, otherwise uses the default Grand Rapids region.
- Keeps one draggable pitch marker, searches within the visible region, and returns the selected point through `realballers://venue-pin`.
- Validates the coordinate immediately before handoff and emits both values to exactly six decimal places.
- Requires no account, sends no application API request, and stores no location or search data.

When the token is absent, the page shows a short setup-unavailable explanation and offers no map, search, or handoff action. The app can keep Drop a pin hidden until the production key exists.

## Focused checks

- `location.test.ts`: valid, missing, non-numeric, and out-of-range input; six-place rounding; invalid handoff refusal.
- `page.test.tsx`: missing-token fail-closed state and configured initial-coordinate state.
- `pick-location-client.test.ts`: adaptive MapKit setup, limited libraries, draggable marker final-coordinate adoption, region-scoped search, app-scheme return, and absence of application fetches.
- Result: **3 files, 14 tests passed**.

## Mutation evidence

One temporary mutation rounded the handoff to five decimal places; the exact deep-link witness failed. A second temporary mutation bypassed the missing-token guard; the fail-closed page witness failed. Together the restored focused run failed **2 of 14** at the intended assertions, then returned to **14 of 14 passing**.

## Visual evidence

The page was rendered in a controlled Chrome viewport at **390 × 844** with the development-only map stub because no production MapKit token is present locally. Both captures were inspected for a single-screen task flow, safe-area spacing, readable coordinate feedback, and a reachable primary action:

- `pick-location-390-light` — light theme, valid initial coordinate.
- `pick-location-390-dark` — dark theme, valid initial coordinate.

The stub and explicit preview-theme query are disabled in production; the real MapKit map uses Apple's adaptive colour scheme.

## Release gate

- Exact collection parity: **333 files**.
- The single full run completed **332 files and all 3,380 assertions passing**. The final concurrency file's eight assertions also passed, but its embedded-Postgres teardown timed out after Windows returned `EPERM` while the shared worktree dependency tried to change permissions on `postgres.exe` and `initdb.exe`.
- A focused retry of that unchanged concurrency file again passed **8 of 8 assertions** and reproduced the same shared-binary `EPERM` teardown error. This is recorded as an environment limitation rather than hidden or counted as a green release gate.
- Web route generation and TypeScript checking pass. Earlier scoped shared, database, and mobile checks also pass; the top-level pnpm wrapper cannot safely manage this worktree's intentionally shared `node_modules` junction, so the installed project checkers were invoked directly.
