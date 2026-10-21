import type { PublicMatch } from "@campus-ball/shared/contract";
import { beforeEach, describe, expect, it, vi } from "vitest";

const seams = vi.hoisted(() => ({
  getPublicMatch: vi.fn(),
  loadResultCardData: vi.fn(),
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/match/guest", () => ({ getPublicMatch: seams.getPublicMatch }));
vi.mock("@/server/match/result-card", async (original) => ({
  ...await original<typeof import("@/server/match/result-card")>(),
  loadResultCardData: seams.loadResultCardData,
}));
vi.mock("next/og", () => ({
  ImageResponse: class ImageResponse {
    constructor(public element: unknown, public options: unknown) {}
  },
}));

import { GET } from "./route";

const publicMatch = (status: PublicMatch["status"]): PublicMatch => ({
  result: status === "settled"
    ? { status: "final", outcome: "home_win", forfeitedSide: null, homeScore: 3, awayScore: 2 }
    : null,
  slug: "five-goal-night",
  status,
  venueName: "Huizenga",
  venueArea: "Allendale",
  kickoffAt: "2026-10-13T23:00:00.000Z",
  timezone: "America/Detroit",
  minPlayers: 10,
  counts: { confirmed: 18, guestsPending: 0, expectedTurnout: 17, checkedIn: 18 },
  guestSquadChoices: [],
  players: [],
  roles: [],
});

describe("match OG route", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sets explicit CDN headers only when v matches the loaded poster", async () => {
    seams.getPublicMatch.mockResolvedValue(publicMatch("completed"));
    seams.loadResultCardData.mockResolvedValue({ version: "rp1-current", id: "match", home: { name: "Home", crest: null },
      away: null, opponentName: null, score: null, playedCount: 1, ratingsRevealed: false, mvp: null });
    for (const [suffix, policy] of [["?v=rp1-current", "public, max-age=31536000, immutable"],
      ["", "public, max-age=60, stale-while-revalidate=86400"], ["?v=old", "no-store"]]) {
      const response = await GET(new Request(`https://ball.example/api/og/match/five-goal-night${suffix}`), {
        params: Promise.resolve({ slug: "five-goal-night" }),
      });
      const headers = (response as unknown as { options: { headers: Record<string, string> } }).options.headers;
      expect(headers["CDN-Cache-Control"]).toBe(policy);
      expect(headers["Vercel-CDN-Cache-Control"]).toBe(policy);
    }
  });

  it("keeps the existing fixture card before full time", async () => {
    seams.getPublicMatch.mockResolvedValue(publicMatch("locked"));
    const response = await GET(new Request("https://ball.example/api/og/match/five-goal-night"), {
      params: Promise.resolve({ slug: "five-goal-night" }),
    });
    expect((response as unknown as { options: { width: number; height: number } }).options)
      .toMatchObject({ width: 1200, height: 630 });
    expect(seams.loadResultCardData).not.toHaveBeenCalled();
    expect((response as unknown as { options: { headers: Record<string, string> } }).options.headers)
      .toMatchObject({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' });
  });

  it("renders the chosen story Poster after reveal", async () => {
    seams.getPublicMatch.mockResolvedValue(publicMatch("settled"));
    seams.loadResultCardData.mockResolvedValue({
      id: "match-1",
      status: "settled",
      home: { name: "Riverside", crest: null },
      away: { name: "Eastside", crest: null },
      opponentName: null,
      result: null,
      score: { home: 5, away: 1, pending: true },
      playedCount: 7,
      ratingsRevealed: true,
      mvp: { name: "Maya", score: 86, raterCount: 4, voted: false },
    });
    const response = await GET(new Request(
      "https://ball.example/api/og/match/five-goal-night?format=story&theme=light",
    ), { params: Promise.resolve({ slug: "five-goal-night" }) });
    const rendered = response as unknown as {
      element: { props: { format: string; theme: string } };
      options: { width: number; height: number };
    };
    expect(rendered.options).toMatchObject({ width: 1080, height: 1920 });
    expect(rendered.element.props).toMatchObject({ format: "story", theme: "light" });
  });

  it("renders a finished Poster without MVP data before ratings reveal", async () => {
    seams.getPublicMatch.mockResolvedValue(publicMatch("completed"));
    seams.loadResultCardData.mockResolvedValue({
      id: "match-1",
      status: "completed",
      home: { name: "Riverside", crest: null },
      away: null,
      opponentName: "Visitors",
      result: null,
      score: null,
      playedCount: 0,
      ratingsRevealed: false,
      mvp: null,
    });
    const response = await GET(new Request("https://ball.example/api/og/match/five-goal-night"), {
      params: Promise.resolve({ slug: "five-goal-night" }),
    });
    const rendered = response as unknown as {
      element: { props: { card: { mvp: unknown }; format: string } };
      options: { width: number; height: number };
    };
    expect(rendered.options).toMatchObject({ width: 1080, height: 1120 });
    expect(rendered.element.props.card.mvp).toBeNull();
  });
});
