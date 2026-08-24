import { describe, expect, it } from "vitest";
import type { Squad } from "@campus-ball/shared/contract";

import { loadMySquads } from "./my-squads";

const squad = (name: string, memberCount: number): Squad =>
  ({
    id: name,
    name,
    handle: name,
    memberCount,
    isArchived: false,
    isOwner: false,
    viewerRole: "member",
    timezone: "America/Detroit",
    visibility: "public",
  }) as Squad;

describe("loadMySquads", () => {
  /**
   * The server render and the client half must agree on order, or the list jumps on the first
   * interaction. Both call `orderMySquads`; this pins that the server one does.
   */
  it("orders before the first paint, so the list does not reshuffle on hydration", async () => {
    const squads = await loadMySquads("user-1", async () => [
      squad("Quiet", 1),
      squad("Busy", 9),
    ]);

    expect(squads.map((s) => s.name)).toEqual(["Busy", "Quiet"]);
  });

  it("passes the viewer through rather than reading a session of its own", async () => {
    let seen: string | null = null;
    await loadMySquads("user-42", async (userId) => { seen = userId; return []; });

    expect(seen).toBe("user-42");
  });
});
