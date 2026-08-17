import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  matchPlayers,
  matches,
  profiles,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "@campus-ball/shared/squad";
import type { BetterAuthOptions } from "better-auth";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { profileAwareDrizzleAdapter } from "./bootstrap";
import { createMatchService } from "../match/service";

describe("Better Auth application bootstrap against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedLegacySquad() {
    const [owner] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Owner",
      email: `owner-${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    }).returning();
    const [squad] = await harness.db.insert(squads).values({
      name: LEGACY_SQUAD_NAME,
      normalizedHandle: LEGACY_SQUAD_HANDLE,
      createdBy: owner!.id,
    }).returning();
    return { owner: owner!, squad: squad! };
  }

  async function seedLegacyMatch(squadId: string, hostId: string) {
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field",
      area: "Calvin University",
      lat: 42.93,
      lng: -85.58,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId,
      hostId,
      venueId: venue!.id,
      kickoffAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      durationMin: 90,
      minPlayers: 4,
      status: "filling",
    }).returning();
    await harness.db.insert(matchPlayers).values({
      matchId: match!.id,
      userId: hostId,
      rsvp: "in",
      source: "app",
      isVerified: true,
    });
    return match!;
  }

  async function createNewAccount(name = "New Player") {
    const userId = crypto.randomUUID();
    const adapter = profileAwareDrizzleAdapter(harness.db)({} as BetterAuthOptions);

    await adapter.create({
      model: "user",
      data: {
        id: userId,
        name: ` ${name} `,
        email: `new-${crypto.randomUUID()}@example.com`,
        emailVerified: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      forceAllowId: true,
    });
    return userId;
  }

  it("creates the profile and legacy membership in the adapter transaction", async () => {
    const { squad } = await seedLegacySquad();
    const userId = await createNewAccount();

    await expect(harness.db.select().from(profiles).where(eq(profiles.userId, userId)))
      .resolves.toMatchObject([{ userId, displayName: "New Player" }]);
    await expect(harness.db.select().from(squadMembers).where(eq(squadMembers.userId, userId)))
      .resolves.toMatchObject([{ squadId: squad.id, userId }]);
  });

  it("lets a brand-new account list a legacy match immediately", async () => {
    const { owner, squad } = await seedLegacySquad();
    const match = await seedLegacyMatch(squad.id, owner.id);
    const userId = await createNewAccount();

    await expect(createMatchService(harness.db).list(userId)).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: match.id })]),
    );
  });

  it("lets a brand-new account open a legacy match by shared slug immediately", async () => {
    const { owner, squad } = await seedLegacySquad();
    const match = await seedLegacyMatch(squad.id, owner.id);
    const userId = await createNewAccount();

    await expect(createMatchService(harness.db).getBySlug(match.slug, userId))
      .resolves.toMatchObject({ id: match.id });
  });

  it("rolls the profile back when the required legacy squad is missing", async () => {
    const userId = crypto.randomUUID();
    const adapter = profileAwareDrizzleAdapter(harness.db)({} as BetterAuthOptions);

    await expect(adapter.create({
      model: "user",
      data: {
        id: userId,
        name: "No Squad",
        email: `no-squad-${crypto.randomUUID()}@example.com`,
        emailVerified: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      forceAllowId: true,
    })).rejects.toMatchObject({ code: "internal_error" });

    await expect(harness.db.select().from(users).where(eq(users.id, userId))).resolves.toEqual([]);
    await expect(harness.db.select().from(profiles).where(eq(profiles.userId, userId)))
      .resolves.toEqual([]);
  });
});
