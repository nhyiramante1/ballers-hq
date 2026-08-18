import type { MatchSummary } from "@campus-ball/shared/contract";
import type { Rsvp } from "@campus-ball/shared";

import { isFinished, showsInRecent } from "@campus-ball/shared/match-rules";

export { rsvpBadge, type RsvpBadge, type RsvpTone } from "@campus-ball/shared/match-rules";

export type HomeMatch = MatchSummary;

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

/**
 * No `now` parameter, deliberately. It existed to hide matches that had already kicked off,
 * and that filter is gone: `decideRsvp` accepts an answer right up to `matchEndsAt`, so a
 * live match is still answerable and hiding it removed the only route to it. Anything truly
 * over is `completed` or `settled`, which `isFinished` already drops — the server derives
 * that status at request time, so the client has nothing left to compute a clock against.
 */
const byKickoff = (a: HomeMatch, b: HomeMatch) =>
  new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime();

export type HomeSections = {
  /** The dominant object. Null when you are not in anything upcoming. */
  next: HomeMatch | null;
  /**
   * Every other upcoming match, **whatever the viewer answered**, soonest first.
   *
   * This replaces the old `alsoYours` / `joinable` split, and the change is a bug fix
   * rather than a re-layout. Those two lists were `rsvp in {in, conditional, waitlist}`
   * and `rsvp === null`, so a match answered `out` matched neither and **rendered
   * nowhere**. The home screen is the only route to a match, so answering `out` did not
   * merely stop the product nagging — it stranded the match, and the viewer could not
   * change their mind. That is CV-34's mistake inverted: the server deliberately accepts
   * an RSVP right up to `matchEndsAt` so somebody *can* come back, and the screen had
   * bricked up the corridor to a window the server holds open. The owner hit it in
   * production on 2026-08-16, on their own match, which a host cannot even re-reach.
   */
  upcoming: HomeMatch[];
  /**
   * Matches that have been played and still have something open on them — CV-52.
   *
   * **Most recent first**, which is the opposite of `upcoming` and is the point: the one you
   * are most likely to be here about is the ball you just played. `upcoming` sorts soonest-first
   * because it answers *what is next*; this answers *what just happened*.
   *
   * **`completed` only.** See `isRecentlyPlayed` — the status is the window, because the
   * scheduled reveal flips it to `settled` when the rating window closes.
   */
  recent: HomeMatch[];
};

/**
 * What the signed-in home shows, in the order it shows it.
 *
 * The ordering is an argument, not a layout preference: someone opening this has exactly
 * one question — *is there a ball on* — so the match they are already in dominates, what
 * they could join comes second, and calling one is what is left when neither applies.
 *
 * A match you answered `out` stays on the screen, carrying a muted badge. It is not a
 * nag — the badge says the answer back rather than re-asking — and it is the only route
 * back to a match the server would still let you rejoin.
 */
export function homeSections(matches: readonly HomeMatch[], now: Date = new Date()): HomeSections {
  const open = matches.filter((match) => !isFinished(match.status)).sort(byKickoff);
  const yours = open.filter((match) => isYours(match.viewer.rsvp));

  // `next` still dominates, because the ordering is an argument rather than a preference:
  // somebody opening this has one question — *is there a ball on* — and the match they are
  // already in answers it. What changed is only that nothing falls out of the screen.
  const next = yours[0] ?? null;
  const upcoming = open.filter((match) => match.id !== next?.id);

  /**
   * CV-52. Before this, a finished match left the product: `isFinished` dropped it here and home
   * is the only list surface either app has, so the only route back was a share link somebody
   * had kept. That took CV-35's vouching correction with it, and it would have shipped CV-37's
   * rating screen unreachable on the day it landed.
   *
   * Reversed rather than sorted with `byKickoff`, deliberately — see the type's docblock.
   */
  const recent = matches
    .filter((match) => showsInRecent(match, now))
    .sort((a, b) => -byKickoff(a, b));

  return { next, upcoming, recent };
}

/** True when the screen's most important state is showing: a squad with no ball called. */
export function isFirstBallState(sections: HomeSections): boolean {
  /**
   * **`recent` counts here — CV-52.** Somebody whose only match finished this morning has no
   * `next` and no `upcoming`, and before the Recent section existed that was indistinguishable
   * from having never played. It is not any more: the screen would offer to help them call their
   * *first* ball directly above a list of the ball they just played. The panel is for an empty
   * product, and a played match means the product is not empty.
   */
  return sections.next === null && sections.upcoming.length === 0 && sections.recent.length === 0;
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
