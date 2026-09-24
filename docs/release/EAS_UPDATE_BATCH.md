# The next EAS update to build 19 — what is waiting in it

Owner, 2026-09-23: *"lets hold on to that eas update so if there is anything else we can batch the
eas update."* Each publish is a reload for everybody who has the app open, and a separate thing to
watch afterwards, so fixes accumulate here and go out together.

**Publishing is the owner's.** From `apps/mobile`:

```
npx eas-cli@latest update --channel production --message "<what is in it>"
```

## What must be true of anything on this list

- **JavaScript only.** The update reaches an install only while its native fingerprint matches; the
  day something native changes, build 19 can no longer receive anything (see `ORGANISER_ROLE_DESIGN.md`
  §4 and CV-181's minimum-build gate, which is what covers that day).
- **A fix, not a feature.** Repairing behaviour that already shipped is what over-the-air updates are
  for. New capability — the organiser role above all — goes through review as build 20.
- **Safe for a client that has not updated**, because that is exactly who receives it.
- **Merged and gated on `feature/matchday` first.** Nothing is published from a branch.

## Waiting

| Fix | Where | Why it matters to somebody on 19 |
|---|---|---|
| **A squad lineup could not be saved once the opponent had one** | `apps/web` + shared | **Server-side, and it is why this batch matters.** Build 19's editor sends an *own-side* save; the server read an omitted opposing player as a proposed change, so a normal save failed with `lineup_conflict` as soon as the other squad had a lineup. The editor fix that sidesteps it went out on 22 Sep, so anybody who has opened the app since is already clear — this closes it for everyone else. Found by Codex OG reviewing an audit that had claimed the opposite. |
| The last control could not clear the tab bar | `components/ui/screen.tsx` | Scrolling screens reserved the bar's height but not the home-indicator inset it floats above, so the final control — Account on the profile tab — sat about a home indicator short of reachable. Dragging revealed it; letting go hid it again. Owner-reported on the installed build. |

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
