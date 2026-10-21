import { and, eq, inArray } from "drizzle-orm";
import { matchPlayers, matches, squadMembers, squads, venues, type Db } from "@campus-ball/db";
import { countsAsConfirmed } from "@campus-ball/shared/match-rules";
import type { NotificationCategory } from "@campus-ball/shared";
import { matchTitle } from "@campus-ball/shared/match-title";
import type { ApnsSender } from "./apns";
import { sendMatchNotification, type PushDeliveryResult } from "./transactional";
import type { VenueChange } from '@campus-ball/shared';
import { LOCALE } from '@campus-ball/shared/config';

export async function notifyMatchVenueChanged(db: Db, sender: ApnsSender | null,
  matchId: string, actorId: string, change: VenueChange): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const [match] = await db.select({ slug: matches.slug, kickoffAt: matches.kickoffAt,
      squadName: squads.name, timezone: squads.timezone }).from(matches)
      .innerJoin(squads, eq(squads.id, matches.squadId)).where(eq(matches.id, matchId));
    if (!match) return nothing();
    const roster = await db.select({ userId: matchPlayers.userId, rsvp: matchPlayers.rsvp })
      .from(matchPlayers).where(eq(matchPlayers.matchId, matchId));
    const recipients = [...new Set(roster.flatMap(player => player.userId && player.userId !== actorId &&
      player.rsvp !== 'out' ? [player.userId] : []))];
    const kickoff = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', hour: 'numeric', minute: '2-digit',
      timeZone: match.timezone }).format(match.kickoffAt);
    return sendMatchNotification(db, sender, recipients, {
      title: 'Location changed', body: `Now at ${change.to.name}. ${match.squadName} · ${kickoff}.`, slug: match.slug,
    }, { category: 'match_calls', matchId });
  });
}

type MatchPushFacts = {
  slug: string;
  venueName: string;
  opponentName: string | null;
  title: string;
  hostId: string;
  organizerUserId: string | null;
  squadId: string;
  awaySquadId: string | null;
};

async function matchFacts(db: Db, matchId: string): Promise<MatchPushFacts | null> {
  const [row] = await db.select({
    slug: matches.slug,
    venueName: venues.name,
    opponentName: matches.opponentName,
    hostId: matches.hostId,
    organizerUserId: matches.organizerUserId,
    squadId: matches.squadId,
    awaySquadId: matches.awaySquadId,
  }).from(matches)
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .where(eq(matches.id, matchId));
  if (!row) return null;
  const [homeSquadName, awaySquadName] = await Promise.all([
    squadName(db, row.squadId),
    row.awaySquadId === null ? null : squadName(db, row.awaySquadId),
  ]);
  if (!homeSquadName || (row.awaySquadId !== null && !awaySquadName)) return null;
  return {
    ...row,
    title: matchTitle({
      venue: { name: row.venueName },
      squad: { name: homeSquadName },
      awaySquad: awaySquadName === null ? null : { name: awaySquadName },
      opponentName: row.opponentName,
    }),
  };
}

async function squadName(db: Db, squadId: string): Promise<string | null> {
  const [row] = await db.select({ name: squads.name }).from(squads).where(eq(squads.id, squadId));
  return row?.name ?? null;
}

async function controllerUserIds(db: Db, squadId: string): Promise<string[]> {
  const rows = await db.select({ userId: squadMembers.userId }).from(squadMembers).where(and(
    eq(squadMembers.squadId, squadId),
    inArray(squadMembers.role, ["owner", "manager"]),
  ));
  return rows.map((row) => row.userId);
}

async function confirmedUserIds(db: Db, matchId: string): Promise<string[]> {
  const roster = await db.select({
    userId: matchPlayers.userId,
    rsvp: matchPlayers.rsvp,
    isVerified: matchPlayers.isVerified,
  }).from(matchPlayers).where(eq(matchPlayers.matchId, matchId));
  return roster.filter(countsAsConfirmed)
    .flatMap((player) => player.userId ? [player.userId] : []);
}

const nothing = (): PushDeliveryResult => ({ sent: 0, failed: 0, retired: 0 });
const failed = (): PushDeliveryResult => ({ sent: 0, failed: 1, retired: 0 });

async function bestEffort(
  work: () => Promise<PushDeliveryResult>,
): Promise<PushDeliveryResult> {
  try {
    return await work();
  } catch {
    // Includes fact and roster lookups, not only APNs. The match action already committed.
    return failed();
  }
}

