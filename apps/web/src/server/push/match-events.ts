import { eq } from "drizzle-orm";
import { matchPlayers, matches, squadMembers, venues, type Db } from "@campus-ball/db";
import { countsAsConfirmed } from "@campus-ball/shared/match-rules";
import type { ApnsSender, PushNotification } from "./apns";
import { sendMatchNotification, type PushDeliveryResult } from "./transactional";

type MatchPushFacts = { slug: string; venueName: string; hostId: string; squadId: string };

async function matchFacts(db: Db, matchId: string): Promise<MatchPushFacts | null> {
  const [row] = await db.select({
    slug: matches.slug,
    venueName: venues.name,
    hostId: matches.hostId,
    squadId: matches.squadId,
  }).from(matches)
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .where(eq(matches.id, matchId));
  return row ?? null;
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
      body: `${facts.venueName} has enough players. Your place is confirmed.`,
      slug: facts.slug,
    });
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
        body: `${facts.venueName} needs players. Tap to RSVP.`,
        slug: facts.slug,
      },
    );
  });
}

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
      title: updated ? "Your lineup changed" : "Lineup is ready",
      body: updated
        ? `${facts.venueName} has an updated formation. Tap to see your place.`
        : `${facts.venueName} has teams and a formation. Tap to see your place.`,
      slug: facts.slug,
    });
  });
}

export async function notifyMatchCancelled(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    return sendMatchNotification(db, sender, await confirmedUserIds(db, matchId), {
      title: "Ball called off",
      body: `${facts.venueName} is no longer going ahead.`,
      slug: facts.slug,
    });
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
      body: `${facts.venueName} is yours now — ${reason}.`,
      slug: facts.slug,
    });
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
): Promise<PushDeliveryResult> {
  return bestEffort(async () => {
    const facts = await matchFacts(db, matchId);
    if (!facts) return nothing();
    return sendMatchNotification(db, sender, [facts.hostId], {
      title: "Guest waiting for approval",
      body: `${guestName} tapped in for ${facts.venueName}.`,
      slug: facts.slug,
    });
  });
}

export function isLockEffect(effects: readonly { kind: string }[]): boolean {
  return effects.some((effect) => effect.kind === "locked");
}
