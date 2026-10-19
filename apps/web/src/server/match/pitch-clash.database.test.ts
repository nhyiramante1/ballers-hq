import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { findPitchClashes } from "./pitch-clash";

describe("pitch clash facts", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });
  afterAll(async () => { await harness?.close(); });

  async function seed() {
    const [viewer, stranger] = await harness.db.insert(users).values([
      { id: crypto.randomUUID(), name: "Viewer", email: `${crypto.randomUUID()}@example.com` },
      { id: crypto.randomUUID(), name: "Stranger", email: `${crypto.randomUUID()}@example.com` },
    ]).returning();
    const [venue, elsewhere] = await harness.db.insert(venues).values([
      { name: "Test Pitch", area: "Test", lat: 1, lng: 1 },
      { name: "Other Pitch", area: "Test", lat: 2, lng: 2 },
    ]).returning();
    const [ownSquad, otherSquad, privateSquad] = await harness.db.insert(squads).values([
      { name: "Own United", normalizedHandle: `own-${crypto.randomUUID()}`, createdBy: viewer!.id },
      { name: "Other United", normalizedHandle: `other-${crypto.randomUUID()}`, createdBy: stranger!.id,
        visibility: "public" as const },
      { name: "Quiet United", normalizedHandle: `quiet-${crypto.randomUUID()}`, createdBy: stranger!.id,
        visibility: "private" as const },
    ]).returning();
    await harness.db.insert(squadMembers).values({
      squadId: ownSquad!.id, userId: viewer!.id, role: "member",
    });
    return { viewer: viewer!, stranger: stranger!, venue: venue!, elsewhere: elsewhere!,
      ownSquad: ownSquad!, otherSquad: otherSquad!, privateSquad: privateSquad! };
  }

  async function add(f: Awaited<ReturnType<typeof seed>>, values: {
    slug: string;
    kickoffAt: string;
    durationMin?: number;
    own?: boolean;
    status?: "draft" | "filling" | "cancelled";
    title?: string;
    venueId?: string;
    squadId?: string;
  }) {
    const [row] = await harness.db.insert(matches).values({
      slug: values.slug,
      squadId: values.squadId ?? (values.own ? f.ownSquad.id : f.otherSquad.id),
      hostId: values.own ? f.viewer.id : f.stranger.id,
      venueId: values.venueId ?? f.venue.id,
      kickoffAt: new Date(values.kickoffAt),
      durationMin: values.durationMin ?? 60,
      minPlayers: 4,
      status: values.status ?? "filling",
      teamMode: "none",
      title: values.title ?? null,
    }).returning();
    return row!;
  }

  it("classifies own and other overlaps while naming only already-visible fixtures", async () => {
    const f = await seed();
    await add(f, { slug: "own", kickoffAt: "2026-09-23T10:00:00Z", own: true, title: "Own fixture" });
    await add(f, { slug: "public", kickoffAt: "2026-09-23T10:30:00Z", title: "Public fixture" });
    await add(f, { slug: "private", kickoffAt: "2026-09-23T10:45:00Z", status: "draft", title: "Secret fixture" });

    await expect(findPitchClashes(harness.db, f.viewer.id, {
      venueId: f.venue.id, kickoffAt: "2026-09-23T10:15:00.000Z", durationMin: 45,
    })).resolves.toEqual([
      { relation: "own", title: "Own fixture" },
      { relation: "other", title: "Public fixture" },
      { relation: "other", title: null },
    ]);
  });

  /**
   * **Leaving draft is not the same as being public — reviewer, 2026-09-23.** The rule was
   * `own || status !== "draft"`, which named any fixture that had opened for RSVPs. A match is
   * reachable by its slug at that point, but only to somebody the link was shared with; this
   * endpoint answers anybody who proposes a time, so the old rule let a stranger walk a venue and
   * a week and read off a private squad's fixtures.
   */
  it("says only that the pitch is taken for a private squad's open fixture", async () => {
    const f = await seed();
    await add(f, { slug: "quiet", kickoffAt: "2026-09-23T10:30:00Z", squadId: f.privateSquad.id,
      title: "Quiet fixture" });

    await expect(findPitchClashes(harness.db, f.viewer.id, {
      venueId: f.venue.id, kickoffAt: "2026-09-23T10:15:00.000Z", durationMin: 45,
    })).resolves.toEqual([{ relation: "other", title: null }]);
  });

  it("uses half-open windows, ignores cancelled/other-pitch rows, and excludes the edited match", async () => {
    const f = await seed();
    const edited = await add(f, { slug: "edited", kickoffAt: "2026-09-23T10:15:00Z", own: true });
    await add(f, { slug: "ends-at-start", kickoffAt: "2026-09-23T09:15:00Z", durationMin: 60 });
    await add(f, { slug: "starts-at-end", kickoffAt: "2026-09-23T13:15:00Z" });
    await add(f, { slug: "inside-cap", kickoffAt: "2026-09-23T12:15:00Z" });
    await add(f, { slug: "cancelled", kickoffAt: "2026-09-23T10:30:00Z", status: "cancelled" });
    await add(f, { slug: "elsewhere", kickoffAt: "2026-09-23T10:30:00Z", venueId: f.elsewhere.id });

    await expect(findPitchClashes(harness.db, f.viewer.id, {
      venueId: f.venue.id,
      kickoffAt: "2026-09-23T10:15:00.000Z",
      durationMin: 45,
      excludeMatchId: edited.id,
    })).resolves.toEqual([{ relation: 'other', title: 'Test Pitch' }]);
  });
});
