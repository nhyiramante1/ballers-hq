import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  joinSquadWithNotice: vi.fn(),
  notifySquadMemberJoined: vi.fn(),
  bestEffortApnsSender: vi.fn(),
}));
const db = {};
const sender = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => db }));
vi.mock("@/server/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/http")>()),
  requireUserId: mocks.requireUserId,
}));
vi.mock("@/server/squad/membership", () => ({ joinSquadWithNotice: mocks.joinSquadWithNotice }));
vi.mock("@/server/push/squad-events", () => ({ notifySquadMemberJoined: mocks.notifySquadMemberJoined }));
vi.mock("@/server/push/runtime", () => ({ bestEffortApnsSender: mocks.bestEffortApnsSender }));

const { POST } = await import("./route");
const squadId = "60000000-0000-4000-8000-000000000001";
const userId = "10000000-0000-4000-8000-000000000001";
const squad = {
  id: squadId,
  name: "Mandem FC",
  handle: "mandem-fc",
  memberCount: 9,
  isArchived: false,
  isOwner: false,
  viewerRole: "member" as const,
  timezone: "America/Detroit",
  visibility: "public" as const,
  resultRecord: null,
  crest: null,
};
const notice = { squadId, squadName: "Mandem FC", joinerName: "Kwame", memberIds: ["member-1"] };
const context = { params: Promise.resolve({ id: squadId }) };
const join = () => POST(new Request(`https://ball.example/api/squads/${squadId}/join`, { method: "POST" }), context);

/** "X joined your squad" (owner, 2026-10-01): the route sends the service's notice after commit. */
describe("squad join route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue(userId);
    mocks.bestEffortApnsSender.mockReturnValue(sender);
  });

  it("joins the signed-in person and tells the squad when a membership was created", async () => {
    mocks.joinSquadWithNotice.mockResolvedValue({ squad, notification: notice });

    const response = await join();

    expect(response.status).toBe(200);
    expect(mocks.joinSquadWithNotice).toHaveBeenCalledWith(db, { squadId, userId });
    expect(mocks.notifySquadMemberJoined).toHaveBeenCalledWith(db, sender, notice);
  });

  it("sends nothing when the person was already a member", async () => {
    mocks.joinSquadWithNotice.mockResolvedValue({ squad, notification: null });

    const response = await join();

    expect(response.status).toBe(200);
    expect(mocks.notifySquadMemberJoined).not.toHaveBeenCalled();
  });
});
