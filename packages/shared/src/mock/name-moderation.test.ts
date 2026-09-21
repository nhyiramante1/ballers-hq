import { describe, expect, it } from "vitest";

import { createMockApi } from "./index";

/** The demo refuses the same names the server's `acceptableName` does (owner, 2026-09-21). */
describe("mock name moderation", () => {
  it("refuses an objectionable account name and nickname, and keeps the stored ones", async () => {
    const api = createMockApi();
    const before = await api.me();
    await expect(api.updateProfile({ displayName: "sh1t head" })).rejects.toMatchObject({ code: "validation_failed" });
    await expect(api.updateProfile({ nickname: "f u c k" })).rejects.toMatchObject({ code: "validation_failed" });
    const after = await api.me();
    expect(after.displayName).toBe(before.displayName);
    expect(after.nickname).toBe(before.nickname);
  });

  it("still accepts an ordinary name", async () => {
    const api = createMockApi();
    await expect(api.updateProfile({ nickname: "Bobby" })).resolves.toMatchObject({ nickname: "Bobby" });
  });

  it("refuses an objectionable squad name", async () => {
    const api = createMockApi();
    await expect(api.createSquad({ name: "Bitch FC" } as never)).rejects.toMatchObject({ code: "validation_failed" });
  });
});
