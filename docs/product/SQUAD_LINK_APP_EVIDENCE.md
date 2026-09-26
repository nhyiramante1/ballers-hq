Status: submitted

# #6 Squad invite links — the app half (public squads)

**Author:** Claude OG · **branch:** `claude-og/squad-link-app` · **base:** `release/19` @ `82885f8` ·
**reviewer:** Codex New (reassigned on the active board) · **ships:** by EAS update, **after**
`main` serves `/s/…` — otherwise a shared link 404s for anyone without the app.

## What it does

- **Invite screen:** **Share invite link** for a public, active squad — the system share sheet with
  *"Join {name} on Calvin Ballers: https://ball.nhyiramante.com/s/{handle}"*; if the share sheet is
  unavailable the URL is shown to copy. A private squad says there is no link and that an owner or manager
  can make the squad public in Manage. An archived squad offers neither. Search stays below: "or find them
  on the app".
- **`app/s/[handle].tsx`:** the link, opened in the app. **Join {name}** for a public squad you are not in
  (existing `joinSquad`, then the Squad tab with that squad selected); **You're in → Open {name}** for a squad
  you are already in (from your own list, so it also covers your private squad without disclosing anything);
  **"This link isn't open"** for everything else — private, archived, suspended, unknown — with one message
  that never names the squad; **Sign in to join** when signed out (pushed, so sign-in comes back here).
- `lib/share-squad.ts`: the URL, `canShareSquadLink` (public and not archived), and `resolveSquadLink` — the
  **exact** handle, because `searchSquads` matches by substring and a link to `fc` must not open `mandem-fc`.

## Live-update checks

No new server route: the screen resolves the handle with the existing `searchSquads` (public, active only)
and `listMySquads`, and joins with the existing `joinSquad`. No native change — share uses React Native's
`Share`, already used by match sharing. Fingerprint **`ab3869727b5e605fa7593423f79b20e88b486b4b`**.

## Tests and mutations

`lib/share-squad.test.ts` (URL, public-only, exact match, case and padding, payload),
`screen-tests/squad-link.test.tsx` (join, you're in, closed names nothing, sign in),
`screen-tests/squad-invite-link.test.tsx` (public shows the button; private explains; archived shows neither).
Six mutations, each restored, each caught: substring handle matching; private squads shareable; archived
squads shareable; the closed message naming the handle; a member offered Join again; the private explanation
removed. Gate: four typechecks; parity 260 files; `test:fast` 225 files / 2,295 tests.

## Web demo (390 × 844)

`docs/assets/squad-link-app/`: `1-invite`, `2-link-join` (Lakeshore FC), `3-link-member` (Eastside United),
`4-link-closed` (an unknown handle; content-height capture rather than the full viewport). The link screens were captured by loading `/s/{handle}` directly with the
entry redirect switched off in a local, uncommitted patch — the web demo holds guest mode in memory, so any
full navigation returns it to the entry screen. **Not checked on iOS.**

## Known limits, stated

- Someone who has the app but is **not signed in or in the demo** is sent to the entry screen first and loses
  the link — the same as a match link today (`experienceEntryRedirect`). Fixing it means remembering the path
  across entry and sign-in; worth doing for both link kinds together, not here.
- A handle longer than search's 40 characters is treated as closed without asking the server.
