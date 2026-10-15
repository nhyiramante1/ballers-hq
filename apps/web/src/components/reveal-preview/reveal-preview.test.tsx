import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RevealPreview, previewVisibility, type RevealAssets } from "./reveal-preview";

describe("reveal design playground", () => {
  it("makes all three designs available in a match-first, synthetic-data preview", () => {
    const assets = Object.fromEntries(["a-podium", "a-personal", "b-podium", "b-personal", "c-podium", "c-personal"].map(key => [key, `${key}.png`])) as RevealAssets;
    const html = renderToStaticMarkup(<RevealPreview assets={assets} />);
    for (const name of ["Matchday podium", "Player cards", "Floodlit stats", "Share podium", "Share my rating", "See who rated you"]) expect(html).toContain(name);
    expect(html.indexOf("a-podium.png")).toBeLessThan(html.indexOf("a-personal.png"));
    expect(html.indexOf("a-personal.png")).toBeLessThan(html.indexOf("Lineup"));
    expect(html).toContain("not your live account");
    expect(html).not.toContain("Your ratings</");
    expect(html).not.toContain("Match MVP</");
  });

  it("never displays a personal score before reveal or below quorum", () => {
    expect(previewVisibility("pending")).toEqual({ podium: false, personal: false, homeNotice: false });
    expect(previewVisibility("short")).toEqual({ podium: true, personal: false, homeNotice: true });
  });

  it("expires only the Home notice after 48 hours, not the match reveal", () => {
    expect(previewVisibility("revealed")).toEqual({ podium: true, personal: true, homeNotice: true });
    expect(previewVisibility("expired")).toEqual({ podium: true, personal: true, homeNotice: false });
  });
});
