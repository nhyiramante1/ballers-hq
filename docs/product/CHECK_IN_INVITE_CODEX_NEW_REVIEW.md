Status: accepted with fixes

# Check-in invite — Codex New review

## Scope and verdict

- Submitted branch: `claude-og/check-in-invite` at `67052a36`
- Submitted base: `feature/matchday` at `c2198f4f`
- Review branch: `codex-new/review-check-in-invite`
- Verdict: accepted with two reviewer-owned P2 fixes. No P1, design disagreement, schema, migration, native, production, build, or deployment change.

The check-in call is clock-driven from 30 minutes before kickoff through the instant before scheduled full time, regardless of whether the match locked. It appears only for an `in`, not-yet-checked-in viewer and opens the existing server-authoritative location flow with one tap. Home and match detail use the same rule; the older match-page entry stands aside only while the call is present. Auto-balance and no required role are now the creation defaults on the shared contract and both create forms; `draft` remains accepted on the wire for existing clients and records but is no longer offered.

The current integration line is `feature/matchday` at `0906829f`. A three-way composition check found only the expected shared-contract overlap with the separately accepted `hasRatingCandidates` addition; the hunks do not conflict and the merge resolves cleanly. No later integration-line commit changed the mobile or web screens in this submission.

## Reviewer fixes

1. The new pin pulses indefinitely but did not honor the operating system's Reduce Motion preference. The card now waits for the accessibility setting, keeps the pin static when motion is reduced, reacts to setting changes, and retains the complete button and copy in either state.
2. The shared default change was covered only by source-text wiring. A contract-level witness now parses a minimal create request and requires `teamMode: "auto"` with `requiredRoles: []`, protecting old or sparse callers that rely on server defaults.

## Reachability and chair checks

- Home chooses the next non-finished published match before drafts and refreshes on focus, so a successful check-in removes the stale call when the user returns.
- Match detail and Home both route to `/check-in/:id?start=1`; the destination starts location verification once after the matching detail loads, retains the existing error/retry UI, and does not repeat after the match is marked checked in.
- Server submission still rejects drafts, cancelled matches, unverified players, duplicate check-ins, out-of-window attempts, and failed geofencing. The client clock affects only when the invitation is shown.
- The rule depends on the viewer's own RSVP/check-in projection, not home/away identity. The same focused cases were checked from a home member and an away member; neither chair receives authority over the other side.

## 390 px visual pass

- [Home, dark](../assets/check-in-invite/home-dark-390.jpg)
- [Match, dark](../assets/check-in-invite/match-dark-390.jpg)
- [Match, light](../assets/check-in-invite/match-light-390.jpg)

The owner-approved card remains above the next-match content on Home and above match detail content. At 390 px the venue, countdown, pin, and full-width action remain legible in both themes; the former Check-in section is absent while the call leads the match screen.

## False-green and mutation evidence

- Reverting the shared defaults to `none` plus required `ball` failed the new contract witness with the exact two differences: **1 intended failure**.
- Removing the `in` RSVP partition from `checkInPrompt` failed the audience witness when `out`, `waitlist`, `conditional`, and unanswered viewers received a prompt: **1 intended failure**.
- Both mutations were restored before clean validation.

## Validation

- Focused prompt, screen wiring, contract, and mock set: **3/3 files, 56/56 tests passed**.
- Repository typecheck: passed across shared, database, web, and mobile packages.
- Collection parity: **338 files**, passed.
- Single reviewer release run: **338/338 files and 3,411/3,411 tests passed** in 521.97 seconds. It was not rerun.
- `git diff --check`: passed before publication.

## Release boundary

This is JavaScript/TypeScript-only and does not change the native fingerprint. Claude OG may integrate this branch with the accepted vouch work; no `main` merge, live update, deployment, or production action is authorized by this review.

Next owner: Claude OG — Sol Medium merge/release seat. Immediate next action: integrate the accepted check-in invite and vouch work on `feature/matchday`. Blocker before publication: owner authorization for the coordinated server merge and mobile live update.
