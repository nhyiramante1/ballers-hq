import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, squads, users } from "@campus-ball/db";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "@campus-ball/shared/squad";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { legacySquadId } from "./service";

/**
 * `legacySquadId` directly, rather than through `ensureLegacySquadMembership` — deliberately.
 * `bootstrap.ts` imports `./membership`, which imports the moderation name-filter, which
 * imports `bad-words`, a declared but not-installed dependency in this environment (a stale
 * `node_modules`, not a defect in this branch — confirmed by the same failure on unmodified
 * `main`). `service.ts` imports none of that: `@campus-ball/db`, `@campus-ball/shared/squad`,
 * `drizzle-orm`, `../errors`, and `@/lib/env`, plus a type-only import of `DbLike` that is
 * erased at compile time. Testing the function this row actually changed, directly, gets real
 * execution against a real database rather than a claim resting on a typecheck alone.
 */
describe("legacySquadId against a real database — CV-109", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedLegacySquad(handle: string = LEGACY_SQUAD_HANDLE) {
    const [owner] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Owner",
      email: `owner-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: owner!.id,
      accountId: `google-${crypto.randomUUID()}`,
      providerId: "google",
    });
    const [squad] = await harness.db.insert(squads).values({
      name: LEGACY_SQUAD_NAME,
      normalizedHandle: handle,
      createdBy: owner!.id,
    }).returning();
    return squad!;
  }

  it("resolves by handle when BOOTSTRAP_SQUAD_ID is unset — the existing behaviour, unchanged", async () => {
    const squad = await seedLegacySquad();

    await expect(legacySquadId(harness.db)).resolves.toBe(squad.id);
  });

  it("throws when nothing matches the handle and no override is set — the pre-existing failure, reproduced", async () => {
    await seedLegacySquad("some-other-handle");

    await expect(legacySquadId(harness.db)).rejects.toMatchObject({ code: "internal_error" });
  });

  /**
   * The exact production incident: the anchor squad's handle no longer matches
   * `LEGACY_SQUAD_HANDLE`, because renaming it to reflect the app's real current name is
   * precisely what CV-45 needed and precisely what breaks the handle lookup.
   */
  it("resolves by id when BOOTSTRAP_SQUAD_ID is set, even after the handle has changed", async () => {
    const squad = await seedLegacySquad("renamed-squad");

    try {
      vi.stubEnv("BOOTSTRAP_SQUAD_ID", squad.id);
      await expect(legacySquadId(harness.db)).resolves.toBe(squad.id);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("does not fall back to the handle lookup when BOOTSTRAP_SQUAD_ID names no real row", async () => {
    await seedLegacySquad();

    try {
      vi.stubEnv("BOOTSTRAP_SQUAD_ID", crypto.randomUUID());
      await expect(legacySquadId(harness.db)).rejects.toMatchObject({ code: "internal_error" });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("ignores a different squad that happens to still hold the legacy handle, once an id is set", async () => {
    const anchor = await seedLegacySquad("renamed-squad");
    // A second squad squats on the handle the anchor used to hold — the handle lookup alone
    // would find this one; the id override must not be fooled by it.
    const impostor = await seedLegacySquad(LEGACY_SQUAD_HANDLE);

    try {
      vi.stubEnv("BOOTSTRAP_SQUAD_ID", anchor.id);
      const resolved = await legacySquadId(harness.db);
      expect(resolved).toBe(anchor.id);
      expect(resolved).not.toBe(impostor.id);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
