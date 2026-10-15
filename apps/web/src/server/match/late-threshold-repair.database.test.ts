import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, squads, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { repairLateThreshold } from "./late-threshold-repair";

describe("one-off late repair against a real disposable database", () => {
  let harness: TestDatabase;
  beforeEach(async () => { harness ??= await createTestDatabase(); await harness.reset(); });
  afterAll(async () => harness?.close());
  async function seed() {
    const kickoff = new Date("2026-10-14T20:00:00Z");
    const [host] = await harness.db.insert(users).values({ id: crypto.randomUUID(), name: "Host", email: `${crypto.randomUUID()}@example.com` }).returning();
    const [squad] = await harness.db.insert(squads).values({ name: "Repair FC", normalizedHandle: `repair-${crypto.randomUUID()}`, createdBy: host!.id }).returning();
    const [venue] = await harness.db.insert(venues).values({ name: "Pitch", area: "Test", lat: 1, lng: 1 }).returning();
    const [match] = await harness.db.insert(matches).values({ slug: `repair-${crypto.randomUUID()}`, hostId: host!.id,
      squadId: squad!.id, venueId: venue!.id, kickoffAt: kickoff, durationMin: 60, minPlayers: 2, status: "completed" }).returning();
    const rows = await harness.db.insert(matchPlayers).values(([
      [0, "late"], [59_999, "late"], [60_000, "late"], [null, "late"], [30_000, "present"], [30_000, "no_show"], [-1000, "late"],
    ] as const).map(([offset, attendance], index) => ({ matchId: match!.id, userId: index === 0 ? host!.id : null,
      guestName: index === 0 ? null : `Guest ${index}`, source: "host_added" as const, rsvp: "in" as const,
      attendance, checkedInAt: offset === null ? null : new Date(kickoff.getTime() + offset) }))).returning();
    await harness.db.insert(events).values({ matchId: match!.id, userId: host!.id, kind: "attendance.late", payload: { verificationSkipped: false } });
    return { match: match!, rows, kickoff };
  }

  it("dry-run only inventories eligible rows; approved apply preserves timestamps and appends one event each", async () => {
    const f = await seed();
    const beforeRows = await harness.db.select().from(matchPlayers);
    const beforeEvents = await harness.db.select().from(events);
    const dry = await repairLateThreshold(harness.db);
    expect(dry.mode).toBe("dry-run");
    expect(dry.changed).toBe(0);
    expect(new Set(dry.rows.map(row => row.playerId))).toEqual(new Set([f.rows[0]!.id, f.rows[1]!.id, f.rows[6]!.id]));
    expect(await harness.db.select().from(matchPlayers)).toEqual(beforeRows);
    expect(await harness.db.select().from(events)).toEqual(beforeEvents);
    const applied = await repairLateThreshold(harness.db, { apply: true, expectedFingerprint: dry.fingerprint });
    expect(applied.changed).toBe(3);
    const afterRows = await harness.db.select().from(matchPlayers);
    for (const original of beforeRows) {
      const after = afterRows.find(row => row.id === original.id)!;
      expect(after.checkedInAt).toEqual(original.checkedInAt);
      expect(after.attendance).toBe(dry.rows.some(row => row.playerId === original.id) ? "present" : original.attendance);
    }
    const audit = await harness.db.select().from(events);
    expect(audit.filter(row => row.kind === "attendance.late_threshold_corrected")).toHaveLength(3);
    expect(audit.find(row => row.id === beforeEvents[0]!.id)).toEqual(beforeEvents[0]);
    const next = await repairLateThreshold(harness.db);
    expect(next.rows).toEqual([]);
    await expect(repairLateThreshold(harness.db, { apply: true, expectedFingerprint: next.fingerprint }))
      .resolves.toMatchObject({ changed: 0 });
    expect(await harness.db.select().from(events)).toHaveLength(4);
  });

  it("refuses apply without reviewed fingerprint or after kickoff/candidate drift, without writes", async () => {
    const f = await seed();
    const dry = await repairLateThreshold(harness.db);
    await expect(repairLateThreshold(harness.db, { apply: true })).rejects.toThrow(/requires/);
    await harness.db.update(matches).set({ kickoffAt: new Date(f.kickoff.getTime() + 1000) }).where(eq(matches.id, f.match.id));
    await expect(repairLateThreshold(harness.db, { apply: true, expectedFingerprint: dry.fingerprint })).rejects.toThrow(/changed/);
    expect((await harness.db.select().from(matchPlayers)).filter(row => row.attendance === "present")).toHaveLength(1);
    expect(await harness.db.select().from(events)).toHaveLength(1);
  });

  it("rolls the row correction back if its audit event cannot be written", async () => {
    await seed();
    const dry = await repairLateThreshold(harness.db);
    const before = await harness.db.select().from(matchPlayers);
    const transaction = harness.db.transaction.bind(harness.db);
    const spy = vi.spyOn(harness.db, "transaction").mockImplementation(callback => transaction(async tx => {
      const insert = vi.spyOn(tx, "insert").mockImplementation(() => { throw new Error("audit unavailable"); });
      try { return await callback(tx); } finally { insert.mockRestore(); }
    }));
    try {
      await expect(repairLateThreshold(harness.db, { apply: true, expectedFingerprint: dry.fingerprint })).rejects.toThrow(/audit unavailable/);
    } finally { spy.mockRestore(); }
    expect(await harness.db.select().from(matchPlayers)).toEqual(before);
    expect(await harness.db.select().from(events)).toHaveLength(1);
  });
});
