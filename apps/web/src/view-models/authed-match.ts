import type { MatchDetail, MatchPlayer } from "@campus-ball/shared/contract";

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
  live: "This match has kicked off.",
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
 */
export function authedMatchSummary(match: MatchDetail): AuthedMatchSummary {
  const answerable = match.status === "filling" || match.status === "locked" || match.status === "at_risk";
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
