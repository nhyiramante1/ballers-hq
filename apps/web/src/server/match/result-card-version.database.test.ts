import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { matchPlayers, matches, profiles, ratingHistory, ratings, squadMembers, squads, users, venues } from "@campus-ball/db";
import { ratingStarsToEngineScore } from "@campus-ball/shared/rating";
import { eq } from "drizzle-orm";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { loadResultCardData } from "./result-card";
import { vouchAttendance, undoAttendanceVouch } from "./attendance";
import { reportMatchResult } from "./result";
import { revealRatings } from "../rating/service";
import { createMatchService } from "./service";
import { endMatch } from "./full-time";
import { adjudicateNoShows } from "./attendance";
const warm = vi.hoisted(() => vi.fn());
vi.mock("./result-card-warm", () => ({ scheduleResultCardWarm: warm }));
const dbRef = vi.hoisted(() => ({ value: null as unknown as import("@campus-ball/db").Db }));
vi.mock("@campus-ball/db", async (original) => ({
  ...await original<typeof import("@campus-ball/db")>(), getDb: () => dbRef.value,
}));
import { GET } from "../../app/api/og/match/[slug]/route";

describe("public poster version against a real database", () => {
  let harness: TestDatabase;
  beforeEach(async () => { warm.mockClear(); harness ??= await createTestDatabase(); dbRef.value = harness.db; await harness.reset(); });
  afterAll(async () => harness?.close());

  async function seed() {
    const [host, subject] = await harness.db.insert(users).values(["Host", "Teammate"].map(name => ({
      id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.com`,
    }))).returning();
    await harness.db.insert(profiles).values([host!, subject!].map(u => ({ userId: u.id, displayName: u.name! })));
    const [squad] = await harness.db.insert(squads).values({ name: "Card FC", normalizedHandle: `card-${crypto.randomUUID()}`, createdBy: host!.id }).returning();
    await harness.db.insert(squadMembers).values([host!, subject!].map(u => ({ squadId: squad!.id, userId: u.id })));
    const [venue] = await harness.db.insert(venues).values({ name: "Card pitch", area: "Test", lat: 1, lng: 1 }).returning();
    const now = new Date();
    const [match] = await harness.db.insert(matches).values({ slug: `card-${crypto.randomUUID()}`, squadId: squad!.id,
      hostId: host!.id, venueId: venue!.id, kickoffAt: new Date(now.getTime() - 2 * 60 * 60_000), durationMin: 60,
      minPlayers: 2, status: "completed", opponentName: "Visitors", ratingsRevealAt: new Date(now.getTime() + 60 * 60_000) }).returning();
    const players = await harness.db.insert(matchPlayers).values([
      { matchId: match!.id, userId: host!.id, rsvp: "in" as const, attendance: "present" as const },
      { matchId: match!.id, userId: subject!.id, rsvp: "in" as const, attendance: "no_show" as const },
    ]).returning();
    return { match: match!, host: host!, subject: subject!, squad: squad!, player: players[1]!, now };
  }

  it("includes single-squad match title changes in the served poster version", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ title: 'EZ DUB', opponentName: null }).where(eq(matches.id, f.match.id));
    const before = await loadResultCardData(harness.db, f.match.slug);
    expect(before?.title).toBe('EZ DUB');
    await harness.db.update(matches).set({ title: 'Rematch' }).where(eq(matches.id, f.match.id));
    const after = await loadResultCardData(harness.db, f.match.slug);
    expect(after?.title).toBe('Rematch');
    expect(after?.version).not.toBe(before?.version);
  });

  it('alternates actual squad history and versions the template, score and ratings stages', async () => {
    const f = await seed();
    await harness.db.update(matches).set({ title: 'Jama Boys vs Black Stars', opponentName: null }).where(eq(matches.id, f.match.id));
    const first = (await loadResultCardData(harness.db, f.match.slug))!;
    expect(first.headlineOrdinal).toBe(0); expect(first.headline?.stage).toBe('template');
    const [next] = await harness.db.insert(matches).values({ slug: `next-${crypto.randomUUID()}`, squadId: f.squad.id,
      hostId: f.host.id, venueId: f.match.venueId, kickoffAt: new Date(f.match.kickoffAt.getTime() + 60000), durationMin: 60,
      title: 'Jama Boys vs Black Stars', minPlayers: 2, status: 'completed', ratingsRevealAt: new Date() }).returning();
    await harness.db.insert(matchPlayers).values({ matchId: next!.id, userId: f.host.id, rsvp: 'in', attendance: 'present' });
    const second = (await loadResultCardData(harness.db, next!.slug))!;
    expect(second.headlineOrdinal).toBe(1); expect(second.headline?.templateId).not.toBe(first.headline?.templateId);
    expect(second.headline?.text).not.toBe(first.headline?.text);
    await harness.db.update(matches).set({ resultRevision: 1, resultOutcome: 'draw', resultHomeScore: 9, resultAwayScore: 9,
      resultReportedAt: new Date(), resultReportedBy: f.host.id, resultChallengeClosesAt: new Date(Date.now() - 1000) }).where(eq(matches.id, next!.id));
    const scored = (await loadResultCardData(harness.db, next!.slug))!;
    expect(scored.headline?.stage).toBe('score'); expect(scored.version).not.toBe(second.version);
    expect(scored.squad?.name).toBe(f.squad.name);expect(scored.home.kit).toBeDefined();
    await harness.db.update(matches).set({ ratingsRevealedAt: new Date(Date.now() - 1000) }).where(eq(matches.id, next!.id));
    await harness.db.update(profiles).set({ visibility: 'public' }).where(eq(profiles.userId, f.host.id));
    await harness.db.insert(ratingHistory).values({ matchId: next!.id, userId: f.host.id, before: 70, after: 77, matchScore: 98, raterCount: 3 });
    const revealed = (await loadResultCardData(harness.db, next!.slug))!;
    expect(revealed.headline?.stage).toBe('ratings'); expect(revealed.ratingHighlight?.kind).toBe('rise'); expect(revealed.version).not.toBe(scored.version);
    expect((await loadResultCardData(harness.db, next!.slug))!.version).toBe(revealed.version);
  });

  it("changes on a real vouch/undo, stays stable otherwise, and reaches detail and summary", async () => {
    const f = await seed();
    const before = await loadResultCardData(harness.db, f.match.slug);
    expect(before?.playedCount).toBe(1);
    await vouchAttendance(harness.db, { matchId: f.match.id, playerId: f.player.id, reporterId: f.host.id });
    expect(warm).toHaveBeenLastCalledWith(harness.db, f.match.id);
    const after = await loadResultCardData(harness.db, f.match.slug);
    expect(after?.playedCount).toBe(2);
    expect(after?.version).not.toBe(before?.version);
    expect((await loadResultCardData(harness.db, f.match.slug))?.version).toBe(after?.version);
    const service = createMatchService(harness.db);
    expect((await service.get(f.match.id, f.host.id)).resultCardVersion).toBe(after?.version);
    expect((await service.list(f.host.id)).find(row => row.id === f.match.id)?.resultCardVersion).toBe(after?.version);
    await undoAttendanceVouch(harness.db, { matchId: f.match.id, playerId: f.player.id, reporterId: f.host.id });
    expect(warm).toHaveBeenCalledTimes(2);
    expect((await loadResultCardData(harness.db, f.match.slug))?.version).toBe(before?.version);
  });

  it("exposes the persisted reveal time, and only quorum day averages on the app's /10 scale", async () => {
    const fixture = await seed();
    const service = createMatchService(harness.db);
    expect((await service.get(fixture.match.id, fixture.host.id)).ratingsRevealedAt).toBeNull();
    const voters = await harness.db.insert(users).values(Array.from({ length: 3 }, () => ({ id: crypto.randomUUID(), name: 'Voter', email: `${crypto.randomUUID()}@example.com` }))).returning();
    await harness.db.insert(ratings).values(voters.map(voter => ({ matchId: fixture.match.id, raterId: voter.id, rateeId: fixture.host.id, overall: ratingStarsToEngineScore(4.9) })));
    await harness.db.insert(ratingHistory).values({ matchId: fixture.match.id, userId: fixture.host.id, before: 73, after: 76, matchScore: 98, raterCount: 3 });
    const future = new Date(Date.now() + 60_000);
    await harness.db.update(matches).set({ ratingsRevealedAt: future }).where(eq(matches.id, fixture.match.id));
    expect((await loadResultCardData(harness.db, fixture.match.slug))?.mvp).toBeNull();
    const actual = new Date(Date.now() - 1000);
    await harness.db.update(matches).set({ ratingsRevealedAt: actual }).where(eq(matches.id, fixture.match.id));
    expect((await service.get(fixture.match.id, fixture.host.id)).ratingsRevealedAt).toBe(actual.toISOString());
    expect((await service.list(fixture.host.id)).find(row => row.id === fixture.match.id)?.ratingsRevealedAt).toBe(actual.toISOString());
    const card = await loadResultCardData(harness.db, fixture.match.slug);
    expect(card?.mvp).toMatchObject({ score: 98, dayRating: 9.8, raterCount: 3 });
    const previousVersion = card?.version;
    await harness.db.delete(ratings).where(eq(ratings.raterId, voters[0]!.id));
    const under = await loadResultCardData(harness.db, fixture.match.slug);
    expect(under?.mvp?.dayRating).toBeNull();
    expect(under?.version).not.toBe(previousVersion);
  });

  it("changes after actual result reporting/correction, rename and rating reveal", async () => {
    const f = await seed();
    const before = (await loadResultCardData(harness.db, f.match.slug))!.version;
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
      input: { kind: "score", expectedRevision: 0, homeScore: 3, awayScore: 1 } }, null);
    const reported = (await loadResultCardData(harness.db, f.match.slug))!.version;
    expect(reported).not.toBe(before);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
      input: { kind: "score", expectedRevision: 1, homeScore: 4, awayScore: 1 } }, null);
    const corrected = (await loadResultCardData(harness.db, f.match.slug))!.version;
    expect(corrected).not.toBe(reported);
    await harness.db.update(squads).set({ name: "Renamed FC" }).where(eq(squads.id, f.squad.id));
    const renamed = (await loadResultCardData(harness.db, f.match.slug))!.version;
    expect(renamed).not.toBe(corrected);
    await revealRatings(harness.db, { matchId: f.match.id, now: f.match.ratingsRevealAt! });
    expect(warm).toHaveBeenCalledTimes(3);
    expect((await loadResultCardData(harness.db, f.match.slug))!.version).not.toBe(renamed);
  });

  it("schedules a warm after actual full time and after attendance closes", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ status: "live", lockedAt: new Date(f.now.getTime() - 60 * 60_000),
      kickoffAt: new Date(f.now.getTime() - 30 * 60_000), durationMin: 90 }).where(eq(matches.id, f.match.id));
    await endMatch(harness.db, null, { matchId: f.match.id, actorId: f.host.id, now: f.now });
    expect(warm).toHaveBeenCalledOnce();
    expect((await loadResultCardData(harness.db, f.match.slug))?.version).toBeDefined();
    // An unlocked legacy close can adjudicate its confirmed roster without a lock snapshot.
    await harness.db.update(matches).set({ lockedAt: null }).where(eq(matches.id, f.match.id));
    await adjudicateNoShows(harness.db, { matchId: f.match.id, now: new Date(f.now.getTime() + 21 * 60_000) });
    expect(warm).toHaveBeenCalledTimes(2);
  });

  it("serves the real image and cache headers to curl on a local disposable-data HTTP server", async () => {
    const f = await seed();
    const version = (await loadResultCardData(harness.db, f.match.slug))!.version!;
    const server = createServer((request, response) => {
      void (async () => {
        const image = await GET(new Request(`http://127.0.0.1${request.url}`), {
          params: Promise.resolve({ slug: f.match.slug }),
        });
        response.writeHead(image.status, Object.fromEntries(image.headers));
        response.end(Buffer.from(await image.arrayBuffer()));
      })().catch(error => { console.error(error); response.writeHead(500); response.end(); });
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Missing local port");
      for (const [suffix, policy] of [["", "max-age=60, stale-while-revalidate=86400"],
        [`&v=${version}`, "max-age=31536000, immutable"], ["&v=obsolete", "no-store"]]) {
        const url = `http://127.0.0.1:${address.port}/api/og/match/${f.match.slug}?format=feed&theme=light${suffix}`;
        const { stdout } = await promisify(execFile)("curl.exe", ["-sS", "-D", "-", "-o", "NUL", "-w", "total=%{time_total} ttfb=%{time_starttransfer}\\n", url], { timeout: 20000 });
        expect(stdout).toContain("200 OK");
        expect(stdout.toLowerCase()).toContain(`cdn-cache-control: ${policy === "no-store" ? "" : "public, "}${policy}`);
        expect(stdout.toLowerCase()).toContain("content-type: image/png");
        console.info("[local-poster-curl]", suffix || "unversioned", stdout.trim());
      }
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
  }, 45000);
});
