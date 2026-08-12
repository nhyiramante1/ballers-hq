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
