import { createModerationReportInput } from "@campus-ball/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createReport = vi.fn();
const listReports = vi.fn();
const requireUser = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/moderation/service", () => ({
  createModerationReport: (...args: unknown[]) => createReport(...args),
  listModerationReports: (...args: unknown[]) => listReports(...args),
}));
vi.mock("@/server/http", async () => {
  const actual = await vi.importActual<typeof import("@/server/http")>("@/server/http");
  return { ...actual, requireUserId: (...args: unknown[]) => requireUser(...args) };
});

import { GET, POST } from "./route";

describe("/api/moderation/reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUser.mockResolvedValue("10000000-0000-4000-8000-000000000001");
    listReports.mockResolvedValue([]);
    createReport.mockResolvedValue({
      id: "30000000-0000-4000-8000-000000000001",
      reporterId: "10000000-0000-4000-8000-000000000001",
      targetType: "user",
      targetId: "20000000-0000-4000-8000-000000000001",
      targetLabel: "Reported player",
      category: "harassment",
      details: null,
      status: "open",
      reviewedBy: null,
      reviewedAt: null,
      resolutionNote: null,
      createdAt: "2026-08-22T20:00:00.000Z",
      updatedAt: "2026-08-22T20:00:00.000Z",
    });
  });

  it("ignores a forged reporter id and binds the record to the session", async () => {
    const response = await POST(new Request("https://ball.example/api/moderation/reports", {
      method: "POST",
      body: JSON.stringify({
        reporterId: "90000000-0000-4000-8000-000000000001",
        targetType: "user",
        targetId: "20000000-0000-4000-8000-000000000001",
        category: "harassment",
      }),
    }));

    expect(response.status).toBe(200);
    expect(createReport).toHaveBeenCalledWith(expect.anything(), {
      reporterId: "10000000-0000-4000-8000-000000000001",
      input: {
        targetType: "user",
        targetId: "20000000-0000-4000-8000-000000000001",
        category: "harassment",
      },
    });
  });

  it("does not put reporter authority in the public input contract", () => {
    expect(createModerationReportInput.parse({
      reporterId: "90000000-0000-4000-8000-000000000001",
      targetType: "squad",
      targetId: "20000000-0000-4000-8000-000000000001",
      category: "spam",
    })).not.toHaveProperty("reporterId");
  });

  it("accepts a match as a reportable target", () => {
    expect(createModerationReportInput.parse({
      targetType: "match",
      targetId: "20000000-0000-4000-8000-000000000001",
      category: "abusive_content",
    })).toMatchObject({ targetType: "match" });
  });

  it("returns match reports through the additive operator-queue contract", async () => {
    listReports.mockResolvedValue([{
      id: "30000000-0000-4000-8000-000000000001",
      reporterId: "10000000-0000-4000-8000-000000000001",
      targetType: "match",
      targetId: "20000000-0000-4000-8000-000000000001",
      targetLabel: "Friday under the lights",
      category: "abusive_content",
      details: null,
      status: "open",
      reviewedBy: null,
      reviewedAt: null,
      resolutionNote: null,
      createdAt: "2026-09-16T14:00:00.000Z",
      updatedAt: "2026-09-16T14:00:00.000Z",
    }]);

    const response = await GET(new Request("https://ball.example/api/moderation/reports"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([
      expect.objectContaining({ targetType: "match", targetLabel: "Friday under the lights" }),
    ]);
  });
});
