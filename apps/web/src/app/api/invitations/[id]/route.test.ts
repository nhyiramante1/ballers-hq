import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  respondToInvitation: vi.fn(),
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
vi.mock("@/server/squad/invitations", () => ({ respondToInvitation: mocks.respondToInvitation }));
vi.mock("@/server/push/squad-events", () => ({ notifySquadMemberJoined: mocks.notifySquadMemberJoined }));
vi.mock("@/server/push/runtime", () => ({ bestEffortApnsSender: mocks.bestEffortApnsSender }));

const { POST } = await import("./route");
const invitationId = "70000000-0000-4000-8000-000000000001";
const userId = "10000000-0000-4000-8000-000000000001";
const notice = { squadId: "s", squadName: "Mandem FC", joinerName: "Kwame", memberIds: ["member-1"] };
const context = { params: Promise.resolve({ id: invitationId }) };
const answer = (accept: boolean) => POST(new Request(`https://ball.example/api/invitations/${invitationId}`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ accept }),
}), context);

/** "X joined your squad" (owner, 2026-10-01): an accepted invitation tells the squad after commit. */
describe("invitation response route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue(userId);
    mocks.bestEffortApnsSender.mockReturnValue(sender);
  });

  it("tells the squad when an acceptance created the membership", async () => {
    mocks.respondToInvitation.mockResolvedValue({ notification: notice });

    const response = await answer(true);

    expect(response.status).toBe(200);
    expect(mocks.respondToInvitation).toHaveBeenCalledWith(db, { invitationId, userId, accept: true });
    expect(mocks.notifySquadMemberJoined).toHaveBeenCalledWith(db, sender, notice);
  });

  it("sends nothing for a decline", async () => {
    mocks.respondToInvitation.mockResolvedValue({ notification: null });

    const response = await answer(false);

    expect(response.status).toBe(200);
    expect(mocks.notifySquadMemberJoined).not.toHaveBeenCalled();
  });
});