function addResults(results: readonly PushDeliveryResult[]): PushDeliveryResult {
  return results.reduce((total, result) => ({
    sent: total.sent + result.sent,
    failed: total.failed + result.failed,
    retired: total.retired + result.retired,
  }), nothing());
}

/** Fixture-only organisers own fixture traffic; confirmed organiser-players receive one playing copy. */
async function sendFixtureAware(
  db: Db,
  sender: ApnsSender | null,
  facts: MatchPushFacts,
  matchId: string,
  userIds: readonly string[],
  notification: Parameters<typeof sendMatchNotification>[3],
  category: NotificationCategory,
): Promise<PushDeliveryResult> {
  const recipients = [...new Set(userIds)];
  const organizerRecipient = facts.organizerUserId !== null && recipients.includes(facts.organizerUserId)
    ? facts.organizerUserId
    : null;
  const organizerIsPlaying = organizerRecipient !== null &&
    (await confirmedUserIds(db, matchId)).includes(organizerRecipient);
  const organizerRecipients = organizerRecipient !== null && !organizerIsPlaying
    ? [organizerRecipient]
    : [];
  const playingRecipients = recipients.filter((userId) =>
    userId !== organizerRecipient || organizerIsPlaying);
  return addResults(await Promise.all([
    sendMatchNotification(db, sender, playingRecipients, notification, { category, matchId, mode: "playing" }),
    sendMatchNotification(db, sender, organizerRecipients, notification, { category, matchId, mode: "organizing" }),
  ]));
}

export async function notifyMatchLocked(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    return sendMatchNotification(db, sender, await confirmedUserIds(db, matchId), {
      title: "Match is on",
      body: `${facts.title} has enough players. Your place is confirmed.`,
      slug: facts.slug,
    }, { category: "match_calls", matchId });
  });
}

export async function notifyMatchCreated(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  creatorId: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    const members = await db.select({ userId: squadMembers.userId })
      .from(squadMembers)
      .where(eq(squadMembers.squadId, facts.squadId));
    return sendMatchNotification(
      db,
      sender,
      members.flatMap((member) => member.userId === creatorId ? [] : [member.userId]),
      {
        title: "New ball called",
        body: `${facts.title} needs players. Tap to RSVP.`,
        slug: facts.slug,
      },
      { category: "match_calls", matchId },
    );
  });
}

export async function notifySquadMatchInvited(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  creatorId: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts?.awaySquadId) return nothing();
    // A squad that has already accepted is not asked again. A competition fixture carries both
    // entries' acceptances, so it sends no invitation at all (C2: no second acceptance).
    const [accepted] = await db.select({
      home: matches.homeSquadAcceptedAt,
      away: matches.awaySquadAcceptedAt,
    }).from(matches).where(eq(matches.id, matchId));
    const invitedSquadIds = (facts.organizerUserId === null
      ? [{ squadId: facts.awaySquadId, acceptedAt: accepted?.away ?? null }]
      : [
          { squadId: facts.squadId, acceptedAt: accepted?.home ?? null },
          { squadId: facts.awaySquadId, acceptedAt: accepted?.away ?? null },
        ]).flatMap((invited) => invited.acceptedAt === null ? [invited.squadId] : []);
    if (invitedSquadIds.length === 0) return nothing();
    const recipients = (await Promise.all(invitedSquadIds.map((squadId) => controllerUserIds(db, squadId))))
      .flat()
      .filter((userId) => userId !== creatorId);
    return sendMatchNotification(db, sender, [...new Set(recipients)], {
      title: "Squad match invitation",
      body: `${facts.title} at ${facts.venueName}. Accept or decline the invitation.`,
      slug: facts.slug,
    }, { category: "squad_admin", matchId });
  });
}

export async function notifySquadMatchDeclined(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  actorId: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts?.awaySquadId) return nothing();
    const homeControllers = await controllerUserIds(db, facts.squadId);
    const awayControllers = facts.organizerUserId === null
      ? []
      : await controllerUserIds(db, facts.awaySquadId);
    const recipients = [...new Set([facts.hostId, ...homeControllers, ...awayControllers])]
      .filter((userId) => userId !== actorId);
    return sendFixtureAware(db, sender, facts, matchId, recipients, {
      title: "Squad match declined",
      body: facts.organizerUserId === null
        ? `${facts.title} was declined at ${facts.venueName}. Make it an in-squad ball or cancel it.`
        : `${facts.title} at ${facts.venueName} was declined.`,
      slug: facts.slug,
    }, "squad_admin");
  });
}

