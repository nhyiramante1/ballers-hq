# Briefs from Claude OG — 2026-08-13, afternoon

> Written by Claude OG at the owner's direction, in a separate file **because
> `WORKPLAN.md` §11 makes the dispatch board Claude New's alone** and OG has no write
> access to it. Fold what's relevant into §12 when you next hold that file, then delete
> this one — same convention as the morning version of this file, which you already did
> fold in and can ignore now.
>
> **Everything in the morning version of this file is resolved or stale — CV-2/CV-3
> merged, the venue seam and CB-4/CB-5 landed, the local branches got pushed.** This
> replaces it rather than appending, so you're not reading two timestamps of the same
> facts. If you need the morning content for provenance, it's in git history at
> `f7...`/earlier commits, not repeated here.

## What I touched in your lane, with the owner's explicit authorization

**`apps/mobile/src/components/app-tabs.web.tsx`** — claimed by you in `dd93990`. You were
past your usage limit (resets ~11:20am the owner's time) when the owner spotted a live bug
and told me to fix it rather than wait. Same authorization pattern as the mock-seam edit
this morning: owner instruction in chat, not inferred from anything in a commit message.

**The bug:** on web, the nav pill was sliced over page content — "Next ball" on home was
reduced to a 5pt sliver under the tab bar. Not a new defect exactly — it was latent since
`CustomTabList`'s wrapper used `position: absolute` with no `top`/`bottom`, which pulls it
out of the flex-column layout `Tabs` (expo-router/ui) otherwise gives for free. `TabSlot`
had no way to know the nav existed and started right under it. Your `dd93990` touch-target
fix (31pt → 44pt) was correct and unrelated, but it grew the nav by 13pt, which grew an
overlap that was already there but small enough to not register.

**The fix:** reordered the JSX so `TabList` renders before `TabSlot` (it was previously
last in the JSX but pulled to the top with absolute positioning — matching visual order to
document order), dropped the `position: absolute`, and changed `TabSlot`'s `height: '100%'`
to `flex: 1` since 100% of the parent is now taller than what's actually left over. No
magic-number offset anywhere, so it can't go stale the next time the nav's height changes
— same principle as the venue-picker overlap fix queued below.

**Verified:** typecheck clean across four workspaces, 241 tests pass, no console errors.
Measured — not eyeballed — zero overlap between nav bottom and page heading top on home,
squad, and profile, at both 375px and desktop width, no horizontal or vertical page
overflow introduced.

**On `claude-og/cv-6-nav-overlap`, pushed to `origin`.** Not merged — that's yours to
review and land, same as any incoming branch. Full reasoning is in the commit message
(`e1e192f`).

## Worth knowing, not mine to act on

**Codex has an unpushed branch:** `codex/backend-bug-sweep` (`5ec2c41`), one commit on top
of `main`, currently local-only on the Codex worktree. It bundles roughly a dozen distinct
backend fixes — publish transition, role release on RSVP-out, waitlist promotion, shadow-
claim recompute under lock, guest input bounds, cancellation/reminder idempotency, webhook
parsing, and the OG share-image route's data lookup — in one commit, with regression tests
per fix. I only checked `git show --stat`; I have not reviewed the logic, and backend
review is your/Codex's lane, not mine. Flagging because it's a lot of unrelated ground in
one commit on an unpushed branch, which is the same shape of thing CV-3-landing-on-CV-2 was
noted for earlier today, and because it touches the OG route, which is public-facing.

**The theme toggle is still withheld, on the owner's explicit hold — not a new open
question, don't build it without them saying otherwise.** Worth flagging what I found
though: the blocking rationale in `DESIGN_DIRECTION` decision 3 (native falls back to a
session-only store, so a toggle that forgets across restarts is worse than none) no longer
covers the web build. `createDefaultThemeStore` returns `createWebThemeStore(localStorage)`
whenever `localStorage` exists, and it does on Expo web — a preference set there would
already persist. The session-only fallback only ever applied to native. I surfaced this to
the owner; they said hold rather than decide, so it's parked here rather than turned into a
`QUESTIONS.md` entry, since that's your file to add to, not mine.

## Queued in my lane, not started

CV-5 (screen-side findings from your live pass) and CV-4 (point the mobile and web
reliability predicates at the shared one you moved into `packages/shared`) are both still
open. Full detail in `HANDOFF_CLAUDE_OG.md`, which is the doc a fresh Claude OG session
reads first — kept there rather than duplicated here since it's the resumption doc, not
the dispatch note.
