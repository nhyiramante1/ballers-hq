import { beforeEach, describe, expect, it, vi } from "vitest";

const updateReport = vi.fn();
const requireUser = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/moderation/service", () => ({
  updateModerationReport: (...args: unknown[]) => updateReport(...args),
}));
vi.mock("@/server/http", async () => {
  const actual = await vi.importActual<typeof import("@/server/http")>("@/server/http");
  return { ...actual, requireUserId: (...args: unknown[]) => requireUser(...args) };
});

import { PATCH } from "./route";

describe("PATCH /api/moderation/reports/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUser.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    updateReport.mockResolvedValue({
      id: "30000000-0000-4000-8000-000000000001",
      reporterId: "10000000-0000-4000-8000-000000000002",
      targetType: "match",
      targetId: "20000000-0000-4000-8000-000000000001",
      targetLabel: "Friday under the lights",
      category: "abusive_content",
      details: null,
      status: "resolved",
      reviewedBy: "10000000-0000-4000-8000-000000000001",
      reviewedAt: "2026-09-16T15:00:00.000Z",
      resolutionNote: "Reviewed",
      createdAt: "2026-09-16T14:00:00.000Z",
      updatedAt: "2026-09-16T15:00:00.000Z",
    });
  });

  it("returns the additive match target when an operator resolves its report", async () => {
    const response = await PATCH(new Request("https://ball.example/api/moderation/reports/30000000-0000-4000-8000-000000000001", {
      method: "PATCH",
      body: JSON.stringify({ status: "resolved", resolutionNote: "Reviewed" }),
    }), { params: Promise.resolve({ id: "30000000-0000-4000-8000-000000000001" }) });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ targetType: "match", status: "resolved" });
    expect(updateReport).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      operatorId: "10000000-0000-4000-8000-000000000001",
      reportId: "30000000-0000-4000-8000-000000000001",
    }));
  });
});
