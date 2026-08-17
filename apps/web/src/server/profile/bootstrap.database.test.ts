import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { profiles, squadMembers, squads, users } from "@campus-ball/db";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "@campus-ball/shared/squad";
import type { BetterAuthOptions } from "better-auth";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { profileAwareDrizzleAdapter } from "./bootstrap";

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
    return squad!;
  }

  it("creates the user, profile, and legacy membership in the adapter transaction", async () => {
    const squad = await seedLegacySquad();
    const userId = crypto.randomUUID();
    const adapter = profileAwareDrizzleAdapter(harness.db)({} as BetterAuthOptions);

    await adapter.create({
      model: "user",
      data: {
        id: userId,
        name: " New Player ",
        email: `new-${crypto.randomUUID()}@example.com`,
        emailVerified: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      forceAllowId: true,
    });

    await expect(harness.db.select().from(profiles).where(eq(profiles.userId, userId)))
      .resolves.toMatchObject([{ userId, displayName: "New Player" }]);
    await expect(harness.db.select().from(squadMembers).where(eq(squadMembers.userId, userId)))
      .resolves.toMatchObject([{ squadId: squad.id, userId }]);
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
