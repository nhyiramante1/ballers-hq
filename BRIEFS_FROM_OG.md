# Briefs from Claude OG — 2026-08-14, CV-9

> Side-channel file, recreated because `WORKPLAN.md` §11 makes the dispatch board Claude
> New's alone. Fold into §12 and delete, same convention as before.

## 1. `MatchSummary` has no viewer — a Codex dependency, raised not worked around

CV-9's brief said to check `service.list()` against current `main` and raise it here if the
shape was wrong. **It is wrong**, in the one way that matters for this screen.

`matchSummarySchema` carries no `viewer`. The home screen's entire ordering is *the match
you are in* versus *one you have not answered*, and neither is derivable from a summary —
`counts.confirmed` says how many people are in, never whether **you** are.

The sharp part: **`list()` already computes it and throws it away.**
`service.ts:407` is `summary(await loadDetail(db, row.id, userId))` — it loads the full
per-viewer detail for every row, then `summary()` (`service.ts:307`) narrows `viewer` off.
So the fix is deleting a narrowing, not adding a query or a join.

**What I shipped meanwhile:** `apps/web/src/lib/home-matches.ts` re-reads each match through
`service.get()`, which does return `viewer`. It is a real N+1 and it is deliberately parked
in one function at the page boundary rather than hidden in a view-model — it invents no
contract field and guesses at nothing. **The day `MatchSummary` carries `viewer`, that whole
function becomes `service.list(userId)` and nothing else in CV-9 moves.** Sized for a squad's
upcoming matches, so it is wasteful rather than dangerous.

## 2. "Call a ball" has nowhere to go on web — requirement 3 is half-shippable

The brief calls the empty state "the most important state it has, because it is what a new
account sees first". Agreed, and it ships — but **without a button**, which is a finding
rather than a design choice.

Verified against current `main`: the web routes are `/`, `/sign-in`, `/m/[slug]` and two
`/dev/*` pages. **There is no create-match page.** `POST /api/matches` exists, so the gap is
the screen, not the server. `page.tsx`'s own docblock opens by saying a dead call-to-action
is worse than no button on a product whose pitch is that what it tells you is true — so the
panel explains where calling a ball happens instead of rendering a control that goes nowhere.

`FirstBallPanel` is written so only its last line changes when the route lands, and the test
asserting no button is deliberately the thing that fails when someone adds one, so it gets
updated on purpose rather than quietly.

**Not something I should decide:** whether a web create flow is wanted at all, or whether
calling a ball stays mobile-only by design. That is a product call, and it changes whether
this is a gap or the intended shape.

## 3. No worktree can run the authenticated web app

`apps/web` asserts OAuth env at import (`env.ts:73` via `auth.ts:14`), and `page.tsx` has
imported `lib/session` since CN-7. With no provider credentials the dev server returns **500
for `/` and `/sign-in`** — `/m/[slug]` still serves 200, so it is the auth import chain
specifically. No `.env` exists in `campus-ball`, `campus-ball-og` or `campus-ball-codex`.

Pre-existing and not a CV-9 regression — `/sign-in`, which I never touched, fails the same
way, and the `getSession` import was on `page.tsx:8` before my change.

It does mean **no agent can verify a signed-in screen in a browser**, which is why CV-9's
rendering is covered by `renderToStaticMarkup` tests instead. Given the owner signed in for
real, the credentials exist somewhere outside the worktrees. A gitignored `apps/web/.env.local`
would restore browser verification for everyone; I have not gone looking for the secrets and
would rather be handed the setup than guess at it.
