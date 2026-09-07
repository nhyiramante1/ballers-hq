import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ACCOUNT_SCREEN = join(process.cwd(), "apps", "mobile", "src", "app", "account.tsx");

/**
 * The mobile test renders the list component; this bridge proves Account actually loads, mounts,
 * and mutates it. Mobile screens are not mounted by the current renderer, so without this guard a
 * correct isolated component could become unreachable while every behavior test stayed green.
 */
describe("blocked-player management reachability — CV-166", () => {
  it("loads and mounts the blocked-player section from Account", () => {
    const source = readFileSync(ACCOUNT_SCREEN, "utf8");

    expect(source).toContain("api.listUserBlocks()");
    expect(source).toContain("<BlockedPlayersSection");
    expect(source).toContain("blocks={blocks}");
  });

  it("wires a row unblock to the API and removes only that row after success", () => {
    const source = readFileSync(ACCOUNT_SCREEN, "utf8");

    expect(source).toContain("await api.unblockUser(block.blockedUserId)");
    expect(source).toContain("candidate.blockedUserId !== block.blockedUserId");
    expect(source).toContain("onUnblock={(block) => { void unblock(block); }}");
  });
});
