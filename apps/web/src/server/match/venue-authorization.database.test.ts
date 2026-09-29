import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { squadMembers, squads, users, venues } from "@campus-ball/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { assertVenueAvailableToActor } from "./service";

describe("match venue authorization against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });
  afterAll(async () => harness?.close());

  it("accepts recommended and joined-squad venues but hides another squad's venue", async () => {
    const actorId = crypto.randomUUID();
    const otherId = crypto.randomUUID();
    await harness.db.insert(users).values([
      { id: actorId, name: "Actor", email: `${actorId}@example.com`, emailVerified: false },
      { id: otherId, name: "Other", email: `${otherId}@example.com`, emailVerified: false },
    ]);
    const [ownSquad, otherSquad] = await harness.db.insert(squads).values([
      { name: "Own", normalizedHandle: `own-${crypto.randomUUID()}`, createdBy: actorId },
      { name: "Other", normalizedHandle: `other-${crypto.randomUUID()}`, createdBy: otherId },
    ]).returning();
    await harness.db.insert(squadMembers).values([
      { squadId: ownSquad!.id, userId: actorId, role: "member" },
      { squadId: otherSquad!.id, userId: otherId, role: "member" },
    ]);
    const [recommended, own, other] = await harness.db.insert(venues).values([
      { name: "Recommended", area: "City", lat: 1, lng: 1 },
      { name: "Own Pitch", area: "City", lat: 2, lng: 2, squadId: ownSquad!.id },
      { name: "Other Pitch", area: "City", lat: 3, lng: 3, squadId: otherSquad!.id },
    ]).returning();

    await expect(assertVenueAvailableToActor(harness.db, recommended!.id, actorId)).resolves.toBeUndefined();
    await expect(assertVenueAvailableToActor(harness.db, own!.id, actorId)).resolves.toBeUndefined();
    await expect(assertVenueAvailableToActor(harness.db, other!.id, actorId))
      .rejects.toMatchObject({ code: "validation_failed" });
    await expect(assertVenueAvailableToActor(harness.db, other!.id, otherId)).resolves.toBeUndefined();
    await expect(assertVenueAvailableToActor(harness.db, own!.id, otherId))
      .rejects.toMatchObject({ code: "validation_failed" });
  });
});
