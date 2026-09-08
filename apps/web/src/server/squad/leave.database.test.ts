import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, events, matchPlayers, matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "@campus-ball/shared/squad";

import { leaveSquad } from "./leave";
import { ApiError } from "../errors";

/**
 * The leave transaction, against real SQL.
 *
 * **This is what the pglite harness was built for.** The correctness here is entirely about
 * what a transaction does to several tables at once — a membership row disappears, a match
 * changes hands or is called off, events are written — and a hand-written fake `Db` cannot
 * tell you whether any of it actually held. `server/qstash/**` is the cautionary case: its
 * mocks agreed with every mistake for months.
 */
describe("leaveSquad against a real database", () => {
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
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user!.id,
      accountId: `google-${crypto.randomUUID()}`,
      providerId: "google",
    });
    return user!;
  }

  async function seedSquadWith(memberIds: string[], createdBy: string) {
    const [squad] = await harness.db.insert(squads).values({
      name: "Calvin Ballers",
      normalizedHandle: `calvin-${crypto.randomUUID().slice(0, 8)}`,
      createdBy,
    }).returning();
    await harness.db.insert(squadMembers).values(
      memberIds.map((userId) => ({ squadId: squad!.id, userId })),
    );
    return squad!;
  }

  async function seedMatch(squadId: string, hostId: string, players: { userId: string; rsvp: "in" | "out" }[]) {
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field", area: "Calvin University", lat: 42.93, lng: -85.58,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId,
      hostId,
      venueId: venue!.id,
      kickoffAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      durationMin: 90,
      minPlayers: 10,
      status: "filling",
    }).returning();
    if (players.length > 0) {
      await harness.db.insert(matchPlayers).values(players.map((player) => ({
        matchId: match!.id,
        userId: player.userId,
        rsvp: player.rsvp,
        source: "app" as const,
        isVerified: true,
      })));
    }
    return match!;
  }

  it("removes the membership", async () => {
    const leaver = await seedUser("Leaver");
    const squad = await seedSquadWith([leaver.id], leaver.id);

    await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    const rows = await harness.db.select().from(squadMembers).where(eq(squadMembers.squadId, squad.id));
    expect(rows).toEqual([]);
  });

  it("transfers squad ownership to the longest-standing remaining member", async () => {
    const owner = await seedUser("Owner");
    const first = await seedUser("First");
    const second = await seedUser("Second");
    const squad = await seedSquadWith([owner.id, first.id, second.id], owner.id);
    await harness.db.update(squadMembers)
      .set({ joinedAt: new Date("2026-01-01T00:00:00.000Z") })
      .where(and(eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, first.id)));
    await harness.db.update(squadMembers)
      .set({ joinedAt: new Date("2026-02-01T00:00:00.000Z") })
      .where(and(eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, second.id)));

    await leaveSquad(harness.db, { squadId: squad.id, userId: owner.id });

    const [after] = await harness.db.select().from(squads).where(eq(squads.id, squad.id));
    expect(after?.createdBy).toBe(first.id);
    expect(after?.archivedAt).toBeNull();
  });

  it("archives a squad when its last member leaves", async () => {
    const owner = await seedUser("Owner");
    const squad = await seedSquadWith([owner.id], owner.id);
    const now = new Date("2026-08-20T12:00:00.000Z");

    await leaveSquad(harness.db, { squadId: squad.id, userId: owner.id, now });

    const [after] = await harness.db.select().from(squads).where(eq(squads.id, squad.id));
    expect(after?.archivedAt).toEqual(now);
  });

  /**
   * The headline case: a hosted match finds a new host rather than dying with the leaver.
   */
  it("transfers a hosted match to a confirmed member who stays", async () => {
    const leaver = await seedUser("Leaver");
    const stayer = await seedUser("Stayer");
    const squad = await seedSquadWith([leaver.id, stayer.id], leaver.id);
    const match = await seedMatch(squad.id, leaver.id, [
      { userId: leaver.id, rsvp: "in" },
      { userId: stayer.id, rsvp: "in" },
    ]);

    const outcome = await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    expect(outcome.transferred).toEqual([
      { matchId: match.id, slug: match.slug, newHostName: "Stayer" },
    ]);
    expect(outcome.cancelled).toEqual([]);
    const [after] = await harness.db.select({ hostId: matches.hostId }).from(matches)
      .where(eq(matches.id, match.id));
    expect(after!.hostId).toBe(stayer.id);
  });

  /**
   * **The bug this whole file exists to catch.** `transferHostLocked` picks the most reliable
   * confirmed player and knows nothing about squads, so without the squad filter the match
   * would be handed to somebody outside it — who could not discover it and whom the members
   * could not remove.
   */
  it("never transfers to a confirmed player who is not in the squad", async () => {
    const leaver = await seedUser("Leaver");
    const outsider = await seedUser("Outsider");
    const squad = await seedSquadWith([leaver.id], leaver.id);
    const match = await seedMatch(squad.id, leaver.id, [
      { userId: leaver.id, rsvp: "in" },
      { userId: outsider.id, rsvp: "in" },
    ]);

    const outcome = await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    expect(outcome.transferred).toEqual([]);
    expect(outcome.cancelled.map((entry) => entry.matchId)).toEqual([match.id]);
    const [after] = await harness.db.select({ hostId: matches.hostId, status: matches.status })
      .from(matches).where(eq(matches.id, match.id));
    expect(after!.hostId).toBe(leaver.id);
    expect(after!.status).toBe("cancelled");
  });

  it("cancels with a human-readable reason when nobody is eligible", async () => {
    const leaver = await seedUser("Leaver");
    const squad = await seedSquadWith([leaver.id], leaver.id);
    const match = await seedMatch(squad.id, leaver.id, [{ userId: leaver.id, rsvp: "in" }]);

    const outcome = await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    expect(outcome.cancelled).toHaveLength(1);
    expect(outcome.cancelled[0]!.reason).toMatch(/host left the squad/i);
    const [after] = await harness.db.select({ status: matches.status, cancelledAt: matches.cancelledAt })
      .from(matches).where(eq(matches.id, match.id));
    expect(after!.status).toBe("cancelled");
    expect(after!.cancelledAt).not.toBeNull();
  });

  /**
   * A member who answered `out` is not a candidate — `transferHostLocked`'s `confirmedOnly`
   * rule. Handing the ball to somebody who said they are not coming is worse than cancelling.
   */
  it("does not transfer to a member who answered out", async () => {
    const leaver = await seedUser("Leaver");
    const declined = await seedUser("Declined");
    const squad = await seedSquadWith([leaver.id, declined.id], leaver.id);
    await seedMatch(squad.id, leaver.id, [
      { userId: leaver.id, rsvp: "in" },
      { userId: declined.id, rsvp: "out" },
    ]);

    const outcome = await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    expect(outcome.transferred).toEqual([]);
    expect(outcome.cancelled).toHaveLength(1);
  });

  /**
   * A played match is history. The brief is explicit that attendance and ratings never move
   * when membership changes, and a transfer or cancellation here would rewrite what happened.
   */
  it("leaves a finished match untouched", async () => {
    const leaver = await seedUser("Leaver");
    const stayer = await seedUser("Stayer");
    const squad = await seedSquadWith([leaver.id, stayer.id], leaver.id);
    const match = await seedMatch(squad.id, leaver.id, [
      { userId: leaver.id, rsvp: "in" },
      { userId: stayer.id, rsvp: "in" },
    ]);
    await harness.db.update(matches)
      .set({ kickoffAt: new Date(Date.now() - 24 * 60 * 60 * 1000), status: "completed" })
      .where(eq(matches.id, match.id));

    const outcome = await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    expect(outcome).toEqual({ transferred: [], cancelled: [] });
    const [after] = await harness.db.select({ hostId: matches.hostId }).from(matches)
      .where(eq(matches.id, match.id));
    expect(after!.hostId).toBe(leaver.id);
  });

  /** The leaver keeps what they joined — the brief requires their commitments not to vanish. */
  it("does not remove the leaver from any roster", async () => {
    const leaver = await seedUser("Leaver");
    const stayer = await seedUser("Stayer");
    const squad = await seedSquadWith([leaver.id, stayer.id], leaver.id);
    const match = await seedMatch(squad.id, stayer.id, [
      { userId: leaver.id, rsvp: "in" },
      { userId: stayer.id, rsvp: "in" },
    ]);

    await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    const rows = await harness.db.select().from(matchPlayers)
      .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, leaver.id)));
    expect(rows).toHaveLength(1);
  });

  it("records a squad.left event carrying what happened", async () => {
    const leaver = await seedUser("Leaver");
    const squad = await seedSquadWith([leaver.id], leaver.id);
    await seedMatch(squad.id, leaver.id, [{ userId: leaver.id, rsvp: "in" }]);

    await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    const [event] = await harness.db.select().from(events).where(eq(events.kind, "squad.left"));
    expect(event).toBeDefined();
    expect(event!.userId).toBe(leaver.id);
    expect(event!.matchId).toBeNull();
  });

  /**
   * **OG's finding on the ungated commit, pinned so it cannot come back.**
   *
   * `acceptsMatchActions` admits `live` — the server still takes an RSVP until
   * `matchEndsAt` — but `assertCancellationAllowed` refuses it, because calling a game off
   * while it is being played is not something a host may do. Before the fix, leaving with no
   * eligible member cancelled the match under the people playing it, while the same host
   * pressing cancel a second earlier was told they could not. The same rule in one path and
   * not another.
   */
  it("does not cancel a match that is being played", async () => {
    const leaver = await seedUser("Leaver");
    const squad = await seedSquadWith([leaver.id], leaver.id);
    const match = await seedMatch(squad.id, leaver.id, [{ userId: leaver.id, rsvp: "in" }]);
    // Kicked off thirty minutes ago and ninety minutes long: live, not finished.
    await harness.db.update(matches)
      .set({ kickoffAt: new Date(Date.now() - 30 * 60 * 1000) })
      .where(eq(matches.id, match.id));

    const outcome = await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    expect(outcome.cancelled).toEqual([]);
    const [after] = await harness.db.select({ status: matches.status, cancelledAt: matches.cancelledAt })
      .from(matches).where(eq(matches.id, match.id));
    expect(after!.status).not.toBe("cancelled");
    expect(after!.cancelledAt).toBeNull();
  });

  /** The membership still goes, even when the match it leaves behind cannot be resolved. */
  it("still removes the membership when a live match cannot be cancelled", async () => {
    const leaver = await seedUser("Leaver");
    const squad = await seedSquadWith([leaver.id], leaver.id);
    const match = await seedMatch(squad.id, leaver.id, [{ userId: leaver.id, rsvp: "in" }]);
    await harness.db.update(matches)
      .set({ kickoffAt: new Date(Date.now() - 30 * 60 * 1000) })
      .where(eq(matches.id, match.id));

    await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    const rows = await harness.db.select().from(squadMembers).where(eq(squadMembers.squadId, squad.id));
    expect(rows).toEqual([]);
  });

  it("refuses somebody who is not in the squad", async () => {
    const leaver = await seedUser("Leaver");
    const outsider = await seedUser("Outsider");
    const squad = await seedSquadWith([leaver.id], leaver.id);

    await expect(leaveSquad(harness.db, { squadId: squad.id, userId: outsider.id }))
      .rejects.toThrow(ApiError);
  });

  /**
   * The property a transaction exists for: a failure part-way through leaves nothing behind.
   * A membership removed while its matches kept a departed host would be the worst outcome
   * available — worse than either whole answer.
   */
  it("leaves nothing behind when the transaction fails", async () => {
    const leaver = await seedUser("Leaver");
    const squad = await seedSquadWith([leaver.id], leaver.id);

    await expect(
      leaveSquad(harness.db, { squadId: "00000000-0000-4000-8000-00000000dead", userId: leaver.id }),
    ).rejects.toThrow(ApiError);

    const rows = await harness.db.select().from(squadMembers).where(eq(squadMembers.squadId, squad.id));
    expect(rows).toHaveLength(1);
  });

  /**
   * **CV-67. Everybody is backfilled onto the legacy squad by migration 0001**, and
   * `visibleToViewer` admits a match by squad, roster or hosting — so leaving it hides every
   * match you are not personally on. On today's data, where one squad holds everyone, that
   * empties the home screen down to your own games.
   *
   * Unreachable until the squad surface shipped a way to leave anything, which is why the guard
   * lands with the control rather than after it.
   */
  it("lets a member leave the original squad now that joining is explicit", async () => {
    const leaver = await seedUser("Backfilled");
    const [legacy] = await harness.db.insert(squads).values({
      name: LEGACY_SQUAD_NAME,
      normalizedHandle: LEGACY_SQUAD_HANDLE,
      createdBy: leaver.id,
    }).returning();
    await harness.db.insert(squadMembers).values({ squadId: legacy!.id, userId: leaver.id });

    await expect(leaveSquad(harness.db, { squadId: legacy!.id, userId: leaver.id }))
      .resolves.toMatchObject({ transferred: [], cancelled: [] });

    const rows = await harness.db.select().from(squadMembers)
      .where(and(eq(squadMembers.squadId, legacy!.id), eq(squadMembers.userId, leaver.id)));
    expect(rows).toHaveLength(0);
  });

  /**
   * **Kept after the guard it was written for was removed**, because what it asserts is still
   * worth asserting: an ordinary squad that merely shares the legacy display name behaves like
   * any other squad. That is reachable — `createSquad` only rejects a *handle* collision, and
   * CV-45 records that the app name leaked into squad data in the first place.
   *
   * Its previous wording — *"the guard matches on the handle, so it must not catch…"* — described
   * a guard that no longer exists and read as current. Corrected 2026-08-31.
   */
  it("still lets somebody leave an ordinary squad named the same thing", async () => {
    const leaver = await seedUser("Namesake");
    const squad = await seedSquadWith([leaver.id], leaver.id);

    await leaveSquad(harness.db, { squadId: squad.id, userId: leaver.id });

    const rows = await harness.db.select().from(squadMembers)
      .where(and(eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, leaver.id)));
    expect(rows).toHaveLength(0);
  });
});
