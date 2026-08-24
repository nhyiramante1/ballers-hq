import { describe, expect, it, vi } from "vitest";

const sendAppNotification = vi.fn();
vi.mock("./transactional", () => ({ sendAppNotification }));

const { notifySquadVisibilityChanged } = await import("./squad-events");

describe("notifySquadVisibilityChanged", () => {
  it("targets squad management and is not suppressed by the match-only preference", async () => {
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
      { requiresMatchOptIn: false },
    );
  });
});
