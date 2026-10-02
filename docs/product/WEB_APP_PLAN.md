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
