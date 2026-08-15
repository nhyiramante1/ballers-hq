import { LOCALE, TIMEZONE } from "@campus-ball/shared/config";
import type { PublicMatch } from "@campus-ball/shared/contract";

export function formatKickoff(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIMEZONE,
  }).format(new Date(value));
}

export function publicCountCopy(match: Pick<PublicMatch, "counts" | "minPlayers">): {
  headline: string;
  likely: string | null;
  guests: string | null;
} {
  return {
    headline: `${match.counts.confirmed} confirmed`,
    likely: match.counts.expectedTurnout === null ? null : `~${Math.round(match.counts.expectedTurnout)} likely`,
    guests: match.counts.guestsPending === 0 ? null : `${match.counts.guestsPending} ${match.counts.guestsPending === 1 ? "guest" : "guests"} pending`,
  };
}

/**
 * Re-exported from `@campus-ball/shared/reliability`, now canonical. The rule was
 * duplicated here and in the mobile view-model on the reasoning that a four-line
 * predicate was not worth a cross-lane dependency; the owner overruled that premise on
 * 2026-08-13 and the shared module carries a sweep test the copies never had.
 *
 * What only this file knows: this page is unauthenticated and opened cold from a shared
 * link, so its audience is whoever the link reached rather than the squad. A verdict on
 * a named person in front of that audience is a different act from the same words among
 * friends — which is why the public page shows marks only, and never a percentage.
 */
export { showsReliabilityMark } from "@campus-ball/shared/reliability";

/**
 * Whether a stranger can still tap in on this poster.
 *
 * Mirrors `assertGuestTapInAllowed`, which refuses `draft`, `cancelled`, `completed` and
 * `settled`. The form rendered regardless, so a link shared on Saturday still offered a
 * "tap in" on a match that had been called off — a stranger filling in their name and Snap
 * handle to join something that is not happening. On the one surface this product shows
 * people who do not have the app, that is the worst place to be wrong.
 *
 * **A near-copy lives in `apps/mobile/src/view-models/match.ts` as `acceptsActions`**,
 * because both surfaces need the same answer and neither can import the server rule.
 * Named to be findable; consolidating into `packages/shared` is raised on the board rather
 * than done here, since that package is not mine.
 */
export function acceptsGuestTapIn(status: PublicMatch["status"]): boolean {
  return !["draft", "cancelled", "completed", "settled"].includes(status);
}

export function publicRosters(match: Pick<PublicMatch, "players">) {
  return {
    verified: match.players.filter((player) => player.isVerified),
    pendingGuests: match.players.filter((player) => !player.isVerified),
  };
}

export function publicRoleBlocker(match: Pick<PublicMatch, "roles">): string | null {
  const missing = match.roles.filter((role) => role.isRequired && role.claimedByName === null).map((role) => role.kind);
  return missing.length === 0 ? null : `${missing.join(", ")} required before lock`;
}

export function publicStatusCopy(status: PublicMatch["status"]): string {
  return ({ draft: "DRAFT", filling: "FILLING", locked: "MATCH IS ON", at_risk: "AT RISK", live: "LIVE", completed: "COMPLETED", settled: "SETTLED", cancelled: "CANCELLED" })[status];
}

/**
 * The one sentence a cold visitor needs.
 *
 * This page is opened from a Snapchat link by people who do not have the app and may
 * not know what it is. The first question is never "who is on the roster" — it is
 * "is this actually happening, and can I still get in". So status becomes the headline
 * rather than a pill in the corner, and it is phrased as an answer, not a label.
 */
export function publicHeadline(
  match: Pick<PublicMatch, "status" | "counts" | "minPlayers">,
): { headline: string; tone: "primary" | "warning" | "muted" } {
  const needed = Math.max(0, match.minPlayers - match.counts.confirmed);

  switch (match.status) {
    case "locked":
      return { headline: "Match is on", tone: "primary" };
    case "live":
      return { headline: "Playing now", tone: "primary" };
    case "at_risk":
      // Deliberately does not say how many dropped — PublicMatch carries no such
      // history, and inventing it is the one thing this product cannot do.
      //
      // At or above threshold the count is dropped entirely rather than printed as a
      // zero. "Need 0 more" is nonsense on the one surface cold visitors see, and
      // publicRoleBlocker already renders separately to explain why a full match has
      // not locked, so the headline does not need to carry that.
      return {
        headline: needed === 0 ? "At risk" : `At risk — need ${needed} more`,
        tone: "warning",
      };
    case "filling":
      // Reachable precisely when the threshold is met but a required role is
      // unclaimed — the "cannot lock without a ball" rule this product is built
      // around — so this is the likelier of the two zero cases, not an edge case.
      if (needed === 0) return { headline: "All places filled", tone: "muted" };
      return {
        headline: needed === 1 ? "1 more to lock" : `${needed} more to lock`,
        tone: "muted",
      };
    case "cancelled":
      return { headline: "Match cancelled", tone: "warning" };
    case "completed":
    case "settled":
      return { headline: "Match finished", tone: "muted" };
    case "draft":
      return { headline: "Not published yet", tone: "muted" };
  }
}

/**
 * One slot per place needed, so the count can be *counted* rather than taken on trust.
 *
 * A bare "8 confirmed" asks the reader to believe a number. Eight filled pips next to
 * two empty ones shows the same fact in a form that cannot overstate itself — which is
 * the entire thesis of the product rendered as a control.
 *
 * Confirmed can exceed the threshold once a match locks and more people tap in; the
 * meter caps at the threshold rather than growing, and `surplus` carries the rest.
 */
export function thresholdSlots(
  match: Pick<PublicMatch, "counts" | "minPlayers">,
): { filled: number; total: number; surplus: number } {
  const total = Math.max(0, match.minPlayers);
  const confirmed = Math.max(0, match.counts.confirmed);
  return {
    filled: Math.min(confirmed, total),
    total,
    surplus: Math.max(0, confirmed - total),
  };
}
