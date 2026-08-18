import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Squad } from "@campus-ball/shared/contract";

import { LEGACY_SQUAD_HANDLE } from "@campus-ball/shared/squad";

import { SquadSurface } from "./squad-surface";

const squad = (name: string, memberCount = 1): Squad =>
  ({ id: name, name, handle: name, memberCount, isArchived: false, isOwner: false }) as Squad;

/**
 * **Rendered, which the mobile surface cannot be.** CV-56 records that no mobile screen is
 * rendered by any test, and CV-72 is what that costs: a rating control shipped shadowed by the
 * branch above it and nothing failed. Web components render under `renderToStaticMarkup`, so the
 * one surface that *can* be checked at this level is checked.
 */
describe("SquadSurface", () => {
  it("shows the squads the server already loaded, without waiting for a fetch", () => {
    const html = renderToStaticMarkup(<SquadSurface initialSquads={[squad("Mandem FC", 4)]} />);

    expect(html).toContain("Mandem FC");
    expect(html).toContain("4 members");
  });

  /** Singular, because "1 members" is the kind of thing that ships and stays for a year. */
  it("counts one member in the singular", () => {
    const html = renderToStaticMarkup(<SquadSurface initialSquads={[squad("Solo", 1)]} />);

    expect(html).toContain("1 member");
    expect(html).not.toContain("1 members");
  });

  it("says so plainly when you are in nothing yet", () => {
    const html = renderToStaticMarkup(<SquadSurface initialSquads={[]} />);

    expect(html).toContain("not in a squad yet");
  });

  /**
   * All three jobs are reachable on first paint. This is the assertion that would have caught
   * CV-72's shape — a control present in the source but unreachable in the render.
   */
  it("offers finding and starting a squad, not only listing them", () => {
    const html = renderToStaticMarkup(<SquadSurface initialSquads={[]} />);

    expect(html).toContain("Find a squad");
    expect(html).toContain("Start a squad");
    expect(html).toContain('aria-label="Search squads"');
    expect(html).toContain('aria-label="New squad name"');
  });

  /**
   * **CV-67 rendered.** The server refuses a leave on the legacy squad, so offering the control
   * there would be offering a refusal. Asserted at the markup because web is the surface that
   * can be — CV-56 blocks the equivalent check on the phone, and CV-72 is what that costs.
   */
  it("offers Leave on an ordinary squad", () => {
    const html = renderToStaticMarkup(<SquadSurface initialSquads={[squad("Mandem FC", 4)]} />);

    expect(html).toContain("Leave");
  });

  it("does not offer Leave on the squad everyone is backfilled onto", () => {
    const legacy = { ...squad("Calvin Ballers", 9), handle: LEGACY_SQUAD_HANDLE };
    const html = renderToStaticMarkup(<SquadSurface initialSquads={[legacy]} />);

    expect(html).toContain("Calvin Ballers");
    expect(html).not.toContain("Leave");
  });
});
