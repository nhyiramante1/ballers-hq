import type { MatchSummary } from "@campus-ball/shared/contract";
import type { Rsvp } from "@campus-ball/shared";

export type HomeMatch = MatchSummary;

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
export function homeSections(matches: readonly HomeMatch[]): HomeSections {
  const open = matches.filter((match) => !isFinished(match.status)).sort(byKickoff);
  const yours = open.filter((match) => isYours(match.viewer.rsvp));

  // `next` still dominates, because the ordering is an argument rather than a preference:
  // somebody opening this has one question — *is there a ball on* — and the match they are
  // already in answers it. What changed is only that nothing falls out of the screen.
  const next = yours[0] ?? null;
  const upcoming = open.filter((match) => match.id !== next?.id);

  return { next, upcoming };
}

/** True when the screen's most important state is showing: a squad with no ball called. */
export function isFirstBallState(sections: HomeSections): boolean {
  return sections.next === null && sections.upcoming.length === 0;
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

export type RsvpTone = "in" | "conditional" | "waitlist" | "unanswered" | "out";

export type RsvpBadge = {
  label: string;
  tone: RsvpTone;
  /**
   * The state the screen wants the reader to move toward. Exactly one tone carries it, and
   * it is `unanswered` rather than `in`: a reader already in needs no encouragement, and
   * joining is the single most important action in the product.
   */
  nudge: boolean;
};

/**
 * The viewer's own answer, as a badge on the card.
 *
 * **The badges exist because the section heading used to carry this meaning.** The screen
 * said "N balls you haven't answered" over a list that was unanswered by construction, so
 * the answer never had to appear on a card. A single upcoming list dissolves that heading,
 * and without a badge the state most worth acting on would become the only unlabelled one.
 *
 * **The tones are a ladder, not a palette.** The visual reward increases toward a firm
 * commitment, which is what "encourage people to lock in" has to mean if it is to mean
 * anything beyond a colour: `in` is the only filled badge, and `conditional` sits
 * deliberately adjacent to it as an outline, because a conditional pledge *is* one step
 * short of in rather than a different kind of thing.
 *
 * **`waitlist` is amber and never green.** The person tapped in on a full match, so the
 * intent is recorded but no place is held. Green would tell them they have a place they do
 * not, and manufactured confidence is the exact failure this product exists to remove.
 *
 * **`out` is muted, and that is a decision rather than a leftover.** Saying no is meant to
 * be a clean act — the drop-out rules exist to make it one — so the card states the answer
 * back and does not argue with it.
 */
export function rsvpBadge(rsvp: Rsvp | null): RsvpBadge {
  switch (rsvp) {
    case "in":
      return { label: "You're in", tone: "in", nudge: false };
    case "conditional":
      return { label: "In if it locks", tone: "conditional", nudge: false };
    case "waitlist":
      return { label: "Waitlisted", tone: "waitlist", nudge: false };
    case "out":
      return { label: "You're out", tone: "out", nudge: false };
    case null:
      return { label: "Not answered yet", tone: "unanswered", nudge: true };
  }
}
