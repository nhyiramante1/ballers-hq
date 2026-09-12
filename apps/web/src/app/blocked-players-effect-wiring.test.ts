import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ACCOUNT_SCREEN = join(process.cwd(), "apps", "mobile", "src", "app", "account.tsx");

/**
 * Effect-only bridge retained by CV-183 round 3.
 *
 * The static mobile renderer deliberately does not run effects. Rendered tests now own mounting,
 * loaded props, the unblock API call, and exact post-success row removal; only the mount-time fetch
 * remains unreachable without the separately deferred CV-183b effect/DOM seam. This narrow guard
 * protects that one claim and should be deleted when that seam exists.
 */
describe("blocked-player loading effect reachability", () => {
  it("loads the viewer's blocks when Account mounts", () => {
    const source = readFileSync(ACCOUNT_SCREEN, "utf8");

    expect(source).toContain("api.listUserBlocks()");
    expect(source).toContain("setBlocks(blocksResult.value)");
  });
});
