import { pathToFileURL } from "node:url";
import { asc, eq } from "drizzle-orm";
import {
  getDb,
  matchPlayers,
  matchRoles,
  matches,
  profiles,
  users,
  venues,
} from "@campus-ball/db";
import {
  DEMO_MATCH_ID,
  DEMO_MATCH_SLUG,
  DEMO_VENUE_ID,
  demoSchedule,
  demoPlayerSeeds,
} from "../src/server/demo-match/config";
import { profileSeed } from "../src/server/profile/model";

export async function seedDemoMatch(): Promise<void> {
  const db = getDb();
  const seededAt = new Date();
  const { kickoffAt, lockedAt } = demoSchedule(seededAt);
  await db.transaction(async (tx) => {
    const [host] = await tx.select({ id: users.id, name: users.name, email: users.email })
      .from(users).orderBy(asc(users.createdAt)).limit(1);
    if (!host) throw new Error("Refusing to seed the demo match before an owner has signed in");

    const [venue] = await tx.select({ id: venues.id }).from(venues)
      .where(eq(venues.id, DEMO_VENUE_ID));
    if (!venue) throw new Error("Refusing to seed the demo match before Phi Chi Field exists");

    await tx.insert(profiles).values(profileSeed(host)).onConflictDoNothing();
    const [match] = await tx.insert(matches).values({
      id: DEMO_MATCH_ID,
      slug: DEMO_MATCH_SLUG,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt,
      durationMin: 90,
      minPlayers: 10,
      maxPlayers: 16,
      status: "locked",
      teamMode: "none",
      notes: "A seeded public demo of the match assurance flow.",
      lockedAt,
    }).onConflictDoUpdate({
      target: matches.slug,
      set: {
        hostId: host.id,
        venueId: venue.id,
        kickoffAt,
        durationMin: 90,
        minPlayers: 10,
        maxPlayers: 16,
        status: "locked",
        teamMode: "none",
        notes: "A seeded public demo of the match assurance flow.",
        lockedAt,
        cancelledAt: null,
        updatedAt: seededAt,
      },
    }).returning({ id: matches.id });
    if (!match) throw new Error("Demo match upsert did not return a row");
    if (match.id !== DEMO_MATCH_ID) {
      throw new Error("The match-on slug is already owned by a different match");
    }

    for (const player of demoPlayerSeeds(host.id)) {
      await tx.insert(matchPlayers).values(player).onConflictDoUpdate({
        target: matchPlayers.id,
        set: {
          userId: player.userId ?? null,
          guestName: player.guestName ?? null,
          guestSnap: player.guestSnap ?? null,
          rsvp: player.rsvp,
          source: player.source,
          isVerified: player.isVerified,
          updatedAt: seededAt,
        },
      });
    }

    await tx.insert(matchRoles).values({
      id: "43000000-0000-4000-8000-000000000001",
      matchId: DEMO_MATCH_ID,
      kind: "ball",
      isRequired: true,
      claimedBy: host.id,
      claimedAt: seededAt,
    }).onConflictDoUpdate({
      target: [matchRoles.matchId, matchRoles.kind],
      set: { isRequired: true, claimedBy: host.id, claimedAt: seededAt },
    });
  });
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  seedDemoMatch().then(() => {
    process.stdout.write(`Seeded demo match ${DEMO_MATCH_SLUG}.\n`, () => process.exit(0));
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`, () => process.exit(1));
  });
}
