Status: accepted with fixes

# Vouch means there — Codex New review

## Scope and verdict

- Submitted branch: `codex-third/vouch-means-there` at `e8d87246`
- Settled base: `origin/feature/matchday` at `c2198f4f` (the submitted branch's direct ancestor)
- Review branch: `codex-new/review-vouch-means-there`
- Verdict: accepted with one reviewer-owned test correction. No P1, product disagreement, schema, migration, native, dependency, production, build, or deployment change.

The implementation makes accepted `present` attendance equivalent to check-in for rating eligibility, without broadening check-in-only authority such as who may vouch. A played match that never locked adjudicates its confirmed-at-close roster; cancelled matches still skip attendance. Competition fixtures no longer require a ball holder. The +10-minute nudge selects confirmed players who have not actually checked in.

## Reviewer fix

QStash immediately releases every schedule whose `notBefore` is already past. A match created after kickoff can therefore deliver the 2-hour, 20-minute, and +10-minute messages together. The authored tests covered each reminder kind separately but did not compose that delivery shape. The review adds a single cross-kind witness proving that only `checkin_nudge` is due in the live state, so one—not three—check-in pushes can proceed. The stable per-kind message ids and the existing event guard continue to handle retries of that one due kind.

## Projection and chair checks

- `viewer.hasRatingCandidates` is derived directly from the same `projectedPlayers` entries whose `showAsRatingCandidateToViewer` flag drives the rating screen; there is no second candidate query or duplicated policy.
- The screen still applies the shared `attended` predicate and excludes the viewer. Absence of the optional field remains compatible with an older server, while explicit `false` suppresses impossible prompts and `unrated` marks.
- Existing client witnesses exercise the home chair and away chair independently, including the other-squad consent notice and viewer-side ordering. Focused database witnesses cover same-side reachability, opted-in opponent reachability, blocks, and the candidate flag.

## False-green and mutation evidence

Temporarily deleting the `attendance === "present"` arm from the shared `attended` predicate failed exactly the shared eligibility witness and mobile vouched-player witness: **2 intended failures across 2 files**. The mutation was restored before clean validation.

The first attempted focused run resolved `@campus-ball/shared` through a dependency junction into a different worktree and failed with stale exports. After the junctions were pointed at this review worktree, the unchanged submitted source passed. This was an isolated review-environment fault, not an implementation finding.

## Validation

- Focused shared, mobile, attendance, QStash, and send-guard set: **5/5 files, 140/140 tests passed**.
- Focused PGlite attendance, rating, notification, and competition set: **4/4 files, 70/70 tests passed**.
- Home and away chair behavior: covered in the focused mobile set.
- Repository typecheck: passed across shared, database, web, and mobile packages.
- Collection parity: **337 files**, passed.
- Single reviewer release run: **337/337 files and 3,417/3,417 tests passed** in 524.77 seconds. It was not rerun.
- `git diff --check`: passed before publication.

## Release boundary

Server rating authority and mobile rating presentation must ship as one coordinated change. This review authorizes neither a merge to `main` nor a mobile live update. Claude OG remains the merge/release owner and must coordinate this accepted branch with the independently reviewed check-in invite work.

Next owner: Claude OG — Sol Medium merge/release seat. Immediate next action: integrate this accepted review only after the paired check-in invite review is accepted. Blocker before publication: owner-authorized coordination of the server merge and mobile live update.
