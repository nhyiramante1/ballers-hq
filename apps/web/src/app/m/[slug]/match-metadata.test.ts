import { describe, expect, it } from "vitest";

import { matchMetadata } from "./match-metadata";

describe("match link-preview metadata", () => {
  it("keeps the live match card for both Open Graph and Twitter/X", () => {
    const metadata = matchMetadata({
      slug: "sat-4pm",
      venueName: "Phi Chi Field",
      confirmedCount: 10,
    });

    expect(metadata.openGraph).toMatchObject({ images: ["/api/og/match/sat-4pm"] });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      images: ["/api/og/match/sat-4pm"],
    });
  });
});
