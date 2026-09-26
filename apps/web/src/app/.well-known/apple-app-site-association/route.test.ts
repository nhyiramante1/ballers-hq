import { BUNDLE_ID } from "@campus-ball/shared/config";
import { describe, expect, it } from "vitest";

import { APPLE_TEAM_ID } from "@/lib/apple-client-secret";

import { GET } from "./route";

/**
 * CV-43. Tested because every failure mode of this file is silent.
 *
 * A wrong association does not error anywhere in this system — iOS just opens Safari, which
 * is indistinguishable from not having deployed. So the assertions below are the only place
 * these claims are checked at all.
 *
 * **The deleted test is worth naming.** An earlier version asserted a 503 when an invented
 * `APPLE_TEAM_ID` environment variable was absent — encoding the repository's own normal
 * configuration as the expected failure path, and making a permanently broken deploy look
 * tested. The variable is gone and so is the test; the id is imported now, so there is no
 * state in which it can be missing.
 */
describe("apple-app-site-association", () => {
  it("serves application/json, which is the requirement a static file would fail", () => {
    const response = GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("names this app from the existing declarations rather than a second copy", async () => {
    const body = await GET().json();

    // Both halves are imported, so a bundle rename or a team change reaches this without
    // anybody remembering that the association also names them.
    expect(body.applinks.details[0].appIDs).toEqual([`${APPLE_TEAM_ID}.${BUNDLE_ID}`]);
  });

  it("always has a team id, because there is no configuration step left to forget", async () => {
    const body = await GET().json();
    const [appId] = body.applinks.details[0].appIDs;

    // The shape Apple rejects, and the one the env-var version would have shipped on every
    // deploy: a leading `undefined.` in front of the bundle id.
    expect(appId).not.toMatch(/^undefined\./);
    expect(appId.split(".")[0]).toBeTruthy();
  });

  it("claims the share path and nothing else", async () => {
    const body = await GET().json();
    const paths = body.applinks.details[0].components.map((c: { "/": string }) => c["/"]);

    expect(paths).toEqual(["/m/*", "/s/*"]);
    // The failure this prevents: claiming `/` hands the app the sign-in redirect, and an
    // app that intercepts its own OAuth round trip cannot complete it.
    expect(paths).not.toContain("/");
    expect(paths.some((path: string) => path.startsWith("/sign-in"))).toBe(false);
  });
});
