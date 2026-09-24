import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { feedbackSubmissions, users } from "@campus-ball/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { submitFeedback } from "./service";

describe("feedback storage and pacing", () => {
  let harness: TestDatabase;

  beforeAll(async () => {
    harness = await createTestDatabase();
    // The merge seat owns migration generation. This branch-only table gives the authored schema
    // a disposable PGlite witness without hand-writing a production migration.
    await harness.db.execute(sql`
      create table feedback_submissions (
        id uuid primary key default gen_random_uuid(),
        author_id uuid references users(id) on delete set null,
        text text not null,
        app_version text not null,
        platform text not null check (platform in ('ios', 'android', 'web')),
        rate_limit_key text not null,
        rate_limit_bucket timestamptz not null,
        created_at timestamptz not null default now()
      )
    `);
    await harness.db.execute(sql`
      create index feedback_submissions_created_idx on feedback_submissions(created_at)
    `);
    await harness.db.execute(sql`
      create index feedback_submissions_author_idx on feedback_submissions(author_id, created_at)
    `);
    await harness.db.execute(sql`
      create unique index feedback_submissions_rate_bucket_idx
        on feedback_submissions(rate_limit_key, rate_limit_bucket)
    `);
  });

  beforeEach(async () => harness.reset());
  afterAll(async () => harness?.close());

  async function user(name: string) {
    const [created] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!created) throw new Error("User insert returned no row");
    return created;
  }

  const input = { text: "  The result panel needs a clearer deadline.  ", appVersion: "1.0.0 (19)", platform: "ios" as const };

  it("stores signed-in home and away chairs plus anonymous feedback with triage context", async () => {
    const [home, away] = await Promise.all([user("Home chair"), user("Away chair")]);
    const now = new Date("2026-09-23T12:01:00.000Z");

    await submitFeedback(harness.db, { authorId: home.id, input, rateLimitKey: "home-key", now });
    await submitFeedback(harness.db, { authorId: away.id, input: { ...input, platform: "android" }, rateLimitKey: "away-key", now });
    await submitFeedback(harness.db, { authorId: null, input: { ...input, platform: "web" }, rateLimitKey: "anon-key", now });

    const rows = await harness.db.select().from(feedbackSubmissions);
    expect(rows).toHaveLength(3);
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ authorId: home.id, text: "The result panel needs a clearer deadline.", appVersion: "1.0.0 (19)", platform: "ios" }),
      expect.objectContaining({ authorId: away.id, platform: "android" }),
      expect.objectContaining({ authorId: null, platform: "web" }),
    ]));
  });

  it("rejects moderated text before writing", async () => {
    await expect(submitFeedback(harness.db, {
      authorId: null,
      input: { ...input, text: "fuck this screen" },
      rateLimitKey: "moderated-key",
      now: new Date("2026-09-23T12:01:00.000Z"),
    })).rejects.toMatchObject({ code: "validation_failed" });
    expect(await harness.db.select().from(feedbackSubmissions)).toHaveLength(0);
  });

  it("paces the same identity for a rolling twenty minutes but not other people", async () => {
    const now = new Date("2026-09-23T12:19:59.000Z");
    await submitFeedback(harness.db, { authorId: null, input, rateLimitKey: "same-key", now });
    await expect(submitFeedback(harness.db, {
      authorId: null, input, rateLimitKey: "same-key", now: new Date("2026-09-23T12:20:01.000Z"),
    })).rejects.toMatchObject({ code: "rate_limited" });
    await expect(submitFeedback(harness.db, {
      authorId: null, input, rateLimitKey: "other-key", now: new Date("2026-09-23T12:20:01.000Z"),
    })).resolves.toEqual(expect.objectContaining({ id: expect.any(String) }));
    await expect(submitFeedback(harness.db, {
      authorId: null, input, rateLimitKey: "same-key", now: new Date("2026-09-23T12:40:00.000Z"),
    })).resolves.toEqual(expect.objectContaining({ id: expect.any(String) }));
  });

  it("maps concurrent same-bucket submissions to one write and one rate limit", async () => {
    const now = new Date("2026-09-23T12:01:00.000Z");
    const outcomes = await Promise.allSettled([
      submitFeedback(harness.db, { authorId: null, input, rateLimitKey: "race-key", now }),
      submitFeedback(harness.db, { authorId: null, input, rateLimitKey: "race-key", now }),
    ]);
    expect(outcomes.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.filter(result => result.status === "rejected")).toEqual([
      expect.objectContaining({ reason: expect.objectContaining({ code: "rate_limited" }) }),
    ]);
    expect(await harness.db.select().from(feedbackSubmissions)
      .where(eq(feedbackSubmissions.rateLimitKey, "race-key"))).toHaveLength(1);
  });

  it("paces concurrent submissions that straddle a rate-bucket boundary", async () => {
    const outcomes = await Promise.allSettled([
      submitFeedback(harness.db, {
        authorId: null,
        input,
        rateLimitKey: "boundary-race-key",
        now: new Date("2026-09-23T12:19:59.999Z"),
      }),
      submitFeedback(harness.db, {
        authorId: null,
        input,
        rateLimitKey: "boundary-race-key",
        now: new Date("2026-09-23T12:20:00.000Z"),
      }),
    ]);
    expect(outcomes.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.filter(result => result.status === "rejected")).toEqual([
      expect.objectContaining({ reason: expect.objectContaining({ code: "rate_limited" }) }),
    ]);
    expect(await harness.db.select().from(feedbackSubmissions)
      .where(eq(feedbackSubmissions.rateLimitKey, "boundary-race-key"))).toHaveLength(1);
  });
});
