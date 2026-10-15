# Public finished-match page (#233)

Branch: `codex-third/public-played`, based on `feature/matchday` at `5d6012bd`.

Completed and settled public pages now identify the roster as played when attendance evidence
exists. Present and late rows include host-vouched players. A checked-in row with attendance
still unknown qualifies only when its check-in precedes attendance close (including full-time
plus twenty minutes). Known no-shows never enter the public roster or its counts. When no
players qualify yet, verified confirmed rows remain under an explicit Confirmed label.

Final results carry the home squad name and the away squad name or off-app opponent name.
These additive fields default to null for older payloads; rosterKind defaults to confirmed.
The existing off-app result eligibility and finality rules are unchanged.

## Verification

- 17 focused test files, 269 tests passed, including the temporary visual-render check.
  Coverage includes guest database behavior, host vouching, completed and settled rosters,
  grace check-in boundaries, off-app and squad result names, result finality, full time,
  squad records, public API, public components, mock behavior, and Build 18 compatibility.
- Next route type generation succeeded. Full web TypeScript checking, plus the changed shared
  tests, passed using temporary source aliases for the worktree's workspace packages.
- `git diff --check` passed.

## Browser rendering

The actual `PublicMatchView` was rendered from `getPublicMatch` against a migrated disposable
PGlite database, using the web app's actual Tailwind stylesheet. Synthetic data reproduced
Jama Black Stars 3–1 Caucasian Invasion with eleven present players and one excluded no-show.
Chromium screenshots were inspected at 390×844 and 1440×1000. Document width matched viewport
width at both sizes. Long result names wrap on the phone and fit on the laptop.

This was a local rendering of the actual page component and server payload, not a production
database read or a deployed Next request. Fonts used the local stylesheet fallback.

- [Phone](public-played/phone.png)
- [Laptop](public-played/laptop.png)

Next owner: Claude OG. Reasoning: medium. Review and integrate the branch; no migration is
required. Production publication remains with the release owner.
