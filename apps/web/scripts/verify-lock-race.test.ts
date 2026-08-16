/**
 * Integration check for the threshold-lock race. Hits a REAL database and is therefore
 * excluded from `pnpm test` (which only picks up `src/**`). Run it deliberately:
 *
 *   pnpm --filter @campus-ball/web test:integration
 *
 * That is the repo's own entry point — `vitest.integration.config.mts` — and it is the
 * one to use rather than aiming vitest at this path by hand. The config sets the 60s
 * timeouts these tests need and turns *off* file parallelism, because every script in
 * this directory writes shared rows to the same live database; an ad-hoc invocation
 * silently opts out of both. **Owner-run only**, per the board: these write to live Neon,
 * and the command is pnpm-fronted, which agent sessions must not run.
 *
 * What it proves: when several people tap in at the same instant on a match sitting one
 * short of its threshold, exactly one of them observes the filling -> locked transition.
 * Without the row lock in loadMatchForUpdate they would all read the same stale count,
 * all believe they tipped it over, and the squad would get several "MATCH IS ON" pushes
 * — or, worse, the lock would be announced twice and trusted less each time.
 *
 * What it does NOT prove, recorded so the next reader does not over-read it: it covers
 * `setRsvp` only. Three other write paths perform the same filling -> locked transition
 * — `roleWrite` (service.ts), `approveGuest` (guest.ts) and, partially,
 * `claimShadowProfiles` (guest.ts) — and none of them is exercised here.
 */

import { config as loadEnv } from "dotenv";
import { afterAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { ensureLegacySquad } from "./squad-fixture";

loadEnv({ path: ".env.local", quiet: true });

const { getDb, matches, matchPlayers, matchRoles, venues, users, events } =
  await import("@campus-ball/db");
const { setRsvp } = await import("../src/server/match/rsvp");

const db = getDb();
const RACERS = 5;
const THRESHOLD = 10;

const venueId = crypto.randomUUID();
const matchId = crypto.randomUUID();
const hostId = crypto.randomUUID();
const earlyIds = Array.from({ length: THRESHOLD - 1 }, () => crypto.randomUUID());
const racerIds = Array.from({ length: RACERS }, () => crypto.randomUUID());
const allUserIds = [hostId, ...earlyIds, ...racerIds];

afterAll(async () => {
  await db.delete(events).where(eq(events.matchId, matchId));
  await db.delete(matchPlayers).where(eq(matchPlayers.matchId, matchId));
  await db.delete(matchRoles).where(eq(matchRoles.matchId, matchId));
  await db.delete(matches).where(eq(matches.id, matchId));
  await db.delete(venues).where(eq(venues.id, venueId));
  await db.delete(users).where(inArray(users.id, allUserIds));
});

it("locks exactly once when several people tap in simultaneously", async () => {
  const kickoffAt = new Date(Date.now() + 3 * 60 * 60 * 1000);

  await db.insert(users).values(
    allUserIds.map((id, i) => ({
      id,
      name: `Racer ${i}`,
      email: `race-${id}@example.test`,
    })),
  );

  await db.insert(venues).values({
    id: venueId,
    name: "Race Test Pitch",
    area: "Test",
    lat: 42.928627,
    lng: -85.58033,
  });

  // CB-27: matches.squad_id is NOT NULL, so this fixture needs a squad.
  const squadId = await ensureLegacySquad(db, hostId);
  await db.insert(matches).values({
    id: matchId,
    slug: `race-${matchId.slice(0, 8)}`,
    squadId,
    hostId,
    venueId,
    kickoffAt,
    minPlayers: THRESHOLD,
    status: "filling",
  });

  // Required role claimed, so the headcount is the only thing standing between this
  // match and locking.
  await db.insert(matchRoles).values({
    matchId,
    kind: "ball",
    isRequired: true,
    claimedBy: hostId,
    claimedAt: new Date(),
  });

  // Nine in: one short.
  await db.insert(matchPlayers).values(
    earlyIds.map((userId) => ({
      matchId,
      userId,
      rsvp: "in" as const,
      isVerified: true,
    })),
  );

  // Everyone taps at once.
  const results = await Promise.all(
    racerIds.map((userId) =>
      setRsvp(db, { matchId, userId, requested: "in" }),
    ),
  );

  const lockers = results.filter(
    (r) => r.statusBefore !== "locked" && r.statusAfter === "locked",
  );
  const announcements = results.flatMap((r) =>
    r.effects.filter((e) => e.kind === "locked"),
  );

  expect(lockers).toHaveLength(1);
  expect(announcements).toHaveLength(1);

  // And the database agrees: locked, stamped once.
  const [finalRow] = await db.select().from(matches).where(eq(matches.id, matchId));
  expect(finalRow?.status).toBe("locked");
  expect(finalRow?.lockedAt).not.toBeNull();

  const lockEvents = await db
    .select()
    .from(events)
    .where(eq(events.matchId, matchId));
  expect(lockEvents.filter((e) => e.kind === "match.locked")).toHaveLength(1);
}, 60_000);
