Status: submitted

# Polish #2 — the squad screens, simplified

**Author:** Claude OG · **branch:** `claude-og/polish-squad-screens` · **base:** `release/19` @ `e83ae4f`
· **reviewer:** Codex Third · **ships:** by EAS update to build 19 (JavaScript only), then forward into
`feature/matchday`.

## What the owner asked for (2026-09-25)

Invite and Manage both opened Manage; Find hid that you could start a squad there; too many header
buttons. Approved shape: header **Invite** + a **gear** for Manage; **Find** off the header; Invite its
own screen; Manage settings-only with a link to Invite; the squad card always shown, ending in **"Join
or start a squad"**; Start a squad near the top of the Squads screen; with no squad, one "Join or start
a squad" action instead of the header.

## What changed

| File | Change |
|---|---|
| `app/(tabs)/squad.tsx` | Header is Invite (→ `/squad/invite`) + gear (→ Manage), shown only with a squad. The card always renders with `joinOrStart`. No-squad state gains a "Join or start a squad" button. |
| `app/squad/invite.tsx` | **New.** Manage's invite panel moved, not rewritten: search, MEMBER / PENDING / blocked marks (CV-165), waiting-for-a-response list. |
| `app/squad/manage.tsx` | Invite panel and its search state removed; "Invite members" now links to `/squad/invite`. An old `?invite=1` link redirects there. |
| `components/squad/squad-selector.tsx` | Opt-in `joinOrStart`: at one squad the card reads "Join or start" and opens `/squads`; with several it opens the sheet as before. The sheet's last row is renamed "Join or start a squad". Manage, Create and the tour do not pass it and are unchanged. |
| `app/squads.tsx` | Start a squad moves above Find, as one button that opens the form in place (with Cancel); the name field takes focus. |

## Live-update checks

- No native module, no config change, no new server route or field — every call already exists on the
  production server (`listSquadMembers`, `listSquadPendingInvitations`, `searchPlayers`, `inviteToSquad`).
- Nothing imports `expo-blur` or `expo-application`; the gear is `expo-symbols`, already in build 19.
- `@expo/fingerprint` from the repository root: **`ab3869727b5e605fa7593423f79b20e88b486b4b`**, unchanged.

## CV-95's guard, changed on purpose

`apps/web/src/app/squad-switcher-reachable.test.ts` asserted the Squad tab *hides* the card at one squad.
The owner now wants it shown, because at one squad it leads somewhere instead of offering nothing to
switch to. The Squad tab leaves that guard (Manage stays in it); a render test replaces it, and a new
source check pins Invite to `/squad/invite`.

## Tests and mutations

`screen-tests/squad-tab-actions.test.tsx` renders the tab with one squad, two squads and none. Six
mutations, each restored, each caught: header shown with no squad; card without `joinOrStart`; card
hidden at one squad again; join-or-start offered even with several squads; the empty-state button
removed; Invite routed back to Manage. (The last two survived my first draft — the assertion matched
the sentence as well as the button, and a static render cannot see navigation — and were tightened.)

Gate on the branch: four typechecks clean; collection parity **255 files**; `test:fast` **220 files /
2,266 tests**. Database and concurrency projects not run — no server or database code changed.

## Web demo (390 × 844, dark)

`docs/assets/polish-squad-screens/`: `1-squad-tab` (Invite + gear; card with Change), `2-invite`
(search showing MEMBER, Invite and a pending invitation), `3-manage` (settings with the Invite link),
`4-sheet` (the Change sheet ending in Join or start a squad), `5-squads` (Start a squad above Find),
`6-squads-start-open` (the form opened in place).

**Not seen:** the one-squad card and the no-squad state in the demo — the demo account has two squads —
so those rest on the render tests. **Not checked on iOS.**
