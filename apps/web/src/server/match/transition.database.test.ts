import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { applyStatusTransition } from "./transition";
import type { LoadedMatch } from "./repository";

/**
 * `applyStatusTransition`'s writes, against real SQL — CV-38.
 *
 * `transition.test.ts` covers `planStatusTransition` across all 64 status pairs, and that is
 * the decision. **The four writes underneath it had no coverage at all**, which is the gap
 * this closes: a decision function cannot notice a `where` clause that is missing from the
 * statement acting on its answer.
 *
 * The tests below are chosen by blast radius rather than by line coverage. The first is the
 * one that matters — an unscoped conditional promotion would answer "I'm in if we hit 10" for
 * every match in the database at once, and every one of those people would be told the game is
 * on.
 */
describe("applyStatusTransition against a real database", () => {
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
    if (!user) throw new Error("seedUser inserted no row");
    return user;
  }

  /** A published match with one `in` member and one `conditional` member. */
  async function seedMatch(options: { lockedAt?: Date; teamMode?: "auto" | "none" } = {}) {
    const host = await seedUser("Host");
    const [squad] = await harness.db.insert(squads).values({
      name: "Temu Ballers",
      normalizedHandle: `temu-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    if (!squad) throw new Error("seed squad inserted no row");
    await harness.db.insert(squadMembers).values({ squadId: squad.id, userId: host.id });

    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field", area: "Calvin University", lat: 42.93, lng: -85.58,
    }).returning();
    if (!venue) throw new Error("seed venue inserted no row");

    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      durationMin: 90,
      minPlayers: 2,
      maxPlayers: 10,
      lockedAt: options.lockedAt ?? null,
      status: options.lockedAt ? "locked" : "filling",
      teamMode: options.teamMode ?? "none",
    }).returning();
    if (!match) throw new Error("seed match inserted no row");

    const firm = await seedUser("Firm");
    const maybe = await seedUser("Maybe");
    const rows = await harness.db.insert(matchPlayers).values([
      { matchId: match.id, userId: firm.id, rsvp: "in", source: "app", isVerified: true },
      { matchId: match.id, userId: maybe.id, rsvp: "conditional", source: "app", isVerified: true },
    ]).returning();

    return { match, rows, firm, maybe };
  }

  /**
   * The re-read the writer takes its snapshot from. Only the fields `applyStatusTransition`
   * touches are populated: it filters `players` by `countsAsConfirmed` and reads nothing else.
   */
  function loaded(rows: { id: string; userId: string | null }[]): LoadedMatch {
    return {
      facts: {} as LoadedMatch["facts"],
      players: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        rsvp: "in" as const,
        isVerified: true,
        rsvpAt: new Date(),
      })) as LoadedMatch["players"],
      roles: [],
    };
  }

  it("promotes conditional players in THIS match and no other", async () => {
    /**
     * The catastrophic case, and the reason this file exists. The promotion is
     * `update(matchPlayers).set({ rsvp: "in" }).where(matchId AND rsvp = conditional)`. Drop
     * the `matchId` clause and every conditional answer in the database becomes a firm one —
     * every one of those people told the game is on, for matches that never locked.
     *
     * `planStatusTransition` cannot see this: it returns `{ lock: ... }` either way.
     */
    const target = await seedMatch();
    const bystander = await seedMatch();
    const now = new Date();

    await applyStatusTransition(harness.db, {
      matchId: target.match.id,
      statusBefore: "filling",
      lockedAtBefore: null,
      statusAfter: "locked",
      after: loaded(target.rows),
      now,
    });

    const [promoted] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.userId, target.maybe.id));
    expect(promoted?.rsvp).toBe("in");

    const [untouched] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.userId, bystander.maybe.id));
    expect(untouched?.rsvp).toBe("conditional");
  });

  it("does not rewrite lockedAt when a locked match transitions again", async () => {
    /**
     * `lockedAtBefore ?? now` — the argument's own docblock says "so a recovery does not
     * rewrite history". It matters beyond tidiness: `adjudicateNoShows` returns early on a
     * null `lockedAt` and the drop-out cutoff is measured from kickoff, but the lock time is
     * what a reader is told, and a recovery silently restamping it would move the moment the
     * squad was told the ball was on.
     */
    const original = new Date(Date.now() - 60 * 60 * 1000);
    const seeded = await seedMatch({ lockedAt: original });

    await applyStatusTransition(harness.db, {
      matchId: seeded.match.id,
      statusBefore: "at_risk",
      lockedAtBefore: original,
      statusAfter: "locked",
      after: loaded(seeded.rows),
      now: new Date(),
    });

    const [row] = await harness.db.select().from(matches).where(eq(matches.id, seeded.match.id));
    expect(row?.lockedAt?.getTime()).toBe(original.getTime());
  });

  it("records the lock snapshot as roster row ids, not user ids", async () => {
    /**
     * The distinction the writer's own docblock insists on: the snapshot holds
     * `matchPlayers.id`, and `selectNoShowCandidates` compares against the same. Store user
     * ids instead and every id in the snapshot matches nothing at adjudication — so either
     * nobody is marked, or the wrong people are.
     *
     * Asserted as "is a roster id AND is not a user id", because a match on shape alone would
     * pass on both: they are all uuids.
     */
    const seeded = await seedMatch();

    await applyStatusTransition(harness.db, {
      matchId: seeded.match.id,
      statusBefore: "filling",
      lockedAtBefore: null,
      statusAfter: "locked",
      after: loaded(seeded.rows),
      now: new Date(),
    });

    const [locked] = await harness.db.select().from(events)
      .where(and(eq(events.matchId, seeded.match.id), eq(events.kind, "match.locked")));
    const snapshot = (locked?.payload as { confirmedPlayerIds: string[] }).confirmedPlayerIds;

    const rosterIds = seeded.rows.map((row) => row.id);
    const userIds = [seeded.firm.id, seeded.maybe.id];
    expect([...snapshot].sort()).toEqual([...rosterIds].sort());
    expect(snapshot.some((id) => userIds.includes(id))).toBe(false);
  });

  it("atomically generates a balanced lineup when an auto match locks", async () => {
    const seeded = await seedMatch({ teamMode: "auto" });
    const now = new Date();

    await harness.db.transaction((tx) => applyStatusTransition(tx, {
      matchId: seeded.match.id,
      statusBefore: "filling",
      lockedAtBefore: null,
      statusAfter: "locked",
      after: loaded(seeded.rows),
      now,
    }));

    const [match] = await harness.db.select().from(matches).where(eq(matches.id, seeded.match.id));
    const assigned = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, seeded.match.id));
    const generated = await harness.db.select().from(events).where(and(
      eq(events.matchId, seeded.match.id),
      eq(events.kind, "lineup.generated"),
    ));

    expect(match).toMatchObject({
      status: "locked",
      teamMode: "auto",
      lineupRevision: 1,
      lineupGeneratedAt: now,
    });
    expect(assigned.every((player) => player.team !== null && player.lineupPosition !== null))
      .toBe(true);
    expect(generated).toHaveLength(1);
  });

  it("does not generate a lineup when a none match locks", async () => {
    const seeded = await seedMatch({ teamMode: "none" });

    await harness.db.transaction((tx) => applyStatusTransition(tx, {
      matchId: seeded.match.id,
      statusBefore: "filling",
      lockedAtBefore: null,
      statusAfter: "locked",
      after: loaded(seeded.rows),
      now: new Date(),
    }));

    const [match] = await harness.db.select().from(matches).where(eq(matches.id, seeded.match.id));
    expect(match).toMatchObject({ teamMode: "none", lineupRevision: 0, lineupGeneratedAt: null });
  });

  it("leaves lockedAt alone on a transition that is not a lock", async () => {
    // The else branch writes status only. Setting lockedAt here would make a match that never
    // locked look like one that did, which is what adjudication keys on.
    const seeded = await seedMatch();

    await applyStatusTransition(harness.db, {
      matchId: seeded.match.id,
      statusBefore: "filling",
      lockedAtBefore: null,
      statusAfter: "cancelled",
      after: loaded(seeded.rows),
      now: new Date(),
    });

    const [row] = await harness.db.select().from(matches).where(eq(matches.id, seeded.match.id));
    expect(row?.status).toBe("cancelled");
    expect(row?.lockedAt).toBeNull();
  });

  it("announces at_risk on the way in, and not again while it stays there", async () => {
    const seeded = await seedMatch({ lockedAt: new Date(Date.now() - 60 * 60 * 1000) });

    await applyStatusTransition(harness.db, {
      matchId: seeded.match.id,
      statusBefore: "locked",
      lockedAtBefore: new Date(),
      statusAfter: "at_risk",
      after: loaded(seeded.rows),
      now: new Date(),
    });
    await applyStatusTransition(harness.db, {
      matchId: seeded.match.id,
      statusBefore: "at_risk",
      lockedAtBefore: new Date(),
      statusAfter: "at_risk",
      after: loaded(seeded.rows),
      now: new Date(),
    });

    const announcements = await harness.db.select().from(events)
      .where(and(eq(events.matchId, seeded.match.id), eq(events.kind, "match.at_risk")));
    // Twice would mean the squad is told the ball is in trouble on every recompute while
    // nothing about its trouble changed.
    expect(announcements).toHaveLength(1);
  });
});
