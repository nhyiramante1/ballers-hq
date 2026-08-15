import { apiErrorSchema } from "@campus-ball/shared";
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

  /**
   * These four replace one test that asserted the rethrow. Its name — "does not
   * disguise an unexpected exception as a contract error" — named the right rule and
   * enforced it by refusing to answer at all, which is what left every client showing
   * "the match server returned an invalid error" for a missing env var. The rule is
   * kept and the silence is not.
   */
  describe("an unexpected exception", () => {
    const boom = () => apiResponse(async () => {
      throw new Error("database unavailable at db.internal:5432");
    });

    it("is still answered in the contract's error shape", async () => {
      const response = await boom();
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({
        error: "internal_error",
        message: "Something went wrong on the match server",
      });
    });

    it("is not disguised as a domain failure", async () => {
      const body: unknown = await (await boom()).json();
      // The original rule, kept as a negative control: `internal_error` is the only
      // code an unexpected throw may produce. Any domain code here would tell a client
      // something false about its own request.
      expect(body).toMatchObject({ error: "internal_error" });
      expect(body).not.toMatchObject({ error: "validation_failed" });
    });

    it("does not return the internal message to the caller", async () => {
      const body = await (await boom()).json() as { message: string };
      expect(body.message).not.toContain("db.internal");
      expect(body.message).not.toContain("database unavailable");
    });

    it("is parseable by the clients' error schema", async () => {
      // The precise thing that failed in production: the client parses every non-OK
      // body with `apiErrorSchema` and falls back to an unusable message when it does
      // not match. Next's default 500 page never matched.
      expect(apiErrorSchema.safeParse(await (await boom()).json()).success).toBe(true);
    });
  });

  it("reports a contract-violating response as internal rather than invalid input", async () => {
    // A ZodError here means *our* response was malformed, not the caller's request.
    // This branch used to answer `validation_failed`, blaming the client for a server bug.
    const response = await apiResponse(async () => z.object({ id: z.uuid() }).parse({ id: "nope" }));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({ error: "internal_error" });
  });
});
