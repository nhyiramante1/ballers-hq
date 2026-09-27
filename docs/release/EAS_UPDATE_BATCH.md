# The next EAS update to build 19 — what is waiting in it

Owner, 2026-09-23: *"lets hold on to that eas update so if there is anything else we can batch the
eas update."* Each publish is a reload for everybody who has the app open, and a separate thing to
watch afterwards, so fixes accumulate here and go out together.

**Publishing is the owner's, and only from `release/19`**, in its own folder with its own install,
**from `apps\mobile`** — from the repository root EAS finds no project and offers to create a new one
(answer **no**; that is what happened on 2026-09-25). In PowerShell:

```
cd <your release/19 folder>
git fetch origin
git checkout --detach origin/release/19
pnpm install
cd apps\mobile
(npx expo-updates runtimeversion:resolve --platform ios | ConvertFrom-Json).runtimeVersion
```

**That must print `ab3869727b5e605fa7593423f79b20e88b486b4b`** — build 19's. Check it *before*
publishing: `eas update` does not stop to ask, and any other value reaches no installed phone. The usual
cause of a wrong value is a `node_modules` left over from `main`, which still holds `expo-application`
and `expo-blur` (Codex Third measured this in review). Then:

```
npx eas-cli@latest update --channel production --platform ios --message "<what is in it>"
```

### Why `release/19` and not `main` — measured 2026-09-25

The runtime version is the native fingerprint (`runtimeVersion: { policy: "fingerprint" }`). When the
matchday line merged to `main` at `f691e5a` it brought CV-181's native modules (`expo-blur`,
`expo-application`), so `main` now fingerprints to `175416a0…` and `feature/matchday` the same. **An
update published from either reaches nobody on build 19.** `release/19` starts at `e04e2fa` — the last
`main` commit with build 19's native configuration and the exact JavaScript the 22 Sep update put on
phones — and fingerprints to `ab386972…`, build 19's own value. Computed with `@expo/fingerprint`
from the repository root, the way EAS does; `diffFingerprints` against `main` names only `expo-blur`'s
native directory and the autolinking config.

## What must be true of anything on this list

