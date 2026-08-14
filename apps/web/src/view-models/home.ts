import type { MatchSummary } from "@campus-ball/shared/contract";
import type { Rsvp } from "@campus-ball/shared";

/**
 * A summary plus the one thing `MatchSummary` does not carry: what *you* said.
 *
 * `matchSummarySchema` has no viewer field, so nothing on a summary distinguishes the
 * match you are playing in from the one you have never answered — which is the whole
 * ordering of this screen. `service.list()` already computes the viewer for every match
 * (it calls `loadDetail` per row) and then discards it in `summary()`, so the data
 * exists and is thrown away rather than being missing.
 *
 * Raised as a Codex dependency rather than worked around: when `MatchSummary` carries
 * `viewer`, this alias collapses to `MatchSummary` and nothing else in this module moves.
 */
export type HomeMatch = MatchSummary & { viewerRsvp: Rsvp | null };

/** Nothing left to do on these, so they never appear on the home screen. */
function isFinished(status: MatchSummary["status"]): boolean {
  return status === "completed" || status === "settled" || status === "cancelled";
}

/**
 * You have committed to this match, in the sense that matters here: you answered yes.
 *
 * `waitlist` counts. It is not the same as confirmed — the match was full when you tapped
 * in — but you *did* say you want to play and promotion is automatic, so hiding it would
 * lose the one match you are most likely to be wondering about. The card names the
 * difference rather than the grouping hiding it.
 */
function isYours(rsvp: Rsvp | null): boolean {
  return rsvp === "in" || rsvp === "conditional" || rsvp === "waitlist";
}

const byKickoff = (a: HomeMatch, b: HomeMatch) =>
  new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime();

export type HomeSections = {
  /** The dominant object. Null when you are not in anything upcoming. */
  next: HomeMatch | null;
  /** Everything else you are in, soonest first — secondary to `next`, never above it. */
  alsoYours: HomeMatch[];
  /** Open, unanswered, still joinable. */
  joinable: HomeMatch[];
};

/**
 * What the signed-in home shows, in the order it shows it.
 *
 * The ordering is an argument, not a layout preference: someone opening this has exactly
 * one question — *is there a ball on* — so the match they are already in dominates, what
 * they could join comes second, and calling one is what is left when neither applies.
 *
 * A match you answered `out` appears in neither list. You were asked and you said no;
 * surfacing it again reads as nagging, and the drop-out rules exist precisely so that
 * saying no is a clean act rather than one the product keeps relitigating.
 */
export function homeSections(matches: readonly HomeMatch[], now = new Date()): HomeSections {
  const live = matches.filter((match) => !isFinished(match.status));
  const yours = live.filter((match) => isYours(match.viewerRsvp)).sort(byKickoff);

  const joinable = live
    .filter(
      (match) =>
        match.viewerRsvp === null &&
        // A draft is unpublished — `list()` only returns your own, and you are its host,
        // so it is never joinable. `live` has already kicked off, where the verb is
        // "turn up", not "join"; check-in owns that moment, not this screen.
        (match.status === "filling" || match.status === "at_risk" || match.status === "locked") &&
        new Date(match.kickoffAt).getTime() > now.getTime(),
    )
    .sort(byKickoff);

  const [next = null, ...alsoYours] = yours;
  return { next, alsoYours, joinable };
}

/** True when the screen's most important state is showing: a squad with no ball called. */
export function isFirstBallState(sections: HomeSections): boolean {
  return sections.next === null && sections.joinable.length === 0;
}

/**
 * Your own answer, said back to you.
 *
 * Phrased as a state you are in rather than a label on a record, because this sits on the
 * match you are being asked to show up to. `waitlist` says what happens next instead of
 * only naming the state — being told "waitlisted" without being told it resolves itself
 * is the kind of dead end that makes people re-ask in the group chat.
 */
export function viewerRsvpCopy(rsvp: Rsvp | null): string {
  switch (rsvp) {
    case "in":
      return "You're in";
    case "conditional":
      return "You're in if it locks";
    case "waitlist":
      return "Waitlisted — you move up automatically";
    case "out":
      return "You're out";
    case null:
      return "You haven't answered";
  }
}

/**
 * The counts, on the surface where the reader is a member rather than a stranger.
 *
 * **The reliability call for this screen, which the brief left open.** The squad screen
 * shows per-player show-rate percentages; the public match page shows positive marks only
 * and never a percentage, because a cold link-follower is being handed a verdict on a
 * named person. This screen is neither, and the distinction that resolves it is not how
 * private the audience is — it is that **nothing here is about a named person at all**.
 *
 * `expectedTurnout` is an aggregate over the confirmed roster. It answers "will this
 * actually happen", which is the only question this screen exists to answer, and it
 * indicts nobody: no row here carries a person's name, so there is no verdict to deliver.
 * So the aggregate is shown, and per-player reliability is not — not because it would be
 * too harsh here, but because this screen has no players on it to attach it to.
 *
 * Null rather than fabricated when there is no history, and never merged with
 * `guestsPending`, per DESIGN_DIRECTION.
 */
export function homeCounts(match: Pick<HomeMatch, "counts">): {
  confirmed: string;
  likely: string | null;
  guests: string | null;
} {
  const { confirmed, expectedTurnout, guestsPending } = match.counts;
  return {
    confirmed: `${confirmed}`,
    likely: expectedTurnout === null ? null : `~${Math.round(expectedTurnout)}`,
    guests: guestsPending === 0 ? null : `${guestsPending}`,
  };
}
