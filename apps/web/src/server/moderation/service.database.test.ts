import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, matches, moderationReports, profiles, squads, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  assertActiveAccount,
  assertDirectInteractionAllowed,
  blockUser,
  createModerationReport,
  listModerationReports,
  listUserBlocks,
  setSquadSuspension,
  setUserSuspension,
  unblockUser,
  updateModerationReport,
} from "./service";

describe("Gate 2 moderation against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    vi.unstubAllEnvs();
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => harness?.close());

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!user) throw new Error("User insert returned no row");
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: crypto.randomUUID(),
      providerId: "google",
    });
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  it("stores user and squad reports with exactly one server-validated target", async () => {
    const reporter = await seedUser("Reporter");
    const subject = await seedUser("Subject");
    const [squad] = await harness.db.insert(squads).values({
      name: "Reported FC",
      normalizedHandle: "reported-fc",
      createdBy: subject.id,
    }).returning();
    if (!squad) throw new Error("Squad insert returned no row");

    const userReport = await createModerationReport(harness.db, {
      reporterId: reporter.id,
      input: { targetType: "user", targetId: subject.id, category: "harassment", details: "Repeated abuse" },
    });
    const squadReport = await createModerationReport(harness.db, {
      reporterId: reporter.id,
      input: { targetType: "squad", targetId: squad.id, category: "abusive_content" },
    });

    expect(userReport).toMatchObject({
      reporterId: reporter.id, targetType: "user", targetId: subject.id, targetLabel: "Subject",
    });
    expect(squadReport).toMatchObject({
      reporterId: reporter.id, targetType: "squad", targetId: squad.id, targetLabel: "Reported FC",
    });
    await expect(harness.db.insert(moderationReports).values({
      reporterId: reporter.id,
      targetUserId: subject.id,
      targetSquadId: squad.id,
      targetLabel: "Invalid double target",
      category: "other",
    })).rejects.toThrow();
  });

  it("stores an idempotent match report with a server-composed evidence label", async () => {
    const reporter = await seedUser("Reporter");
    const host = await seedUser("Host");
    const [squad] = await harness.db.insert(squads).values({
      name: "Home FC", normalizedHandle: "home-fc", createdBy: host.id,
    }).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field", area: "Calvin", lat: 42.9, lng: -85.6,
    }).returning();
    if (!squad || !venue) throw new Error("Match target seed failed");
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
      squadId: squad.id, hostId: host.id, venueId: venue.id,
      kickoffAt: new Date("2030-01-01T20:00:00.000Z"), minPlayers: 4,
      status: "filling", title: "Friday under the lights",
    }).returning();
    if (!match) throw new Error("Match target insert failed");

    const input = { targetType: "match" as const, targetId: match.id, category: "abusive_content" as const };
    const first = await createModerationReport(harness.db, { reporterId: reporter.id, input });
    const second = await createModerationReport(harness.db, { reporterId: reporter.id, input });

    expect(second.id).toBe(first.id);
    expect(first).toMatchObject({
      targetType: "match", targetId: match.id, targetLabel: "Friday under the lights",
    });
    const [stored] = await harness.db.select().from(moderationReports).where(eq(moderationReports.id, first.id));
    expect(stored).toMatchObject({ targetUserId: null, targetSquadId: null, targetMatchId: match.id });
  });

  it("stores an idempotent venue report against the venue target column", async () => {
    const reporter = await seedUser("Reporter");
    const [venue] = await harness.db.insert(venues).values({
      name: "Reported Pitch", area: "Grand Rapids", lat: 42.9, lng: -85.6,
    }).returning();
    if (!venue) throw new Error("Venue target seed failed");
    const input = { targetType: "venue" as const, targetId: venue.id, category: "other" as const };

    const first = await createModerationReport(harness.db, { reporterId: reporter.id, input });
    const second = await createModerationReport(harness.db, { reporterId: reporter.id, input });

    expect(second.id).toBe(first.id);
    expect(first).toMatchObject({ targetType: "venue", targetId: venue.id, targetLabel: "Reported Pitch" });
    const [stored] = await harness.db.select().from(moderationReports)
      .where(eq(moderationReports.id, first.id));
    expect(stored).toMatchObject({
      targetUserId: null, targetSquadId: null, targetMatchId: null, targetVenueId: venue.id,
    });
  });

  it("is idempotent for one open category and refuses self or missing targets", async () => {
    const reporter = await seedUser("Reporter");
    const subject = await seedUser("Subject");
    const input = { targetType: "user" as const, targetId: subject.id, category: "spam" as const };

    const first = await createModerationReport(harness.db, { reporterId: reporter.id, input });
    const second = await createModerationReport(harness.db, { reporterId: reporter.id, input });
    expect(second.id).toBe(first.id);
    await expect(createModerationReport(harness.db, {
      reporterId: reporter.id,
      input: { ...input, targetId: reporter.id },
    })).rejects.toMatchObject({ code: "validation_failed" });
    await expect(createModerationReport(harness.db, {
      reporterId: reporter.id,
      input: { ...input, targetId: crypto.randomUUID() },
    })).rejects.toMatchObject({ code: "not_found" });
  });

  it("makes blocks directional to store but symmetric for discovery and direct interaction", async () => {
    const blocker = await seedUser("Blocker");
    const subject = await seedUser("Subject");

    const first = await blockUser(harness.db, { blockerId: blocker.id, blockedUserId: subject.id });
    const second = await blockUser(harness.db, { blockerId: blocker.id, blockedUserId: subject.id });
    expect(second).toEqual(first);
    expect(first).toMatchObject({ blockedUserId: subject.id, displayName: "Subject" });
    await expect(listUserBlocks(harness.db, blocker.id)).resolves.toEqual([first]);
    await harness.db.update(profiles).set({ displayName: "Renamed Subject" })
      .where(eq(profiles.userId, subject.id));
    await expect(listUserBlocks(harness.db, blocker.id)).resolves.toEqual([{
      ...first,
      displayName: "Renamed Subject",
    }]);
    await expect(assertDirectInteractionAllowed(harness.db, subject.id, blocker.id))
      .rejects.toMatchObject({ code: "forbidden" });

    await unblockUser(harness.db, { blockerId: blocker.id, blockedUserId: subject.id });
    await expect(assertDirectInteractionAllowed(harness.db, subject.id, blocker.id)).resolves.toBeUndefined();
  });

  it("takes operator identity only from the configured allowlist and records review ownership", async () => {
    const reporter = await seedUser("Reporter");
    const subject = await seedUser("Subject");
    const operator = await seedUser("Operator");
    const report = await createModerationReport(harness.db, {
      reporterId: reporter.id,
      input: { targetType: "user", targetId: subject.id, category: "other" },
    });

    await expect(listModerationReports(harness.db, reporter.id))
      .rejects.toMatchObject({ code: "forbidden" });
    vi.stubEnv("MODERATION_OPERATOR_USER_IDS", operator.id);
    await expect(listModerationReports(harness.db, operator.id)).resolves.toHaveLength(1);
    const reviewed = await updateModerationReport(harness.db, {
      operatorId: operator.id,
      reportId: report.id,
      input: { status: "resolved", resolutionNote: "Action taken" },
    });
    expect(reviewed).toMatchObject({ status: "resolved", reviewedBy: operator.id });
  });

  it("enforces and reverses operator suspensions without deleting audit state", async () => {
    const operator = await seedUser("Operator");
    const subject = await seedUser("Subject");
    const [squad] = await harness.db.insert(squads).values({
      name: "Subject FC",
      normalizedHandle: "subject-fc",
      createdBy: subject.id,
    }).returning();
    if (!squad) throw new Error("Squad insert returned no row");
    vi.stubEnv("MODERATION_OPERATOR_USER_IDS", operator.id);

    await setUserSuspension(harness.db, {
      operatorId: operator.id,
      userId: subject.id,
      input: { suspended: true, reason: "Confirmed abuse" },
    });
    await expect(assertActiveAccount(harness.db, subject.id)).rejects.toMatchObject({ code: "forbidden" });
    await setUserSuspension(harness.db, {
      operatorId: operator.id,
      userId: subject.id,
      input: { suspended: false },
    });
    await expect(assertActiveAccount(harness.db, subject.id)).resolves.toBeUndefined();

    await setSquadSuspension(harness.db, {
      operatorId: operator.id,
      squadId: squad.id,
      input: { suspended: true, reason: "Abusive identity" },
    });
    const [stored] = await harness.db.select().from(squads);
    expect(stored).toMatchObject({ suspendedAt: expect.any(Date), suspensionReason: "Abusive identity" });
  });

  it("rejects an in-flight session after its durable account identity is deleted", async () => {
    const subject = await seedUser("Deleted player");

    // Account deletion retains the anonymised profile as an audit tombstone. A request can
    // have read its Better Auth session immediately before deletion committed, so this gate
    // must not treat the retained profile alone as a live account.
    await harness.db.delete(accounts).where(eq(accounts.userId, subject.id));

    await expect(assertActiveAccount(harness.db, subject.id))
      .rejects.toMatchObject({ code: "not_found" });
  });
});
