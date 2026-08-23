import { describe, expect, it, vi } from "vitest";
import type { DBTransactionAdapter } from "better-auth";
import {
  planProfileBackfill,
  profileDisplayName,
  withProfileCreation,
} from "./bootstrap";

describe("profileDisplayName", () => {
  it("uses a trimmed provider name", () => {
    expect(profileDisplayName({ name: "  Nhyira  ", email: "owner@example.com" })).toBe("Nhyira");
  });

  it("falls back to the email local-part when the provider has no usable name", () => {
    expect(profileDisplayName({ name: "  ", email: "campus.keeper@example.com" })).toBe("campus.keeper");
    expect(profileDisplayName({ name: null, email: "baller@example.com" })).toBe("baller");
  });

  it("does not publish an objectionable provider name or email fallback", () => {
    expect(profileDisplayName({ name: "shit club", email: "owner@example.com" })).toBe("owner");
    expect(profileDisplayName({ name: " ", email: "sh1t@example.com" })).toBe("Player");
  });
});

describe("withProfileCreation", () => {
  it("inserts a profile from the transaction adapter's user result", async () => {
    const create = vi.fn().mockResolvedValue({
      id: "10000000-0000-4000-8000-000000000001",
      name: "  Nhyira  ",
      email: "owner@example.com",
    });
    const insertProfile = vi.fn().mockResolvedValue(undefined);
    const adapter = withProfileCreation({ create } as unknown as DBTransactionAdapter, insertProfile);

    await adapter.create({ model: "user", data: { name: "Nhyira", email: "owner@example.com" } });

    expect(insertProfile).toHaveBeenCalledWith({
      userId: "10000000-0000-4000-8000-000000000001",
      displayName: "Nhyira",
    });
  });

  it("does not create profiles for Better Auth's other models", async () => {
    const create = vi.fn().mockResolvedValue({ id: "session-id" });
    const insertProfile = vi.fn().mockResolvedValue(undefined);
    const adapter = withProfileCreation({ create } as unknown as DBTransactionAdapter, insertProfile);

    await adapter.create({ model: "session", data: { token: "token" } });

    expect(insertProfile).not.toHaveBeenCalled();
  });

  it("sanitizes the underlying account write as well as the public profile seed", async () => {
    const create = vi.fn().mockImplementation(async ({ data }) => ({
      id: "10000000-0000-4000-8000-000000000001",
      ...data,
    }));
    const update = vi.fn().mockResolvedValue({ id: "10000000-0000-4000-8000-000000000001" });
    const insertProfile = vi.fn().mockResolvedValue(undefined);
    const adapter = withProfileCreation(
      { create, update } as unknown as DBTransactionAdapter,
      insertProfile,
    );

    await adapter.create({
      model: "user",
      data: { name: "shit club", email: "safe.owner@example.com" },
    });
    await adapter.update({
      model: "user",
      where: [{ field: "id", value: "10000000-0000-4000-8000-000000000001" }],
      update: { name: "sh1t club" },
    });

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: { name: "safe.owner", email: "safe.owner@example.com" },
    }));
    expect(insertProfile).toHaveBeenCalledWith(expect.objectContaining({ displayName: "safe.owner" }));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ update: { name: "Player" } }));
  });
});

describe("planProfileBackfill", () => {
  it("creates only missing profiles and remains empty after those profiles exist", () => {
    const rows = [
      { id: "one", email: "one@example.com", name: " One ", profileUserId: null },
      { id: "two", email: "two@example.com", name: "", profileUserId: "two" },
    ];
    expect(planProfileBackfill(rows)).toEqual([{ userId: "one", displayName: "One" }]);
    expect(planProfileBackfill(rows.map((row) => ({ ...row, profileUserId: row.id })))).toEqual([]);
  });
});
