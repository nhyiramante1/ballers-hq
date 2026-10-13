import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts,
  matchMvpAwards,
  matchMvpVotes,
  matchPlayers,
  matches,
  profiles,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { ApiError } from "../errors";
import { createMatchService } from "../match/service";
import { blockUser } from "../moderation/service";
import { createPlayerService } from "../player/service";
import { clearMvpVote, settleMatchMvp, submitMvpVote } from "./service";

const NOW = new Date("2026-08-17T18:00:00.000Z");
const KICKOFF = new Date("2026-08-16T16:00:00.000Z");

describe("MVP voting and settlement against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => harness?.close());

  function inserted<T>(rows: T[], label: string): T {
    const [row] = rows;
    if (!row) throw new Error(`Failed to seed ${label}`);
    return row;
  }

  async function seedUser(name: string) {
    const user = inserted(await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning(), "user");
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: crypto.randomUUID(),
      providerId: "google",
    });
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  async function seedWorld() {
    const voters = await Promise.all([seedUser("One"), seedUser("Two"), seedUser("Three")]);
    const candidate = await seedUser("Candidate");
    const alternate = await seedUser("Alternate");
    const squad = inserted(await harness.db.insert(squads).values({
      name: "MVP FC",
      normalizedHandle: `mvp-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: voters[0]!.id,
    }).returning(), "squad");
    await harness.db.insert(squadMembers).values(
      [...voters, candidate, alternate].map((user) => ({ squadId: squad.id, userId: user.id })),
    );
    const venue = inserted(await harness.db.insert(venues).values({
      name: "MVP Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning(), "venue");
    const match = inserted(await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: squad.id,
      hostId: voters[0]!.id,
      venueId: venue.id,
      kickoffAt: KICKOFF,
      durationMin: 90,
      minPlayers: 2,
      status: "completed",
      lockedAt: new Date(KICKOFF.getTime() - 60 * 60_000),
      ratingsRevealAt: new Date(NOW.getTime() + 60 * 60_000),
    }).returning(), "match");
    const players = await harness.db.insert(matchPlayers).values([
      ...voters.map((user) => ({
        matchId: match.id, userId: user.id, rsvp: "in" as const, checkedInAt: KICKOFF,
      })),
      { matchId: match.id, userId: candidate.id, rsvp: "in", checkedInAt: KICKOFF },
      { matchId: match.id, userId: alternate.id, rsvp: "in", checkedInAt: KICKOFF },
      {
        matchId: match.id,
        userId: null,
        guestName: "Guest Star",
        rsvp: "in",
        checkedInAt: KICKOFF,
        isVerified: true,
      },
    ]).returning();
    const playerFor = (userId: string) => {
      const player = players.find((row) => row.userId === userId);
      if (!player) throw new Error("Failed to seed player");
      return player;
    };
    const guest = players.find((row) => row.userId === null);
    if (!guest) throw new Error("Failed to seed guest");
    return {
      match,
      squad,
      voters,
      candidate,
      alternate,
      candidatePlayer: playerFor(candidate.id),
      alternatePlayer: playerFor(alternate.id),
      voterPlayers: voters.map((user) => playerFor(user.id)),
      guest,
    };
  }

  it("upserts one changeable ballot and lets the voter clear it", async () => {
    const world = await seedWorld();
    await submitMvpVote(harness.db, {
      matchId: world.match.id,
      voterId: world.voters[0]!.id,
      candidatePlayerId: world.candidatePlayer.id,
      now: NOW,
    });
    await submitMvpVote(harness.db, {
      matchId: world.match.id,
      voterId: world.voters[0]!.id,
      candidatePlayerId: world.alternatePlayer.id,
      now: new Date(NOW.getTime() + 1_000),
    });

    expect(await harness.db.select().from(matchMvpVotes)).toMatchObject([{
      voterId: world.voters[0]!.id,
      candidateMatchPlayerId: world.alternatePlayer.id,
    }]);
    await expect(clearMvpVote(harness.db, {
      matchId: world.match.id,
      voterId: world.voters[0]!.id,
      now: NOW,
    })).resolves.toEqual({ cleared: true });
    expect(await harness.db.select().from(matchMvpVotes)).toHaveLength(0);
  });

  it("projects a private pending ballot and only revealed award winners", async () => {
    const world = await seedWorld();
    const activeNow = new Date();
    await harness.db.update(matches).set({
      ratingsRevealAt: new Date(activeNow.getTime() + 60 * 60_000),
    }).where(eq(matches.id, world.match.id));
    const service = createMatchService(harness.db);
    const pending = await service.get(world.match.id, world.voters[0]!.id);
    expect(pending.mvpResult).toEqual({ status: "pending" });
    expect(pending.viewer.canVoteMvp).toBe(true);
    expect(pending.players.filter((player) => player.showAsMvpCandidateToViewer)
      .some((player) => player.id === world.voterPlayers[0]!.id)).toBe(false);
    expect(pending.players.find((player) => player.id === world.guest.id)
      ?.showAsMvpCandidateToViewer).toBe(true);

    await submitMvpVote(harness.db, {
      matchId: world.match.id,
      voterId: world.voters[0]!.id,
      candidatePlayerId: world.guest.id,
      now: activeNow,
    });
    const voted = await service.get(world.match.id, world.voters[0]!.id);
    expect(voted.viewer).toMatchObject({
      hasVotedMvp: true,
      mvpVotePlayerId: world.guest.id,
    });
    expect(voted.mvpResult).toEqual({ status: "pending" });

    await harness.db.insert(matchMvpAwards).values({
      matchId: world.match.id,
      candidateMatchPlayerId: world.guest.id,
      voteCount: 3,
      awardedAt: activeNow,
    });
    await harness.db.update(matches).set({ ratingsRevealedAt: activeNow })
      .where(eq(matches.id, world.match.id));
    const revealed = await service.get(world.match.id, world.voters[0]!.id);
    expect(revealed.mvpResult).toEqual({
      status: "revealed",
      contests: [{
        squad: null,
        outcome: {
          status: "awarded",
          winners: [expect.objectContaining({
            playerId: world.guest.id,
            userId: null,
            displayName: "Guest Star",
          })],
        },
      }],
    });
  });

  it("rejects self-votes and ballots after the shared reveal deadline", async () => {
    const world = await seedWorld();
    await expect(submitMvpVote(harness.db, {
      matchId: world.match.id,
      voterId: world.voters[0]!.id,
      candidatePlayerId: world.voterPlayers[0]!.id,
      now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" } satisfies Partial<ApiError>);

    await expect(submitMvpVote(harness.db, {
      matchId: world.match.id,
      voterId: world.voters[0]!.id,
      candidatePlayerId: world.candidatePlayer.id,
      now: new Date(NOW.getTime() + 2 * 60 * 60_000),
    })).rejects.toMatchObject({ code: "rsvp_closed" } satisfies Partial<ApiError>);
  });

  it("enforces squad-side and block boundaries on the write", async () => {
    const world = await seedWorld();
    const away = inserted(await harness.db.insert(squads).values({
      name: "MVP Visitors",
      normalizedHandle: `mvp-visitors-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: world.candidate.id,
    }).returning(), "away squad");
    await harness.db.update(matches).set({
      awaySquadId: away.id,
      awaySquadAcceptedAt: NOW,
    }).where(eq(matches.id, world.match.id));
    await harness.db.update(matchPlayers).set({ squadId: world.squad.id })
      .where(eq(matchPlayers.id, world.voterPlayers[0]!.id));
    await harness.db.update(matchPlayers).set({ squadId: away.id })
      .where(eq(matchPlayers.id, world.candidatePlayer.id));

    await expect(submitMvpVote(harness.db, {
      matchId: world.match.id,
      voterId: world.voters[0]!.id,
      candidatePlayerId: world.candidatePlayer.id,
      now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" } satisfies Partial<ApiError>);

    await harness.db.update(matchPlayers).set({ squadId: world.squad.id })
      .where(eq(matchPlayers.id, world.candidatePlayer.id));
    await blockUser(harness.db, {
      blockerId: world.voters[0]!.id,
      blockedUserId: world.candidate.id,
      now: NOW,
    });
    await expect(submitMvpVote(harness.db, {
      matchId: world.match.id,
      voterId: world.voters[0]!.id,
      candidatePlayerId: world.candidatePlayer.id,
      now: NOW,
    })).rejects.toMatchObject({ code: "forbidden" } satisfies Partial<ApiError>);
  });

  it("omits an outgoing block from candidates without disclosing an incoming block", async () => {
    const world = await seedWorld();
    const activeNow = new Date();
    await harness.db.update(matches).set({
      ratingsRevealAt: new Date(activeNow.getTime() + 60 * 60_000),
    }).where(eq(matches.id, world.match.id));
    const service = createMatchService(harness.db);
    await blockUser(harness.db, {
      blockerId: world.voters[0]!.id,
      blockedUserId: world.candidate.id,
      now: activeNow,
    });
    const outgoing = await service.get(world.match.id, world.voters[0]!.id);
    expect(outgoing.players.find((player) => player.id === world.candidatePlayer.id)
      ?.showAsMvpCandidateToViewer).toBe(false);

    await harness.reset();
    const incomingWorld = await seedWorld();
    await harness.db.update(matches).set({
      ratingsRevealAt: new Date(activeNow.getTime() + 60 * 60_000),
    }).where(eq(matches.id, incomingWorld.match.id));
    await blockUser(harness.db, {
      blockerId: incomingWorld.candidate.id,
      blockedUserId: incomingWorld.voters[0]!.id,
      now: activeNow,
    });
    const incoming = await createMatchService(harness.db)
      .get(incomingWorld.match.id, incomingWorld.voters[0]!.id);
    expect(incoming.players.find((player) => player.id === incomingWorld.candidatePlayer.id)
      ?.showAsMvpCandidateToViewer).toBe(true);
    await expect(submitMvpVote(harness.db, {
      matchId: incomingWorld.match.id,
      voterId: incomingWorld.voters[0]!.id,
      candidatePlayerId: incomingWorld.candidatePlayer.id,
      now: activeNow,
    })).rejects.toMatchObject({
      code: "forbidden",
      message: "This interaction is not available",
    } satisfies Partial<ApiError>);
  });

  it("requires quorum, awards joint winners including a guest, and settles idempotently", async () => {
    const world = await seedWorld();
    await harness.db.insert(matchMvpVotes).values([
      {
        matchId: world.match.id,
        voterId: world.voters[0]!.id,
        candidateMatchPlayerId: world.guest.id,
      },
      {
        matchId: world.match.id,
        voterId: world.voters[1]!.id,
        candidateMatchPlayerId: world.candidatePlayer.id,
      },
    ]);
    await settleMatchMvp(harness.db, {
      matchId: world.match.id,
      homeSquadId: world.squad.id,
      awaySquadId: null,
      awardedAt: NOW,
    });
    expect(await harness.db.select().from(matchMvpAwards)).toHaveLength(0);

    await harness.db.insert(matchMvpVotes).values({
      matchId: world.match.id,
      voterId: world.voters[2]!.id,
      candidateMatchPlayerId: world.guest.id,
    });
    const fourthVoter = await seedUser("Four");
    await harness.db.insert(matchPlayers).values({
      matchId: world.match.id,
      userId: fourthVoter.id,
      rsvp: "in",
      checkedInAt: KICKOFF,
    });
    await harness.db.insert(matchMvpVotes).values({
      matchId: world.match.id,
      voterId: fourthVoter.id,
      candidateMatchPlayerId: world.candidatePlayer.id,
    });

    const first = await settleMatchMvp(harness.db, {
      matchId: world.match.id,
      homeSquadId: world.squad.id,
      awaySquadId: null,
      awardedAt: NOW,
    });
    const second = await settleMatchMvp(harness.db, {
      matchId: world.match.id,
      homeSquadId: world.squad.id,
      awaySquadId: null,
      awardedAt: NOW,
    });
    const awards = await harness.db.select().from(matchMvpAwards)
      .where(eq(matchMvpAwards.matchId, world.match.id));

    expect(first).toEqual({ contests: 1, awards: 2 });
    expect(second).toEqual({ contests: 1, awards: 2 });
    expect(awards).toHaveLength(2);
    expect(awards.map((award) => award.candidateMatchPlayerId).sort()).toEqual(
      [world.candidatePlayer.id, world.guest.id].sort(),
    );
    expect(awards.map((award) => award.voteCount)).toEqual([2, 2]);
    const playerService = createPlayerService(harness.db);
    await expect(playerService.get(world.candidate.id, world.voters[0]!.id))
      .resolves.toMatchObject({ mvpAwards: 1 });
    expect((await playerService.list(world.squad.id, world.voters[0]!.id))
      .find((player) => player.id === world.candidate.id))
      .toMatchObject({ mvpAwards: 1 });
  });
});
