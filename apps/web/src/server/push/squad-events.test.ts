import { describe, expect, it, vi } from "vitest";

const sendAppNotification = vi.fn();
vi.mock("./transactional", () => ({ sendAppNotification }));

const { notifySquadMemberJoined, notifySquadVisibilityChanged } = await import("./squad-events");

describe("notifySquadVisibilityChanged", () => {
  it("targets squad management through the squad-admin preference", async () => {
    const db = {} as never;
    const sender = vi.fn();

    await notifySquadVisibilityChanged(db, sender, {
      memberIds: ["member-1"],
      squadName: "Mandem FC",
      visibility: "private",
    });

    expect(sendAppNotification).toHaveBeenCalledWith(
      db,
      sender,
      ["member-1"],
      expect.objectContaining({ url: "/squads", title: "Mandem FC is now private" }),
      { category: "squad_admin" },
    );
  });
});

describe("notifySquadMemberJoined", () => {
  it("names the new member to the squad, opens squads, and respects the notification switch", async () => {
    const db = {} as never;
    const sender = vi.fn();

    await notifySquadMemberJoined(db, sender, {
      squadId: "squad-1",
      squadName: "Mandem FC",
      joinerName: "Kwame",
      memberIds: ["member-1", "member-2"],
    });

    expect(sendAppNotification).toHaveBeenLastCalledWith(
      db,
      sender,
      ["member-1", "member-2"],
      { title: "Mandem FC", body: "Kwame joined the squad.", url: "/squads" },
      { category: "squad_admin" },
    );
  });
});
