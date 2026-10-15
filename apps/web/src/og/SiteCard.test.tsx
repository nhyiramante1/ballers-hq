import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteCard } from "./SiteCard";

describe("site link-preview card", () => {
  it("draws the halfway line across the vertical formation", () => {
    const html = renderToStaticMarkup(<SiteCard />);
    const line = html.match(/<div data-pitch-line="halfway" style="([^"]+)"/u)?.[1];

    expect(line).toContain("left:0");
    expect(line).toContain("right:0");
    expect(line).toContain("top:50%");
    expect(line).toContain("height:2px");
    expect(line).not.toContain("bottom:0");
    expect(line).not.toContain("width:2px");
  });
});
