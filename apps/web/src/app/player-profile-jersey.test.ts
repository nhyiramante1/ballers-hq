import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * **Another player's card carries the full jersey — CV-125, owner's decision.**
 *
 * The assertion is that `player/[id].tsx` renders the *same* pair the signed-in profile does, so
 * the two player cards cannot drift into two different identity treatments: the jersey owns the
 * name and number, and the crest below is told `nameShown={false}` rather than repeating them.
 *
 * **Moved here from `apps/mobile/src/screen-tests/` on merge.** It read source with `node:fs`,
 * which turns the mobile typecheck red — that project has no `@types/node`. The suite passed
 * either way, which is what makes the mistake easy: vitest supplies node at runtime and only
 * `tsc` notices. I made exactly this error earlier today with the roster-marks guard, so the
 * distinction is worth stating: **component tests belong in `src/screen-tests/`; anything that
 * reads a file belongs here.**
 */
const SCREEN = join(process.cwd(), "apps", "mobile", "src", "app", "player", "[id].tsx");

describe("another player's profile identity — CV-125", () => {
  it("lets the jersey own the name and number without repeating them in the crest", () => {
    const source = readFileSync(SCREEN, "utf8");

    // `isOwn={false}`: somebody else's shirt shows as it is, with none of the "your shirt" prompts
    // (owner 2026-09-25). The prop is required, so this is the one place that choice is made here.
    expect(source).toContain("<JerseyCard player={player} isOwn={false} />");
    // The crest never repeats the name; extra props (slice 6's wide-only `detailsShown`) are fine.
    expect(source).toMatch(/<RatingCrest player=\{player\} nameShown=\{false\}[^>]*\/>/);
    // The old bespoke identity block is gone rather than sitting unused beside the jersey.
    expect(source).not.toContain("const nameLine =");
    expect(source).not.toContain("<Avatar ");
  });
});
