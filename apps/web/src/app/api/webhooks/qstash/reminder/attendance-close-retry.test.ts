import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ claim: vi.fn(), schedule: vi.fn(), adjudicate: vi.fn(), send: vi.fn() }));
vi.mock("@campus-ball/db", () => ({ getDb: () => "db" }));
vi.mock("@/server/qstash/webhook", () => ({ verifiedQStashBody: async () => '{"matchId":"match","kind":"attendance_close"}' }));
vi.mock("@/server/qstash/client", () => ({ qstashClientFromEnv: () => "queue" }));
vi.mock("@/server/qstash/service", () => ({
  parseReminderBody: JSON.parse, recordReminderDue: mocks.claim, scheduleRatingReveal: mocks.schedule,
}));
vi.mock("@/server/match/attendance", () => ({ adjudicateNoShows: mocks.adjudicate }));
vi.mock("@/server/push/runtime", () => ({ apnsSender: mocks.send }));
import { POST } from "./route";
const request = () => new Request("https://ball.example/api/webhooks/qstash/reminder", { method: "POST" });
describe("attendance-close callback recovery", () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.schedule.mockResolvedValue("scheduled"); });
  it("finishes adjudication on a duplicate after a queue failure", async () => {
    mocks.claim.mockResolvedValueOnce({ disposition: "due", status: "completed" })
      .mockResolvedValueOnce({ disposition: "duplicate", status: "completed" });
    mocks.schedule.mockRejectedValueOnce(new Error("queue unavailable"));
    expect((await POST(request())).status).toBe(500);
    expect(mocks.adjudicate).not.toHaveBeenCalled();
    expect((await POST(request())).status).toBe(200);
    expect(mocks.schedule).toHaveBeenCalledTimes(2);
    expect(mocks.adjudicate).toHaveBeenCalledExactlyOnceWith("db", { matchId: "match" });
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("does not schedule or adjudicate skipped deliveries", async () => {
    mocks.claim.mockResolvedValue({ disposition: "skipped", status: "cancelled" });
    expect((await POST(request())).status).toBe(200);
    expect(mocks.schedule).not.toHaveBeenCalled();
    expect(mocks.adjudicate).not.toHaveBeenCalled();
  });
});
