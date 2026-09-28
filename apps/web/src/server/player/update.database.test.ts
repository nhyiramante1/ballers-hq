import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { profiles, users } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPlayerService } from "./service";
import { ApiError } from "../errors";

/**
 * CB-31's `PATCH /api/me`, against real SQL — CV-38's lesson applied before the fact.
 *
 * The mock's half is tested in `packages/shared`, and that is a different claim: the mock
 * assigns object properties, while this runs an `UPDATE ... WHERE user_id = $1` whose
 * `returning()` row count is what stands between a missing profile and a silent no-op. An
 * array cannot be wrong in that way, so an array cannot tell you it is right.
 *
 * **The partial-update semantics are what this file exists for.** The failure mode is not an
 * error — it is a person editing their jersey number and finding their positions gone, with
 * nothing in any log.
 */
describe("profile updates against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  /**
   * Guards the insert result instead of asserting it away. §2 disallows `!`, and the reason
   * bites here specifically: a `returning()` that came back empty would otherwise surface as
   * a null-property crash inside an unrelated assertion rather than as "the seed failed".
   */
  function inserted<T>(rows: T[], what: string): T {
    const [row] = rows;
    if (!row) throw new Error(`Failed to seed ${what}`);
    return row;
  }

  async function seedPlayer(): Promise<string> {
    const seeded = inserted(await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Ama Serwaa",
      email: `ama-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning(), "user");
    await harness.db.insert(profiles).values({
      userId: seeded.id,
      displayName: "Ama Serwaa",
      snapHandle: "amaserwaa",
      positions: ["mid", "def"],
      jerseyNo: 10,
    });
    return seeded.id;
  }

  it("writes only the field that was sent", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    const updated = await service.update(userId, { jerseyNo: 7 });

    expect(updated.jerseyNo).toBe(7);
    // The rest of the row, which nothing in the request mentioned.
    expect(updated.displayName).toBe("Ama Serwaa");
    expect(updated.snapHandle).toBe("amaserwaa");
    expect(updated.positions).toEqual(["mid", "def"]);
  });

  it("clears a field sent as null, which is a different instruction from omitting it", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    await service.update(userId, { jerseyNo: null });

    const [row] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(row?.jerseyNo).toBeNull();
    expect(row?.snapHandle).toBe("amaserwaa");
  });

  it("stores and clears the optional football nickname independently of the account name", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    expect(await service.update(userId, { nickname: "Magic" }))
      .toMatchObject({ displayName: "Ama Serwaa", nickname: "Magic" });
    expect(await service.update(userId, { nickname: null }))
      .toMatchObject({ displayName: "Ama Serwaa", nickname: null });
  });

  it.each([
    { displayName: "s.h.i.t club" },
    { nickname: "sh1t club" },
  ])("refuses objectionable account-facing names without changing the profile", async (input) => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    await expect(service.update(userId, input)).rejects.toMatchObject({ code: "validation_failed" });
    expect(await service.getMine(userId)).toMatchObject({
      displayName: "Ama Serwaa",
      nickname: null,
    });
  });

  it("persists positions as JSON in the order given", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    await service.update(userId, { positions: ["gk"] });

    const [row] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(row?.positions).toEqual(["gk"]);
  });

  it("defaults match notifications on and persists an explicit opt-out", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    expect((await service.getMine(userId)).matchNotificationsEnabled).toBe(true);
    const updated = await service.update(userId, { matchNotificationsEnabled: false });

    expect(updated.matchNotificationsEnabled).toBe(false);
    const [row] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(row?.matchNotificationsEnabled).toBe(false);
  });

  it("lets a marked client choose either mode and stamps the first answer exactly once", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);
    expect(await service.getMine(userId, true)).toMatchObject({
      appMode: "playing", appModeChosen: false, canOrganize: true,
    });
    await expect(service.update(userId, { appMode: "playing" }, false))
      .rejects.toMatchObject({ code: "forbidden" });
    expect((await harness.db.select({ chosenAt: profiles.appModeChosenAt }).from(profiles)
      .where(eq(profiles.userId, userId)))[0]?.chosenAt).toBeNull();

    expect(await service.update(userId, { appMode: "playing" }, true))
      .toMatchObject({ appMode: "playing", appModeChosen: true, canOrganize: true });
    const firstChosenAt = (await harness.db.select({ chosenAt: profiles.appModeChosenAt }).from(profiles)
      .where(eq(profiles.userId, userId)))[0]?.chosenAt;
    expect(firstChosenAt).toBeInstanceOf(Date);
    expect(await service.update(userId, { appMode: "organizing" }, true))
      .toMatchObject({ appMode: "organizing", appModeChosen: true, canOrganize: true });
    expect(await service.getMine(userId, false))
      .toMatchObject({ appMode: "playing", appModeChosen: true, canOrganize: false });
    const [stored] = await harness.db.select({
      appMode: profiles.appMode,
      chosenAt: profiles.appModeChosenAt,
    }).from(profiles)
      .where(eq(profiles.userId, userId));
    expect(stored?.appMode).toBe("organizing");
    expect(stored?.chosenAt).toEqual(firstChosenAt);
  });

  it("defaults opponent-rating consent off and persists opt-in and opt-out", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    expect((await service.getMine(userId)).allowCrossSquadRatings).toBe(false);
    expect((await service.update(userId, { allowCrossSquadRatings: true }))
      .allowCrossSquadRatings).toBe(true);
    expect((await service.update(userId, { allowCrossSquadRatings: false }))
      .allowCrossSquadRatings).toBe(false);

    const [row] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(row?.allowCrossSquadRatings).toBe(false);
  });

  it("keeps opponent-rating consent private and unchanged by unrelated profile edits", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);
    await service.update(userId, { allowCrossSquadRatings: true });

    expect((await service.update(userId, { jerseyNo: 7 })).allowCrossSquadRatings).toBe(true);
    expect(await service.get(userId, userId)).not.toHaveProperty("allowCrossSquadRatings");
  });

  it("defaults account setup to due and persists completion of the current version", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    expect((await service.getMine(userId)).onboardingVersion).toBe(0);
    const updated = await service.update(userId, { onboardingVersion: 1 });

    expect(updated.onboardingVersion).toBe(1);
    const [row] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(row?.onboardingVersion).toBe(1);
  });

  /**
   * The columns a settings screen must never reach. Asserted against the stored row rather
   * than the returned summary, because `rating` is rounded on the way out and a write of 99
   * could survive a display assertion.
   */
  it("cannot move rating, matchesPlayed or claimedShadowAt", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);
    const [before] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));

    await service.update(
      userId,
      // Fields outside the schema, as a hostile client would send them.
      { displayName: "Renamed", rating: 99, matchesPlayed: 500 } as never,
    );

    const [after] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(after?.displayName).toBe("Renamed");
    expect(after?.rating).toBe(before?.rating);
    expect(after?.matchesPlayed).toBe(before?.matchesPlayed);
    expect(after?.claimedShadowAt).toBe(before?.claimedShadowAt ?? null);
  });

  it("normalises a snap handle the way the guest tap-in stores one", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    const updated = await service.update(userId, { snapHandle: "  @CampusKeeper " });

    // One representation in the database, whichever door the handle came through.
    expect(updated.snapHandle).toBe("campuskeeper");
  });

  it("stores an explicit platform while keeping Snapchat as the nullable legacy default", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    expect((await service.get(userId, userId)).socialPlatform).toBe("snapchat");
    expect((await service.update(userId, { socialPlatform: "instagram" })).socialPlatform)
      .toBe("instagram");
    expect((await harness.db.select({ platform: profiles.socialPlatform }).from(profiles)
      .where(eq(profiles.userId, userId)))[0]?.platform).toBe("instagram");

    expect((await service.update(userId, { socialPlatform: "snapchat" })).socialPlatform)
      .toBe("snapchat");
    expect((await harness.db.select({ platform: profiles.socialPlatform }).from(profiles)
      .where(eq(profiles.userId, userId)))[0]?.platform).toBeNull();
  });

  it("resets the platform when a bundle that cannot name one edits the handle", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);
    await service.update(userId, { snapHandle: "ama.plays", socialPlatform: "instagram" });

    // Build 20's own bundle calls the field "Snapchat": a new handle typed there is a Snapchat handle.
    const legacy = await service.update(userId, { snapHandle: "amasnaps", socialPlatform: "x" }, true, false);
    expect(legacy.socialPlatform).toBe("snapchat");
    expect(legacy.snapHandle).toBe("amasnaps");
    expect((await harness.db.select({ platform: profiles.socialPlatform }).from(profiles)
      .where(eq(profiles.userId, userId)))[0]?.platform).toBeNull();
  });

  it("refuses a user with no profile row rather than creating one", async () => {
    const user = inserted(await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "No Profile",
      email: `noprofile-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning(), "user");
    const service = createPlayerService(harness.db);

    // CB-9 makes profile creation atomic with user creation, so this state should be
    // unreachable. Upserting here would hide that invariant breaking.
    await expect(service.update(user.id, { jerseyNo: 4 })).rejects.toThrow(ApiError);
  });

  /**
   * **The blocker: the invariant held for every input except the one that did nothing.** An
   * empty patch skipped the write, and the write's `returning()` count was the only thing
   * checking a profile exists — so `get` left-joined the missing row and synthesised a
   * successful summary out of the `users` row alone.
   */
  it("refuses an empty update for a user with no profile, not just a non-empty one", async () => {
    const user = inserted(await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "No Profile",
      email: `noprofile-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning(), "user");
    const service = createPlayerService(harness.db);

    await expect(service.update(user.id, {})).rejects.toThrow(ApiError);
  });

  /**
   * `"@@"` satisfies the contract's raw `min(2)` and normalises to `""`. Refused after
   * normalising, by the same rule the guest tap-in uses, so the two paths cannot disagree
   * about what a usable handle is.
   */
  it.each(["@@", "  @ ", "@"])("refuses %s, which normalises to nothing", async (value) => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    await expect(service.update(userId, { snapHandle: value })).rejects.toThrow(ApiError);
    // And the stored handle is untouched, rather than half-written before the refusal.
    expect((await service.get(userId, userId)).snapHandle).toBe("amaserwaa");
  });

  it("treats an empty body as a no-op and does not touch updatedAt", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);
    const [before] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));

    const summary = await service.update(userId, {});

    const [after] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(summary.displayName).toBe("Ama Serwaa");
    expect(after?.updatedAt).toEqual(before?.updatedAt);
  });

  it("defaults visibility to public and persists an explicit private choice", async () => {
    const userId = await seedPlayer();
    const service = createPlayerService(harness.db);

    expect((await service.getMine(userId)).visibility).toBe("public");
    expect((await service.update(userId, { visibility: "private" })).visibility).toBe("private");
    const [row] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(row?.visibility).toBe("private");
  });
});
