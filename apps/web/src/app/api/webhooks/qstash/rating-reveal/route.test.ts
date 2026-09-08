import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verifiedBody: vi.fn(),
  parseBody: vi.fn(),
  revealRatings: vi.fn(),
  notifyRatingsRevealed: vi.fn(),
  sender: vi.fn(),
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => ({ kind: "db" }) }));
vi.mock("@/server/qstash/webhook", () => ({
  verifiedQStashBody: mocks.verifiedBody,
}));
vi.mock("@/server/qstash/service", () => ({
  parseRatingRevealBody: mocks.parseBody,
}));
vi.mock("@/server/rating/service", () => ({
  revealRatings: mocks.revealRatings,
}));
vi.mock("@/server/push/rating-events", () => ({
  notifyRatingsRevealed: mocks.notifyRatingsRevealed,
}));
vi.mock("@/server/push/runtime", () => ({
  bestEffortApnsSender: mocks.sender,
}));

import { POST } from "./route";

describe("rating reveal webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verifiedBody.mockResolvedValue('{"matchId":"match-1"}');
    mocks.parseBody.mockReturnValue({ matchId: "match-1" });
    mocks.revealRatings.mockResolvedValue({ status: "revealed", updatedPlayers: 2 });
    mocks.sender.mockReturnValue("apns-sender");
    mocks.notifyRatingsRevealed.mockResolvedValue({ sent: 1, failed: 0, retired: 0 });
  });

  it("verifies the QStash body before invoking the reveal transaction", async () => {
    const request = new Request("https://ball.example/api/webhooks/qstash/rating-reveal", {
      method: "POST",
      body: '{"matchId":"match-1"}',
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "revealed", updatedPlayers: 2 });
    expect(mocks.verifiedBody).toHaveBeenCalledWith(request);
    expect(mocks.parseBody).toHaveBeenCalledWith('{"matchId":"match-1"}');
    expect(mocks.revealRatings).toHaveBeenCalledWith({ kind: "db" }, { matchId: "match-1" });
    expect(mocks.notifyRatingsRevealed).toHaveBeenCalledWith(
      { kind: "db" },
      "apns-sender",
      "match-1",
    );
  });

  it("does not notify on a QStash retry after the ratings were already revealed", async () => {
    mocks.revealRatings.mockResolvedValue({ status: "already_revealed", updatedPlayers: 0 });
    const request = new Request("https://ball.example/api/webhooks/qstash/rating-reveal", {
      method: "POST",
      body: '{"matchId":"match-1"}',
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(mocks.notifyRatingsRevealed).not.toHaveBeenCalled();
    expect(mocks.sender).not.toHaveBeenCalled();
  });
});
