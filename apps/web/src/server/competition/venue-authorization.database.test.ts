import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { squads, users, venues } from "@campus-ball/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { assertCompetitionVenuesAvailable } from "./service";

describe("competition venue authorization against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });
  afterAll(async () => harness?.close());

  it("accepts recommended and entered-squad pitches but rejects an unentered squad's pitch", async () => {
    const ownerId = crypto.randomUUID();
    await harness.db.insert(users).values({
      id: ownerId, name: "Owner", email: `${ownerId}@example.com`, emailVerified: false,
    });
    const [entered, unentered] = await harness.db.insert(squads).values([
      { name: "Entered", normalizedHandle: `entered-${crypto.randomUUID()}`, createdBy: ownerId },
      { name: "Unentered", normalizedHandle: `unentered-${crypto.randomUUID()}`, createdBy: ownerId },
    ]).returning();
    const [recommended, enteredVenue, unenteredVenue] = await harness.db.insert(venues).values([
      { name: "Recommended", area: "City", lat: 1, lng: 1 },
      { name: "Entered Ground", area: "City", lat: 2, lng: 2, squadId: entered!.id },
      { name: "Unentered Ground", area: "City", lat: 3, lng: 3, squadId: unentered!.id },
    ]).returning();

    await expect(assertCompetitionVenuesAvailable(
      harness.db, [recommended!.id, enteredVenue!.id], [entered!.id],
    )).resolves.toBeUndefined();
    await expect(assertCompetitionVenuesAvailable(
      harness.db, [unenteredVenue!.id], [entered!.id],
    )).rejects.toMatchObject({ code: "validation_failed" });
  });
});
