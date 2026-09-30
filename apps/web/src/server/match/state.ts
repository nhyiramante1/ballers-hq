import type { MatchStatus, RoleKind, Rsvp } from "@campus-ball/shared";
import { confirmedCount, countsAsConfirmed } from "@campus-ball/shared/match-rules";
import { squadThresholdsSatisfied } from "@campus-ball/shared/squad";

/**
 * Match status is a *derived* value, not a field that transitions are applied to.
 *
 * Everything that determines it — how many people are in, whether the ball is
 * claimed, what time it is — changes constantly and from several directions at once.
 * Modelling it as mutations ("on RSVP, if count >= min, set status = locked") means
 * every write path has to remember every rule, and a missed path leaves a match stuck
 * in a status its own facts contradict. Deriving it means status cannot drift: it is
 * recomputed from the facts after every change, and computing it twice is harmless.
 *
 * The only genuinely stateful bits are the ones that record history rather than
 * describe the present: whether it was published, whether it ever locked, whether it
 * was cancelled.
 */

export type MatchFacts = {
  /** Null until published. A draft is visible only to its host. */
  publishedAt: Date | null;
  cancelledAt: Date | null;
  /**
   * Set the first time the threshold and roles were both satisfied, and never
   * cleared. This is what distinguishes "not there yet" from "was on, now isn't" —
   * the difference between FILLING and AT_RISK, and the difference between a quiet
   * countdown and a push telling everyone the game is in trouble.
   */
  lockedAt: Date | null;
  kickoffAt: Date;
  durationMin: number;
  minPlayers: number;
  maxPlayers: number | null;
  ratingsRevealedAt: Date | null;
  /** Optional so ordinary and pre-SvS callers keep their existing structural contract. */
  homeSquadId?: string;
  awaySquadId?: string | null;
  /** A typed opponent keeps the legacy one-sided capacity rule; null is an in-squad ball. */
  opponentName?: string | null;
  awaySquadAcceptedAt?: Date | null;
  homeMinPlayers?: number | null;
  awayMinPlayers?: number | null;
};

export type PlayerFacts = {
  rsvp: Rsvp;
  /** Web guests are false until a host approves them. */
  isVerified: boolean;
  /** Persisted side for a squad match; null for ordinary and legacy rows. */
  squadId?: string | null;
};

export type RoleFacts = {
  kind: RoleKind;
  isRequired: boolean;
  claimedBy: string | null;
};

/**
 * Re-exported, not redefined — CN-16.
 *
 * These were declared here and transcribed into nineteen other places, including mobile's
 * `hostHandoffCandidates`, which could not import them from a server module and said so.
 * The rule now lives in `@campus-ball/shared/match-rules` where both apps and the mock can
 * reach it; the names and signatures are unchanged, so every existing caller and the dozen
 * comments naming `countsAsConfirmed` still read correctly. `PlayerFacts` satisfies
 * `ConfirmablePlayer` structurally.
 */
export {
  countsAsConfirmed,
  guestsPendingCount,
  isPendingGuest,
  rsvpCountsAsConfirmed,
} from "@campus-ball/shared/match-rules";
export { confirmedCount };

export function unclaimedRequiredRoles(
  roles: readonly RoleFacts[],
): RoleKind[] {
  return roles
    .filter((role) => role.isRequired && role.claimedBy === null)
    .map((role) => role.kind);
}

/**
 * Both conditions, not just the player count. A match with eleven people and no ball
 * is not on, and saying it is would be exactly the kind of false confidence this app
 * exists to replace.
 */
export function meetsLockConditions(
  match: MatchFacts,
  players: readonly PlayerFacts[],
  roles: readonly RoleFacts[],
): boolean {
  const confirmed = players.filter(countsAsConfirmed);
  const squadMatchReady = match.awaySquadId == null ? confirmed.length >= match.minPlayers
    : match.homeSquadId != null && squadThresholdsSatisfied({
      homeSquadId: match.homeSquadId, awaySquadId: match.awaySquadId,
      accepted: match.awaySquadAcceptedAt != null, minPlayers: match.minPlayers,
      homeMinPlayers: match.homeMinPlayers ?? null, awayMinPlayers: match.awayMinPlayers ?? null,
    }, players);
  return (
    squadMatchReady &&
    unclaimedRequiredRoles(roles).length === 0
  );
}

