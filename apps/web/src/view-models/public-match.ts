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
 * Whether a roster row on the public page carries a reliability mark.
 *
 * Positive-only, by owner decision (2026-08-13) — the same rule as the mobile squad
 * screen's `showsReliabilityMark`, which carries the fuller rationale. The short
 * version: the top tier gets a mark, nobody gets a negative one, and the show-rate
 * percentage appears only on your own profile.
 *
 * It matters more here than anywhere else in the product. This page is unauthenticated
 * and opened cold from a Snapchat link, so the audience is not the squad — it is
 * whoever the link reached. A verdict on a named person in front of that audience is a
 * different act from the same words among friends.
 *
 * Deliberately duplicated rather than shared: `packages/shared` is another agent's lane
 * under the ownership split, and a four-line predicate is not worth a cross-lane
 * dependency. If the two ever disagree, this file and the mobile one are the pair to
 * reconcile.
 */
export function showsReliabilityMark(badge: PublicMatch["players"][number]["badge"]): boolean {
  return badge === "always";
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
