import { describe, expect, it } from "vitest";

import {
  matchPlayerSchema,
  myProfileSchema,
  playerSummarySchema,
  updateProfileInput,
} from "./contract";
import { createFixtureState } from "./mock";

describe("cross-squad rating consent wire shape", () => {
  it("interprets an older private profile and match player as safely unavailable", () => {
    const state = createFixtureState();
    const profile = state.players[0];
    const matchPlayer = state.matches[0]?.players[0];
    if (!profile || !matchPlayer) throw new Error("Missing consent contract fixtures");
    const {
      history: _history,
      allowCrossSquadRatings: _allowCrossSquadRatings,
      ...olderProfile
    } = profile;
    const {
      showAsRatingCandidateToViewer: _capability,
      ...olderMatchPlayer
    } = matchPlayer;

    expect(myProfileSchema.parse(olderProfile).allowCrossSquadRatings).toBe(false);
    expect(matchPlayerSchema.parse(olderMatchPlayer).showAsRatingCandidateToViewer).toBe(false);
  });

  it("accepts an explicit private update without exposing the preference publicly", () => {
    const profile = createFixtureState().players[0];
    if (!profile) throw new Error("Missing consent profile fixture");

    expect(updateProfileInput.parse({ allowCrossSquadRatings: true }))
      .toEqual({ allowCrossSquadRatings: true });
    expect(playerSummarySchema.parse({ ...profile, allowCrossSquadRatings: true }))
      .not.toHaveProperty("allowCrossSquadRatings");
  });
});