/** Called after the publishing acceptance commits; scope comes from its pre-write state. */
export async function notifySquadMatchAccepted(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  actorId: string,
  announceBothSquads = false,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts?.awaySquadId) return nothing();
    const [accepted] = await db.select({
      home: matches.homeSquadAcceptedAt,
      away: matches.awaySquadAcceptedAt,
    }).from(matches).where(eq(matches.id, matchId));
    if (!accepted?.away || (facts.organizerUserId !== null && !accepted.home)) return nothing();
    const members = await db.select({ userId: squadMembers.userId, squadId: squadMembers.squadId })
      .from(squadMembers).where(inArray(squadMembers.squadId, [facts.squadId, facts.awaySquadId]));
    const homeMembers = new Set(members.filter(member => member.squadId === facts.squadId).map(member => member.userId));
    // Home members are excluded from ordinary-call acceptance traffic. Neutral drafts announce
    // both squads when their second acceptance publishes them, deduplicating the overlap.
    const recipients = members.filter(member => (announceBothSquads && facts.organizerUserId !== null) ||
      (member.squadId === facts.awaySquadId && !homeMembers.has(member.userId)))
      .map(member => member.userId).filter(userId => userId !== actorId);
    return sendFixtureAware(db, sender, facts, matchId, recipients, {
      title: "New ball called",
      body: `${facts.title} needs players. Tap to RSVP.`,
      slug: facts.slug,
    }, "match_calls");
  });
}

export async function notifyMatchResultReported(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  result: {
    outcome: "home_win" | "draw" | "away_win" | null;
    forfeitedSide: "home" | "away" | "both" | null;
    homeScore: number | null;
    awayScore: number | null;
  },
  recipientUserIds: readonly string[],
  corrected = false,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts?.awaySquadId) return nothing();
    const report = result.forfeitedSide === "both" ? "both squads forfeited"
      : result.forfeitedSide === "home" ? "a home-squad forfeit"
        : result.forfeitedSide === "away" ? "an away-squad forfeit"
        : result.homeScore !== null && result.awayScore !== null
      ? `${result.homeScore}-${result.awayScore}`
      : result.outcome === "home_win" ? "a home win"
        : result.outcome === "away_win" ? "an away win" : "a draw";
    return sendFixtureAware(db, sender, facts, matchId, recipientUserIds, {
      title: corrected ? "Match result corrected" : "Match result reported",
      body: `${facts.title}: ${report}. Review ${corrected ? "the correction" : "it"} within 24 hours.`,
      slug: facts.slug,
    }, "results");
  });
}

export async function notifyMatchResultDisputeChanged(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  disputed: boolean,
  representedSide: "home" | "away",
  recipientUserIds: readonly string[],
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts?.awaySquadId) return nothing();
    return sendFixtureAware(db, sender, facts, matchId, recipientUserIds, {
      title: disputed ? "Match result disputed" : "Result dispute withdrawn",
      body: disputed
        ? `${facts.title}: the ${representedSide} squad disputed the result.`
        : `${facts.title}: the ${representedSide} squad withdrew its result dispute.`,
      slug: facts.slug,
    }, "results");
  });
}

/**
 * **Every caller of this already only fires once the match is locked** — `generateLineup` and
 * `saveLineup` both gate their notification on `outcome.isFinal` (`lockedAt !== null`), and
 * `notifyLineupFinalized` below is the automatic-lock path's equivalent. So a lineup this
 * function announces is never provisional, and the copy says so — CV-137, owner-reported: a
 * host who let `auto` fill in early got no signal at all when it became final, and even the
 * paths that did notify only ever said "ready" or "changed", neither of which is the fact that
 * actually matters at this point: **this is the lineup, not one more draft of it.**
 */
export async function notifyLineupReleased(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  userIds: readonly string[],
  updated = false,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    return sendMatchNotification(db, sender, userIds, {
      title: updated ? "Your final lineup changed" : "Your lineup is final",
      body: updated
        ? `${facts.title} has an updated formation. Tap to see your place.`
        : `${facts.title} has your final teams and formation. Tap to see your place.`,
      slug: facts.slug,
    }, { category: "match_calls", matchId });
  });
}

