import { describe, expect, it } from "vitest";

import { ApiClientError, createFixtureState, createMockApi } from "./index";

/**
 * CB-32 — resolving a shared link to the real match.
 *
 * A poster link carries only a slug, because `publicMatchSchema` withholds ids from
 * strangers. Before this, the app found the match by scanning `listMatches` for a matching
 * slug — an answer to a different question that happened to agree, and only while every
 * match was visible to everybody.
 */
describe("getMatchBySlug", () => {
  it("resolves a slug to the full match", async () => {
    const seed = createFixtureState();
    const api = createMockApi(seed);
    const expected = seed.matches[0]!;

    const match = await api.getMatchBySlug(expected.slug);

    expect(match.id).toBe(expected.id);
    // The whole detail, not a summary: the caller redirects to a screen that needs players
    // and roles, and a second fetch to get them is the round trip this route removes.
    expect(match.players).toBeDefined();
    expect(match.roles).toBeDefined();
  });

  it("says not_found for a slug that matches nothing", async () => {
    const api = createMockApi();

    await expect(api.getMatchBySlug("no-such-slug")).rejects.toBeInstanceOf(ApiClientError);
  });

  /**
   * **The same refusal for absent and for not-yours, deliberately.** The server answers
   * `not_found` for a draft the viewer does not host, because telling somebody a match exists
   * but is not theirs is information the poster is built to withhold. A mock that
   * distinguished them would let a screen be built against a leak production does not have.
   */
  it("hides a draft the viewer does not host behind the same not_found", async () => {
    const seed = createFixtureState();
    const match = seed.matches[0]!;
    match.status = "draft";
    match.hostId = "10000000-0000-4000-8000-000000000009";
    const api = createMockApi(seed);

    await expect(api.getMatchBySlug(match.slug)).rejects.toBeInstanceOf(ApiClientError);
  });

  it("still resolves your own draft, which you are entitled to see", async () => {
    const seed = createFixtureState();
    const match = seed.matches[0]!;
    match.status = "draft";
    match.hostId = seed.currentUserId;
    const api = createMockApi(seed);

    await expect(api.getMatchBySlug(match.slug)).resolves.toMatchObject({ id: match.id });
  });
});
