import {
  events,
  matchPlayers,
  matches,
  profiles,
  pushTokens,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import type { LineupAssignment } from "@campus-ball/shared";
import type { Position } from "@campus-ball/shared";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { countsAsConfirmed } from '@campus-ball/shared/match-rules';
import { createMockApi } from '@campus-ball/shared/mock';
import { createFixtureState } from '../../../../../packages/shared/src/mock/fixtures';
import { balanceLineup } from '@campus-ball/shared/lineup';
import { checkIn } from "../match/check-in";
import { addPlayer } from "../match/add-player";
import { setRsvp } from "../match/rsvp";
import { approveGuest } from "../match/guest";
import { ApiError } from "../errors";
import { createMatchService } from "../match/service";
import type { ApnsSender, PushNotification } from "../push/apns";
import { generateAutomaticLineupOnLock, generateLineup, refreshProvisionalAutomaticLineup, saveLineup } from "./service";

describe("saved lineups against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seed(options: { locked?: boolean; teamMode?: "auto" | "none"; opponentName?: string } = {}) {
    const names = ["Host", "Keeper A", "Keeper B", "Defender", "Midfielder", "Forward", "Pending", "Out"];
    const createdUsers = await harness.db.insert(users).values(names.map((name) => ({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase().replace(/\W/g, "")}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }))).returning();
    const host = createdUsers[0];
    if (!host) throw new Error("Missing host");
    const positions: Position[][] = [["mid"], ["gk"], ["gk"], ["def"], ["mid"], ["fwd"]];
    await harness.db.insert(profiles).values(createdUsers.slice(0, 6).map((user, index) => ({
      userId: user.id,
      displayName: user.name,
      rating: 95 - index * 5,
      positions: positions[index] ?? [],
    })));
    const [squad] = await harness.db.insert(squads).values({
      name: "Lineup Testers",
      normalizedHandle: `lineup-${crypto.randomUUID()}`,
      createdBy: host.id,
    }).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Test Pitch",
      area: "Campus",
      lat: 42.9,
      lng: -85.6,
    }).returning();
    if (!squad || !venue) throw new Error("Missing fixture rows");
    const squadOwner = createdUsers[1];
    const squadManager = createdUsers[2];
    if (!squadOwner || !squadManager) throw new Error("Missing squad management fixtures");
    await harness.db.insert(squadMembers).values({ squadId: squad.id, userId: squadOwner.id, role: "owner" });
    await harness.db.insert(squadMembers).values({ squadId: squad.id, userId: squadManager.id, role: "manager" });
    const now = new Date("2026-08-20T18:00:00.000Z");
    const [match] = await harness.db.insert(matches).values({
      slug: `lineup-${crypto.randomUUID()}`,
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: new Date("2026-08-20T20:00:00.000Z"),
      minPlayers: 4,
      status: "locked",
      lockedAt: options.locked === false ? null : now,
      teamMode: options.teamMode ?? "auto",
      opponentName: options.opponentName ?? null,
    }).returning();
    if (!match) throw new Error("Missing match");
    const roster = await harness.db.insert(matchPlayers).values(createdUsers.map((user, index) => ({
      matchId: match.id,
      userId: user.id,
      rsvp: index === 7 ? "out" as const : "in" as const,
      rsvpAt: new Date(now.getTime() + index * 1_000),
      isVerified: index !== 6,
    }))).returning();
    return { host, squadOwner, squadManager, match, roster, now };
  }

  async function assignments(matchId: string): Promise<LineupAssignment[]> {
    const rows = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, matchId));
    return rows.flatMap((row) => row.team && row.lineupPosition && row.lineupOrdinal
      ? [{
          playerId: row.id,
          team: row.team,
          slot: { position: row.lineupPosition, ordinal: row.lineupOrdinal },
        }]
      : []);
  }

  async function expectCode(promise: Promise<unknown>, code: ApiError["code"]) {
    await expect(promise).rejects.toMatchObject({ code });
  }

  it('#352 server and mock generation use the same preference-driven formation pass', async () => {
    const f = await seed();
    const preferred: Position[][] = [['def', 'gk'], ['fwd'], ['mid'], ['fwd', 'mid'], ['mid', 'fwd'], ['fwd']];
    const selected = f.roster.slice(0, 6);
    for (const [i, row] of selected.entries()) {
      await harness.db.update(profiles).set({ rating: 80, positions: preferred[i] }).where(eq(profiles.userId, row.userId!));
    }
    await generateLineup(harness.db, { matchId: f.match.id, hostId: f.host.id, input: { expectedRevision: 0 }, now: f.now }, null);
    const expected = balanceLineup(selected.map((row, i) => ({ playerId: row.id, rating: 80, positions: preferred[i]! })));
    expect(await assignments(f.match.id)).toEqual(expect.arrayContaining(expected));

    const state = createFixtureState();
    const match = state.matches.find(m => m.status === 'locked')!;
    const template = match.players[0]!;
    state.currentUserId = f.host.id;
    match.hostId = f.host.id;
    match.teamMode = 'auto';
    match.lineup = { ...match.lineup, revision: 0 };
    match.players = selected.map((row, i) => ({ ...template, id: row.id, userId: row.userId,
      squadId: match.squad.id, isVerified: true, rsvp: 'in', rsvpAt: row.rsvpAt.toISOString(),
      team: null, lineupSlot: null, checkedInAt: null, arrangedArrivalAt: null, attendance: 'unknown',
      preferredPositions: preferred[i]! }));
    state.players = selected.map((row, i) => ({ ...state.players[0]!, id: row.userId!, rating: 80, positions: preferred[i]! }));
    const generated = await createMockApi(state).generateLineup(match.id, { expectedRevision: 0 });
    const mock = generated.players.flatMap(p => p.team && p.lineupSlot ? [{ playerId: p.id, team: p.team, slot: p.lineupSlot }] : []);
    expect(mock.sort((a,b) => a.playerId.localeCompare(b.playerId))).toEqual(expected);
    expect(expected.every(row => preferred[selected.findIndex(p => p.id === row.playerId)]?.includes(row.slot.position))).toBe(true);
  });

  it("keeps controllers writable after grace and refuses exactly at the rating deadline", async () => {
    const f = await seed();
    const end = f.match.kickoffAt.getTime() + f.match.durationMin * 60_000;
    const grace = new Date(end + 19 * 60_000);
    const revision = await generateLineup(harness.db, {
      matchId: f.match.id, hostId: f.host.id, input: { expectedRevision: 0 }, now: grace,
    }, null);
    const detail = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id));
    const assignments: LineupAssignment[] = detail.flatMap(player =>
      player.team && player.lineupPosition && player.lineupOrdinal !== null
        ? [{ playerId: player.id, team: player.team, slot: { position: player.lineupPosition, ordinal: player.lineupOrdinal } }]
        : []);
    expect(assignments.length).toBeGreaterThan(0);
    await expect(saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: revision, assignments }, now: grace }, null)).resolves.toBe(revision + 1);
    await expect(saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: revision + 1, assignments }, now: new Date(end + 20 * 60_000) }, null)).resolves.toBe(revision + 2);
    const closed = new Date(end + 16 * 60 * 60_000);
    await expectCode(saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: revision + 2, assignments }, now: closed }, null), "rsvp_closed");
    await expectCode(generateLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: revision + 2 }, now: closed }, null), "rsvp_closed");
  });

  it.each(['host', 'squadOwner', 'squadManager'] as const)('lets %s place additions, change kits and bench after full time; audits the actor', async role => {
    const f = await seed({ teamMode: 'none' });
    const ended = new Date(f.match.kickoffAt.getTime() + 30 * 60000);
    const reveal = new Date(ended.getTime() + 16 * 3600000);
    await harness.db.update(matches).set({ endedAt: ended, ratingsRevealAt: reveal, status: 'completed' }).where(eq(matches.id, f.match.id));
    const now = new Date(ended.getTime() + 3600000);
    const actor = f[role];
    await generateLineup(harness.db, { matchId: f.match.id, hostId: actor.id, input: { expectedRevision: 0 }, now }, null);
    const proposal = await assignments(f.match.id);
    const a = proposal.find(p => p.team === 'a')!;
    const b = proposal.find(p => p.team === 'b')!;
    const swap = proposal.map(p => p.playerId === a.playerId ? { ...b, playerId: a.playerId }
      : p.playerId === b.playerId ? { ...a, playerId: b.playerId } : p);
    // A day-of addition becomes eligible after the first saved lineup, then gets a real slot.
    await harness.db.update(matchPlayers).set({ isVerified: true }).where(eq(matchPlayers.id, f.roster[6]!.id));
    swap.push({ playerId: f.roster[6]!.id, team: 'a', slot: { position: 'mid',
      ordinal: swap.filter(p => p.team === 'a' && p.slot.position === 'mid').length + 1 } });
    await saveLineup(harness.db, { matchId: f.match.id, hostId: actor.id, input: { expectedRevision: 1, assignments: swap,
      teamColours: { a: 'green', b: 'white' } }, now: new Date(now.getTime() + 1000) }, null);
    expect((await assignments(f.match.id)).find(p => p.playerId === f.roster[6]!.id)?.team).toBe('a');
    // Empty assignments are a deliberate bench, not a new RSVP or attendance write.
    await saveLineup(harness.db, { matchId: f.match.id, hostId: actor.id,
      input: { expectedRevision: 2, assignments: [] }, now: new Date(now.getTime() + 2000) }, null);
    expect(await assignments(f.match.id)).toHaveLength(0);
    const [audit] = await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, 'lineup.updated')));
    expect(audit).toMatchObject({ userId: actor.id, payload: { afterFullTime: true } });
    const detail = await createMatchService(harness.db).get(f.match.id, actor.id);
    expect(detail.lineup.afterFullTimeEdit).toMatchObject({ displayName: actor.name });
    expect(detail.lineup.controllerEditingClosesAt).toBe(reveal.toISOString());
    await expectCode(generateLineup(harness.db, { matchId: f.match.id, hostId: actor.id,
      input: { expectedRevision: 3 }, now: reveal }, null), 'rsvp_closed');
    // Persisted early reveal wins over a later scheduled deadline, even inside old grace.
    await harness.db.update(matches).set({ ratingsRevealedAt: new Date(ended.getTime() + 60000) }).where(eq(matches.id, f.match.id));
    await expectCode(saveLineup(harness.db, { matchId: f.match.id, hostId: actor.id,
      input: { expectedRevision: 3, assignments: [] }, now: new Date(ended.getTime() + 2 * 60000) }, null), 'rsvp_closed');
  });

  it('records uneven sides after kickoff but keeps the balance rule before it (owner, 2026-10-19)', async () => {
    const f = await seed({ teamMode: 'none' });
    const before = new Date(f.match.kickoffAt.getTime() - 3600000);
    await generateLineup(harness.db, { matchId: f.match.id, hostId: f.host.id, input: { expectedRevision: 0 }, now: before }, null);
    const proposal = await assignments(f.match.id);
    // Everyone but one player on A: what a short-handed game actually looked like.
    const [lone, ...rest] = proposal;
    const uneven = [{ ...lone!, team: 'b' as const, slot: { position: 'mid' as const, ordinal: 1 } },
      ...rest.map((p, i) => ({ ...p, team: 'a' as const, slot: { position: 'mid' as const, ordinal: i + 1 } }))];
    await expectCode(saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: 1, assignments: uneven }, now: before }, null), 'validation_failed');
    const ended = new Date(f.match.kickoffAt.getTime() + 30 * 60000);
    await harness.db.update(matches).set({ endedAt: ended, ratingsRevealAt: new Date(ended.getTime() + 24 * 3600000), status: 'completed' })
      .where(eq(matches.id, f.match.id));
    await expect(saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: 1, assignments: uneven }, now: new Date(ended.getTime() + 3600000) }, null)).resolves.toBe(2);
    const saved = await assignments(f.match.id);
    expect(saved.filter(p => p.team === 'a')).toHaveLength(rest.length);
    expect(saved.filter(p => p.team === 'b')).toHaveLength(1);
  });

  it('does not give an ordinary squad member post-match lineup authority', async () => {
    const f = await seed();
    const memberId = f.roster[3]!.userId!;
    await harness.db.insert(squadMembers).values({ squadId: f.match.squadId, userId: memberId, role: 'member' });
    const ended = new Date(f.match.kickoffAt.getTime() + f.match.durationMin * 60000);
    await harness.db.update(matches).set({ endedAt: ended, status: 'completed' }).where(eq(matches.id, f.match.id));
    await expectCode(generateLineup(harness.db, { matchId: f.match.id, hostId: memberId,
      input: { expectedRevision: 0 }, now: new Date(ended.getTime() + 3600000) }, null), 'forbidden');
    await expectCode(saveLineup(harness.db, { matchId: f.match.id, hostId: memberId,
      input: { expectedRevision: 0, assignments: [] }, now: new Date(ended.getTime() + 3600000) }, null), 'forbidden');
  });

  it('attributes the latest revision even when two controllers edit in the same millisecond', async () => {
    const f = await seed();
    const ended = new Date(f.match.kickoffAt.getTime() + f.match.durationMin * 60000);
    const now = new Date(ended.getTime() + 3600000);
    await generateLineup(harness.db, { matchId: f.match.id, hostId: f.host.id, input: { expectedRevision: 0 }, now }, null);
    await saveLineup(harness.db, { matchId: f.match.id, hostId: f.squadOwner.id, input: { expectedRevision: 1, assignments: [] }, now }, null);
    expect((await createMatchService(harness.db).get(f.match.id, f.host.id)).lineup.afterFullTimeEdit?.displayName).toBe(f.squadOwner.name);
  });

  function pushSender() {
    const calls: Array<{ tokens: readonly string[]; notification: PushNotification }> = [];
    const send: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map((token) => ({ token, status: 200, outcome: "delivered" as const }));
    };
    return { send, calls };
  }

  it("generates teams for exactly the verified confirmed roster", async () => {
    const fixture = await seed();
    const revision = await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    });
    const saved = await assignments(fixture.match.id);

    expect(revision).toBe(1);
    expect(saved).toHaveLength(6);
    expect(new Set(saved.map((row) => row.playerId)).size).toBe(6);
    expect(saved.filter((row) => row.team === "a")).toHaveLength(3);
    expect(saved.filter((row) => row.team === "b")).toHaveLength(3);
    const listedKeepers = new Set(fixture.roster.slice(1, 3).map((player) => player.id));
    for (const team of ["a", "b"] as const) {
      const side = saved.filter((row) => row.team === team);
      const hasListedKeeper = side.some((row) => listedKeepers.has(row.playerId));
      expect(side.filter((row) => row.slot.position === "gk"))
        .toHaveLength(hasListedKeeper ? 1 : 0);
    }
    const [match] = await harness.db.select().from(matches).where(eq(matches.id, fixture.match.id));
    expect(match).toMatchObject({ lineupRevision: 1 });
    expect(match?.lineupGeneratedAt).toEqual(fixture.now);
    expect(match?.lineupUpdatedAt).toEqual(fixture.now);
    const [event] = await harness.db.select().from(events).where(and(
      eq(events.matchId, fixture.match.id),
      eq(events.kind, "lineup.generated"),
    ));
    expect(event?.payload).toEqual({ revision: 1 });
    const detail = await createMatchService(harness.db).get(fixture.match.id, fixture.host.id);
    expect(detail.lineup.generated).toBe(true);
  });

  it("generates and accepts a full home-only off-app sheet but refuses a second team without writes", async () => {
    const fixture = await seed({ opponentName: "Eastside Rovers" });
    const revision = await generateLineup(harness.db, { matchId: fixture.match.id,
      hostId: fixture.host.id, input: { expectedRevision: 0 }, now: fixture.now }, null);
    const generated = await assignments(fixture.match.id);
    expect(revision).toBe(1);
    expect(generated).toHaveLength(6);
    expect(generated.every((row) => row.team === "a")).toBe(true);
    expect(new Set(generated.map((row) => `${row.slot.position}:${row.slot.ordinal}`)).size)
      .toBe(generated.length);

    const manualRevision = await saveLineup(harness.db, { matchId: fixture.match.id,
      hostId: fixture.host.id, input: { expectedRevision: revision, assignments: generated },
      now: fixture.now }, null);
    expect(manualRevision).toBe(2);
    const moved = generated.map((row, index) => index === 0 ? { ...row, team: "b" as const } : row);
    await expectCode(saveLineup(harness.db, { matchId: fixture.match.id,
      hostId: fixture.host.id, input: { expectedRevision: manualRevision, assignments: moved },
      now: fixture.now }, null), "lineup_conflict");
    expect(await assignments(fixture.match.id)).toEqual(generated);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, fixture.match.id));
    expect(stored?.lineupRevision).toBe(manualRevision);
  });

  // Owner, 2026-09-30 ("Easy 5-0 Boys" vs an off-app side froze at 3 slots): the one side grows like an
  // ordinary match, before and after lock, up to the max.
  it("grows an existing off-app side with a new confirmation, before and after lock", async () => {
    const fixture = await seed({ opponentName: "Eastside Rovers", locked: false, teamMode: "auto" });
    await harness.db.transaction((tx) => generateAutomaticLineupOnLock(tx, fixture.match.id, fixture.now));
    expect((await assignments(fixture.match.id)).every((row) => row.team === "a")).toBe(true);

    await harness.db.update(matchPlayers).set({ isVerified: true })
      .where(eq(matchPlayers.id, fixture.roster[6]!.id));
    const revision = await harness.db.transaction((tx) =>
      refreshProvisionalAutomaticLineup(tx, fixture.match.id, fixture.now));
    const refreshed = await assignments(fixture.match.id);
    expect(revision).not.toBeNull();
    expect(refreshed).toHaveLength(7);
    expect(refreshed.some((row) => row.playerId === fixture.roster[6]!.id)).toBe(true);
    expect(refreshed.every((row) => row.team === "a")).toBe(true);

    // Locked (the match reached its minimum): an eighth confirmation still grows the side.
    await harness.db.update(matches).set({ lockedAt: fixture.now, maxPlayers: 8 })
      .where(eq(matches.id, fixture.match.id));
    await harness.db.update(matchPlayers).set({ rsvp: "in" })
      .where(eq(matchPlayers.id, fixture.roster[7]!.id));
    const lockedRevision = await harness.db.transaction((tx) =>
      refreshProvisionalAutomaticLineup(tx, fixture.match.id, fixture.now));
    expect(lockedRevision).not.toBeNull();
    expect(await assignments(fixture.match.id)).toHaveLength(8);
  });

  it("projects the optional nickname into a saved formation without replacing the account name", async () => {
    const fixture = await seed();
    await harness.db.update(profiles).set({ nickname: "Skipper" })
      .where(eq(profiles.userId, fixture.host.id));
    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    });

    const detail = await createMatchService(harness.db).get(fixture.match.id, fixture.host.id);
    expect(detail.players.find((player) => player.userId === fixture.host.id)?.displayName)
      .toBe("Skipper");
    const [profile] = await harness.db.select().from(profiles)
      .where(eq(profiles.userId, fixture.host.id));
    expect(profile?.displayName).toBe("Host");
  });

  it("saves a complete adjustment and refuses an old revision", async () => {
    const fixture = await seed();
    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    });
    const input = {
      expectedRevision: 1,
      assignments: await assignments(fixture.match.id),
      teamColours: { a: "blue" as const, b: "yellow" as const },
    };

    await expect(saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input,
      now: new Date(fixture.now.getTime() + 1_000),
    })).resolves.toBe(2);
    const [recoloured] = await harness.db.select().from(matches).where(eq(matches.id, fixture.match.id));
    expect(recoloured).toMatchObject({
      teamAColour: "blue",
      teamBColour: "yellow",
      teamMode: "auto",
    });
    const edited = await createMatchService(harness.db).get(fixture.match.id, fixture.host.id);
    expect(edited.lineup.generated).toBe(false);
    await expectCode(saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input,
      now: new Date(fixture.now.getTime() + 2_000),
    }), "lineup_conflict");
  });

  it("notifies the roster on first release and only changed players on a later edit", async () => {
    const fixture = await seed();
    const eligible = fixture.roster.slice(0, 6);
    await harness.db.insert(pushTokens).values(eligible.map((player) => ({
      userId: player.userId!,
      token: `lineup-${player.userId}`,
      platform: "ios" as const,
    })));
    const fake = pushSender();

    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    }, fake.send);

    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.notification.title).toBe("Your lineup is final");
    expect(fake.calls[0]?.tokens).toHaveLength(5);
    expect(fake.calls[0]?.tokens).not.toContain(`lineup-${fixture.host.id}`);

    const current = await assignments(fixture.match.id);
    const firstId = fixture.roster[1]?.id;
    const secondId = fixture.roster[2]?.id;
    const first = current.find((assignment) => assignment.playerId === firstId);
    const second = current.find((assignment) => assignment.playerId === secondId);
    if (!first || !second) throw new Error("Missing assigned players");
    const changed = current.map((assignment) => {
      if (assignment.playerId === first.playerId) {
        return { ...assignment, team: second.team, slot: { ...second.slot } };
      }
      if (assignment.playerId === second.playerId) {
        return { ...assignment, team: first.team, slot: { ...first.slot } };
      }
      return assignment;
    });

    await saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 1, assignments: changed },
      now: new Date(fixture.now.getTime() + 1_000),
    }, fake.send);

    expect(fake.calls).toHaveLength(2);
    expect(fake.calls[1]?.notification.title).toBe("Your final lineup changed");
    expect([...(fake.calls[1]?.tokens ?? [])].sort()).toEqual([
      `lineup-${fixture.roster[1]?.userId}`,
      `lineup-${fixture.roster[2]?.userId}`,
    ].sort());
  });

  it("serializes two host devices so only one can save the same revision", async () => {
    const fixture = await seed();
    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    });
    const input = { expectedRevision: 1, assignments: await assignments(fixture.match.id) };
    const results = await Promise.allSettled([1, 2].map((seconds) => saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input,
      now: new Date(fixture.now.getTime() + seconds * 1_000),
    })));

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected).toMatchObject({ reason: { code: "lineup_conflict" } });
  });

  it("does not let stale generation overwrite a newer manual save", async () => {
    const fixture = await seed();
    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    });
    const currentAssignments = await assignments(fixture.match.id);
    await saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 1, assignments: currentAssignments },
      now: new Date(fixture.now.getTime() + 1_000),
    });

    await expectCode(generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 1 },
      now: new Date(fixture.now.getTime() + 2_000),
    }), "lineup_conflict");
  });

  it("keeps a newly confirmed player past max on the bench and permits a substitution", async () => {
    const fixture = await seed();
    await harness.db.update(matches).set({ maxPlayers: 6 }).where(eq(matches.id, fixture.match.id));
    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    });
    const oldAssignments = await assignments(fixture.match.id);
    const pending = fixture.roster[6];
    if (!pending) throw new Error("Missing pending player");
    await harness.db.update(matchPlayers).set({ isVerified: true }).where(eq(matchPlayers.id, pending.id));

    await expect(generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 1 },
      now: new Date(fixture.now.getTime() + 1_000),
    })).resolves.toBe(2);
    const regenerated = await assignments(fixture.match.id);
    expect(regenerated).toHaveLength(oldAssignments.length);
    expect(regenerated.some((row) => row.playerId === pending.id)).toBe(false);
    if (!pending.userId) throw new Error("Missing pending account");
    const benchDetail = await createMatchService(harness.db).get(fixture.match.id, pending.userId);
    expect(benchDetail.viewer).toMatchObject({ rsvp: "in", isOnBench: true });
    const generatedEvents = await harness.db.select().from(events).where(and(
      eq(events.matchId, fixture.match.id),
      eq(events.kind, "lineup.generated"),
    ));
    expect(generatedEvents).toContainEqual(expect.objectContaining({
      payload: { revision: 2, benchPlayerIds: [pending.id] },
    }));

    const starter = regenerated[0];
    if (!starter) throw new Error("Missing starter");
    const substitution = regenerated.filter((row) => row.playerId !== starter.playerId).concat({
      playerId: pending.id,
      team: starter.team,
      slot: starter.slot,
    });
    await expect(saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 2, assignments: substitution },
      now: new Date(fixture.now.getTime() + 2_000),
    })).resolves.toBe(3);
    const saved = await assignments(fixture.match.id);
    expect(saved).toHaveLength(regenerated.length);
    expect(saved).toContainEqual(substitution.at(-1));
    expect(saved.some((row) => row.playerId === starter.playerId)).toBe(false);
  });

  it.each(["unconfirmed", "unknown"] as const)("rejects an %s player without writing", async kind => {
    const fixture = await seed();
    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    });
    const before = await assignments(fixture.match.id);
    const starter = before[0];
    const pending = fixture.roster[6];
    if (!starter || !pending) throw new Error("Missing lineup validation fixture");
    const invalidPlayerId = kind === "unconfirmed" ? pending.id : crypto.randomUUID();
    const proposed = before.filter((row) => row.playerId !== starter.playerId).concat({
      playerId: invalidPlayerId,
      team: starter.team,
      slot: starter.slot,
    });

    await expectCode(saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 1, assignments: proposed },
      now: new Date(fixture.now.getTime() + 1_000),
    }), "lineup_conflict");
    expect(await assignments(fixture.match.id)).toEqual(before);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, fixture.match.id));
    expect(stored?.lineupRevision).toBe(1);
  });

  it("keeps a bench addition current but marks an ineligible starter stale", async () => {
    const fixture = await seed();
    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    });
    const fresh = await createMatchService(harness.db).get(fixture.match.id, fixture.host.id);
    expect(fresh.lineup.isStale).toBe(false);
    expect(fresh.players.filter((player) => player.team !== null)).toHaveLength(6);

    const pending = fixture.roster[6];
    if (!pending) throw new Error("Missing pending player");
    await harness.db.update(matchPlayers).set({ isVerified: true }).where(eq(matchPlayers.id, pending.id));
    const withBench = await createMatchService(harness.db).get(fixture.match.id, fixture.host.id);
    expect(withBench.lineup.isStale).toBe(false);

    const starter = (await assignments(fixture.match.id))[0];
    if (!starter) throw new Error("Missing starter");
    await harness.db.update(matchPlayers).set({ rsvp: "out" }).where(eq(matchPlayers.id, starter.playerId));
    const stale = await createMatchService(harness.db).get(fixture.match.id, fixture.host.id);
    expect(stale.lineup.isStale).toBe(true);
  });

  it("allows provisional teams before lock and enforces host and scheduled-end boundaries", async () => {
    const unlocked = await seed({ locked: false });
    const provisionalRecipient = unlocked.roster[1];
    if (!provisionalRecipient?.userId) throw new Error("Missing provisional recipient");
    await harness.db.insert(pushTokens).values({
      userId: provisionalRecipient.userId,
      token: `provisional-${provisionalRecipient.userId}`,
      platform: "ios",
    });
    const provisionalSender = pushSender();
    await expect(generateLineup(harness.db, {
      matchId: unlocked.match.id,
      hostId: unlocked.host.id,
      input: { expectedRevision: 0 },
      now: unlocked.now,
    }, provisionalSender.send)).resolves.toBe(1);
    expect(provisionalSender.calls).toHaveLength(0);

    await harness.reset();
    const manual = await seed({ teamMode: "none" });
    await expect(generateLineup(harness.db, {
      matchId: manual.match.id,
      hostId: manual.host.id,
      input: { expectedRevision: 0 },
      now: manual.now,
    })).resolves.toBe(1);
    await expectCode(generateLineup(harness.db, {
      matchId: manual.match.id,
      hostId: crypto.randomUUID(),
      input: { expectedRevision: 0 },
      now: manual.now,
    }), "forbidden");
    /**
     * **Kickoff no longer closes the lineup — owner 2026-08-25.** Teams get rearranged after the
     * whistle, so the boundary moved to the match's scheduled end, which is the same instant
     * check-in closes at. This used to assert `rsvp_closed` here.
     */
    await expect(generateLineup(harness.db, {
      matchId: manual.match.id,
      hostId: manual.host.id,
      input: { expectedRevision: 1 },
      now: manual.match.kickoffAt,
    })).resolves.toBe(2);

    const scheduledEnd = new Date(
      manual.match.kickoffAt.getTime() + manual.match.durationMin * 60_000,
    );
    await expectCode(generateLineup(harness.db, {
      matchId: manual.match.id,
      hostId: manual.host.id,
      input: { expectedRevision: 2 },
      now: new Date(scheduledEnd.getTime() + 24 * 60 * 60_000),
    }), "rsvp_closed");
  });

  it("lets the squad owner revise a lineup created by another match host", async () => {
    const fixture = await seed();
    await expect(generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.squadOwner.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    })).resolves.toBe(1);

    const detail = await createMatchService(harness.db).get(fixture.match.id, fixture.squadOwner.id);
    expect(detail.viewer).toMatchObject({ isHost: false, canEditLineup: true });
  });

  it("lets a squad manager revise a lineup created by another match host", async () => {
    const fixture = await seed();
    await expect(generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.squadManager.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    })).resolves.toBe(1);

    const detail = await createMatchService(harness.db).get(fixture.match.id, fixture.squadManager.id);
    expect(detail.viewer).toMatchObject({ isHost: false, canEditLineup: true });
  });

  it("accepts balanced manual teams without requiring a goalkeeper", async () => {
    const fixture = await seed();
    const eligible = fixture.roster.slice(0, 6);
    const noKeepers: LineupAssignment[] = eligible.map((player, index) => ({
      playerId: player.id,
      team: index < 3 ? "a" : "b",
      slot: { position: index < 3 ? "def" : "fwd", ordinal: (index % 3) + 1 },
    }));

    await expect(saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0, assignments: noKeepers },
      now: fixture.now,
    })).resolves.toBe(1);
  });

  it("database constraints reject a team without its discrete slot", async () => {
    const fixture = await seed();
    const row = fixture.roster[0];
    if (!row) throw new Error("Missing roster row");
    await expect(harness.db.update(matchPlayers).set({ team: "a" }).where(eq(matchPlayers.id, row.id)))
      .rejects.toThrow();
  });

  it("assigns positions within persisted squad sides and accepts an uneven fixed roster", async () => {
    const fixture = await seed();
    const [away] = await harness.db.insert(squads).values({
      name: "Fixed Visitors",
      normalizedHandle: `fixed-visitors-${crypto.randomUUID()}`,
      createdBy: fixture.host.id,
    }).returning();
    if (!away) throw new Error("Missing away squad");
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: fixture.now,
      teamMode: "none",
    }).where(eq(matches.id, fixture.match.id));
    for (const [index, player] of fixture.roster.slice(0, 6).entries()) {
      await harness.db.update(matchPlayers).set({
        squadId: index < 4 ? fixture.match.squadId : away.id,
      }).where(eq(matchPlayers.id, player.id));
    }

    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    }, null);
    const generated = await assignments(fixture.match.id);

    expect(generated.filter((row) => row.team === "a")).toHaveLength(4);
    expect(generated.filter((row) => row.team === "b")).toHaveLength(2);
    expect(generated.every((assignment) => {
      const index = fixture.roster.findIndex((player) => player.id === assignment.playerId);
      return assignment.team === (index < 4 ? "a" : "b");
    })).toBe(true);
  });

  it("rejects a manual assignment that crosses a persisted squad side", async () => {
    const fixture = await seed();
    const [away] = await harness.db.insert(squads).values({
      name: "Manual Visitors",
      normalizedHandle: `manual-visitors-${crypto.randomUUID()}`,
      createdBy: fixture.host.id,
    }).returning();
    if (!away) throw new Error("Missing away squad");
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: fixture.now,
    }).where(eq(matches.id, fixture.match.id));
    for (const [index, player] of fixture.roster.slice(0, 6).entries()) {
      await harness.db.update(matchPlayers).set({
        squadId: index < 3 ? fixture.match.squadId : away.id,
      }).where(eq(matchPlayers.id, player.id));
    }
    await generateLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: { expectedRevision: 0 },
      now: fixture.now,
    }, null);
    const generated = await assignments(fixture.match.id);
    const first = generated[0];
    if (!first) throw new Error("Missing generated assignment");

    await expectCode(saveLineup(harness.db, {
      matchId: fixture.match.id,
      hostId: fixture.host.id,
      input: {
        expectedRevision: 1,
        assignments: generated.map((row) => row.playerId === first.playerId
          ? { ...row, team: row.team === "a" ? "b" as const : "a" as const }
          : row),
      },
      now: new Date(fixture.now.getTime() + 1_000),
    }, null), "lineup_conflict");
  });

  async function handArrange(f: Awaited<ReturnType<typeof seed>>, unequal = false) {
    const manual: LineupAssignment[] = f.roster.slice(0,6).map((player,index)=>({playerId:player.id,
      team:index<(unequal?4:3)?'a':'b',slot:{position:index<(unequal?4:3)?'def':'fwd',ordinal:index<(unequal?4:3)?index+1:index-(unequal?4:3)+1}}));
    await saveLineup(harness.db,{matchId:f.match.id,hostId:f.host.id,input:{expectedRevision:0,assignments:manual},now:f.match.kickoffAt},null);
    return manual;
  }

  it.each([false,true])('slots a new confirmation without changing manual placements (unequal=%s)',async unequal=>{
    const f=await seed();
    await harness.db.update(matches).set({maxPlayers:14}).where(eq(matches.id,f.match.id));
    const before=await handArrange(f,unequal);
    const incoming=f.roster[7]!;
    await harness.db.insert(squadMembers).values({squadId:f.match.squadId,userId:incoming.userId!,role:'member'});
    await harness.db.insert(profiles).values({userId:incoming.userId!,displayName:'New arrival',rating:99,positions:['mid']});
    await setRsvp(harness.db,{matchId:f.match.id,userId:incoming.userId!,requested:'in',now:f.match.kickoffAt});
    const after=await assignments(f.match.id);
    expect(after.filter(row=>row.playerId!==incoming.id)).toHaveLength(before.length);
    expect(after).toEqual(expect.arrayContaining(before));
    expect(after.find(row=>row.playerId===incoming.id)).toMatchObject({team:'b',slot:{position:'mid',ordinal:1}});
    const detail=await createMatchService(harness.db).get(f.match.id,f.host.id);
    expect(detail.lineup).toMatchObject({generated:false,isStale:false,revision:2});
    expect(await harness.db.transaction(tx=>refreshProvisionalAutomaticLineup(tx,f.match.id,f.match.kickoffAt))).toBeNull();
  });

  it('keeps a full manual pitch and its bench stable on controller add',async()=>{
    const f=await seed();
    await harness.db.update(matches).set({maxPlayers:6}).where(eq(matches.id,f.match.id));
    const before=await handArrange(f);
    await addPlayer(harness.db,{matchId:f.match.id,hostId:f.host.id,name:'Extra player',preferredPosition:'gk',now:f.match.kickoffAt});
    expect(await assignments(f.match.id)).toHaveLength(before.length);
    expect(await assignments(f.match.id)).toEqual(expect.arrayContaining(before));
    const [extra]=await harness.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId,f.match.id),eq(matchPlayers.guestName,'Extra player')));
    expect(extra).toMatchObject({rsvp:'in',team:null,lineupPosition:null,lineupOrdinal:null});
    expect((await createMatchService(harness.db).get(f.match.id,f.host.id)).lineup.isStale).toBe(false);
    expect(await harness.db.transaction(tx=>refreshProvisionalAutomaticLineup(tx,f.match.id,f.match.kickoffAt))).toBeNull();
  });

  it.each([false,true])('controller add follows generated/manual ownership (manual=%s)',async manual=>{
    const f=await seed();
    await harness.db.update(matches).set({maxPlayers:14}).where(eq(matches.id,f.match.id));
    if(manual) await handArrange(f); else await generateLineup(harness.db,{matchId:f.match.id,hostId:f.host.id,input:{expectedRevision:0},now:f.now},null);
    const before=await assignments(f.match.id);
    await addPlayer(harness.db,{matchId:f.match.id,hostId:f.host.id,name:'New keeper',preferredPosition:'gk',now:f.match.kickoffAt});
    const after=await assignments(f.match.id);
    expect(after).toHaveLength(7);
    const [newPlayer]=await harness.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId,f.match.id),eq(matchPlayers.guestName,'New keeper')));
    expect(newPlayer?.lineupPosition).toBe('gk');
    if(manual) expect(after).toEqual(expect.arrayContaining(before));
    expect((await createMatchService(harness.db).get(f.match.id,f.host.id)).lineup).toMatchObject({generated:!manual,isStale:false});
  });

  it('guest approval and lock finalisation preserve a hand-arranged lineup',async()=>{
    const f=await seed({locked:false});
    const before=await handArrange(f);
    await harness.db.update(matchPlayers).set({source:"web_guest",userId:null,guestName:"Pending guest"}).where(eq(matchPlayers.id,f.roster[6]!.id));
    await approveGuest(harness.db,{matchId:f.match.id,playerId:f.roster[6]!.id,hostId:f.host.id,now:f.now});
    const after=await assignments(f.match.id);
    expect(after).toEqual(expect.arrayContaining(before));
    expect(after).toHaveLength(7);
    await harness.db.transaction(tx=>generateAutomaticLineupOnLock(tx,f.match.id,f.now));
    expect(await assignments(f.match.id)).toEqual(expect.arrayContaining(after));
    expect((await createMatchService(harness.db).get(f.match.id,f.host.id)).lineup.generated).toBe(false);
  });

  it('explicit regenerate replaces manual arrangement and resumes automatic ownership',async()=>{
    const f=await seed();
    const before=await handArrange(f);
    await generateLineup(harness.db,{matchId:f.match.id,hostId:f.host.id,input:{expectedRevision:1},now:f.match.kickoffAt},null);
    expect(await assignments(f.match.id)).not.toEqual(before);
    expect((await createMatchService(harness.db).get(f.match.id,f.host.id)).lineup.generated).toBe(true);
  });


  it('places a scheduled-late player at check-in without disturbing manual starters', async () => {
    const f = await seed();
    const before = await handArrange(f);
    const incoming = f.roster[7]!;
    await harness.db.update(matchPlayers).set({ rsvp: 'in', arrangedArrivalAt: new Date(f.match.kickoffAt.getTime() + 10 * 60_000) })
      .where(eq(matchPlayers.id, incoming.id));
    expect(await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id, f.match.kickoffAt))).toBeNull();
    await checkIn(harness.db, { matchId: f.match.id, userId: incoming.userId!, input: { lat: 42.9, lng: -85.6, accuracyM: 1 },
      now: new Date(f.match.kickoffAt.getTime() + 10 * 60_000) });
    const after = await assignments(f.match.id);
    expect(after).toHaveLength(before.length + 1);
    expect(after).toEqual(expect.arrayContaining(before));
    expect(after.find(row => row.playerId === incoming.id)).toBeDefined();
    expect((await createMatchService(harness.db).get(f.match.id, f.host.id)).lineup.isStale).toBe(false);
  });

  it('keeps a saved coming-later bench player benched at check-in without disturbing manual starters',async()=>{
    const f=await seed();
    const incoming=f.roster[7]!;
    await harness.db.update(matchPlayers).set({rsvp:'in',arrangedArrivalAt:new Date(f.match.kickoffAt.getTime()+10*60_000)})
      .where(eq(matchPlayers.id,incoming.id));
    const before=await handArrange(f);
    await addPlayer(harness.db, { matchId: f.match.id, hostId: f.host.id, name: 'Another arrival', now: f.match.kickoffAt });
    const stable = await assignments(f.match.id);
    expect(stable).toEqual(expect.arrayContaining(before));
    await checkIn(harness.db,{matchId:f.match.id,userId:incoming.userId!,input:{lat:42.9,lng:-85.6,accuracyM:1},now:new Date(f.match.kickoffAt.getTime()+10*60_000)});
    const after=await assignments(f.match.id);
    // #315: only a controller-saved bench is intentional before arrival, and survives system refreshes.
    expect(after).toEqual(stable);
    expect(after.find(row=>row.playerId===incoming.id)).toBeUndefined();
    const [arrived] = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.id, incoming.id));
    expect(arrived?.checkedInAt).not.toBeNull();
    expect(countsAsConfirmed(arrived!)).toBe(true);
    expect((await createMatchService(harness.db).get(f.match.id,f.host.id)).lineup.isStale).toBe(false);
  });

  it('places a controller-added historical participant while keeping manual slots',async()=>{
    const f=await seed();
    const before=await handArrange(f);
    const ended=new Date(f.match.kickoffAt.getTime()+30*60_000);
    await harness.db.update(matches).set({endedAt:ended,status:'completed'}).where(eq(matches.id,f.match.id));
    await addPlayer(harness.db,{matchId:f.match.id,hostId:f.host.id,name:'Played earlier',preferredPosition:'mid',now:new Date(ended.getTime()+60_000)});
    const after=await assignments(f.match.id);
    expect(after).toHaveLength(before.length+1);
    expect(after).toEqual(expect.arrayContaining(before));
    expect((await createMatchService(harness.db).get(f.match.id,f.host.id)).lineup.isStale).toBe(false);
  });

  it.each([false, true])('saves a coming-later player benched or placed, without changing turnout (placed=%s)', async placed => {
    const f = await seed();
    const incoming = f.roster[7]!;
    await harness.db.update(matchPlayers).set({ rsvp: 'in', arrangedArrivalAt: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) })
      .where(eq(matchPlayers.id, incoming.id));
    const proposal: LineupAssignment[] = f.roster.slice(0, 6).map((player, index) => ({ playerId: player.id,
      team: index < 3 ? 'a' : 'b', slot: { position: 'mid', ordinal: index % 3 + 1 } }));
    if (placed) proposal.push({ playerId: incoming.id, team: 'a', slot: { position: 'def', ordinal: 1 } });
    await saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: 0, assignments: proposal }, now: f.now }, null);
    expect(await assignments(f.match.id)).toEqual(expect.arrayContaining(proposal));
    expect(await assignments(f.match.id)).toHaveLength(proposal.length);
    const detail = await createMatchService(harness.db).get(f.match.id, f.host.id);
    expect(detail.counts.confirmed).toBe(6);
    expect(detail.counts.comingLater).toBe(1);
    expect((await createMatchService(harness.db).get(f.match.id, incoming.userId!)).viewer.isOnBench).toBe(!placed);
    expect(detail.lineup.isStale).toBe(false);
    // A benched arrival neither imposes completeness nor changes the placed-only balance rule.
    const uneven = proposal.slice(0, 3);
    await expectCode(saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: 1, assignments: uneven }, now: f.now }, null), 'validation_failed');
    await checkIn(harness.db, { matchId: f.match.id, userId: incoming.userId!,
      input: { lat: 42.9, lng: -85.6, accuracyM: 1 }, now: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) });
    expect(await assignments(f.match.id)).toHaveLength(proposal.length);
    expect(await assignments(f.match.id)).toEqual(expect.arrayContaining(proposal));
  });

  it.each([false, true])('automatic generation and roster refresh keep coming-later players benched (manual=%s)', async manual => {
    const f = await seed();
    const before = manual ? await handArrange(f) : (await generateLineup(harness.db, { matchId: f.match.id,
      hostId: f.host.id, input: { expectedRevision: 0 }, now: f.now }, null), await assignments(f.match.id));
    const incoming = f.roster[7]!;
    await harness.db.update(matchPlayers).set({ rsvp: 'in', arrangedArrivalAt: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) })
      .where(eq(matchPlayers.id, incoming.id));
    await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id, f.match.kickoffAt));
    expect(await assignments(f.match.id)).toHaveLength(before.length);
    expect(await assignments(f.match.id)).toEqual(expect.arrayContaining(before));
    expect(await harness.db.transaction(tx => refreshProvisionalAutomaticLineup(tx, f.match.id, f.match.kickoffAt))).toBeNull();
    const [latest] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    await generateLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: latest!.lineupRevision }, now: f.match.kickoffAt }, null);
    expect((await assignments(f.match.id)).some(row => row.playerId === incoming.id)).toBe(false);
    const history = await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id),
      inArray(events.kind, ['lineup.generated', 'lineup.updated'])));
    expect(history.every(event => !((event.payload as { benchPlayerIds?: string[] }).benchPlayerIds ?? []).includes(incoming.id))).toBe(true);
    // A system-generated waiting state must still admit the arrival after check-in.
    await checkIn(harness.db, { matchId: f.match.id, userId: incoming.userId!, input: { lat: 42.9, lng: -85.6, accuracyM: 1 },
      now: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) });
    expect((await assignments(f.match.id)).some(row => row.playerId === incoming.id)).toBe(true);
  });

  it.each([
    { rsvp: 'in' as const, isVerified: true, allowed: true },
    { rsvp: 'in' as const, isVerified: false, allowed: false },
    { rsvp: 'conditional' as const, isVerified: true, allowed: false },
    { rsvp: 'out' as const, isVerified: true, allowed: false },
  ])('matches mock/server arranged-arrival save eligibility: %j', async scenario => {
    const f = await seed();
    const incoming = f.roster[7]!;
    await harness.db.update(matchPlayers).set({ rsvp: scenario.rsvp, isVerified: scenario.isVerified,
      arrangedArrivalAt: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) }).where(eq(matchPlayers.id, incoming.id));
    const real = saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: 0, assignments: [{ playerId: incoming.id, team: 'a', slot: { position: 'mid', ordinal: 1 } }] }, now: f.now }, null);
    const state = createFixtureState(), match = state.matches.find(row => row.status === 'locked')!;
    match.hostId = state.currentUserId;
    const player = match.players.find(row => row.userId !== state.currentUserId)!;
    Object.assign(player, { rsvp: scenario.rsvp, isVerified: scenario.isVerified, checkedInAt: null,
      arrangedArrivalAt: new Date(Date.parse(match.kickoffAt) + 20 * 60_000).toISOString(), team: null, lineupSlot: null });
    const mock = createMockApi(state).saveLineup(match.id, { expectedRevision: match.lineup.revision,
      assignments: [{ playerId: player.id, team: 'a', slot: { position: 'mid', ordinal: 1 } }] });
    if (scenario.allowed) {
      await expect(real).resolves.toBe(1);
      expect((await mock).players.find(row => row.id === player.id)?.lineupSlot).toEqual({ position: 'mid', ordinal: 1 });
    } else {
      await expectCode(real, 'lineup_conflict');
      await expectCode(mock, 'lineup_conflict');
    }
  });

  it.each(['waiting', 'benched', 'placed'] as const)('mock/server check-in parity for a controller %s arrival', async choice => {
    const f = await seed();
    let before = await handArrange(f);
    const incoming = f.roster[7]!;
    await harness.db.update(matchPlayers).set({ rsvp: 'in', arrangedArrivalAt: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) })
      .where(eq(matchPlayers.id, incoming.id));
    if (choice === 'placed') before = [...before, { playerId: incoming.id, team: 'a', slot: { position: 'mid', ordinal: 1 } }];
    if (choice !== 'waiting') await saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id,
      input: { expectedRevision: 1, assignments: before }, now: f.match.kickoffAt }, null);

    const state = createFixtureState(), match = state.matches.find(row => row.status === 'locked')!;
    match.hostId = state.currentUserId; match.teamMode = 'none'; match.maxPlayers = 14;
    const late = match.players.find(row => row.userId === state.currentUserId)!;
    Object.assign(late, { rsvp: 'out', checkedInAt: null, team: null, lineupSlot: null });
    const api = createMockApi(state);
    const seeded = await api.generateLineup(match.id, { expectedRevision: match.lineup.revision });
    let proposal = seeded.players.flatMap(player => player.team && player.lineupSlot
      ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }] : []);
    await api.saveLineup(match.id, { expectedRevision: seeded.lineup.revision, assignments: proposal });
    const declared = await api.setRsvp(match.id, { rsvp: 'in',
      arrangedArrivalAt: new Date(Date.parse(match.kickoffAt) + 20 * 60_000).toISOString() });
    if (choice === 'placed') {
      const team = proposal.filter(row => row.team === 'a').length <= proposal.filter(row => row.team === 'b').length ? 'a' : 'b';
      proposal = [...proposal, { playerId: late.id, team, slot: { position: 'fwd',
        ordinal: proposal.filter(row => row.team === team && row.slot.position === 'fwd').length + 1 } }];
    }
    if (choice !== 'waiting') await api.saveLineup(match.id, { expectedRevision: declared.lineup.revision, assignments: proposal });
    api.advanceTo(new Date(Date.parse(match.kickoffAt) + 20 * 60_000));
    const mock = await api.checkIn(match.id, { lat: match.venue.lat, lng: match.venue.lng, accuracyM: 1 });
    await checkIn(harness.db, { matchId: f.match.id, userId: incoming.userId!, input: { lat: 42.9, lng: -85.6, accuracyM: 1 },
      now: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) });
    const real = await assignments(f.match.id);
    expect(real.some(row => row.playerId === incoming.id)).toBe(choice !== 'benched');
    expect(mock.players.find(row => row.id === late.id)?.lineupSlot !== null).toBe(choice !== 'benched');
    expect(real).toEqual(expect.arrayContaining(before));
    expect(mock.players.flatMap(player => player.team && player.lineupSlot
      ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }] : [])).toEqual(expect.arrayContaining(proposal));
  });

  it('keeps an arriving fifteenth player benched when the manual pitch already holds fourteen', async () => {
    const f = await seed();
    await harness.db.update(matches).set({ maxPlayers: 14 }).where(eq(matches.id, f.match.id));
    await harness.db.insert(matchPlayers).values(Array.from({ length: 8 }, (_, index) => ({ matchId: f.match.id,
      guestName: `Confirmed extra ${index}`, source: 'web_guest' as const, isVerified: true, rsvp: 'in' as const })));
    await generateLineup(harness.db, { matchId: f.match.id, hostId: f.host.id, input: { expectedRevision: 0 }, now: f.now }, null);
    const before = await assignments(f.match.id);
    expect(before).toHaveLength(14);
    await saveLineup(harness.db, { matchId: f.match.id, hostId: f.host.id, input: { expectedRevision: 1, assignments: before }, now: f.now }, null);
    const incoming = f.roster[7]!;
    await harness.db.update(matchPlayers).set({ rsvp: 'in', arrangedArrivalAt: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) })
      .where(eq(matchPlayers.id, incoming.id));
    await checkIn(harness.db, { matchId: f.match.id, userId: incoming.userId!, input: { lat: 42.9, lng: -85.6, accuracyM: 1 },
      now: new Date(f.match.kickoffAt.getTime() + 20 * 60_000) });
    expect(await assignments(f.match.id)).toHaveLength(before.length);
    expect(await assignments(f.match.id)).toEqual(expect.arrayContaining(before));
  });

});
