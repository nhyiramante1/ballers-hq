import { BUNDLE_ID } from "@campus-ball/shared/config";
import { afterEach, describe, expect, it } from "vitest";

import { GET } from "./route";

/**
 * CV-43. Tested because every failure mode of this file is silent.
 *
 * A wrong association does not error anywhere in this system — iOS just opens Safari, which
 * is indistinguishable from not having deployed. So the assertions below are the only place
 * these claims are checked at all.
 */
const ORIGINAL = process.env.APPLE_TEAM_ID;
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.APPLE_TEAM_ID;
  else process.env.APPLE_TEAM_ID = ORIGINAL;
});

describe("apple-app-site-association", () => {
  it("refuses to serve a document with a hole in it", async () => {
    delete process.env.APPLE_TEAM_ID;

    const response = GET();

    // 503 rather than a 200 carrying `undefined.com.nhyiramante.realballers`. Apple caches
    // what it fetches, so serving a malformed association once outlives the fix.
    expect(response.status).toBe(503);
  });

  it("serves application/json, which is the requirement a static file would fail", async () => {
    process.env.APPLE_TEAM_ID = "TEAM123456";

    const response = GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("names this app, using the frozen bundle id rather than a second copy of it", async () => {
    process.env.APPLE_TEAM_ID = "TEAM123456";

    const body = await GET().json();

    expect(body.applinks.details[0].appIDs).toEqual([`TEAM123456.${BUNDLE_ID}`]);
  });

  it("claims the share path and nothing else", async () => {
    process.env.APPLE_TEAM_ID = "TEAM123456";

    const body = await GET().json();
    const paths = body.applinks.details[0].components.map((c: { "/": string }) => c["/"]);

    expect(paths).toEqual(["/m/*"]);
    // The failure this prevents: claiming `/` hands the app the sign-in redirect, and an
    // app that intercepts its own OAuth round trip cannot complete it.
    expect(paths).not.toContain("/");
    expect(paths.some((path: string) => path.startsWith("/sign-in"))).toBe(false);
  });
});
