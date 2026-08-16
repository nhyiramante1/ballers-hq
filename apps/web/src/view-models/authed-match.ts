import type { MatchDetail, MatchPlayer } from "@campus-ball/shared/contract";
import { acceptsMatchActions } from "@campus-ball/shared/match-rules";

/**
 * What the authenticated match screen states, decided outside the component.
 *
 * Extracted so it can be tested: `renderToStaticMarkup` covers the web side's markup, but a
 * decision worth asserting is worth naming, and this file is where the two that matter live
 * — whether the viewer may still answer, and who counts as confirmed.
 */
export type AuthedMatchSummary = {
  statusLabel: string;
  answerable: boolean;
  closedReason: string;
  confirmedPlayers: MatchPlayer[];
};

const STATUS_LABEL: Record<MatchDetail["status"], string> = {
  draft: "Not published",
  filling: "Filling",
  locked: "Match is on",
  at_risk: "At risk",
  live: "Playing now",
  completed: "Played",
  settled: "Settled",
  cancelled: "Called off",
};

const CLOSED_REASON: Record<MatchDetail["status"], string> = {
  draft: "This ball has not been published yet.",
  filling: "",
  locked: "",
  at_risk: "",
  // Empty because a live match is still answerable — see `answerable` below. The status
  // label already says "Playing now", so the state is on screen without a sentence
  // claiming the answering is over when it is not.
  live: "",
  completed: "This match has been played.",
  settled: "This match is settled.",
  cancelled: "This ball was called off.",
};

/**
 * Mirrors `acceptsActions` on mobile and, beneath it, the server's own RSVP window.
 *
 * Stated as a table rather than a condition because every status has to have an answer, and
 * a `Record` keyed on the union makes the compiler say so when a status is added. The
 * alternative — a negated list — is how a new status silently inherits whichever branch it
 * happens to fall into.
 *
 * **`live` is answerable, and leaving it out was this file's one real bug.** The docblock
 * claimed to mirror `acceptsActions` and the server's RSVP window while excluding the one
 * status where the three disagreed: `decideRsvp` refuses nothing until `matchEndsAt`, and
 * `acceptsActions` on mobile includes `live` for the reason `state.ts:144` gives — somebody
 * realising at kickoff that they cannot make it should still be able to say so, because a
 * drop frees a waitlist place and silence reads as a no-show. So the web screen closed the
 * controls in the window where dropping out is worth the most, on the only surface a beta
 * tester can reach, while mobile allowed it on the same match at the same instant.
 *
 * The test for this is an *agreement* with `decideRsvp` rather than a second list of
 * statuses, since a list is what drifted.
 *
 * **The list is now gone entirely.** `acceptsMatchActions` is the single declaration the
 * mobile view-model and the server's `assertGuestTapInAllowed` also use, so the four-name
 * list this function used to spell out cannot disagree with them any more. The agreement
 * test below stays, because it binds to `decideRsvp` — which decides over *facts* rather
 * than status and is therefore still an independent rule worth checking against.
 */
export function authedMatchSummary(match: MatchDetail): AuthedMatchSummary {
  const answerable = acceptsMatchActions(match.status);
  return {
    statusLabel: STATUS_LABEL[match.status],
    answerable,
    closedReason: CLOSED_REASON[match.status],
    // `isVerified` is what separates a squad member from a guest awaiting host approval —
    // CB-12 established it means "a host approved a tap-in", not "has an account". An
    // unverified guest is deliberately absent from this list rather than shown greyed out:
    // the count beside the heading has to match the rows beneath it.
    confirmedPlayers: match.players.filter(
      (player) => player.isVerified && (player.rsvp === "in" || player.rsvp === "conditional"),
    ),
  };
}
