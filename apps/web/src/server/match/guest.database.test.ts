import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matchRoles, matches, profiles, squadMembers, squads, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { getPublicMatch, rejectGuest, tapInAsGuest } from "./guest";
import { createMatchService } from "./service";

describe("guest request truthfulness against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedMatch() {
    const [host] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Host Account Name",
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    await harness.db.insert(profiles).values({ userId: host!.id, displayName: "Host Display Name" });
    const [squad] = await harness.db.insert(squads).values({
      name: "Guest Flow Squad",
      normalizedHandle: `guest-flow-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host!.id,
    }).returning();
    await harness.db.insert(squadMembers).values({ squadId: squad!.id, userId: host!.id });
    const [venue] = await harness.db.insert(venues).values({
      name: "Guest Flow Field",
      area: "Test",
      lat: 42.93,
      lng: -85.58,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: `guest-${crypto.randomUUID().slice(0, 10)}`,
      squadId: squad!.id,
      hostId: host!.id,
      venueId: venue!.id,
      kickoffAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      minPlayers: 6,
      maxPlayers: 14,
      status: "filling",
    }).returning();
    return { host: host!, squad: squad!, match: match! };
  }

  async function addMemberToMatch(
    matchId: string,
    name: string,
    visibility: "public" | "private",
  ) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    }).returning();
    if (!user) throw new Error("failed to seed public-match member");
    await harness.db.insert(profiles).values({
      userId: user.id,
      displayName: name,
      nickname: "Ace",
      snapHandle: "secret-snap",
      visibility,
    });
    await harness.db.insert(matchPlayers).values({ matchId, userId: user.id, rsvp: "in" });
    return user;
  }

  it("preserves the entered tap-in name through the authenticated match read", async () => {
    const { host, match } = await seedMatch();

    const publicMatch = await tapInAsGuest(harness.db, match.slug, {
      name: "  Device Guest Name  ",
      jerseyNo: 11,
      preferredPosition: "fwd",
    });
    const detail = await createMatchService(harness.db).get(match.id, host.id);
    const guest = detail.players.find((player) => player.source === "web_guest");

    expect(guest).toMatchObject({
      displayName: "Device Guest Name",
      isVerified: false,
      userId: null,
      jerseyNo: 11,
      preferredPositions: ["fwd"],
    });
    expect(publicMatch.players.find((player) => player.displayName === "Device Guest Name"))
      .toMatchObject({ jerseyNo: 11, preferredPosition: "fwd" });
    expect(detail.counts.guestsPending).toBe(1);
  });

  it("keeps name as the only required field and stores absent metadata as null", async () => {
    const { match } = await seedMatch();
    await tapInAsGuest(harness.db, match.slug, { name: "Name Only Guest" });

    const [row] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, match.id));
    expect(row).toMatchObject({
      guestName: "Name Only Guest",
      guestSnap: null,
      guestJerseyNo: null,
      guestPreferredPosition: null,
    });
  });

  it("lets the host reject only the pending request and records the decision", async () => {
    const { host, match } = await seedMatch();
    await tapInAsGuest(harness.db, match.slug, {
      name: "Declined Guest",
      snapHandle: "declinedguest",
    });
    const [guest] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.matchId, match.id));
    if (!guest) throw new Error("Tap-in did not create a guest row");

    await rejectGuest(harness.db, { matchId: match.id, playerId: guest.id, hostId: host.id });

    const [remaining] = await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, guest.id));
    const recorded = await harness.db.select().from(events).where(eq(events.matchId, match.id));
    expect(remaining).toBeUndefined();
    expect(recorded.map((event) => event.kind)).toContain("guest.rejected");
  });

  it("shows a private member's first name without Snapchat to strangers and unrelated users", async () => {
    const { match } = await seedMatch();
    const member = await addMemberToMatch(match.id, "Private Person", "private");
    await harness.db.insert(matchRoles).values({
      matchId: match.id,
      kind: "ball",
      isRequired: false,
      claimedBy: member.id,
    });
    const [unrelated] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Unrelated",
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    }).returning();
    if (!unrelated) throw new Error("failed to seed unrelated viewer");
    await harness.db.insert(profiles).values({ userId: unrelated.id, displayName: "Unrelated" });

    for (const viewerId of [null, unrelated.id]) {
      const row = (await getPublicMatch(harness.db, match.slug, viewerId)).players
        .find((player) => player.displayName === "Private");
      expect(row).toMatchObject({ displayName: "Private", snapHandle: null });
      expect(row?.displayName).not.toBe("Ace");
      expect((await getPublicMatch(harness.db, match.slug, viewerId)).roles[0]?.claimedByName)
        .toBe("Private");
    }
    expect(member.id).toBeDefined();
  });

  it("shows a private member's full football identity to an active squadmate", async () => {
    const { match, squad } = await seedMatch();
    const member = await addMemberToMatch(match.id, "Private Person", "private");
    const squadmate = await addMemberToMatch(match.id, "Squad Mate", "public");
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: member.id },
      { squadId: squad.id, userId: squadmate.id },
    ]);
    await harness.db.insert(matchRoles).values({
      matchId: match.id,
      kind: "ball",
      isRequired: false,
      claimedBy: member.id,
    });

    const row = (await getPublicMatch(harness.db, match.slug, squadmate.id)).players
      .find((player) => player.snapHandle === "secret-snap");
    expect(row).toMatchObject({ displayName: "Ace", snapHandle: "secret-snap" });
    expect((await getPublicMatch(harness.db, match.slug, squadmate.id)).roles[0]?.claimedByName)
      .toBe("Ace");
  });

  it("keeps a public member's full identity visible to a stranger", async () => {
    const { match } = await seedMatch();
    await addMemberToMatch(match.id, "Public Person", "public");

    const row = (await getPublicMatch(harness.db, match.slug)).players
      .find((player) => player.snapHandle === "secret-snap");
    expect(row).toMatchObject({ displayName: "Ace", snapHandle: "secret-snap" });
  });

  it("does not let an archived shared squad reveal a private match identity", async () => {
    const { match } = await seedMatch();
    const member = await addMemberToMatch(match.id, "Private Person", "private");
    const viewer = await addMemberToMatch(match.id, "Former Mate", "public");
    const [archived] = await harness.db.insert(squads).values({
      name: "Old Squad",
      normalizedHandle: `old-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: member.id,
      archivedAt: new Date(),
    }).returning();
    if (!archived) throw new Error("failed to seed archived squad");
    await harness.db.insert(squadMembers).values([
      { squadId: archived.id, userId: member.id },
      { squadId: archived.id, userId: viewer.id },
    ]);

    const row = (await getPublicMatch(harness.db, match.slug, viewer.id)).players
      .find((player) => player.displayName === "Private");
    expect(row).toMatchObject({ displayName: "Private", snapHandle: null });
  });
});
