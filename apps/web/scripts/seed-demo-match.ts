import { pathToFileURL } from "node:url";
import { eq } from "drizzle-orm";
import {
  attendanceReports,
  events,
  getDb,
  matchPlayers,
  matchRoles,
  matches,
  profiles,
  ratingHistory,
  ratings,
  users,
  venues,
} from "@campus-ball/db";
import {
  DEMO_MATCH_ID,
  DEMO_MATCH_SLUG,
  DEMO_VENUE_ID,
  DEMO_HOST_EMAIL,
  DEMO_HOST_ID,
  DEMO_HOST_NAME,
  demoSchedule,
  demoPlayerSeeds,
} from "../src/server/demo-match/config";
import { profileSeed } from "../src/server/profile/model";
import { ensureLegacySquad } from "./squad-fixture";

export async function seedDemoMatch(): Promise<void> {
  const db = getDb();
  const seededAt = new Date();
  const { kickoffAt, lockedAt } = demoSchedule(seededAt);
  await db.transaction(async (tx) => {
    const [host] = await tx.insert(users).values({
      id: DEMO_HOST_ID,
      name: DEMO_HOST_NAME,
      email: DEMO_HOST_EMAIL,
      emailVerified: false,
      image: null,
    }).onConflictDoUpdate({
      target: users.id,
      set: {
        name: DEMO_HOST_NAME,
        email: DEMO_HOST_EMAIL,
        emailVerified: false,
        image: null,
        updatedAt: seededAt,
      },
    }).returning({ id: users.id, name: users.name, email: users.email });
    if (!host) throw new Error("Demo host upsert did not return a row");

    const [venue] = await tx.select({ id: venues.id }).from(venues)
      .where(eq(venues.id, DEMO_VENUE_ID));
    if (!venue) throw new Error("Refusing to seed the demo match before Phi Chi Field exists");

    await tx.insert(profiles).values(profileSeed(host)).onConflictDoNothing();
    // CB-27: matches.squad_id is NOT NULL. The demo match joins the canonical squad like
    // every other row — demo isolation is keyed on hostId (service.ts:344), not on squad,
    // so this does not weaken it and does not add a second rule that has to agree.
    const squadId = await ensureLegacySquad(tx, host.id);
    const [match] = await tx.insert(matches).values({
      id: DEMO_MATCH_ID,
      slug: DEMO_MATCH_SLUG,
      squadId,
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

    // The row used to belong to the oldest real user. Remove any derived/audit data
    // from that fabricated history before assigning the stable demo roster again.
    await tx.delete(attendanceReports).where(eq(attendanceReports.matchId, DEMO_MATCH_ID));
    await tx.delete(ratingHistory).where(eq(ratingHistory.matchId, DEMO_MATCH_ID));
    await tx.delete(ratings).where(eq(ratings.matchId, DEMO_MATCH_ID));
    await tx.delete(events).where(eq(events.matchId, DEMO_MATCH_ID));
    await tx.delete(matchRoles).where(eq(matchRoles.matchId, DEMO_MATCH_ID));
    await tx.delete(matchPlayers).where(eq(matchPlayers.matchId, DEMO_MATCH_ID));

    for (const player of demoPlayerSeeds(host.id)) {
      await tx.insert(matchPlayers).values(player);
    }

    await tx.insert(matchRoles).values({
      id: "43000000-0000-4000-8000-000000000001",
      matchId: DEMO_MATCH_ID,
      kind: "ball",
      isRequired: true,
      claimedBy: host.id,
      claimedAt: seededAt,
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
