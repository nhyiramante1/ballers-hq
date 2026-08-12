import { createMockApi } from "@campus-ball/shared/mock";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PublicMatchView } from "./public-match-view";

describe("PublicMatchView", () => {
  for (const slug of ["friday-fill", "match-on", "need-two"] as const) {
    it(`renders public-only content for ${slug}`, async () => {
      const match = await createMockApi().getPublicMatch(slug);
      const html = renderToStaticMarkup(<PublicMatchView match={match} />);
      expect(html).toContain(match.venueName);
      expect(html).toContain("Confirmed");
      expect(html).not.toContain("snapHandle");
      expect(html).not.toContain("hostId");
      expect(html).not.toContain("viewer");
    });
  }

  it("does not fold a pending guest into confirmed", async () => {
    const html = renderToStaticMarkup(<PublicMatchView match={await createMockApi().getPublicMatch("friday-fill")} />);
    expect(html).toContain(">6</p>");
    expect(html).toContain("1 guest pending");
  });
});
