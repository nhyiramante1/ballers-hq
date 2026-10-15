import { describe, expect, it } from "vitest";

import { matchMetadata } from "./match-metadata";

describe("match link-preview metadata", () => {
  it("keeps the live match card for both Open Graph and Twitter/X", () => {
    const metadata = matchMetadata({
      slug: "sat-4pm",
      venueName: "Phi Chi Field",
      confirmedCount: 10,
    });

    const card = { url: "/api/og/match/sat-4pm", width: 1200, height: 630 };
    expect(metadata.openGraph).toMatchObject({ images: [card] });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image", images: [card] });
  });

  it("previews a finished match as the 1080x1350 result Poster", () => {
    const metadata = matchMetadata({
      slug: "sat-4pm",
      venueName: "Phi Chi Field",
      confirmedCount: 10,
      resultPoster: true,
    });

    const poster = { url: "/api/og/match/sat-4pm", width: 1080, height: 1350, alt: "Phi Chi Field match result" };
    expect(metadata.openGraph).toMatchObject({ images: [poster] });
    expect(metadata.twitter).toMatchObject({ images: [poster] });
  });

  it("says who played once a finished match has attendance", () => {
    const metadata = matchMetadata({
      slug: "sat-4pm", venueName: "Phi Chi Field", confirmedCount: 14, resultPoster: true, playedCount: 13,
    });
    expect(metadata.description).toBe("13 played football at Phi Chi Field.");
  });
});
