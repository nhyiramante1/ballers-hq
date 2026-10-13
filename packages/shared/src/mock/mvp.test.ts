import { describe, expect, it } from "vitest";

import { createFixtureState } from "./fixtures";
import { createMockApi } from "./index";

function completedMvpWorld() {
  const seed = createFixtureState();
  const match = seed.matches[0];
  if (!match) throw new Error("Missing MVP match fixture");
  match.status = "completed";
  const participants = match.players.filter((player) => player.userId !== null).slice(0, 4);
  if (participants.length < 4) throw new Error("MVP fixture needs four account players");
  for (const participant of participants) {
    participant.checkedInAt = match.kickoffAt;
    participant.attendance = "present";
    participant.isVerified = true;
  }
  return { seed, match, participants };
}

describe("mock MVP parity", () => {
  it("preserves seeded ballots and projects revealed career counts on every player surface", async () => {
    const { seed, match, participants } = completedMvpWorld();
    const candidate = participants[0]!;
    seed.mvpVotes = Object.fromEntries(participants.slice(1).map((voter) => [
      `${match.id}:${voter.userId}`,
      candidate.id,
    ]));
    seed.ratingsRevealedAt[match.id] = seed.now.toISOString();
    const api = createMockApi(seed);

    await expect(api.getMatch(match.id)).resolves.toMatchObject({
      mvpResult: {
        status: "revealed",
        contests: [{ outcome: { status: "awarded", winners: [{ playerId: candidate.id }] } }],
      },
    });
    await expect(api.me()).resolves.toMatchObject({ mvpAwards: 1 });
    await expect(api.getPlayer(candidate.userId!)).resolves.toMatchObject({ mvpAwards: 1 });
    expect((await api.listPlayers()).find((player) => player.id === candidate.userId))
      .toMatchObject({ mvpAwards: 1 });
    expect((await api.listSquadMembers(match.squad.id))
      .find((member) => member.player.id === candidate.userId)?.player)
      .toMatchObject({ mvpAwards: 1 });
  });

  it("omits the viewer's own block without turning an incoming block into an oracle", async () => {
    const { seed, match, participants } = completedMvpWorld();
    const candidate = participants[1]!;
    const outgoing = createMockApi(seed, { userBlocks: [{
      blockedUserId: candidate.userId!,
      displayName: candidate.displayName,
      createdAt: seed.now.toISOString(),
    }] });
    const incoming = createMockApi(seed, { blockedByUserIds: [candidate.userId!] });

    expect((await outgoing.getMatch(match.id)).players.find((player) => player.id === candidate.id)
      ?.showAsMvpCandidateToViewer).toBe(false);
    expect((await incoming.getMatch(match.id)).players.find((player) => player.id === candidate.id)
      ?.showAsMvpCandidateToViewer).toBe(true);
    await expect(incoming.voteForMvp(match.id, candidate.id))
      .rejects.toMatchObject({ code: "forbidden", message: "This interaction is not available" });
  });
});
