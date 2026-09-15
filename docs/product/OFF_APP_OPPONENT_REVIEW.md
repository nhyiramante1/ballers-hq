Status: accepted with fixes

# Off-app opponent — independent one-round review

**Reviewer:** Codex Third · **review branch:** `codex-third/review-svs-off-app-opponent`
**Reviewed source:** `codex-new/svs-off-app-opponent` at `ef9cb4a`
**Base:** `origin/feature/squad-vs-squad` at `f48d124`

This server/data/permission slice would ordinarily justify a High pass, but the active assignment
protocol requires Sol Medium. This review was completed at Medium; the merge seat retains the
board's later High risk-boundary pass. The provisional `0023_exotic_king_cobra` migration number
was ignored as assigned. No migration, journal, or snapshot was hand-edited; the merge seat owns
offline regeneration in final merge order.

## Decision

Accepted with one reviewer-owned P3 correction. The source branch satisfies the release-1 boundary:

- a home squad can create an ordinary match carrying a moderated, trimmed off-app opponent label;
- the label survives server create/read/list, mock create/read/list, the dedicated HTTP route, match
  cards, match detail, check-in titles, and the text-only matchup-strip opponent position;
- it creates no away squad identity, invitation, away threshold, away authority, or cross-squad
  rating identity;
- the existing result persistence and service gates refuse an off-app row, preventing it from
  entering squad records or strength evidence;
- database constraints keep the label nullable, bounded, and mutually exclusive with a real away
  squad; and
- release 1 exposes no edit, conversion, discovery, or later-link path.

The dedicated client route is meaningful compatibility protection: a new client sends labelled
creation to `/api/matches/off-app`, so an older server returns a missing-route error rather than
silently stripping the new opponent identity.

## Reviewer-owned correction

The new shared match-title rule reached cards and check-in, but the transactional notification fact
loader did not select or forward `opponentName`. Off-app notifications therefore regressed to the
venue title while the rest of the product said `Home vs Opponent`. The review now loads the nullable
label once, passes it through the shared title helper, and holds lock and cancellation notifications
to the same matchup identity.

## Both-chair and authority checks

- Home chair: the real service host and teammate receive the stored label and retain ordinary-match
  activity; the host cannot report a squad result for the off-app row.
- Away chair boundary: no away account or squad identity exists to grant authority. An unrelated
  actor receives `not_found`, while the explicit away-view rendering probe draws the typed opponent
  without an away crest or “your squad” mark.
- Existing real-squad home/away suites remain unchanged and are included in the release gate.

## Focused and mutation evidence

| Check | Result |
|---|---:|
| contract/title, mock, HTTP transport, and matchup-strip checks | pass |
| route, create-service, result-persistence, and notification database checks | pass |
| corrected focused set | 8 files / 164 tests passed |
| omit the label from notification title facts | notification identity witness failed 1 / 21 |

The mutation was restored before a clean 1-file / 21-test notification replay and the final gate.

## Full gate

The single reviewer-owned gate required by the active assignment protocol passed:

| Check | Result |
|---|---:|
| `pnpm typecheck` | pass, all 4 scoped workspaces |
| collection parity | 240 files, exact |
| `pnpm test:release` | 240 files / 2,651 tests passed |
| release duration | 140.16 seconds |

Next owner: Claude OG, merge seat.
Required reasoning: Sol High for the later consolidated risk-boundary pass.
Immediate action: take the source plus this review correction, regenerate the migration offline in
actual feature merge order, and run the assembled feature gate.
Following-stage blocker: owner production clearance; this review does not authorize feature/main
merge, migration application, preview, deployment, or any production write.
