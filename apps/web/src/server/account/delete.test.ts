import { describe, expect, it } from "vitest";

import { isPostgresDeadlock, retryPostgresDeadlock } from "./delete";

describe("account deletion deadlock retry", () => {
  it("retries a deadlocked transaction without retrying unrelated failures", async () => {
    let attempts = 0;
    const result = await retryPostgresDeadlock(async () => {
      attempts += 1;
      if (attempts < 3) throw { code: "40P01" };
      return "committed";
    });
    expect(result).toBe("committed");
    expect(attempts).toBe(3);
    expect(isPostgresDeadlock({ cause: { code: "40P01" } })).toBe(true);

    let ordinaryAttempts = 0;
    await expect(retryPostgresDeadlock(async () => {
      ordinaryAttempts += 1;
      throw new Error("business failure");
    })).rejects.toThrow("business failure");
    expect(ordinaryAttempts).toBe(1);
  });
});
