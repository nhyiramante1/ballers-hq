import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, events, lineupPreferences, matchPlayers, matchRoles, matches, profiles, pushTokens, ratings, squadMembers, squads, users, venues } from "@campus-ball/db";
import { matchDetailSchema, type LineupAssignment } from "@campus-ball/shared";
import { build18MatchDetailSchema, build18MatchSummarySchema, build18PublicMatchSchema } from "../../../../../packages/shared/src/build-18-runtime-schema";
import { createMatchService } from "../match/service";
import { getPublicMatch } from "../match/guest";
import { setRsvp } from "../match/rsvp";
import { approveGuest } from "../match/guest";
import * as repository from "../match/repository";
import { adjudicateNoShows } from "../match/attendance";
import { checkIn } from "../match/check-in";
import { submitRating, scheduledRatingRevealAt, revealRatings } from "../rating/service";
import { generateAutomaticLineupOnLock, generateLineup, generateSideLineup, refreshProvisionalAutomaticLineup,
  saveLineup, saveSideLineup, updateSideSharing } from "./service";
import { updateAccountLineupView, updateMatchLineupView } from "./preferences";
import type { ApnsSender, PushNotification } from "../push/apns";

vi.mock("../push/runtime", () => ({ bestEffortApnsSender: () => null }));
vi.mock("../qstash/client", () => ({ qstashClientFromEnv: () => null }));
const now = new Date("2026-09-13T12:00:00.000Z");
describe("item 10 canonical database composition", () => {
  let harness: TestDatabase;
  beforeAll(async () => { harness = await createTestDatabase(); });
  afterAll(async () => { await harness.close(); });
  beforeEach(async () => { await harness.reset(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(now); });
  afterEach(() => vi.useRealTimers());

  async function seed() {
    const people = await harness.db.insert(users).values(["Host", "Home member", "Away owner", "Away member", "Dual", "Neutral"]
      .map(name => ({ id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.com` }))).returning();
    const [host, homeMember, awayOwner, awayMember, dual, neutral] = people;
    if (!host || !homeMember || !awayOwner || !awayMember || !dual || !neutral) throw new Error("Missing people");
    await harness.db.insert(profiles).values(people.map(person => ({ userId: person.id, displayName: person.name,
      positions: ["fwd" as const], rating: 88 })));
    const sides = await harness.db.insert(squads).values([
      { name: "Home", normalizedHandle: `home-${host.id}`, createdBy: host.id },
      { name: "Away", normalizedHandle: `away-${host.id}`, createdBy: awayOwner.id },
    ]).returning();
    const [home, away] = sides;
    const [venue] = await harness.db.insert(venues).values({ name: "Local pitch", area: "Test", lat: 42.9, lng: -85.6 }).returning();
    if (!home || !away || !venue) throw new Error("Missing parents");
    await harness.db.insert(squadMembers).values([
      { squadId: home.id, userId: host.id, role: "owner" }, { squadId: home.id, userId: homeMember.id, role: "member" },
      { squadId: away.id, userId: awayOwner.id, role: "owner" }, { squadId: away.id, userId: awayMember.id, role: "member" },
      { squadId: home.id, userId: dual.id, role: "manager" }, { squadId: away.id, userId: dual.id, role: "manager" },
      { squadId: home.id, userId: neutral.id, role: "member" }, { squadId: away.id, userId: neutral.id, role: "member" },
    ]);
    const [match] = await harness.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: home.id, awaySquadId: away.id,
      awaySquadAcceptedAt: now, hostId: host.id, venueId: venue.id, kickoffAt: new Date("2026-09-14T12:00:00Z"),
      status: "filling", minPlayers: 10, homeMinPlayers: 5, awayMinPlayers: 5,
      homeSharesLineup: true, awaySharesLineup: false, teamMode: "auto", lineupRevision: 1,
      lineupGeneratedAt: now, homeLineupSource: "generated", awayLineupSource: "generated" }).returning();
    if (!match) throw new Error("Missing match");
    const roster = await harness.db.insert(matchPlayers).values([host, homeMember, awayOwner, awayMember].map((person, index) => ({
      matchId: match.id, userId: person.id, squadId: index < 2 ? home.id : away.id,
      rsvp: "in" as const, isVerified: true, team: index < 2 ? "a" as const : "b" as const,
      lineupPosition: index < 2 ? "def" as const : "mid" as const, lineupOrdinal: index % 2 + 1,
    }))).returning();
    expect(roster).toHaveLength(4);
    const service = createMatchService(harness.db);
    return { host, homeMember, awayOwner, awayMember, dual, neutral, home, away, venue, match, roster, service };
  }
  async function canonical(id: string) {
    return harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, id)).orderBy(matchPlayers.id);
  }
  async function eventCount(id: string) { return (await harness.db.select().from(events).where(eq(events.matchId, id))).length; }
  function pushSender() {
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const send: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map(token => ({ token, status: 200, outcome: "delivered" as const }));
    };
    return { send, calls };
  }
  const conflict = { code: "lineup_conflict" };

  it.each(["home", "away"] as const)("extends the %s controller's lineup window without extending attendance", async side => {
    const f = await seed();
    const end = new Date(f.match.kickoffAt.getTime() + f.match.durationMin * 60_000);
    vi.setSystemTime(new Date(end.getTime() + 19 * 60_000));
    const actor = side === "home" ? f.host : f.awayOwner;
    const squad = side === "home" ? f.home : f.away;
    const detail = await f.service.get(f.match.id, actor.id, squad.id);
    expect(detail.status).toBe("completed");
    expect(detail.viewer.canCheckIn).toBe(true);
    const assignments = detail.players.filter(player => player.squadId === squad.id).flatMap(player =>
      player.team && player.lineupSlot ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }] : []);
    expect(assignments).toHaveLength(2);
    await expect(saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id,
      input: { sideSquadId: squad.id, expectedRevision: detail.lineup.revision,
        expectedSettingsRevision: detail.squadMatchSettings!.revision, assignments } }, null))
      .resolves.toBe(detail.lineup.revision + 1);
    expect(scheduledRatingRevealAt(f.match.kickoffAt, f.match.durationMin))
      .toEqual(new Date(end.getTime() + 16 * 60 * 60_000));
    vi.setSystemTime(new Date(end.getTime() + 20 * 60_000));
    expect((await f.service.get(f.match.id, actor.id, squad.id)).viewer.canCheckIn).toBe(false);
    await expect(saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id,
      input: { sideSquadId: squad.id, expectedRevision: detail.lineup.revision + 1,
        expectedSettingsRevision: detail.squadMatchSettings!.revision, assignments } }, null))
      .resolves.toBe(detail.lineup.revision + 2);
    vi.setSystemTime(new Date(end.getTime() + 16 * 60 * 60_000));
    await expect(saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id,
      input: { sideSquadId: squad.id, expectedRevision: detail.lineup.revision + 2,
        expectedSettingsRevision: detail.squadMatchSettings!.revision, assignments } }, null))
      .rejects.toMatchObject({ code: "rsvp_closed" });
  });

  it.each([[true, true], [true, false], [false, true], [false, false]])("redacts ID/slug and public positions for shares %s/%s", async (homeShares, awayShares) => {
    const f = await seed();
    await harness.db.update(matches).set({ homeSharesLineup: homeShares, awaySharesLineup: awayShares }).where(eq(matches.id, f.match.id));
    for (const viewer of [f.host, f.awayOwner, f.neutral]) {
      const id = await f.service.get(f.match.id, viewer.id);
      const slug = await f.service.getBySlug(f.match.slug, viewer.id);
      expect(slug).toEqual(id);
      expect(matchDetailSchema.safeParse(id).success).toBe(true);
      expect(build18MatchDetailSchema.safeParse(id).success).toBe(true);
      const homeVisible = viewer === f.host || homeShares;
      const awayVisible = viewer === f.awayOwner || awayShares;
      for (const player of id.players) {
        const visible = player.squadId === f.home.id ? homeVisible : awayVisible;
        expect(player.team !== null).toBe(visible);
        expect(player.lineupSlot !== null).toBe(visible);
        if (!visible) expect(player).toMatchObject({ rating: null, preferredPositions: [] });
      }
      expect(id.counts.confirmed).toBe(4);
      expect(id.viewer.viewerSquadId).toBe(viewer === f.host ? f.home.id : viewer === f.awayOwner ? f.away.id : null);
    }
    const list = await f.service.list(f.awayOwner.id);
    expect(build18MatchSummarySchema.array().safeParse(list).success).toBe(true);
    expect(list.find(match => match.id === f.match.id)?.viewer.viewerSquadId).toBe(f.away.id);
    expect(list.find(match => match.id === f.match.id)?.squadMatchSettings?.awaySharesLineup).toBe(awayShares);
    const guestRows = await harness.db.insert(matchPlayers).values([
      { matchId: f.match.id, squadId: f.home.id, guestName: "Home guest", source: "host_added", isVerified: true, rsvp: "in", guestPreferredPosition: "fwd" },
      { matchId: f.match.id, squadId: f.away.id, guestName: "Away guest", source: "host_added", isVerified: true, rsvp: "in", guestPreferredPosition: "gk" },
    ]).returning();
    expect(guestRows).toHaveLength(2);
    const pub = await getPublicMatch(harness.db, f.match.slug, f.dual.id);
    expect(build18PublicMatchSchema.safeParse(pub).success).toBe(true);
    expect(pub.players.find(player => player.displayName === "Home guest")?.preferredPosition).toBe(homeShares ? "fwd" : null);
    expect(pub.players.find(player => player.displayName === "Away guest")?.preferredPosition).toBe(awayShares ? "gk" : null);
    expect(JSON.stringify(pub)).not.toMatch(/lineupSlot|sideSources|viewerSquadId/);
    expect((await canonical(f.match.id)).filter(player => f.roster.some(original => original.id === player.id))
      .every(player => player.lineupPosition !== null)).toBe(true);
  });

  it("Build 18's all-roster editor cannot prefill a hidden opposing lineup", async () => {
    const f = await seed();
    const stored = await canonical(f.match.id);
    expect(stored.every(player => player.team !== null && player.lineupPosition !== null)).toBe(true);
    const detail = await f.service.get(f.match.id, f.host.id);
    const eligible = detail.players.filter(player => player.isVerified &&
      (player.rsvp === "in" || player.rsvp === "conditional"));
    // df5bce1:apps/mobile/src/app/lineup/[id].tsx starts with [] unless
    // every confirmed player's team and slot is available, then requires a
    // complete all-roster assignment before it enables Save.
    const existing = eligible.filter(player => player.team && player.lineupSlot);
    expect(eligible).toHaveLength(4);
    expect(existing).toHaveLength(2);
    expect(detail.viewer.canEditLineup).toBe(true);
    expect(build18MatchDetailSchema.safeParse(detail).success).toBe(true);
  });

  it("uses explicit authorized context before immutable roster identity; dual no-row reads are neutral", async () => {
    const f = await seed();
    await harness.db.insert(squadMembers).values({ squadId: f.away.id, userId: f.host.id, role: "manager" });
    const defaultRead = await f.service.get(f.match.id, f.host.id);
    const selected = await f.service.get(f.match.id, f.host.id, f.away.id);
    expect(defaultRead.viewer.viewerSquadId).toBe(f.home.id);
    expect(defaultRead.players.filter(player => player.squadId === f.away.id).every(player => player.team === null)).toBe(true);
    expect(selected.viewer.viewerSquadId).toBe(f.away.id);
    expect(selected.players.every(player => player.team !== null)).toBe(true);
    expect(selected.players.find(player => player.userId === f.host.id)?.squadId).toBe(f.home.id);
    const dual = await f.service.get(f.match.id, f.dual.id);
    expect(dual.viewer).toMatchObject({ viewerSquadId: null, sideSelectionNeeded: true });
    expect(dual.players.filter(player => player.squadId === f.away.id).every(player => player.team === null)).toBe(true);
    await harness.db.delete(squadMembers).where(and(eq(squadMembers.userId, f.host.id), eq(squadMembers.squadId, f.away.id)));
    await expect(f.service.get(f.match.id, f.host.id, f.away.id)).rejects.toMatchObject({ code: "forbidden" });
    await expect(f.service.get(f.match.id, f.homeMember.id, f.away.id)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("derives old generated/stale/colour metadata only from visible assignments", async () => {
    const f = await seed();
    const before = await f.service.get(f.match.id, f.host.id);
    expect(before.lineup).toMatchObject({ generated: true, isStale: false, sideSources: { home: "generated", away: null } });
    const away = f.roster.filter(player => player.squadId === f.away.id);
    expect(away.every(player => player.lineupPosition !== null)).toBe(true);
    await saveSideLineup(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id, now,
      input: { sideSquadId: f.away.id, expectedRevision: 1, expectedSettingsRevision: 0,
        assignments: away.map((player, index) => ({ playerId: player.id, team: "b",
          slot: { position: index === 0 ? "gk" : "fwd", ordinal: 1 } })) } }, null);
    await harness.db.update(matchPlayers).set({ team: null, lineupPosition: null, lineupOrdinal: null })
      .where(eq(matchPlayers.id, away[0]!.id));
    const after = await f.service.get(f.match.id, f.host.id);
    expect(after.lineup).toMatchObject({ generated: true, isStale: false, sideSources: before.lineup.sideSources,
      teamColours: before.lineup.teamColours });
    expect(after.players.filter(player => player.squadId === f.away.id).every(player => player.lineupSlot === null)).toBe(true);
    await harness.db.update(matches).set({ homeSharesLineup: false, teamAColour: "red", teamBColour: "green" })
      .where(eq(matches.id, f.match.id));
    const neutral = await f.service.get(f.match.id, f.neutral.id);
    expect(neutral.lineup).toMatchObject({ generated: false, isStale: false,
      sideSources: { home: null, away: null }, teamColours: { a: "green", b: "white" } });
    expect(neutral.players.every(player => player.lineupSlot === null)).toBe(true);
    await harness.db.update(matches).set({ teamAColour: "blue", teamBColour: "white" }).where(eq(matches.id, f.match.id));
    expect((await f.service.get(f.match.id, f.neutral.id)).lineup.teamColours).toEqual(neutral.lineup.teamColours);
    const home = f.roster.find(player => player.squadId === f.home.id)!;
    await harness.db.update(matchPlayers).set({ team: null, lineupPosition: null, lineupOrdinal: null }).where(eq(matchPlayers.id, home.id));
    expect((await f.service.get(f.match.id, f.host.id)).lineup.isStale).toBe(false);
  });

  it.each(["pending", "accepted", "declined", "post-kickoff"])("retains away controller identity with no RSVP row when %s", async phase => {
    const f = await seed();
    await harness.db.delete(matchPlayers).where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.awayOwner.id)));
    await harness.db.update(matches).set({ awaySquadAcceptedAt: phase === "accepted" ? now : null,
      awaySquadDeclinedAt: phase === "declined" ? now : null, awayMinPlayers: phase === "accepted" ? 5 : null,
      kickoffAt: phase === "post-kickoff" ? now : f.match.kickoffAt }).where(eq(matches.id, f.match.id));
    const detail = await f.service.get(f.match.id, f.awayOwner.id);
    expect(detail.players.some(player => player.userId === f.awayOwner.id)).toBe(false);
    expect(detail.viewer.viewerSquadId).toBe(f.away.id);
    expect(detail.viewer.canRespondForAwaySquad).toBe(phase === "pending");
    if (phase === "post-kickoff") expect(detail.invitationState?.confirmation).toBe("unconfirmed");
  });

  it("scopes side save/generate, revisions and refusal to the represented side", async () => {
    const f = await seed();
    const before = await canonical(f.match.id);
    const own: LineupAssignment[] = before.filter(player => player.squadId === f.home.id).map((player, index) => ({
      playerId: player.id, team: "a", slot: { position: index === 0 ? "gk" : "fwd", ordinal: 1 },
    }));
    const input = { sideSquadId: f.home.id, expectedRevision: 1, expectedSettingsRevision: 0, assignments: own };
    await saveSideLineup(harness.db, { matchId: f.match.id, actorId: f.host.id, input, now }, null);
    expect((await canonical(f.match.id)).filter(player => player.squadId === f.away.id)).toEqual(before.filter(player => player.squadId === f.away.id));
    const projected = await f.service.get(f.match.id, f.host.id, f.home.id);
    expect(projected.lineup.sideSources).toEqual({ home: "manual", away: null });
    expect(projected.players.filter(player => player.squadId === f.away.id).every(player => player.lineupSlot === null)).toBe(true);
    await expect(saveSideLineup(harness.db, { matchId: f.match.id, actorId: f.host.id, input, now }, null)).rejects.toMatchObject(conflict);
    await expect(generateSideLineup(harness.db, { matchId: f.match.id, actorId: f.homeMember.id, input: {
      sideSquadId: f.home.id, expectedRevision: 2, expectedSettingsRevision: 0 }, now }, null)).rejects.toMatchObject({ code: "forbidden" });
    await harness.db.insert(squadMembers).values({ squadId: f.away.id, userId: f.host.id, role: "member" });
    await expect(generateSideLineup(harness.db, { matchId: f.match.id, actorId: f.host.id, input: {
      sideSquadId: f.away.id, expectedRevision: 2, expectedSettingsRevision: 0 }, now }, null)).rejects.toMatchObject({ code: "forbidden" });
    const manual = (await canonical(f.match.id)).filter(player => player.squadId === f.home.id);
    await generateSideLineup(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id, input: {
      sideSquadId: f.away.id, expectedRevision: 2, expectedSettingsRevision: 0 }, now }, null);
    expect((await canonical(f.match.id)).filter(player => player.squadId === f.home.id)).toEqual(manual);
    await expect(saveLineup(harness.db, { matchId: f.match.id, hostId: f.awayOwner.id,
      input: { expectedRevision: 3, assignments: [] }, now }, null)).resolves.toBe(4);
    expect((await canonical(f.match.id)).filter(player => player.squadId === f.home.id)).toEqual(manual);
    expect((await canonical(f.match.id)).filter(player => player.squadId === f.away.id)
      .every(player => player.team === null && player.lineupPosition === null && player.lineupOrdinal === null)).toBe(true);
  });

  it.each(["home", "away"] as const)("accepts a frozen Build 19 own-side save from the %s chair without changing the other side", async side => {
    const f = await seed();
    const actor = side === "home" ? f.host : f.awayOwner;
    const ownSquad = side === "home" ? f.home : f.away;
    const otherSquad = side === "home" ? f.away : f.home;
    const ownBench = f.roster.filter(player => player.squadId === ownSquad.id).at(-1);
    const opposingBench = f.roster.filter(player => player.squadId === otherSquad.id).at(-1);
    if (!ownBench || !opposingBench) throw new Error("Missing bench candidate");
    await harness.db.update(matchPlayers).set({ team: null, lineupPosition: null, lineupOrdinal: null })
      .where(inArray(matchPlayers.id, [ownBench.id, opposingBench.id]));
    const before = await canonical(f.match.id);
    let ownIndex = 0;
    const ownAssignments: LineupAssignment[] = before.flatMap((player) =>
      player.squadId === ownSquad.id && player.team && player.lineupPosition && player.lineupOrdinal !== null ? [{
      playerId: player.id, team: player.team,
      slot: { position: ownIndex++ === 0 ? "gk" : "fwd", ordinal: 1 },
    }] : []);

    await expect(saveLineup(harness.db, { matchId: f.match.id, hostId: actor.id, input: {
      expectedRevision: 1, assignments: ownAssignments, teamColours: { a: "green", b: "white" },
    }, now }, null)).resolves.toBe(2);

    const after = await canonical(f.match.id);
    expect(after.filter(player => player.squadId === otherSquad.id))
      .toEqual(before.filter(player => player.squadId === otherSquad.id));
    expect(after.find(player => player.id === opposingBench.id)).toMatchObject({
      team: null, lineupPosition: null, lineupOrdinal: null,
    });
    expect(after.find(player => player.id === ownBench.id)).toMatchObject({
      team: null, lineupPosition: null, lineupOrdinal: null,
    });
    expect(after.filter(player => player.squadId === ownSquad.id && player.team &&
      player.lineupPosition && player.lineupOrdinal !== null).map(player => ({
      playerId: player.id, team: player.team,
      slot: { position: player.lineupPosition, ordinal: player.lineupOrdinal },
    }))).toEqual(ownAssignments);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored).toMatchObject(side === "home"
      ? { homeLineupSource: "manual", awayLineupSource: "generated" }
      : { homeLineupSource: "generated", awayLineupSource: "manual" });
  });

  it.each(["home", "away"] as const)("accepts a Build 18 whole-roster save from the %s chair without changing the other side", async side => {
    const f = await seed();
    const actor = side === "home" ? f.host : f.awayOwner;
    const ownSquad = side === "home" ? f.home : f.away;
    const otherSquad = side === "home" ? f.away : f.home;
    const opposingBench = f.roster.filter(player => player.squadId === otherSquad.id).at(-1);
    if (!opposingBench) throw new Error("Missing opposing bench candidate");
    await harness.db.update(matchPlayers).set({ team: null, lineupPosition: null, lineupOrdinal: null })
      .where(eq(matchPlayers.id, opposingBench.id));
    const before = await canonical(f.match.id);
    let ownIndex = 0;
    const assignments: LineupAssignment[] = before.flatMap((player) =>
      player.team && player.lineupPosition && player.lineupOrdinal !== null ? [{
      playerId: player.id, team: player.team, slot: player.squadId === ownSquad.id
        ? { position: ownIndex++ === 0 ? "gk" : "fwd", ordinal: 1 }
        : { position: player.lineupPosition, ordinal: player.lineupOrdinal },
    }] : []);
    const ownAssignments = assignments.filter(row => before.some(player => player.id === row.playerId && player.squadId === ownSquad.id));
    // The old editor sends neither a side nor a settings revision, but does
    // submit both teams and their colours in one payload.
    const input = { expectedRevision: 1, assignments, teamColours: { a: "green" as const, b: "white" as const } };
    await expect(saveLineup(harness.db, { matchId: f.match.id, hostId: actor.id, input, now }, null)).resolves.toBe(2);
    const after = await canonical(f.match.id);
    expect(after.filter(player => player.squadId === otherSquad.id)).toEqual(before.filter(player => player.squadId === otherSquad.id));
    expect(after.find(player => player.id === opposingBench.id)).toMatchObject({
      team: null, lineupPosition: null, lineupOrdinal: null,
    });
    expect(after.filter(player => player.squadId === ownSquad.id).map(player => ({
      playerId: player.id, team: player.team, slot: { position: player.lineupPosition, ordinal: player.lineupOrdinal },
    }))).toEqual(ownAssignments);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored).toMatchObject(side === "home" ? { homeLineupSource: "manual", awayLineupSource: "generated" }
      : { homeLineupSource: "generated", awayLineupSource: "manual" });
    const [event] = await harness.db.select().from(events).where(eq(events.matchId, f.match.id));
    expect(event?.payload).toEqual({ revision: 2, sideSquadId: ownSquad.id });

    // Same revision, new request: cross-side movement and silent changes to
    // the opposing positions/colour must fail before any row is touched.
    const opponentChanged = assignments.map(row => {
      const opponent = before.find(player => player.id === row.playerId && player.squadId === otherSquad.id);
      return opponent ? { ...row, slot: {
        position: opponent.lineupPosition === "gk" ? "fwd" as const : "gk" as const,
        ordinal: 1,
      } } : row;
    });
    await expect(saveLineup(harness.db, { matchId: f.match.id, hostId: actor.id,
      input: { ...input, expectedRevision: 2, assignments: opponentChanged }, now }, null)).rejects.toMatchObject(conflict);
    const colourChanged = side === "home" ? { a: "green" as const, b: "blue" as const }
      : { a: "blue" as const, b: "white" as const };
    await expect(saveLineup(harness.db, { matchId: f.match.id, hostId: actor.id,
      input: { ...input, expectedRevision: 2, teamColours: colourChanged }, now }, null)).rejects.toMatchObject(conflict);
    expect(await canonical(f.match.id)).toEqual(after);
    expect(await eventCount(f.match.id)).toBe(1);
  });

  it.each(["home", "away"] as const)("generates only the persisted %s side and keeps its projected view one-sided", async side => {
    const f = await seed();
    const actor = side === "home" ? f.host : f.awayOwner;
    const ownSquad = side === "home" ? f.home : f.away;
    const otherSquad = side === "home" ? f.away : f.home;
    const team = side === "home" ? "a" : "b";
    await harness.db.update(profiles).set({ lineupViewMode: "ours" }).where(eq(profiles.userId, actor.id));
    await harness.db.update(matches).set({ homeLineupSource: "manual", awayLineupSource: "manual" })
      .where(eq(matches.id, f.match.id));
    const before = await canonical(f.match.id);
    const untouched = before.filter(player => player.squadId === otherSquad.id);

    await expect(generateLineup(harness.db, { matchId: f.match.id, hostId: actor.id,
      input: { expectedRevision: 1 }, now }, null)).resolves.toBe(2);

    const after = await canonical(f.match.id);
    expect(after.filter(player => player.squadId === otherSquad.id)).toEqual(untouched);
    expect(after.filter(player => player.squadId === ownSquad.id)
      .every(player => player.team === team && player.lineupPosition !== null)).toBe(true);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored).toMatchObject(side === "home"
      ? { homeLineupSource: "generated", awayLineupSource: "manual" }
      : { homeLineupSource: "manual", awayLineupSource: "generated" });
    const [event] = await harness.db.select().from(events).where(eq(events.matchId, f.match.id));
    expect(event?.payload).toEqual({ revision: 2, sideSquadId: ownSquad.id });

    const projected = await f.service.get(f.match.id, actor.id);
    expect(projected.viewer.lineupView).toEqual({ mode: "ours",
      visibleHome: side === "home", visibleAway: side === "away" });
    expect(projected.players.filter(player => player.squadId === otherSquad.id)
      .every(player => player.team === null && player.lineupSlot === null)).toBe(true);
    expect(projected.players.filter(player => player.squadId === ownSquad.id)
      .every(player => player.team === team && player.lineupSlot !== null)).toBe(true);
  });

  it.each(["home", "away"] as const)("generates the controlled %s side without an actor roster row", async side => {
    const f = await seed();
    const actor = side === "home" ? f.host : f.awayOwner;
    const ownSquadId = side === "home" ? f.home.id : f.away.id;
    const otherSquadId = side === "home" ? f.away.id : f.home.id;
    await harness.db.delete(matchPlayers).where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, actor.id)));
    const before = await canonical(f.match.id);
    expect(before.filter(player => player.squadId === ownSquadId)).toHaveLength(1);
    expect(before.filter(player => player.squadId === otherSquadId)).toHaveLength(2);

    await expect(generateLineup(harness.db, { matchId: f.match.id, hostId: actor.id,
      input: { expectedRevision: 1 }, now }, null)).resolves.toBe(2);
    const after = await canonical(f.match.id);
    expect(after.filter(player => player.squadId === otherSquadId)).toEqual(before.filter(player => player.squadId === otherSquadId));
    expect(after.filter(player => player.squadId === ownSquadId)).toMatchObject([
      { team: side === "home" ? "a" : "b", lineupPosition: expect.any(String) },
    ]);
    expect((await f.service.get(f.match.id, actor.id)).viewer.viewerSquadId).toBe(ownSquadId);
  });

  it.each(["home", "away"] as const)("notifies only the changed %s side once during play", async side => {
    const f = await seed();
    const actor = side === "home" ? f.host : f.awayOwner;
    const teammate = side === "home" ? f.homeMember : f.awayMember;
    const ownSquad = side === "home" ? f.home : f.away;
    const [unchanged] = await harness.db.insert(matchPlayers).values({
      matchId: f.match.id, userId: f.neutral.id, squadId: ownSquad.id, rsvp: "in", isVerified: true,
      team: side === "home" ? "a" : "b", lineupPosition: "fwd", lineupOrdinal: 1,
    }).returning();
    if (!unchanged) throw new Error("Missing unchanged side player");
    const own = [...f.roster.filter(player => player.squadId === ownSquad.id), unchanged];
    const [first, second] = own;
    if (!first || !second) throw new Error("Missing side roster");
    await harness.db.insert(pushTokens).values([f.host, f.homeMember, f.awayOwner, f.awayMember, f.neutral, f.dual]
      .map(person => ({ userId: person.id, token: `live-${person.id}`, platform: "ios" as const })));
    const fake = pushSender();
    const changed: LineupAssignment[] = [
      { playerId: first.id, team: side === "home" ? "a" : "b",
        slot: { position: first.lineupPosition!, ordinal: second.lineupOrdinal! } },
      { playerId: second.id, team: side === "home" ? "a" : "b",
        slot: { position: second.lineupPosition!, ordinal: first.lineupOrdinal! } },
      { playerId: unchanged.id, team: side === "home" ? "a" : "b",
        slot: { position: "fwd", ordinal: 1 } },
    ];
    const liveNow = new Date(f.match.kickoffAt.getTime() + 10 * 60_000);

    await expect(saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id, input: {
      sideSquadId: ownSquad.id, expectedRevision: 1, expectedSettingsRevision: 0, assignments: changed,
    }, now: liveNow }, fake.send)).resolves.toBe(2);

    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.notification.title).toBe("Your side's lineup changed");
    expect([...(fake.calls[0]?.tokens ?? [])].sort()).toEqual([
      `live-${teammate.id}`,
      `live-${f.neutral.id}`,
    ].sort());

    await expect(saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id, input: {
      sideSquadId: ownSquad.id, expectedRevision: 2, expectedSettingsRevision: 0, assignments: changed,
    }, now: new Date(liveNow.getTime() + 5 * 60_000) }, fake.send)).resolves.toBe(3);
    expect(fake.calls).toHaveLength(1);
  });

  it("releases the away lineup independently after the home side already started", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ lockedAt: now, status: "locked", awayLineupSource: null })
      .where(eq(matches.id, f.match.id));
    await harness.db.update(matchPlayers).set({ team: null, lineupPosition: null, lineupOrdinal: null })
      .where(eq(matchPlayers.squadId, f.away.id));
    await harness.db.insert(pushTokens).values([f.host, f.homeMember, f.awayOwner, f.awayMember]
      .map(person => ({ userId: person.id, token: `release-${person.id}`, platform: "ios" as const })));
    const away = f.roster.filter(player => player.squadId === f.away.id);
    const assignments: LineupAssignment[] = away.map((player, index) => ({
      playerId: player.id,
      team: "b",
      slot: { position: index === 0 ? "gk" : "fwd", ordinal: 1 },
    }));
    const fake = pushSender();

    await saveSideLineup(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id, input: {
      sideSquadId: f.away.id, expectedRevision: 1, expectedSettingsRevision: 0, assignments,
    }, now }, fake.send);

    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.notification.title).toBe("Your lineup is final");
    expect(fake.calls[0]?.tokens).toEqual([`release-${f.awayMember.id}`]);
  });

  it("does not generate for a dual controller until a side is selected", async () => {
    const f = await seed();
    const before = await canonical(f.match.id);
    await expect(generateLineup(harness.db, { matchId: f.match.id, hostId: f.dual.id,
      input: { expectedRevision: 1 }, now }, null)).rejects.toMatchObject({ code: "forbidden" });
    expect(await canonical(f.match.id)).toEqual(before);
    expect(await eventCount(f.match.id)).toBe(0);
  });

  it("does not let a roster-side read default choose for a dual controller's legacy generation", async () => {
    const f = await seed();
    await harness.db.insert(squadMembers).values({ squadId: f.away.id, userId: f.host.id, role: "manager" });
    const before = await canonical(f.match.id);
    await expect(generateLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: 1 }, now }, null)).rejects.toMatchObject({ code: "forbidden" });
    expect(await canonical(f.match.id)).toEqual(before);
    expect(await eventCount(f.match.id)).toBe(0);
  });

  it("uses write authority rather than a readable pre-acceptance away context for legacy generation", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ awaySquadAcceptedAt: null, awayMinPlayers: null })
      .where(eq(matches.id, f.match.id));
    const before = await canonical(f.match.id);
    await expect(generateLineup(harness.db, { matchId: f.match.id, hostId: f.awayOwner.id,
      input: { expectedRevision: 1 }, now }, null)).rejects.toMatchObject({ code: "forbidden" });
    expect(await canonical(f.match.id)).toEqual(before);
    expect(await eventCount(f.match.id)).toBe(0);
  });

  it.each(["home", "away"])("preserves manual %s while the other generated side refreshes and locks", async side => {
    const f = await seed();
    const ownSide = side === "home" ? f.home : f.away;
    const otherSide = side === "home" ? f.away : f.home;
    const actor = side === "home" ? f.host : f.awayOwner;
    const team = side === "home" ? "a" as const : "b" as const;
    const own = f.roster.filter(player => player.squadId === ownSide.id).map((player, index) => ({
      playerId: player.id, team, slot: { position: index === 0 ? "gk" as const : "fwd" as const, ordinal: 1 },
    }));
    await saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id, input: {
      sideSquadId: ownSide.id, expectedRevision: 1, expectedSettingsRevision: 0, assignments: own }, now }, null);
    const manual = (await canonical(f.match.id)).filter(player => player.squadId === ownSide.id).map(player => [player.id, player.team, player.lineupPosition, player.lineupOrdinal]);
    const [extra] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id, squadId: otherSide.id,
      guestName: "New confirmation", rsvp: "in", source: "host_added", isVerified: true }).returning();
    expect(extra).toBeDefined();
    expect(await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id, now))).toBe(3);
    expect((await canonical(f.match.id)).find(player => player.id === extra?.id)?.team)
      .toBe(side === "home" ? "b" : "a");
    expect((await canonical(f.match.id)).filter(player => player.squadId === ownSide.id).map(player => [player.id, player.team, player.lineupPosition, player.lineupOrdinal])).toEqual(manual);
    await harness.db.transaction(tx => generateAutomaticLineupOnLock(tx, f.match.id, now));
    expect((await canonical(f.match.id)).filter(player => player.squadId === ownSide.id).map(player => [player.id, player.team, player.lineupPosition, player.lineupOrdinal])).toEqual(manual);
    expect(await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id, now))).toBeNull();
  });

  it.each(["home", "away"] as const)("benches a new confirmation on the generated %s side without starting the opponent", async side => {
    const f = await seed();
    const generatedSquad = side === "home" ? f.home : f.away;
    const untouchedSquad = side === "home" ? f.away : f.home;
    await harness.db.update(matches).set(side === "home"
      ? { homeLineupSource: "generated", awayLineupSource: null, maxPlayers: 4 }
      : { homeLineupSource: null, awayLineupSource: "generated", maxPlayers: 4 }).where(eq(matches.id, f.match.id));
    await harness.db.update(matchPlayers).set({ team: null, lineupPosition: null, lineupOrdinal: null })
      .where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.squadId, untouchedSquad.id)));
    const [extra] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id, squadId: generatedSquad.id,
      guestName: "New confirmation", rsvp: "in", rsvpAt: new Date("2030-01-01T00:00:00.000Z"),
      source: "host_added", isVerified: true }).returning();
    expect(extra).toBeDefined();

    expect(await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id, now))).toBe(2);
    const after = await canonical(f.match.id);
    expect(after.find(player => player.id === extra?.id)).toMatchObject({
      team: null, lineupPosition: null, lineupOrdinal: null,
    });
    expect(after.filter(player => player.squadId === untouchedSquad.id)
      .every(player => player.team === null && player.lineupPosition === null && player.lineupOrdinal === null)).toBe(true);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(stored).toMatchObject(side === "home"
      ? { homeLineupSource: "generated", awayLineupSource: null }
      : { homeLineupSource: null, awayLineupSource: "generated" });

    const [unstartedExtra] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id,
      squadId: untouchedSquad.id, guestName: "Unstarted confirmation", rsvp: "in",
      source: "host_added", isVerified: true }).returning();
    expect(unstartedExtra).toBeDefined();
    expect(await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id, now))).toBeNull();
    const [unstartedAfter] = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, unstartedExtra!.id));
    expect(unstartedAfter).toMatchObject({ team: null, lineupPosition: null, lineupOrdinal: null });
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.lineupRevision).toBe(2);
  });

  it.each(["home", "away"] as const)("promotes only the same-squad bench after lock on the %s side", async side => {
    const f = await seed();
    const squad = side === "home" ? f.home : f.away;
    const opponent = side === "home" ? f.away : f.home;
    const team = side === "home" ? "a" : "b";
    await harness.db.update(matches).set({ maxPlayers: 4, lockedAt: now, status: "locked" })
      .where(eq(matches.id, f.match.id));
    const originalOpponent = (await canonical(f.match.id)).filter(player => player.squadId === opponent.id)
      .map(player => [player.id, player.team, player.lineupPosition, player.lineupOrdinal]);
    const [bench] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id, squadId: squad.id,
      guestName: "Same-side bench", rsvp: "in", rsvpAt: new Date("2030-01-01T00:00:00.000Z"),
      source: "host_added", isVerified: true }).returning();
    expect(bench).toBeDefined();
    expect(await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id, now))).toBe(2);
    expect((await canonical(f.match.id)).find(player => player.id === bench!.id))
      .toMatchObject({ team: null, lineupPosition: null, lineupOrdinal: null });

    const starter = f.roster.find(player => player.squadId === squad.id)!;
    await harness.db.update(matchPlayers).set({ rsvp: "out" }).where(eq(matchPlayers.id, starter.id));
    expect(await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id,
      new Date(now.getTime() + 2_000)))).toBe(3);
    expect((await canonical(f.match.id)).find(player => player.id === bench!.id)?.team).toBe(team);
    expect((await canonical(f.match.id)).filter(player => player.squadId === opponent.id)
      .map(player => [player.id, player.team, player.lineupPosition, player.lineupOrdinal]))
      .toEqual(originalOpponent);
  });

  it("changes sharing atomically without roster/lineup writes; enforces end, side and stale guards", async () => {
    const f = await seed();
    const before = await canonical(f.match.id);
    const input = { sideSquadId: f.away.id, expectedSettingsRevision: 0, shareLineupWithOpponent: true };
    await expect(updateSideSharing(harness.db, { matchId: f.match.id, actorId: f.host.id, input, now })).rejects.toMatchObject({ code: "forbidden" });
    expect(await updateSideSharing(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id, input, now })).toBe(1);
    expect(await canonical(f.match.id)).toEqual(before);
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.lineupRevision).toBe(1);
    expect(await eventCount(f.match.id)).toBe(1);
    await expect(updateSideSharing(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id, input, now })).rejects.toMatchObject(conflict);
    expect(await updateSideSharing(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id, input: { ...input, expectedSettingsRevision: 1 }, now })).toBe(1);
    expect(await eventCount(f.match.id)).toBe(1);
    await expect(updateSideSharing(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      input: { ...input, expectedSettingsRevision: 1, shareLineupWithOpponent: false },
      now: new Date(f.match.kickoffAt.getTime() + 90 * 60_000) })).rejects.toMatchObject({ code: "rsvp_closed" });
    await expect(generateSideLineup(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      input: { sideSquadId: f.away.id, expectedRevision: 1, expectedSettingsRevision: 0 }, now }, null)).rejects.toMatchObject(conflict);
  });

  it("resolves account/explicit/reset across devices without read writes or reset ABA", async () => {
    const f = await seed();
    async function assertFeedChoice() {
      const detail = await f.service.get(f.match.id, f.host.id);
      const feed = (await f.service.list(f.host.id)).find(match => match.id === f.match.id)!;
      expect(feed.viewer.lineupView).toEqual(detail.lineup.view);
      expect(feed.viewer.lineupPreferenceRevision).toBe(detail.lineup.preference?.revision);
      expect(detail.viewer.lineupView).toEqual(detail.lineup.view);
    }
    const empty = await harness.db.select().from(lineupPreferences);
    expect(empty).toEqual([]);
    await f.service.get(f.match.id, f.host.id);
    await f.service.list(f.host.id);
    expect(await harness.db.select().from(lineupPreferences)).toEqual(empty);
    await updateMatchLineupView(harness.db, f.host.id, f.match.id, { sideSquadId: f.home.id, mode: "both", expectedPreferenceRevision: 0 });
    await updateAccountLineupView(harness.db, f.host.id, { mode: "ours", expectedPreferenceRevision: 1 });
    expect((await f.service.get(f.match.id, f.host.id)).lineup.preference).toEqual({ accountMode: "ours", overrideMode: "both", revision: 2 });
    expect((await f.service.get(f.match.id, f.host.id)).lineup.view?.mode).toBe("ours");
    await assertFeedChoice();
    const [neverOpened] = await harness.db.insert(matches).values({ ...f.match, id: crypto.randomUUID(), slug: crypto.randomUUID() }).returning();
    expect(neverOpened).toBeDefined();
    expect((await f.service.list(f.host.id)).find(match => match.id === neverOpened?.id)?.viewer)
      .toMatchObject({ lineupView: { mode: "ours", visibleHome: true, visibleAway: false }, lineupPreferenceRevision: 2 });
    expect(await harness.db.select().from(lineupPreferences)).toHaveLength(1);
    await updateSideSharing(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      input: { sideSquadId: f.away.id, expectedSettingsRevision: 0, shareLineupWithOpponent: true }, now });
    expect((await f.service.get(f.match.id, f.host.id)).lineup.view?.mode).toBe("both");
    await assertFeedChoice();
    await updateMatchLineupView(harness.db, f.host.id, f.match.id, { sideSquadId: f.home.id, mode: null, expectedPreferenceRevision: 2 });
    expect(await harness.db.select().from(lineupPreferences)).toHaveLength(0);
    expect((await f.service.get(f.match.id, f.host.id)).lineup.view?.mode).toBe("ours");
    await assertFeedChoice();
    await expect(updateMatchLineupView(harness.db, f.host.id, f.match.id, { sideSquadId: f.home.id, mode: "both", expectedPreferenceRevision: 0 })).rejects.toMatchObject(conflict);
    await expect(updateMatchLineupView(harness.db, f.homeMember.id, f.match.id, { sideSquadId: f.away.id, mode: "both", expectedPreferenceRevision: 0 })).rejects.toMatchObject({ code: "forbidden" });
    expect((await f.service.get(f.match.id, f.awayOwner.id)).lineup.preference?.accountMode).toBe("both");
    await updateMatchLineupView(harness.db, f.homeMember.id, f.match.id, { sideSquadId: f.home.id, mode: "ours", expectedPreferenceRevision: 0 });
    expect(await harness.db.select().from(lineupPreferences)).toHaveLength(1);
    await harness.db.delete(users).where(eq(users.id, f.homeMember.id));
    expect(await harness.db.select().from(lineupPreferences)).toHaveLength(0);
  });

  it("requires explicit numbers and feasible capacity before creation/acceptance effects", async () => {
    const f = await seed();
    const input = { homeSquadId: f.home.id, awaySquadId: f.away.id, venueId: f.venue.id,
      kickoffAt: f.match.kickoffAt.toISOString(), durationMin: 90, homeMinPlayers: 5,
      maxPlayers: 6, teamMode: "none" as const, requiredRoles: [], notes: null };
    const count = (await harness.db.select().from(matches)).length;
    await expect(f.service.createSquadMatch(input, f.host.id)).rejects.toMatchObject({ code: "validation_failed" });
    expect(await harness.db.select().from(matches)).toHaveLength(count);
    const created = await f.service.createSquadMatch({ ...input, maxPlayers: 7 }, f.host.id);
    const beforeEvents = await eventCount(created.id);
    const beforeRows = await canonical(created.id);
    await expect(f.service.acceptSquadMatch(created.id, f.awayOwner.id)).rejects.toMatchObject({ code: "validation_failed" });
    await expect(f.service.acceptSquadMatch(created.id, f.awayOwner.id, { awayMinPlayers: 3 })).rejects.toMatchObject({ code: "validation_failed" });
    expect(await eventCount(created.id)).toBe(beforeEvents);
    expect(await canonical(created.id)).toEqual(beforeRows);
    expect((await f.service.get(created.id, f.awayOwner.id)).opponentResponse?.status).toBe("pending");
    const accepted = await f.service.acceptSquadMatch(created.id, f.awayOwner.id, { awayMinPlayers: 2, shareLineupWithOpponent: false });
    expect(accepted.minPlayers).toBe(7);
    expect(accepted.squadMatchSettings).toMatchObject({ homeMinPlayers: 5, awayMinPlayers: 2, awaySharesLineup: false });
  });

  it("keeps unconfirmed history usable while reviewing confirmed players after kickoff", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ kickoffAt: new Date(now.getTime() - 90 * 60_000),
      awaySquadAcceptedAt: null, awayMinPlayers: null, lockedAt: null }).where(eq(matches.id, f.match.id));
    await harness.db.update(squads).set({ suspendedAt: now }).where(eq(squads.id, f.away.id));
    const beforeRows = await canonical(f.match.id);
    const beforeProfiles = await harness.db.select().from(profiles).orderBy(profiles.userId);
    const detail = await f.service.get(f.match.id, f.host.id);
    expect(detail.status).toBe("completed");
    expect(detail.invitationState).toMatchObject({ confirmation: "unconfirmed", isOpen: false });
    expect(detail.awaySquad).toBeNull();
    expect(detail.players.filter(player => player.squadId === f.away.id).every(player => player.lineupSlot === null)).toBe(true);
    expect((await f.service.list(f.host.id)).some(match => match.id === f.match.id)).toBe(true);
    await adjudicateNoShows(harness.db, { matchId: f.match.id, now: new Date(now.getTime() + 20 * 60_000) });
    const afterRows = await canonical(f.match.id);
    // #270 (owner-approved): nobody attended, so the close marks nobody absent; rows stay as they were.
    expect(afterRows.map((row) => row.attendance)).toEqual(beforeRows.map((row) => row.attendance));
    expect(afterRows.map(({ attendance: _attendance, updatedAt: _updatedAt, ...row }) => row))
      .toEqual(beforeRows.map(({ attendance: _attendance, updatedAt: _updatedAt, ...row }) => row));
    await expect(submitRating(harness.db, { matchId: f.match.id, playerId: f.roster[1]!.id,
      raterId: f.host.id, input: { stars: 4 }, now })).rejects.toMatchObject({ code: "rsvp_closed" });
    expect(await harness.db.select().from(ratings).where(eq(ratings.matchId, f.match.id))).toEqual([]);
    expect(await harness.db.select().from(profiles).orderBy(profiles.userId)).toEqual(beforeProfiles);
    expect((await harness.db.select().from(events).where(and(
      eq(events.matchId, f.match.id), eq(events.kind, "attendance.close.adjudicated"),
    )))[0]?.payload).toMatchObject({ markedPlayerIds: [], reason: "nobody_present" });
    await harness.db.update(matches).set({ awaySquadAcceptedAt: now, awayMinPlayers: 5 }).where(eq(matches.id, f.match.id));
    await expect(f.service.get(f.match.id, f.host.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(adjudicateNoShows(harness.db, { matchId: f.match.id, now })).rejects.toMatchObject({ code: "not_found" });
  });

  it("retains home check-ins and checked-in same-side ratings on an unanswered home game", async () => {
    const f = await seed();
    const end = new Date(now.getTime() + 90 * 60_000);
    const revealAt = scheduledRatingRevealAt(now, 90);
    await harness.db.update(matches).set({ kickoffAt: now, awaySquadAcceptedAt: null, awayMinPlayers: null,
      lockedAt: null, ratingsRevealAt: revealAt }).where(eq(matches.id, f.match.id));
    await harness.db.delete(matchPlayers).where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.squadId, f.away.id)));
    await harness.db.insert(accounts).values([f.host, f.homeMember, f.awayMember].map(person => ({
      id: crypto.randomUUID(), userId: person.id, accountId: crypto.randomUUID(), providerId: "google" })));
    await harness.db.update(squads).set({ suspendedAt: now }).where(eq(squads.id, f.away.id));
    const input = { lat: f.venue.lat, lng: f.venue.lng, accuracyM: 1 };
    const homeRow = f.roster.find(player => player.userId === f.homeMember.id)!;
    await checkIn(harness.db, { matchId: f.match.id, userId: f.host.id, input, now });
    await expect(checkIn(harness.db, { matchId: f.match.id, userId: f.awayMember.id, input, now }))
      .rejects.toMatchObject({ code: "forbidden" });
    await expect(submitRating(harness.db, { matchId: f.match.id, playerId: homeRow.id, raterId: f.host.id, input: { stars: 4 }, now }))
      .rejects.toMatchObject({ code: "rsvp_closed" });
    vi.setSystemTime(end);
    await expect(submitRating(harness.db, { matchId: f.match.id, playerId: homeRow.id, raterId: f.host.id, input: { stars: 4 }, now: end }))
      .rejects.toMatchObject({ code: "forbidden" });
    await expect(submitRating(harness.db, { matchId: f.match.id, playerId: f.roster[0]!.id, raterId: f.homeMember.id, input: { stars: 4 }, now: end }))
      .resolves.toMatchObject({ playerId: f.roster[0]!.id });
    await expect(checkIn(harness.db, { matchId: f.match.id, userId: f.homeMember.id, input, now: new Date(end.getTime() + 20 * 60_000) }))
      .rejects.toMatchObject({ code: "outside_checkin_window" });
    await checkIn(harness.db, { matchId: f.match.id, userId: f.homeMember.id, input, now: new Date(end.getTime() - 1) });
    const before = await canonical(f.match.id);
    expect(before).toHaveLength(2);
    expect(before.every(player => player.checkedInAt !== null)).toBe(true);
    await adjudicateNoShows(harness.db, { matchId: f.match.id, now: new Date(end.getTime() + 20 * 60_000) });
    expect(await canonical(f.match.id)).toEqual(before);
    expect(await submitRating(harness.db, { matchId: f.match.id, playerId: homeRow.id, raterId: f.host.id, input: { stars: 4 }, now: end }))
      .toMatchObject({ playerId: homeRow.id, stars: 4 });
    expect(await harness.db.select().from(ratings).where(eq(ratings.matchId, f.match.id))).toHaveLength(2);
    vi.setSystemTime(revealAt);
    await expect(submitRating(harness.db, { matchId: f.match.id, playerId: homeRow.id, raterId: f.host.id, input: { stars: 5 }, now: revealAt }))
      .rejects.toMatchObject({ code: "rsvp_closed" });
    await revealRatings(harness.db, { matchId: f.match.id, now: revealAt });
    const settled = await f.service.get(f.match.id, f.host.id);
    expect(settled).toMatchObject({ status: "settled", invitationState: { confirmation: "unconfirmed", isOpen: false } });
    expect(settled.players).toHaveLength(2);
    expect((await f.service.list(f.host.id)).some(match => match.id === f.match.id)).toBe(true);
  });

  it.each([[-1, "filling"], [0, "live"], [90 * 60_000 - 1, "live"], [90 * 60_000, "completed"]] as const)
    ("uses one response clock at unanswered kickoff offset %s", async (offset, status) => {
      const f = await seed();
      await harness.db.update(matches).set({ kickoffAt: now, awaySquadAcceptedAt: null, awayMinPlayers: null }).where(eq(matches.id, f.match.id));
      vi.setSystemTime(new Date(now.getTime() + offset));
      const before = await canonical(f.match.id);
      const detail = await f.service.get(f.match.id, f.awayOwner.id);
      expect(detail.status).toBe(status);
      expect(detail.invitationState).toMatchObject({ isOpen: offset < 0, confirmation: offset < 0 ? "pending" : "unconfirmed" });
      expect(detail.viewer).toMatchObject({ viewerSquadId: f.away.id, canRespondForAwaySquad: offset < 0 });
      expect(await canonical(f.match.id)).toEqual(before);
      expect(await eventCount(f.match.id)).toBe(0);
    });

  it("uses both thresholds in RSVP/approval/role composition and retains first-lock history", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ homeMinPlayers: 2, awayMinPlayers: 2, minPlayers: 4 }).where(eq(matches.id, f.match.id));
    await harness.db.update(matchPlayers).set({ rsvp: "out" }).where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.awayMember.id)));
    expect((await f.service.get(f.match.id, f.host.id)).status).toBe("filling");
    await setRsvp(harness.db, { matchId: f.match.id, userId: f.awayMember.id, requested: "conditional", now });
    const locked = await f.service.get(f.match.id, f.host.id);
    expect(locked.status).toBe("locked"); expect(locked.lockedAt).not.toBeNull();
    await setRsvp(harness.db, { matchId: f.match.id, userId: f.homeMember.id, requested: "out", now });
    const atRisk = await f.service.get(f.match.id, f.host.id);
    expect(atRisk.status).toBe("at_risk"); expect(atRisk.lockedAt).toBe(locked.lockedAt);
    const [guest] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id, squadId: f.home.id,
      guestName: "Pending home", source: "web_guest", isVerified: false, rsvp: "in" }).returning();
    if (!guest) throw new Error("Guest missing");
    expect((await f.service.get(f.match.id, f.host.id)).status).toBe("at_risk");
    await approveGuest(harness.db, { matchId: f.match.id, playerId: guest.id, hostId: f.host.id, now });
    const recovered = await f.service.get(f.match.id, f.host.id);
    expect(recovered.status).toBe("locked"); expect(recovered.lockedAt).toBe(locked.lockedAt);
    expect((await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, "match.locked"))))).toHaveLength(2);
  });

  it("hydrates independent asymmetric thresholds through role lock and recovery", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ homeMinPlayers: 7, awayMinPlayers: 3, minPlayers: 10 }).where(eq(matches.id, f.match.id));
    await harness.db.delete(matchPlayers).where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.awayMember.id)));
    await harness.db.insert(matchPlayers).values(Array.from({ length: 7 }, (_, index) => ({ matchId: f.match.id,
      squadId: f.home.id, guestName: `Home confirmation ${index}`, source: "host_added" as const, isVerified: true, rsvp: "in" as const })));
    const insufficient = await f.service.get(f.match.id, f.host.id);
    expect(insufficient.squadMatchSettings).toMatchObject({ homeConfirmed: 9, awayConfirmed: 1 });
    expect(insufficient.status).toBe("filling");
    await harness.db.insert(matchRoles).values({ matchId: f.match.id, kind: "ball", isRequired: true });
    const stillShort = await f.service.claimRole(f.match.id, { kind: "ball" }, f.host.id);
    expect(stillShort).toMatchObject({ status: "filling", lockedAt: null });
    expect(await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, "match.locked")))).toEqual([]);
    await f.service.releaseRole(f.match.id, { kind: "ball" }, f.host.id);
    await harness.db.insert(matchPlayers).values(Array.from({ length: 2 }, (_, index) => ({ matchId: f.match.id,
      squadId: f.away.id, guestName: `Away confirmation ${index}`, source: "host_added" as const, isVerified: true, rsvp: "in" as const })));
    expect((await f.service.get(f.match.id, f.host.id)).status).toBe("filling");
    const locked = await f.service.claimRole(f.match.id, { kind: "ball" }, f.host.id);
    expect(locked).toMatchObject({ status: "locked", squadMatchSettings: { homeConfirmed: 9, awayConfirmed: 3 } });
    expect(locked.lockedAt).not.toBeNull();
    expect(locked.players.filter(player => player.squadId === f.away.id).every(player => player.lineupSlot === null)).toBe(true);
    const atRisk = await f.service.releaseRole(f.match.id, { kind: "ball" }, f.host.id);
    expect(atRisk).toMatchObject({ status: "at_risk", lockedAt: locked.lockedAt });
    const recovered = await f.service.claimRole(f.match.id, { kind: "ball" }, f.host.id);
    expect(recovered).toMatchObject({ status: "locked", lockedAt: locked.lockedAt });
    expect(await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, "match.locked")))).toHaveLength(2);
  });

  it("samples acceptance time after acquiring the real loader lock without expired writes", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ awaySquadAcceptedAt: null, awayMinPlayers: null }).where(eq(matches.id, f.match.id));
    const original = repository.loadMatchForUpdate;
    const spy = vi.spyOn(repository, "loadMatchForUpdate").mockImplementationOnce(async (tx, id) => {
      const loaded = await original(tx, id);
      vi.setSystemTime(f.match.kickoffAt);
      return loaded;
    });
    try {
      await expect(f.service.acceptSquadMatch(f.match.id, f.awayOwner.id, { awayMinPlayers: 5 })).rejects.toMatchObject({ code: "rsvp_closed" });
      expect(await eventCount(f.match.id)).toBe(0);
      expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.awaySquadAcceptedAt).toBeNull();
    } finally { spy.mockRestore(); }
  });

  it.each(["decline", "convert"] as const)("samples %s time after lock acquisition without expired writes", async action => {
    const f = await seed();
    await harness.db.update(matches).set({ awaySquadAcceptedAt: null, awayMinPlayers: null }).where(eq(matches.id, f.match.id));
    const beforeRows = await canonical(f.match.id);
    const original = repository.loadMatchForUpdate;
    const spy = vi.spyOn(repository, "loadMatchForUpdate").mockImplementationOnce(async (tx, id) => {
      const loaded = await original(tx, id);
      vi.setSystemTime(f.match.kickoffAt);
      return loaded;
    });
    try {
      const write = action === "decline" ? f.service.declineSquadMatch(f.match.id, f.awayOwner.id)
        : f.service.convertSquadMatch(f.match.id, { teamMode: "auto" }, f.host.id);
      await expect(write).rejects.toMatchObject({ code: "rsvp_closed" });
      expect(await canonical(f.match.id)).toEqual(beforeRows);
      expect(await eventCount(f.match.id)).toBe(0);
      expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0])
        .toMatchObject({ awaySquadId: f.away.id, awaySquadAcceptedAt: null, awaySquadDeclinedAt: null, homeMinPlayers: 5 });
    } finally { spy.mockRestore(); }
  });

  it.each(['home','away'] as const)('slots a newcomer only into the manual %s side and leaves opposing rows untouched',async side=>{
    const f=await seed(),team=side==='home'?'a' as const:'b' as const;
    const own=side==='home'?f.home:f.away, other=side==='home'?f.away:f.home, actor=side==='home'?f.host:f.awayOwner;
    await harness.db.update(matches).set({maxPlayers:6}).where(eq(matches.id,f.match.id));
    const ownAssignments=f.roster.filter(row=>row.squadId===own.id).map((row,index)=>({playerId:row.id,team,slot:{position:'def' as const,ordinal:index+1}}));
    await saveSideLineup(harness.db,{matchId:f.match.id,actorId:actor.id,input:{sideSquadId:own.id,expectedRevision:1,expectedSettingsRevision:0,assignments:ownAssignments},now},null);
    const before=await canonical(f.match.id);
    const [extra]=await harness.db.insert(matchPlayers).values({matchId:f.match.id,squadId:own.id,guestName:'Arriving keeper',guestPreferredPosition:'gk',rsvp:'in',isVerified:true,source:'host_added',rsvpAt:now}).returning();
    expect(await harness.db.transaction(tx=>refreshProvisionalAutomaticLineup(tx,f.match.id,now))).toBe(3);
    const after=await canonical(f.match.id);
    expect(after.filter(row=>row.squadId===other.id)).toEqual(before.filter(row=>row.squadId===other.id));
    for(const row of ownAssignments) expect(after.find(player=>player.id===row.playerId)).toMatchObject({team:row.team,lineupPosition:row.slot.position,lineupOrdinal:row.slot.ordinal});
    expect(after.find(row=>row.id===extra?.id)).toMatchObject({team,lineupPosition:'gk',lineupOrdinal:1});
    expect(await harness.db.transaction(tx=>generateAutomaticLineupOnLock(tx,f.match.id,now))).toBeNull();
    expect(await canonical(f.match.id)).toEqual(after);
    const detail=await f.service.get(f.match.id,actor.id);
    expect(detail.lineup.isStale).toBe(false);
    const [overflow]=await harness.db.insert(matchPlayers).values({matchId:f.match.id,squadId:own.id,guestName:'Bench arrival',rsvp:'in',isVerified:true,source:'host_added',rsvpAt:now}).returning();
    await harness.db.transaction(tx=>refreshProvisionalAutomaticLineup(tx,f.match.id,now));
    expect((await canonical(f.match.id)).find(row=>row.id===overflow?.id)).toMatchObject({team:null,lineupPosition:null,lineupOrdinal:null});
    expect(await harness.db.transaction(tx=>refreshProvisionalAutomaticLineup(tx,f.match.id,now))).toBeNull();
  });

  it.each(['home', 'away'] as const)('keeps coming-later players placeable only on their %s side', async side => {
    const f = await seed();
    const actor = side === 'home' ? f.host : f.awayOwner;
    const squad = side === 'home' ? f.home : f.away;
    const incoming = f.roster.find(row => row.userId === (side === 'home' ? f.homeMember.id : f.awayMember.id))!;
    await harness.db.update(matchPlayers).set({ arrangedArrivalAt: new Date(f.match.kickoffAt.getTime() + 20 * 60_000),
      team: null, lineupPosition: null, lineupOrdinal: null }).where(eq(matchPlayers.id, incoming.id));
    const request = { sideSquadId: squad.id, expectedSettingsRevision: 0, expectedRevision: 1 };
    // Fixture settings revision is the stored value, not a client assumption.
    request.expectedSettingsRevision = f.match.squadSettingsRevision;
    const revision = await generateSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id, input: request, now }, null);
    let rows = await canonical(f.match.id);
    expect(rows.find(row => row.id === incoming.id)?.lineupPosition).toBeNull();
    const team = side === 'home' ? 'a' as const : 'b' as const;
    const placed = [{ playerId: incoming.id, team, slot: { position: 'fwd' as const, ordinal: 1 } }];
    await saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id,
      input: { ...request, expectedRevision: revision, assignments: placed }, now }, null);
    rows = await canonical(f.match.id);
    expect(rows.find(row => row.id === incoming.id)).toMatchObject({ team, lineupPosition: 'fwd', lineupOrdinal: 1 });
    await expect(saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id,
      input: { ...request, expectedRevision: revision + 1, assignments: [{ ...placed[0]!, team: team === 'a' ? 'b' : 'a' }] }, now }, null))
      .rejects.toMatchObject({ code: 'lineup_conflict' });
    await saveSideLineup(harness.db, { matchId: f.match.id, actorId: actor.id,
      input: { ...request, expectedRevision: revision + 1, assignments: [] }, now }, null);
    expect((await canonical(f.match.id)).find(row => row.id === incoming.id)?.lineupPosition).toBeNull();
  });

});
