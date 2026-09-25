Status: submitted

# Polish #4 — the account page, grouped

**Author:** Claude OG · **branch:** `claude-og/polish-account` · **base:** `release/19` @ `e83ae4f` ·
**reviewer:** Codex Third · **a proposal for the owner to judge in the demo** — there was no brief beyond
"the account page redesign", so this is built to be looked at, and how it *looks* is the owner's call.

## What was wrong

One oversized card per setting, each titled twice (a green caption and a heading); a loud amber Sign out
in the middle of the page between your details and your settings; five full-width buttons for links read
once a season; Blocked players in a different visual language from everything around it.

## What changed

- **Top:** ACCOUNT, then your avatar, name and **Sign out** on one row — named, as CV-57's comment asks,
  and at the opposite end of the page from Delete account.
- **Your details** unchanged (`ProfileFields`, Save).
- **Groups:** NOTIFICATIONS (Match updates) · PRIVACY (Public profile, Let opponents rate me) · BLOCKED
  PLAYERS · MATCHES (the lineup-view choice) · APPEARANCE (Theme) · HELP & POLICIES (five rows with
  chevrons, links announced as links).
- **Delete account** last and alone, with its caption.
- New `components/account/settings-group.tsx` (`SettingsGroup`, `SettingsRow`): a titled card of rows
  divided by hairlines. `BlockedPlayersSection` restyled to match, written out rather than composed so its
  messages stay plain text its own tests find.

**Behaviour is unchanged:** every switch, the lineup choice, Save, Sign out, unblock and each link call
exactly what they called before; no state was added to the screen (the reachability suite seeds it by
declaration order). The only copy changes are titles: "CROSS-SQUAD RATINGS / Let opponents rate me" is
now the row "Let opponents rate me" under PRIVACY, "MATCH NOTIFICATIONS / Keep me updated" is "Match
updates", "PROFILE VISIBILITY / Public profile" is "Public profile", "LINEUP VIEW" is the MATCHES group.

## Tests and mutations

`screen-tests/reachability.test.tsx` gains a render test: Sign out precedes the first group; the four
groups render; Copyright follows HELP & POLICIES; Delete account follows Copyright; none of the five help
links is an `ActionButton`. One assertion updated for the renamed caption. Three mutations, each
restored, each caught: Sign out moved back below the settings; Support turned back into a button; Delete
moved above Help.

Gate: four typechecks clean; collection parity **254 files**; `test:fast` **219 files / 2,263 tests**.
Fingerprint `ab3869727b5e605fa7593423f79b20e88b486b4b` — unchanged, JavaScript only, no server change.

## Web demo (390 × 844)

`docs/assets/polish-account/`: `0-before-top` (today: Sign out mid-page), `dark-0..2` and `light-0..2`
(the new page top to bottom). **Not checked on iOS.**

## Merge-forward note for the merge seat

`feature/matchday`'s `account.tsx` adds MODE, SOMETHING WRONG? (feedback) and two demo-only sections.
Merging this forward means placing those as groups — MODE near the top, feedback beside Help — which is
the merge seat's to resolve, not a reason to hold this.
