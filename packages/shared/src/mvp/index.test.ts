import { describe, expect, it } from "vitest";
import { canVoteForMvp, mvpContestKey, settleMvpContest, type MvpParticipant } from ".";

const participant = (overrides: Partial<MvpParticipant> = {}): MvpParticipant => ({
  id: "player-a",
  userId: "user-a",
  checkedInAt: new Date(),
  attendance: "unknown",
  squadId: "home",
  isVerified: true,
  ...overrides,
});

describe("MVP policy", () => {
  it("uses one overall contest for ordinary matches and persisted sides for squad matches", () => {
    expect(mvpContestKey(participant(), { homeSquadId: "home", awaySquadId: null })).toBe("overall");
    expect(mvpContestKey(participant(), { homeSquadId: "home", awaySquadId: "away" })).toBe("home");
    expect(mvpContestKey(participant({ squadId: null }), { homeSquadId: "home", awaySquadId: "away" })).toBeNull();
  });

  it("admits checked-in or marked-present peers in the same contest", () => {
    const voter = participant();
    const checkedIn = participant({ id: "player-b", userId: "user-b" });
    const present = participant({ id: "player-c", userId: "user-c", checkedInAt: null, attendance: "present" });
    const context = { windowOpen: true, blocked: false, homeSquadId: "home", awaySquadId: "away" };
    expect(canVoteForMvp(voter, checkedIn, context)).toBe(true);
    expect(canVoteForMvp(voter, present, context)).toBe(true);
  });

  it("refuses self, absent, wrong-side, blocked, unverified, and closed-window ballots", () => {
    const voter = participant();
    const candidate = participant({ id: "player-b", userId: "user-b" });
    const base = { windowOpen: true, blocked: false, homeSquadId: "home", awaySquadId: "away" };
    expect(canVoteForMvp(voter, voter, base)).toBe(false);
    expect(canVoteForMvp(voter, { ...candidate, checkedInAt: null }, base)).toBe(false);
    expect(canVoteForMvp(voter, { ...candidate, squadId: "away" }, base)).toBe(false);
    expect(canVoteForMvp(voter, candidate, { ...base, blocked: true })).toBe(false);
    expect(canVoteForMvp(voter, { ...candidate, isVerified: false }, base)).toBe(false);
    expect(canVoteForMvp(voter, candidate, { ...base, windowOpen: false })).toBe(false);
  });

  it("requires three ballots and returns every joint winner in stable order", () => {
    expect(settleMvpContest([{ candidatePlayerId: "a" }, { candidatePlayerId: "a" }])).toEqual({ status: "not_enough" });
    expect(settleMvpContest([
      { candidatePlayerId: "b" },
      { candidatePlayerId: "a" },
      { candidatePlayerId: "b" },
      { candidatePlayerId: "a" },
    ])).toEqual({ status: "awarded", winnerPlayerIds: ["a", "b"] });
  });
});
