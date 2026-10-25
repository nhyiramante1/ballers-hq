import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **Where the marks beside a player's name live — CV-116.**
 *
 * The owner reported the manager icon and "always there" sitting at different heights. The cause
 * was structural: `SquadRoleMark` was inside the name column while `ReliabilityBadge` was in the
 * actions column, so **two columns could never agree on a vertical position** and a name wrapping
 * to two lines moved one and not the other.
 *
 * Asserted against source because CV-56 means nothing in this repository renders a mobile screen,
 * so a layout test cannot be written to replace it. **Lane crossing declared**, following
 * `rsvp-and-share-buttons.test.ts` and `tour-carousel-wiring.test.ts`: this lives in `apps/web`
 * because `@types/node` resolves here and not in the mobile project — a first attempt at putting
 * it beside the component turned the mobile typecheck red for exactly that reason.
 */
const mobile = (...parts: string[]) =>
  readFileSync(join(process.cwd(), "apps", "mobile", "src", ...parts), "utf8");

const ROSTERS = [
  ["components", "player", "player-row.tsx"],
  ["components", "match", "roster-row.tsx"],
];

describe("roster marks share one row — CV-116", () => {
  it("keeps no role mark inside a name row in either roster", () => {
    for (const parts of ROSTERS) {
      const source = mobile(...parts);
      const nameRow = source.indexOf("styles.nameRow");
      if (nameRow === -1) continue;
      expect(source.slice(nameRow, nameRow + 400)).not.toContain("<SquadRoleMark");
    }
  });

  it("puts the role mark and the reliability badge in one shared container", () => {
    for (const parts of ROSTERS) {
      const source = mobile(...parts);
      const marks = source.indexOf("styles.marks");
      expect(marks, `${parts.join("/")} has no marks row`).toBeGreaterThan(-1);
      const block = source.slice(marks, marks + 500);
      expect(block).toContain("<SquadRoleMark");
      expect(block).toContain("<ReliabilityBadge");
    }
  });

  /**
   * The founding badge reaches the squad roster (no roster had it before CV-116) and sits in the
   * card's **top-left corner**, not the marks row — the owner's placement, so a fixed fact about
   * when somebody arrived stops reading as a third live status beside the other two.
   */
  it("shows the founding badge in the squad roster's corner, not among the status marks", () => {
    const source = mobile("components", "player", "player-row.tsx");
    expect(source).toContain("achievementBadge(player)");
    expect(source).toContain('<AchievementBadge player={player}');
    expect(source).toContain("founderCorner");

    const marks = source.indexOf("styles.marks");
    expect(source.slice(marks, marks + 400)).not.toContain('kind="founder"');
  });

  /**
   * Deliberately absent from the match roster: `MatchPlayer` carries no `isFoundingMember`, so
   * rendering it there would need a contract addition the owner has not granted. Pinned so a
   * later seat does not "fix" the inconsistency by deriving it from something else.
   */
  it("uses the server's one chosen achievement on the match roster without inferring OG eligibility", () => {
    const source = mobile("components", "match", "roster-row.tsx");
    expect(source).toContain('<AchievementBadge player={player}');
    expect(source).not.toContain('kind="founder"');
  });
});