- **JavaScript only.** The update reaches an install only while its native fingerprint matches; the
  day something native changes, build 19 can no longer receive anything (see `ORGANISER_ROLE_DESIGN.md`
  §4 and CV-181's minimum-build gate, which is what covers that day).
- **A fix, not a feature.** Repairing behaviour that already shipped is what over-the-air updates are
  for. New capability — the organiser role above all — goes through review as build 20.
- **Safe for a client that has not updated**, because that is exactly who receives it.
- **Nothing native, and nothing that imports a module build 19 lacks** (`expo-blur`,
  `expo-application`). The fingerprint check above catches the first; only review catches the second,
  and on a phone it is a crash, not an error.
- **Works against the production server as deployed**, which is `main`. No new route or field.
- **Merged and gated on `release/19` first, then merged forward** into `feature/matchday` so build 20
  carries it too.

## Waiting

| Fix | Where | Why it matters to somebody on 19 |
|---|---|---|
| The last control could not clear the tab bar | `components/ui/screen.tsx` | Scrolling screens reserved the bar's height but not the home-indicator inset it floats above, so the final control — Account on the profile tab — sat about a home indicator short of reachable. Dragging revealed it; letting go hid it again. Owner-reported on the installed build. |
| The squad header said 9 members and the list said 8 players · 0 always show | `(tabs)/squad.tsx`, `view-models/player.ts` | Every total now comes from the membership count; the "always show" clause only appears when somebody has earned it. Owner-reported 2026-09-25. |
| A squadmate's shirt said "Set a number to show it here"; the signature floated mid-shirt without a number | `components/player/jersey-card.tsx`, `view-models/jersey.ts` | Prompts only on your own shirt; the number's slot is kept so the signature always sits at the bottom. Owner-reported 2026-09-25. |
| The keyboard covered the field being typed in | `components/ui/screen.tsx` | `automaticallyAdjustKeyboardInsets` on the shared ScrollView — React Native's own native code, present in build 19. Owner-reported on "Start a squad", 2026-09-25. |
| Squad screens simplified: Invite and a gear; Manage as settings; join or start on the squad card; Start a squad above Find | `(tabs)/squad.tsx`, `squad/invite.tsx`, `squad/manage.tsx`, `squads.tsx`, `squad-selector.tsx` | Owner-requested 2026-09-25: Invite and Manage opened one screen, and nothing said you could start a squad. Accepted by Codex Third. |
| An open match stayed stale while live lineup changes landed | `app/match/[id].tsx`, `hooks/use-match.ts`, `view-models/live-match.ts` | During a match, the existing screen now polls the existing match read every 20 seconds and marks a newly observed lineup revision; JavaScript-only and compatible with the deployed server. Ported by Codex OG; Codex Third fixed a false "Lineup updated" after your own save. |
| A button's first tap only closed the keyboard | `components/ui/screen.tsx` and every nested scroll view inside a form | `keyboardShouldPersistTaps="handled"`, owner-approved 2026-09-25; Codex OG added the kickoff time wheel and the squad-selector sheet the author missed. |
| The account page, grouped: Sign out by your name, settings in titled groups, help as rows, Delete last | `app/account.tsx`, `components/account/*` | Owner-requested redesign, 2026-09-25; behaviour unchanged. Codex OG kept Sign out reachable when the profile fails to load. **The look is the owner's to approve before publishing.** |
| Squad invite links for public squads: **Share invite link** on Invite, and `/s/{handle}` opens Join or "You're in" | `squad/invite.tsx`, `app/s/[handle].tsx`, `lib/share-squad.ts` | Owner-requested 2026-09-25: nobody could be sent a link to join. Reviewed by Codex New. **Publish only once `https://ball.nhyiramante.com/s/{a public handle}` shows the squad page** (web half merged to `main` at `c9ff765`); before that, every shared link lands on a missing page. |
| Pressing Sign in with Apple made the Google button look pressed | `app/sign-in.tsx`, `components/ui/action-button.tsx` (opt-in `dimWhenDisabled`), `view-models/sign-in.ts` | A disabled button dims exactly like a pressed one, and Apple's own button shows nothing, so the only visible change was Google dimming. A button now dims only for its own sign-in; "Continuing with Apple…" says Apple is working. Owner-reported 2026-09-26; Codex New kept Google disabled for touch and VoiceOver without the dim. |
| **Opening the app showed "Sign in" to people who were signed in, and flashed on the way in** | `view-models/experience-session.ts`, `providers/experience-mode-provider.tsx`, `providers/auth-session-provider.tsx` (read-only hint), `components/experience-entry.tsx`, `app/_layout.tsx` | The recurrence of CV-176 and CV-180. A session check slower than 1.5 s uncovered the entry choices while the answer was still coming; tapping Sign in then dropped a valid session. A phone with a stored session now stays on "Opening…" until the server answers, and says the server can't be reached (Try again) rather than offering Sign in. Owner-reported 2026-09-26. Codex Third; P1 (the cookie write) found by Codex New and corrected by Claude OG; accepted by Codex OG. |

## Already out

| Fix | Went out |
|---|---|
| Squad-vs-squad lineups saved the viewer's own side, so moves stopped being refused | 2026-09-22, with the loading-screen theme toggle |
| No theme toggle on a screen that is only loading | 2026-09-22 |

## Deliberately not in a 19 update

- **The bench, matchday guests, the in-play push, the organiser role.** Features, and build 19 has no
  interface for them. They ship in build 20 after review.
- **The bench-aware editor fix.** It only matters once a bench can exist, which is a build 20
  concern; sending it earlier changes nothing for anybody.
- **Demo-world changes** (new faces, squad depth, the seeded bench, the update-dialog preview). They
  are fictional-data and demo-only: real users see none of it, so they can wait for 20 rather than
  spend a publish.