/** A formation edit after kickoff is news to the changed squad, not a second final release. */
export async function notifyLineupChangedInPlay(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  userIds: readonly string[],
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    return sendMatchNotification(db, sender, userIds, {
      title: "Your side's lineup changed",
      body: `${facts.title} has an updated formation during the match. Tap to see it.`,
      slug: facts.slug,
    }, { category: "match_calls", matchId });
  });
}

/**
 * CV-137. `generateAutomaticLineupOnLock` (`lineup/service.ts`) produces the final lineup for
 * every `auto`-mode match the moment it locks and never told anyone — not before CV-136, not
 * after. Call this beside `notifyMatchLocked`, unconditionally: it is its own gate, exactly the
 * way `notifyMatchLocked` and every other notifier here already re-reads its own facts rather
 * than trusting what a caller's transaction happened to have in scope.
 *
 * **Deliberately does not distinguish a first release from a regeneration.** Unlike
 * `generateLineup`/`saveLineup`, this fires from a lock a match player did not necessarily
 * cause — the confirmation that tipped the match over could have been anybody's — so there is
 * no single actor to exclude and no reason to read the pre-lock roster just to compute a
 * "changed" diff nobody asked for. Every confirmed player gets the same fact: **the lineup is
 * final.** That is true whether this is the first time it existed or the tenth regeneration
 * while confirmations moved, and re-confirming an unchanged assignment is the safer failure
 * than staying silent because nothing happened to change.
 */
export async function notifyLineupFinalized(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const [row] = await db.select({
      teamMode: matches.teamMode,
      lineupGeneratedAt: matches.lineupGeneratedAt,
    }).from(matches).where(eq(matches.id, matchId));
    if (!row || row.teamMode !== "auto" || row.lineupGeneratedAt === null) return nothing();
    return notifyLineupReleased(db, sender, matchId, await confirmedUserIds(db, matchId));
  });
}

export async function notifyMatchCancelled(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  actingSquadId?: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    const actingSquadName = actingSquadId ? await squadName(db, actingSquadId) : null;
    const recipients = facts.awaySquadId
      ? [...new Set([
        ...(facts.organizerUserId ? [facts.organizerUserId] : []),
        ...await confirmedUserIds(db, matchId),
        ...await controllerUserIds(db, facts.squadId),
        ...await controllerUserIds(db, facts.awaySquadId),
      ])]
      : await confirmedUserIds(db, matchId);
    return sendFixtureAware(db, sender, facts, matchId, recipients, {
      title: "Ball called off",
      body: actingSquadName
        ? `${actingSquadName} withdrew from ${facts.title}.`
        : `${facts.title} is no longer going ahead.`,
      slug: facts.slug,
    }, "required_service");
  });
}

export async function notifyHostTransferred(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  newHostId: string,
  reason: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    return sendMatchNotification(db, sender, [newHostId], {
      title: "You're hosting this ball",
      body: `${facts.title} is yours now — ${reason}.`,
      slug: facts.slug,
    }, { category: "required_service", matchId });
  });
}

/** For flows whose stable public outcome deliberately does not expose internal user ids. */
export async function notifyCurrentHostTransferred(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  reason: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    return notifyHostTransferred(db, sender, matchId, facts.hostId, reason);
  });
}

export async function notifyGuestRequest(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  guestName: string,
  squadId: string | null = null,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    const controllers = squadId === null
      ? [facts.hostId]
      : (await db.select({ userId: squadMembers.userId, role: squadMembers.role })
          .from(squadMembers)
          .where(eq(squadMembers.squadId, squadId)))
        .flatMap((membership) =>
          membership.role === "owner" || membership.role === "manager"
            ? [membership.userId]
            : []);
    if (squadId === facts.squadId) controllers.push(facts.hostId);
    return sendFixtureAware(db, sender, facts, matchId, [...new Set(controllers)], {
      title: "Guest waiting for approval",
      body: `${guestName} tapped in for ${facts.title}.`,
      slug: facts.slug,
    }, "squad_admin");
  });
}

export function isLockEffect(effects: readonly { kind: string }[]): boolean {
  return effects.some((effect) => effect.kind === "locked");
}
