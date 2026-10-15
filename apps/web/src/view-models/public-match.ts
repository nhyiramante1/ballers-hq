import { LOCALE } from "@campus-ball/shared/config";
import type { PublicMatch } from "@campus-ball/shared/contract";

/**
 * The sandboxed in-app browsers known to block the hand-off `publicMatchUrl`'s universal
 * link depends on — sometimes both directions of it, per the platform's own anti-churn
 * design, not just the custom-scheme link the fix above this file replaces.
 *
 * **Each token is that app's own documented WebView UA signature**, not a guess: Snapchat
 * ships `Snapchat/…`, Instagram ships `Instagram …`, Facebook's in-app browser carries
 * `FBAN`/`FBAV` rather than the word "Facebook", TikTok's WebView reports
 * `BytedanceWebview`, Line ships `Line/…`, and WeChat's is `MicroMessenger/…`. Threads
 * currently reuses Instagram's WebView and is caught by the same token.
 *
 * A false negative here just means the fallback banner does not show — the universal link
 * still gets a real attempt either way. A false positive shows a harmless extra sentence
 * to someone in a real browser whose UA happens to contain one of these strings, which is
 * the safer direction to be wrong in on the page that is this product's growth loop.
 */
const IN_APP_BROWSER_SIGNATURES = [
  "Snapchat",
  "Instagram",
  "FBAN",
  "FBAV",
  "BytedanceWebview",
  "Line/",
  "MicroMessenger",
] as const;

/**
 * Whether this request's user agent names a sandboxed in-app browser — CV-92.
 *
 * **What it is for**: the owner reported "Open in Ballers HQ" doing nothing from a
 * Snapchat-shared link. `publicMatchUrl` (see `@campus-ball/shared/linking`) fixes the
 * half of that which was this app's own bug — a custom-scheme href sandboxed browsers
 * block on principle. What a link fix cannot fix is a browser that also suppresses the
 * OS-level universal-link handoff a plain `https://` link would otherwise get; for that
 * class, the honest answer is telling the reader to open the page in their real browser,
 * not a link that silently does nothing a second time.
 *
 * Takes the header value directly rather than a `Request`, so this stays a pure function
 * a test can call with a string — the header read itself belongs in the server component
 * that has a request to read it from.
 */
export function isInAppBrowser(userAgent: string | null): boolean {
  return inAppBrowserKind(userAgent) !== null;
}

export type InAppBrowserKind = "snapchat" | "other";

/** Which in-app browser, when it matters where its open-in-browser control is (owner, 2026-10-05). */
export function inAppBrowserKind(userAgent: string | null): InAppBrowserKind | null {
  if (!userAgent) return null;
  if (userAgent.includes("Snapchat")) return "snapchat";
  return IN_APP_BROWSER_SIGNATURES.some((signature) => userAgent.includes(signature)) ? "other" : null;
}

export function formatKickoff(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    // Required, not defaulted. A default is how one forgotten call site renders a kickoff in
    // the wrong country and still compiles.
    timeZone,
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
 * The form rendered regardless, so a link shared on Saturday still offered a "tap in" on a
 * match that had been called off — a stranger filling in their name and Snap handle to join
 * something that is not happening. On the one surface this product shows people who do not
 * have the app, that is the worst place to be wrong.
 *
 * **No longer a copy.** This was one of four hand-maintained lists of the same four status
 * names; `assertGuestTapInAllowed` on the server now delegates to the same declaration, so
 * the poster and the endpoint it posts to cannot disagree. The owner cleared the
 * consolidation on 2026-08-16, which both this docblock and mobile's had asked for.
 */
export { acceptsMatchActions as acceptsGuestTapIn } from "@campus-ball/shared/match-rules";

export function publicRosters(match: Pick<PublicMatch, "players" | "rosterKind">) {
  return {
    verified: match.rosterKind === "played" ? match.players : match.players.filter((player) => player.isVerified),
    pendingGuests: match.rosterKind === "played" ? [] : match.players.filter((player) => !player.isVerified),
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
