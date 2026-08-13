import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError } from "./errors";
import { apiResponse, parseId, parseJson } from "./http";

describe("API boundary helpers", () => {
  it("rejects a non-UUID path parameter before it reaches Postgres", () => {
    expect(() => parseId("not-a-uuid")).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });

  it("rejects malformed JSON with the contract validation code", async () => {
    const request = new Request("https://ball.example/api/matches", {
      method: "POST",
      body: "{",
    });

    await expect(parseJson(request, z.object({ value: z.string() }))).rejects.toMatchObject({
      code: "validation_failed",
    });
  });

  it("translates an expected domain failure to the contract response", async () => {
    const response = await apiResponse(async () => {
      throw new ApiError("role_already_claimed", "Role is already claimed");
    });

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "role_already_claimed",
      message: "Role is already claimed",
    });
  });

  it("does not disguise an unexpected exception as a contract error", async () => {
    await expect(apiResponse(async () => {
      throw new Error("database unavailable");
    })).rejects.toThrow("database unavailable");
  });
});