export function matchEndsAt(match: MatchFacts): Date {
  return new Date(match.kickoffAt.getTime() + match.durationMin * 60_000);
}

export function deriveStatus(
  match: MatchFacts,
  players: readonly PlayerFacts[],
  roles: readonly RoleFacts[],
  now: Date,
): MatchStatus {
  if (match.cancelledAt) return "cancelled";
  if (!match.publishedAt) return "draft";

  // Time wins over headcount once the match has started: a game that kicked off two
  // players short is still a game that happened, and its attendance still counts.
  if (now >= matchEndsAt(match)) {
    return match.ratingsRevealedAt ? "settled" : "completed";
  }
  if (now >= match.kickoffAt) return "live";

  if (meetsLockConditions(match, players, roles)) return "locked";
  return match.lockedAt ? "at_risk" : "filling";
}

/* ------------------------------------------------------------------ *
 * Write-path guards
 * ------------------------------------------------------------------ */

export type RsvpDecision =
  | { allowed: true; rsvp: Rsvp }
  | { allowed: false; reason: "match_cancelled" | "rsvp_closed" };

/**
 * Decides what an RSVP actually becomes. Requesting `in` on a full match yields
 * `waitlist` rather than an error — the player has still expressed intent, and we want
 * that recorded so they can be promoted automatically when someone drops.
 */
export function decideRsvp(
  match: MatchFacts,
  players: readonly PlayerFacts[],
  requested: Extract<Rsvp, "in" | "conditional" | "out">,
  now: Date,
  opts: { isExistingConfirmed: boolean },
): RsvpDecision {
  if (!match.publishedAt) return { allowed: false, reason: "rsvp_closed" };
  if (match.cancelledAt) return { allowed: false, reason: "match_cancelled" };
  if (now >= matchEndsAt(match)) {
    return { allowed: false, reason: "rsvp_closed" };
  }

  // Dropping out stays possible right up to the end. Someone realising at kickoff that
  // they can't make it should be able to say so — that frees a waitlist spot and is far
  // better than the silence that reads as a no-show.
  if (requested === "out") return { allowed: true, rsvp: "out" };

  // An ordinary match's max is pitch capacity, not RSVP capacity. Later confirmations are
  // still `in` and the lineup places them on the bench. Squad-v-squad retains its existing
  // shared capacity rule until a per-side product decision is made.
  const usesWaitlist = match.awaySquadId != null || match.opponentName != null;
  const full = usesWaitlist &&
    match.maxPlayers !== null && confirmedCount(players) >= match.maxPlayers;

  // Someone already counted in the total cannot be pushed onto the waitlist by their
  // own change of mind (in -> conditional), since they are part of the count that
  // makes it look full.
  if (full && !opts.isExistingConfirmed) {
    return { allowed: true, rsvp: "waitlist" };
  }

  return { allowed: true, rsvp: requested };
}

/**
 * Transition side effects that must fire exactly once. Computed by comparing the
 * status before and after a write, inside the same transaction that made it — so two
 * people tapping in simultaneously cannot both observe the lock and both announce it.
 */
export type MatchEffect =
  | { kind: "locked" }
  | { kind: "at_risk" }
  | { kind: "unlocked_to_filling" };

export function effectsOfTransition(
  before: MatchStatus,
  after: MatchStatus,
): MatchEffect[] {
  if (before === after) return [];
  if (after === "locked") return [{ kind: "locked" }];
  if (after === "at_risk") return [{ kind: "at_risk" }];
  if (before === "locked" && after === "filling") {
    return [{ kind: "unlocked_to_filling" }];
  }
  return [];
}

/**
 * Conditional pledges become firm the instant the match locks. That conversion is the
 * point at which "I'll come if enough others do" is answered — enough others did.
 */
export function shouldConvertConditionals(
  before: MatchStatus,
  after: MatchStatus,
): boolean {
  return after === "locked" && before !== "locked";
}
