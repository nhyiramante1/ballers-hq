Status: draft for the owner's desk session (Claude OG, 2026-10-02). Nothing here is started.

# The full app on the web

## Why

An Android player only has ball.nhyiramante.com, and the web is far thinner than the app. Today the web
offers sign-in (Google), Home (next match, list), a match (in/out, vouch), create a match, find and join a
squad, the public match and squad links, and the policy pages: about 13 pages. The app has about 33
screens. An Android player cannot see the lineup or pitch, check in, rate or be rated, see player cards,
use competitions, manage a squad, add a pitch, report, manage or delete their account, or get any
notification (the server only sends to iPhones).

## The direction (owner, 2026-10-02)

- **Web first.** The owner is in classes and can oversee web work in small steps; an Android app would
  have to be tested as rigorously as the iPhone app, and there is no Android phone to test on.
- **A full port from the same code, not a second UI.** The app is Expo, which already runs in a browser
  (the web demo; check-in there already asks for the browser's location). Publish the app's own web build
  instead of growing the separate Next.js pages, so there is one product to keep consistent.
- **Use the wide screen.** On a phone-width window it is the phone app; on a laptop it uses the left and
  right of the screen the app never uses. The phone app can later mirror the same idea on wider devices.
- **Later, not now:** Sign in with Apple on the web, web push notifications, an Android store app.

## Proposed phases

0. **Inventory (no code).** Run the app's web build against real accounts, not the demo, screen by screen:
   works, breaks, or is missing. Known suspects: secure storage (falls back to browser storage), the
   lineup drag on touch and mouse, maps and Add a pitch, image handling, push registration (must be a
   no-op), deep links. Output: one table, one row per screen.
1. **Hosting and sign-in.** Where the app lives and how a browser session works (see decision 1).
   Google sign-in on the web.
2. **The core loop to parity.** Home, match, in/out, lineup view, check-in, ratings, squad, player card,
   account (including deletion, which the policies promise).
3. **The wide layout.** A shell for wide windows: tabs become a left rail, the list and the detail sit side
   by side (match list beside the open match; the pitch beside the roster), a right column for context.
4. **Retire the old signed-in web pages** once the app covers them; the Next.js site keeps the server,
   the marketing home, the public `/m` and `/s` links, `/pick-location`, the policies and moderation.
5. **Secondary:** Sign in with Apple on the web, web push, competitions polish, organiser tools.

Testing at every phase: desktop Chrome and Safari, iPhone Safari, Android Chrome (a friend's phone or an
emulator), phone-width and laptop-width windows.

## Decisions for the owner

1. **Where it lives.** Recommended: `ball.nhyiramante.com/app` (same domain, so the browser session is an
   ordinary cookie and the existing server needs no new cross-site rules), replacing the current
   signed-in pages. Alternative: a subdomain such as `app.ball.nhyiramante.com`.
2. **What the wide layout looks like.** Left rail + list + detail is the default proposal; the owner may
   want to sketch it, or see two mock-ups first.
3. **Order of screens** after the core loop (competitions? organiser tools? squad management?).
4. **Who builds and how much review.** Proposed: Claude OG builds the shell and hosting, the Codex seats take
   screens in parallel, every screen reviewed with screenshots at both widths; the owner checks a short
   list per release rather than everything.
5. **The old web pages.** Retire after parity (recommended), or keep as a light fallback.
6. **Android store app.** Deferred until the web is solid. Cost: a one-time $25 Google Play account, plus
   Android push on the server, plus testing on an emulator and at least one real phone. An older
   sideloaded build "didn't look too great", so it needs its own design pass.

## Ready now, separate from this plan

- **#15, the "How I built this" window** on ball.nhyiramante.com, opening onto the live case study at
  `nhyiramante.com/projects/ballers-hq`. The case study is live and merged (owner, 2026-10-02), so this is
  unblocked. Placement and copy: `career-campaign/content/site/BALLERS_HQ_REBUILD_SPEC.md` section 6.

## Step 0, first pass (Claude OG, Sun 2026-10-04): the app's web build, demo mode

Run with `expo start --web` from `feature/matchday` + the launch fix, at laptop width and phone width (375 px).

| Area | Result |
|---|---|
| Entry, mode choice, Home, match screen, lineup editor, Squad, Profile | **Render and work.** Today's bench copy shows. |
| Lineup editing with a mouse | Works: a drag becomes the built-in tap-to-place mode ("Placing Marcus H.: tap a section"). |
| Check-in | Asks for the browser's location (owner checked, 2026-10-02). |
| Navigation | On the web the tabs are a **top menu at every width**, including phones (no bottom tab bar). |
| Layout | Every screen is a **phone-width column** in the middle of a laptop screen: the wide layout (phase 3) is real work. |
| Reload or a direct link | **Returns to "How do you want to enter?"**: demo mode is not remembered and the link's destination is lost. For real accounts the session is a cookie and may survive; deep links after sign-in still need handling. |
| Server address | The web build calls `/api/...` **on its own address** by design (`auth-session-provider.tsx`: no base URL on web). It must be served from `ball.nhyiramante.com` itself, which settles decision 1 in favour of `/app`. Real accounts cannot be tested locally until the app is served next to the server (phase 1). |

**Not yet walked:** rating, player page, competitions, squad manage and invite, account and delete, create a match, Add a pitch,
report, feedback, onboarding, tour, organiser mode, and every real-account flow. Proposed: the full screen-by-screen table as a
Codex seat task (screens at both widths), and real-account checks once phase 1 serves the app at `/app`.

## Step 0 done, phase 1 built (Mon 2026-10-05)

- **Step 0:** Codex New's inventory, `docs/product/WEB_APP_INVENTORY.md` on `codex-new/web-inventory`: 28 of 32 screens work
  in the browser (demo); direct `/m` and `/s` links stalled (server on another origin); onboarding and the OG reveal need a fresh
  test account; laptop layout is a phone column; tabs are a top capsule at every width.
- **Decision 1 settled:** `ball.nhyiramante.com/app`, inside the site's own Vercel build (no new project).
- **Phase 1 built:** `claude-og/web-app-hosting` @ `af97296`, Vercel preview built; in review (Codex New), then owner `main` go,
  then real-account checks on production (sign in at `/app`, open a match link and a squad link).

## Decision 2: leaning B (owner, Thu 2026-10-08)

Owner: "B is my pick but still subject to change." Option B = tabs stay a top bar across the width; each page is a main column
plus a right context column of cards (check-in, squad, next match), collapsing to the phone stack below 1024 px. Mock-ups:
Codex Third's `codex-third/wide-layout-mockups` (26 renders; still uncommitted in its worktree, the pushed tip is only the start
commit). Nothing is built yet; phase 3 implementation waits for a scoped brief.
