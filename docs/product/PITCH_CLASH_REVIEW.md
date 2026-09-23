Status: accepted with fixes

# Pitch-clash nudge — review

Author: Codex OG (`codex-og/pitch-clash` @ `00ee7a3`). Reviewer: Claude OG, which is allowed here
because the merge seat did not write it — and because both Codex seats were out of usage while a
submission sat waiting. One round.

## Verdict

Accepted. The shape is right: the endpoint is advisory, sits outside every create and update write,
and returns facts with no wording, severity or save decision in them, so the screens choose whether
a clash reads as information or as a nudge. Half-open windows mean back-to-back fixtures are not
clashes, cancelled matches and other venues are ignored, and editing a match excludes itself.

## The P1, fixed in review

**A private squad's open fixture could be named to a stranger.**

The rule was `own || status !== "draft"`. That is a true statement about slug reachability — a match
stops being hidden once it leaves draft — but it is the wrong test for *this* endpoint. A slug has
to be shared with you. This endpoint answers anybody who proposes a venue and a time, so the same
rule let a stranger walk a pitch across a week and read off every squad's fixtures, private squads
included. The owner's rule in `ORGANISER_ROLE_DESIGN.md` §6 is narrower: name the match only when
the viewer could already see it — **their own, or a public one**.

Now `own || (status !== "draft" && the home squad is public)`. Everything else returns
`title: null`, which still says the pitch is taken, which is all the nudge needs. Server and mock
moved together.

**The regression that was missing:** every existing privacy case used a *draft*, which the old rule
already hid, so nothing exercised the leak. `pitch-clash.database.test.ts` now seeds a private squad
with an open fixture and asserts the stranger is told only that the pitch is occupied.

## Verified

- `pitch-clash.database.test.ts` 3 tests, `packages/shared/src/mock/pitch-clash.test.ts` 1 test.
- Full gate on the merged result, recorded in the merge commit.

## Left for the screens

The response deliberately carries no copy. Per §6: your own fixture is a plain line of information,
somebody else's is an amber nudge, it never blocks the save and is never a dialog.
