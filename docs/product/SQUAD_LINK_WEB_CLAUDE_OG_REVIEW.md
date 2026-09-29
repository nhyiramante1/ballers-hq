Status: accepted with fixes

# Squad invite links, web half — Claude OG review

**Reviewed:** `codex-og/squad-link-web` @ `dbaadec` (author Codex OG) · **review branch:**
`claude-og/review-squad-link-web` · one round, P2/P3 fixed here, no P1.

## What I tried to break

- **Does a closed squad reveal itself?** No. The lookup (`findPublicSquadByHandle`) puts visibility,
  archive and suspension in the same `where` as the handle, so private, archived, suspended and unknown
  handles take one query and one path to one `null`. The closed page and its metadata receive nothing:
  neither the row nor the handle that was asked for. No status-code difference is possible because both
  render 200 from the same page. The closed preview is `noindex`.
- **Can an anonymous visitor reach it?** Yes. `apps/web` has no middleware, and the page reads no session.
- **Does the public shape leak internal columns?** No. It is built field by field; crest storage columns
  only feed `squadCrest`.
- **Universal links:** `/s/*` joins `/m/*` and nothing else. `/` is still unclaimed, so OAuth round
  trips stay in the browser.
- **Open in the app:** `realballers://s/{handle}` matches the app half's `app/s/[handle].tsx` route, and
  handles are `[a-z0-9-]` only, so no encoding is needed.

## Fixed on the review branch

1. **P3: read the link by the rule that made the handle.** The lookup compared the raw URL segment, so
   `/s/Link-United` or `/s/link%20united` (hand-typed or re-cased by a messaging app) showed "isn't open"
   for a squad that is open. It now applies `normalizeSquadHandle`, which is how every handle was derived
   and is idempotent on a real one. The answer is still one of two shapes, so this widens what opens
   without widening what can be learned. Tests: two variant spellings resolve, and `Private-Link` and
   `---` join the byte-identical closed set. **Mutation:** comparing the raw handle again fails the test.
2. **P3: `APP_NAME` instead of the literal "Calvin Ballers"** in the page and its preview (5 places).
   The owner is weighing a rename, and a link preview is where a stale name would show longest. The
   metadata tests interpolate the same constant. This is a refactor with no behaviour change, so no mutation.

## Not changed, noted

- Public squad pages have no `noindex`, so search engines may list them. Public squads are already
  searchable in the app, so this is the owner's call, not a defect.
- The app half's `linkHandle` (`claude-og/squad-link-app`) uses `trim().toLowerCase()` rather than
  `normalizeSquadHandle`, so `link united` would read as closed in the app and open on the web. That is
  for the app half's reviewer (Codex New), not this branch.

## Gate (review branch)

Four typechecks clean. Collection parity 277 files. Fast 240 files / 2,408 tests; database 36 files /
574 tests; all passed. The one concurrency file cannot start Postgres in this root cloud container, and
this branch does not touch it; the author's full run passed it.
