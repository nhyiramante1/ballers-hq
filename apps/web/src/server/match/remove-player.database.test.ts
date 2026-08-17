import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { removePlayer } from "./remove-player";

/**
 * The `removePlayer` transaction, against real SQL — the half `remove-player.test.ts` does
 * not reach.
 *
 * That file tests `decideRemovePlayer`, which is a pure function over three fields. **The
 * transaction beneath it had no coverage at all**, and the finding this file closes lived in
 * it: the freed place was never offered to the waitlist. A decision function cannot notice a
 * missing call in the writer that consults it.
 */
describe("removePlayer against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase().replace(/\W/g, "")}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    return user!;
  }

  /**
   * A match at its cap, with `filled` confirmed members and one waitlisted member who has
   * been waiting — plus one `host_added` row, which is the only kind this route can remove.
   */
  async function seedFullMatch(options: {
    minPlayers: number;
    maxPlayers: number;
    /**
     * **`at_risk` is unreachable without this**, which is the whole point of it being an
     * option rather than a default. The status means "was on, now isn't", so it is derived
     * from `lockedAt` being set — a match that never locked simply falls back to `filling`,
     * and a test asserting no at-risk event against one asserts something that could not
     * have happened. My first version of the ordering test below did exactly that and passed
     * under the mutation it was written to catch.
     */
    lockedAt?: Date;
  }) {
    const host = await seedUser("Host");
    const [squad] = await harness.db.insert(squads).values({
      name: "Calvin Ballers",
      normalizedHandle: `calvin-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    await harness.db.insert(squadMembers).values({ squadId: squad!.id, userId: host.id });
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field", area: "Calvin University", lat: 42.93, lng: -85.58,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: squad!.id,
      hostId: host.id,
      venueId: venue!.id,
      kickoffAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      durationMin: 90,
      minPlayers: options.minPlayers,
      maxPlayers: options.maxPlayers,
      lockedAt: options.lockedAt ?? null,
      status: options.lockedAt ? "locked" : "filling",
    }).returning();

    // Confirmed members, one short of the cap; the `host_added` row below fills it.
    const confirmed = [];
    for (let index = 0; index < options.maxPlayers - 1; index += 1) {
      const member = await seedUser(`Member${index}`);
      confirmed.push(member);
    }
    if (confirmed.length > 0) {
      await harness.db.insert(matchPlayers).values(confirmed.map((member) => ({
        matchId: match!.id,
        userId: member.id,
        rsvp: "in" as const,
        source: "app" as const,
        isVerified: true,
      })));
    }

    const [added] = await harness.db.insert(matchPlayers).values({
      matchId: match!.id,
      userId: null,
      guestName: "Kwame Boateng",
      rsvp: "in",
      source: "host_added",
      isVerified: true,
    }).returning();

    // Waitlisted after the cap was reached, which is the state promotion exists for.
    const waiting = await seedUser("Waiting");
    const [waitlisted] = await harness.db.insert(matchPlayers).values({
      matchId: match!.id,
      userId: waiting.id,
      rsvp: "waitlist",
      source: "app",
      isVerified: true,
    }).returning();

    return { host, match: match!, added: added!, waitlisted: waitlisted! };
  }

  it("removes the row the host added", async () => {
    const { host, match, added } = await seedFullMatch({ minPlayers: 4, maxPlayers: 6 });

    await removePlayer(harness.db, { matchId: match.id, playerId: added.id, hostId: host.id });

    const [row] = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, added.id));
    expect(row).toBeUndefined();
  });

  /**
   * The finding this file closes. `setRsvp` offers a freed place to the waitlist; this route
   * shipped without doing so, which left the place empty until the next unrelated RSVP
   * happened to trigger a promotion.
   */
  it("offers the freed place to the waitlist, as setRsvp does", async () => {
    const { host, match, added, waitlisted } = await seedFullMatch({ minPlayers: 4, maxPlayers: 6 });

    await removePlayer(harness.db, { matchId: match.id, playerId: added.id, hostId: host.id });

    const [row] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, waitlisted.id));
    expect(row?.rsvp).toBe("in");
  });

  /**
   * The ordering, asserted as behaviour rather than trusted from the code.
   *
   * A locked match at its cap that loses one confirmed player and promotes one waitlisted
   * player has the confirmed count it started with. Promoting *after* the status was derived
   * would see the momentary gap, drop the match to `at_risk` and write that transition —
   * telling the squad a ball is in trouble because the host corrected a typo.
   */
  it("does not record an at-risk transition when the waitlist refills the place", async () => {
    const { host, match, added } = await seedFullMatch({
      minPlayers: 6,
      maxPlayers: 6,
      lockedAt: new Date(),
    });

    await removePlayer(harness.db, { matchId: match.id, playerId: added.id, hostId: host.id });

    const rows = await harness.db.select().from(events).where(eq(events.matchId, match.id));
    expect(rows.map((row) => row.kind)).not.toContain("match.at_risk");
    // The removal itself is still recorded; silence here would mean the wrong thing passed.
    expect(rows.map((row) => row.kind)).toContain("player.host_removed");
  });

  it("leaves the place empty when nobody is waiting", async () => {
    const { host, match, added, waitlisted } = await seedFullMatch({ minPlayers: 4, maxPlayers: 6 });
    await harness.db.delete(matchPlayers).where(eq(matchPlayers.id, waitlisted.id));

    await removePlayer(harness.db, { matchId: match.id, playerId: added.id, hostId: host.id });

    const rows = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
    expect(rows.every((row) => row.rsvp !== "waitlist")).toBe(true);
    expect(rows.filter((row) => row.rsvp === "in")).toHaveLength(5);
  });
});
